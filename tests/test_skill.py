"""Public contract of the standalone v3 skill, independent of the CLI."""
from pathlib import Path
import re
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "horsemen"
TEMPLATES = ROOT / "docs/v3/templates"


class SkillReferences(unittest.TestCase):
    def test_copyable_templates_match_the_contract(self):
        text = (SKILL / "references/templates.md").read_text()
        for path in TEMPLATES.glob("*.md"):
            with self.subTest(template=path.name):
                self.assertIn(f"## {path.name}\n\n````markdown\n{path.read_text()}````", text)

    def test_instruction_links_stay_inside_the_installed_skill(self):
        for path in SKILL.rglob("*.md"):
            # Fenced templates contain placeholders for the *product's* links.
            prose = re.sub(r"^(`{3,}).*?^\1$", "", path.read_text(), flags=re.M | re.S)
            for link in re.findall(r"\]\(([^)]+)\)", prose):
                with self.subTest(page=path.name, link=link):
                    name, _, anchor = link.partition("#")
                    target = (path.parent / name).resolve() if name else path
                    self.assertTrue(target.is_relative_to(SKILL) and target.is_file())
                    if anchor:
                        headings = re.findall(r"^#+ (.+)$", target.read_text(), re.M)
                        self.assertIn(anchor, [re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-")
                                               for h in headings])


class SkillCheck(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "sample product"
        self.root.mkdir()
        (self.root / ".horsemen").mkdir()
        for path in TEMPLATES.glob("*.md"):
            if path.name != "DECISIONS.md":
                text = path.read_text().replace("YYYY-MM-DD", "2024-02-29")
                self.record(path.name).write_text(text)

    def record(self, name):
        return self.root / ("" if name in ("README.md", "CHANGELOG.md") else ".horsemen") / name

    def check(self, expected=0):
        result = subprocess.run(["sh", str(SKILL / "scripts/check.sh"), str(self.root)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        return result.stdout

    def test_headings_only_without_quotas_or_optional_sections(self):
        for name, optional in (("ANATOMY", "Detection notes"), ("DESIGN", "Taste and rationale"),
                               ("CHANGELOG", "<Version or release name>")):
            path = self.record(f"{name}.md")
            path.write_text(path.read_text().split("## " + optional)[0])
        with self.record("PROGRESS.md").open("a") as diary:
            diary.write("word " * 900 + "\n~~~md\n## Yesterday\n~~~\n")
            diary.writelines(f"## 2024-02-{day:02}\n" for day in range(28, 1, -1))
        out = self.check()
        self.assertIn("horsemen check", out)
        self.assertIn("Python", out)

    def test_missing_sections_across_records_and_fenced_examples(self):
        for name, heading in (("VISION", "Our mission"), ("ANATOMY", "Accounts"),
                              ("BINARY", "Assets"), ("DESIGN", "Do's and Don'ts"),
                              ("README", "License"), ("FEATURES", "Start"),
                              ("CHANGELOG", "Unreleased")):
            path = self.record(f"{name}.md")
            path.write_text(path.read_text().replace(f"## {heading}", f"````md\n## {heading}\n````"))
        out = self.check(1)
        for heading in ("Our mission", "Accounts", "Assets", "Do's and Don'ts",
                        "License", "Start", "Unreleased"):
            self.assertIn("## " + heading, out)

    def test_diary_requires_valid_unique_days_newest_first(self):
        for entries in ("", "## 2023-02-29", "## 2024-4-03", "## 2024-04-31",
                        "## 2024-01-01 extra", "## 2024-01-01\n## 2024-01-01",
                        "## 2024-01-01\n## 2024-01-02"):
            with self.subTest(entries=entries):
                self.record("PROGRESS.md").write_text("# Progress\n" + entries + "\n")
                out = self.check(1)
                self.assertIn(".horsemen/PROGRESS.md", out)
                self.assertRegex(out, "YYYY-MM-DD|newest first|duplicate")

    def test_legacy_files_and_queue_get_migration_instructions(self):
        names = ("USAGE.md", "TASTE.md", "BRAIN.md", "STRUCTURE.md", "TECHSTACK.md", "STATUS.md")
        for name in names:
            (self.root / name).touch()
        self.record("PROGRESS.md").write_text("# Progress\n## Shipping\n## Next\n## Shipped\n")
        out = self.check(1)
        for name in (*names, ".horsemen/PROGRESS.md"):
            self.assertIn("legacy   " + name, out)
        self.assertIn("horsemen migrate", out)

    def test_migration_pointer_is_not_a_legacy_guide(self):
        (self.root / "USAGE.md").write_text("<!-- horsemen: compatibility pointer -->\n# Moved\n")
        self.check()

    def test_a_link_for_design_tools_is_not_a_second_copy(self):
        (self.root / "DESIGN.md").symlink_to(".horsemen/DESIGN.md")
        self.assertNotIn("move ", self.check())

    def test_documents_in_the_root_still_read_and_get_the_move_command(self):
        for path in (self.root / ".horsemen").iterdir():
            path.rename(self.root / path.name)
        self.assertIn("horsemen migrate", self.check())
        self.record("VISION.md").write_text("# Vision\n")
        out = self.check(1)  # One document in the folder: the whole set belongs there.
        self.assertIn("missing  .horsemen/ANATOMY.md", out)
        self.assertIn("move     ANATOMY.md", out)

    def test_optional_decisions_use_v3_headings(self):
        path = self.record("DECISIONS.md")
        path.write_text("# Decisions\n## 2024-05-01 — Choose paper\n")
        self.check()
        path.write_text("# Decisions\n- 2024-05-01 · Choose paper\n")
        self.assertIn("DECISIONS.md", self.check(1))

    def test_unreadable_root_is_not_a_missing_record(self):
        self.root = self.root / "absent"
        self.check(2)

    def make_workspace(self):
        child = self.root
        self.root = child.parent
        (self.root / ".horsemen").mkdir()
        (self.root / ".horsemen/workspace.json").write_text('{"version":3}\n')
        (self.root / ".horsemen/rollup.md").write_text("# Workspace\n")
        for name in ("VISION.md", "ANATOMY.md", "BINARY.md"):
            self.record(name).write_bytes((child / ".horsemen" / name).read_bytes())
        (self.root / "AGENTS.md").write_text(
            "Owner notes\r\n<!-- horsemen:start -->\r\nRead .horsemen/rollup.md first.\r\n"
            "Update child records and refresh the roll-up.\r\n<!-- horsemen:end -->\r\nOther notes."
        )

    def test_master_has_shared_records_index_rollup_and_agent_instructions(self):
        self.make_workspace()
        self.check()
        for name in (".horsemen/workspace.json", ".horsemen/rollup.md", "AGENTS.md",
                     ".horsemen/VISION.md", ".horsemen/ANATOMY.md", ".horsemen/BINARY.md"):
            with self.subTest(name=name):
                path = self.root / name
                original = path.read_bytes()
                path.unlink()
                out = self.check(1)
                self.assertIn(name, out)
                self.assertNotIn("FEATURES.md", out)
                path.write_bytes(original)
        self.record("BINARY.md").write_text("# Binary\n")
        self.assertIn("## Assets", self.check(1))

    def test_master_rejects_missing_reversed_empty_or_duplicate_managed_blocks(self):
        self.make_workspace()
        start, end = "<!-- horsemen:start -->", "<!-- horsemen:end -->"
        read = "Read .horsemen/rollup.md first."
        block = f"{start}\n{read}\n{end}\n"
        for text in (read, f"{start}\n{read}", f"{end}\n{read}\n{start}",
                     f"{read}\n{start}\n{end}", block * 2):
            with self.subTest(text=text):
                path = self.root / "AGENTS.md"
                path.write_text(text)
                self.assertIn("AGENTS.md", self.check(1))
                self.assertEqual(path.read_text(), text)
