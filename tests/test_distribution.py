"""Distribution failures: missing resources, drift, leaked files, overwrites, and a skill that grows.

The skill is instructions only: no Python, no hooks. The CLI ships separately as a wheel.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("distribution", ROOT / "scripts/distribution.py")
distribution = importlib.util.module_from_spec(spec)
spec.loader.exec_module(distribution)


class Distribution(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "source"
        shutil.copytree(ROOT / "horsemen", self.source / "horsemen")
        shutil.copy2(ROOT / "LICENSE", self.source / "LICENSE")
        (self.source / "horsemen_core").mkdir()
        shutil.copy2(ROOT / "horsemen_core/__init__.py", self.source / "horsemen_core/__init__.py")
        self.output = self.root / "artifacts"

    def test_project_paths_work_in_a_renamed_checkout(self):
        source = self.root / "renamed-checkout"
        shutil.copytree(ROOT, source, symlinks=True, ignore=shutil.ignore_patterns(".git", ".venv", "__pycache__", "node_modules"))
        result = subprocess.run([sys.executable, "-B", "-m", "horsemen_core", "check", str(source), "--json"],
                                cwd=source, capture_output=True, text=True)
        report = json.loads(result.stdout)
        self.assertEqual([f for f in report if f["severity"] == "error"], [])
        self.assertEqual(result.returncode, 0)

    def test_archive_is_complete_and_reproducible(self):
        archive = distribution.build_skill(self.source, self.output)
        other = distribution.build_skill(self.source, self.root / "other")
        self.assertEqual(archive.read_bytes(), other.read_bytes())
        with zipfile.ZipFile(archive) as package:
            names = set(package.namelist())
            for path in (self.source / "horsemen").rglob("*"):
                if path.is_file():
                    self.assertEqual(package.read(str(path.relative_to(self.source))), path.read_bytes())
            self.assertEqual(names, {"horsemen/" + name for name in distribution.REQUIRED} | {"horsemen/LICENSE"})
            self.assertEqual(package.read("horsemen/LICENSE"), (ROOT / "LICENSE").read_bytes())
        receipt = json.loads((self.output / "skill-manifest.json").read_text())
        self.assertEqual(receipt["version"], distribution.version(self.source))
        self.assertEqual(receipt["sha256"], hashlib.sha256(archive.read_bytes()).hexdigest())

    def test_the_wheel_holds_every_library_file_and_credits_every_font(self):
        web = ROOT / "web"
        listed = re.search(r'"horsemen_core\.web" = \[(.*?)\]', (ROOT / "pyproject.toml").read_text(), re.S)[1]
        packed = {path for pattern in re.findall(r'"([^"]+)"', listed) for path in web.glob(pattern)}
        fonts = (web / "library/fonts.css").read_text()
        needed = {path for path in (web / "library").rglob("*") if path.is_file()}
        needed |= {(web / "library" / url).resolve() for url in re.findall(r"url\([\"']?([^)\"']+)", fonts)}
        self.assertEqual({str(p.relative_to(web)) for p in needed - packed}, set())
        self.assertEqual([p for p in needed if not p.is_file()], [])
        notice = (web / "assets/fonts/NOTICE.txt").read_text()
        self.assertEqual([f for f in sorted(set(re.findall(r'font-family:\s*"([^"]+)"', fonts))) if f not in notice], [])

    def test_skill_stays_small_and_has_no_hooks_or_code(self):
        skill = ROOT / "horsemen/SKILL.md"
        self.assertLess(skill.stat().st_size, distribution.MAX_SKILL_BYTES)
        text = "\n".join(p.read_text() for p in (ROOT / "horsemen").rglob("*.md"))
        for word in ("SessionStart", "Stop hook", "hooks install", "hook stop"):
            self.assertNotIn(word, text)
        self.assertFalse(list((ROOT / "horsemen").rglob("*.py")))

    def test_oversized_skill_fails_before_output(self):
        (self.source / "horsemen/SKILL.md").write_text("x" * distribution.MAX_SKILL_BYTES)
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_python_in_the_skill_fails_before_output(self):
        (self.source / "horsemen/scripts/helper.py").write_text("print('no')\n")
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_only_the_check_script_can_ship(self):
        (self.source / "horsemen/scripts/other.sh").write_text("exit 0\n")
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_symlinks_fail_before_output(self):
        target = self.source / "horsemen/private.md"
        target.symlink_to(ROOT / "README.md")
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_unknown_files_fail_before_output(self):
        (self.source / "horsemen/.env").write_text("FAKE_SECRET=fixture")
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_missing_reference_fails_before_output(self):
        (self.source / "horsemen/references/migrate.md").unlink()
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_check_script_runs_from_the_unpacked_skill(self):
        archive = distribution.build_skill(self.source, self.output)
        unpacked = self.root / "unpacked"
        with zipfile.ZipFile(archive) as package:
            package.extractall(unpacked)
        project = self.root / "project"
        project.mkdir()
        result = subprocess.run(["sh", str(unpacked / "horsemen/scripts/check.sh"), str(project)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        for name in ("VISION", "ANATOMY", "BINARY", "DESIGN", "PROGRESS", "FEATURES", "README", "CHANGELOG"):
            home = "" if name in ("README", "CHANGELOG") else ".horsemen/"
            self.assertIn(f"missing  {home}{name}.md", result.stdout)
        self.assertNotIn("USAGE.md", result.stdout)
        self.assertNotIn("DECISIONS.md", result.stdout)

    def test_existing_output_is_preserved(self):
        archive = distribution.build_skill(self.source, self.output)
        before = archive.read_bytes()
        with self.assertRaises(FileExistsError):
            distribution.build_skill(self.source, self.output)
        self.assertEqual(before, archive.read_bytes())

    def test_skill_license_cannot_drift(self):
        (self.source / "horsemen/LICENSE").write_text("Different terms")
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.output)
        self.assertFalse(self.output.exists())

    def test_executable_mode_is_preserved(self):
        script = self.source / "horsemen/scripts/check.sh"
        script.chmod(0o755)
        archive = distribution.build_skill(self.source, self.output)
        with zipfile.ZipFile(archive) as package:
            mode = package.getinfo("horsemen/scripts/check.sh").external_attr >> 16
            self.assertEqual(mode & 0o777, 0o755)

    def test_output_cannot_be_inside_source(self):
        with self.assertRaises(ValueError):
            distribution.build_skill(self.source, self.source / "horsemen/dist")


if __name__ == "__main__":
    unittest.main()
