"""Exercise the source and installed commands in disposable master folders."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from urllib.request import Request, urlopen


SOURCE = Path(__file__).resolve().parents[1]
CLI = ([os.environ["HORSEMEN_CLI"]] if "HORSEMEN_CLI" in os.environ else
       [sys.executable, "-B", str(SOURCE / "horsemen_core")])
FLAGS = ["--id", "farm", "--name", "Farm", "--owner", "example", "--vision", "We grow pears."]


class Commands(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.master = Path(tmp.name).resolve()
        self.child = self.master / "pear"
        subprocess.run(["git", "init", "-q", self.child], check=True)

    def cli(self, *args, status=0, text="", cwd=None):
        result = subprocess.run([*CLI, *args], cwd=cwd or self.master, text=True,
                                capture_output=True, input=text, timeout=20)
        self.assertEqual(result.returncode, status, result.stdout + result.stderr)
        return result.stdout

    def test_interactive_init_refresh_and_child_handoff(self):
        self.cli(status=2, text="farm\nFarm\nexample\n")
        self.assertFalse((self.master / ".horsemen").exists())
        output = self.cli(text="farm\nFarm\nexample\nWe grow pears.\n")
        self.assertIn("https://horsemen.forsvn.com/example/~farm", output)
        self.assertFalse((self.master / ".git").exists())
        self.assertIn("We grow pears.", (self.master / ".horsemen/VISION.md").read_text())
        self.assertFalse((self.child / ".horsemen/VISION.md").exists())
        self.assertIn("No changes", self.cli())
        self.cli("init", "--product", "pear", "--dry-run")
        self.assertFalse((self.child / ".horsemen/PROGRESS.md").exists())
        self.cli("init", "--product", "pear")
        (self.child / ".horsemen/PROGRESS.md").write_text("# Diary\n## 2026-01-02\n**Next:** Pick a pear.\n")
        self.assertIn("Pick a pear.", self.cli(cwd=self.child))
        self.assertIn("rollup.md", self.cli("rollup"))
        self.assertIn("Pick a pear.", (self.master / ".horsemen/rollup.md").read_text())
        self.cli("add", "pear", "--color", "#abcdef")
        self.assertEqual(json.loads((self.child / ".horsemen/product.json").read_text())["color"], "#abcdef")

    def test_preview_and_refresh_leave_linked_instructions_alone(self):
        target = self.child / "AGENTS.md"
        target.write_text("Owner rules\n")
        link = self.master / "AGENTS.md"
        link.symlink_to("pear/AGENTS.md")
        block = """<!-- horsemen:start -->
Every project's documents live in one tree: `.horsemen/projects/<id>/`. Read `.horsemen/rollup.md`
first, then `.horsemen/VISION.md`. Enter the target child repo and read the newest day in its
`.horsemen/PROGRESS.md`. Keep that child's documents current. Search all of them with
`horsemen find WORDS`. Return to the master folder and run `horsemen` to refresh the roll-up.
<!-- horsemen:end -->"""
        for args in (["--dry-run", *FLAGS], ["init", "--workspace", ".", *FLAGS], []):
            result = self.cli(*args)
            self.assertIn(block, result)
            self.assertRegex(result, r"Paste .*pear/AGENTS\.md")
            self.assertTrue(link.is_symlink())
            self.assertEqual(target.read_text(), "Owner rules\n")
            if "--dry-run" in args:
                self.assertEqual(set(self.master.iterdir()), {link, self.child})
                self.assertFalse((self.child / ".horsemen").exists())

    def test_explicit_init_then_git_master_commands(self):
        subprocess.run(["git", "init", "-q", self.master], check=True)
        config = self.master / ".git/config"
        before = config.read_bytes()
        self.assertIn("state:", self.cli())
        args = ["init", "--workspace", str(self.master), *FLAGS]
        self.assertIn("Would change: .gitignore", self.cli(*args, "--dry-run", cwd=self.child))
        ignore = self.master / ".gitignore"
        self.assertFalse(ignore.exists())
        self.assertIn("https://horsemen.forsvn.com/example/~farm", self.cli(*args, cwd=self.child))
        self.assertEqual(before, config.read_bytes())
        self.assertEqual("farm", json.loads((self.child / ".horsemen/product.json").read_text())["workspace"]["id"])
        self.assertIn("No changes.", self.cli())
        self.cli("init", "--product", ".", status=2)
        self.cli("init", "--workspace", "pear", *FLAGS, status=2)
        ignore.unlink()
        self.assertIn("CHILD_NOT_IGNORED", self.cli("check", "--json", status=1))
        self.assertFalse(ignore.exists())
        self.assertIn("Changed: .gitignore", self.cli("update"))
        subprocess.run(["git", "init", "-q", self.master / "group/apple"], check=True)
        self.assertIn("Changed: .gitignore", self.cli("add", "group/apple"))
        self.assertIn("No changes.", self.cli("rollup"))
        self.assertNotIn("CHILD_NOT_IGNORED", self.cli("check", "--all", status=1))
        self.assertIn("state:", self.cli(cwd=self.child))

    def test_check_all_joins_sorted_findings_without_writes(self):
        self.cli(*FLAGS)
        self.cli("init", "--product", "pear")
        (self.child / "package.json").write_text('{"dependencies":{"pear-sdk":"^1"}}')
        findings = json.loads(self.cli("check", "--all", "--json", status=1))
        keys = [(i["repo"], i["path"], i["line"], i["code"]) for i in findings]
        self.assertEqual(keys, sorted(keys))
        self.assertTrue({"PLACEHOLDER", "TOOL_MISSING", "ROLLUP_STALE", "ASSET_STORE"}
                        <= {i["code"] for i in findings})
        self.assertIn("ROLLUP_STALE", self.cli("check", status=1))

    def test_migration_previews_then_applies_only_verified_members(self):
        (self.child / "USAGE.md").write_text("# Usage\n## Start\nEat a pear.\n")
        for command in (["add", "USAGE.md"], ["-c", "user.email=a@example.com", "-c",
                        "user.name=Author", "commit", "-qm", "Seed"]):
            subprocess.run(["git", *command], cwd=self.child, check=True)
        self.cli(*FLAGS)
        subprocess.run(["git", "init", "-q", self.master], check=True)
        self.assertIn("Changed: .gitignore", self.cli())
        for args in (["pear"], ["--all", "--apply", "--dry-run"]):
            self.assertIn("FEATURES.md", self.cli("migrate", *args))
            self.assertFalse((self.child / ".horsemen/FEATURES.md").exists())
        membership = self.child / ".horsemen/product.json"
        content = membership.read_text()
        membership.write_text(content.replace('"farm"', '"elsewhere"'))
        self.assertIn("WORKSPACE_MISMATCH", self.cli("migrate", "--all", "--apply", status=1))
        self.assertFalse((self.child / ".horsemen/FEATURES.md").exists())
        membership.write_text(content)
        applied = self.cli("migrate", "--all", "--apply")
        self.assertTrue((self.child / ".horsemen/FEATURES.md").exists())
        self.assertFalse((self.child / "FEATURES.md").exists())
        self.assertFalse((self.child / "USAGE.md").exists())
        # The report names what this run left or removed, not files that only existed between its two steps.
        self.assertNotRegex(applied, r"(?m)^Changed: (FEATURES|BINARY|DESIGN)\.md$")
        self.assertRegex(applied, r"(?m)^Changed: USAGE\.md$")
        self.assertRegex(applied, r"(?m)^Changed: \.horsemen/FEATURES\.md$")
        self.assertIn("No changes", self.cli("migrate", "pear"))

    def test_never_initialize_in_a_checkout_subdirectory(self):
        sub = self.child / "sub"
        sub.mkdir()
        self.cli("init", "--workspace", "pear/sub", *FLAGS, status=2)
        self.assertEqual(list(sub.iterdir()), [])
        self.cli("init", "--product", ".", status=2)
        self.cli("--dry-run", "init", "--workspace", ".", *FLAGS)
        self.assertFalse((self.master / ".horsemen").exists())

    def test_serves_packaged_viewer(self):
        self.cli(*FLAGS)
        self.serve()
        subprocess.run(["git", "init", "-q", self.master], check=True)
        self.serve()

    def serve(self):
        with subprocess.Popen([*CLI, "serve", "--port", "0"], cwd=self.master,
                              stdout=subprocess.PIPE, text=True) as process:
            try:
                url = process.stdout.readline().split()[-1]
                for path in ("/", "/catalog.css", "/viewer.js", "/assets/fonts/outfit.woff2"):
                    with urlopen(url + path, timeout=5) as response:
                        self.assertEqual(response.status, 200)
            finally:
                process.terminate()

    def test_serves_packaged_press(self):
        self.cli(*FLAGS)
        for args in (["press", "--port", "0"], ["press", "--demo", "--port", "0"]):
            with subprocess.Popen([*CLI, *args], cwd=self.master, stdout=subprocess.PIPE, text=True) as process:
                try:
                    url = process.stdout.readline().split()[-1]
                    origin = url.split("/press/")[0]
                    for medium in ("home", "gazette", "manifesto", "diary", "blueprint", "magazine", "promo"):
                        with urlopen(f"{origin}/press/{medium}/", timeout=5) as response:
                            self.assertEqual(response.status, 200, medium)
                    for path in ("/press/shared/press.js", "/press/shared/load-sample.js", "/press/sample/workspace.js",
                                 "/press/promo/shots/home.webp", "/assets/fonts/newsreader.woff2"):
                        with urlopen(origin + path, timeout=5) as response:
                            self.assertEqual(response.status, 200, path)
                    request = Request(origin + "/press/data/workspace.js", headers={"Sec-Fetch-Site": "same-origin"})
                    with urlopen(request, timeout=5) as response:
                        self.assertEqual("HORSEMEN_DATA" in response.read().decode(), "--demo" not in args)
                finally:
                    process.terminate()


if __name__ == "__main__":
    unittest.main()
