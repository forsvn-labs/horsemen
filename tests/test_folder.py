"""Records in `.horsemen/`: where they are found, how they move there, and what must never break.

Failure modes covered here:
- a link that pointed at a moved record, or out of one, resolves somewhere else after the move
- a move that half-finishes, overwrites a newer copy, or takes uncommitted work with it
- an ignored `.horsemen/` that would silently drop the records from Git
- two copies of one record that disagree
- code samples, external URLs and unrelated files that share a record's name get rewritten
"""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from horsemen_core import binary, cli, folder, layout
from horsemen_core.records_v3 import check_product, init_product
from support import PRODUCT, git, seed


class Place(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()

    def test_new_projects_use_the_folder_and_old_ones_stay_until_moved(self):
        self.assertEqual(layout.place(self.root, "VISION.md"), ".horsemen/VISION.md")
        self.assertEqual(layout.place(self.root, "README.md"), "README.md")
        (self.root / "PROGRESS.md").write_text("# Progress\n")
        self.assertEqual(layout.place(self.root, "VISION.md"), "VISION.md")
        (self.root / ".horsemen").mkdir()
        (self.root / ".horsemen/VISION.md").write_text("# Vision\n")
        self.assertEqual(layout.place(self.root, "PROGRESS.md"), ".horsemen/PROGRESS.md")

    def test_a_linked_folder_is_never_a_record_home(self):
        outside = self.root / "outside"
        outside.mkdir()
        (outside / "VISION.md").write_text("# Secret\n")
        project = self.root / "project"
        project.mkdir()
        (project / ".horsemen").symlink_to(outside)
        self.assertFalse(layout.in_folder(project))

    def test_init_creates_the_folder_and_keeps_public_files_in_the_root(self):
        created = init_product(self.root)
        self.assertIn(".horsemen/VISION.md", created)
        self.assertIn("README.md", created)
        self.assertFalse((self.root / "VISION.md").exists())
        self.assertTrue(layout.linked(self.root, "DESIGN.md"))
        self.assertIn(".horsemen/", (self.root / "AGENTS.md").read_text())
        self.assertEqual(init_product(self.root), [])

    def test_init_asks_for_the_move_first(self):
        (self.root / "PROGRESS.md").write_text("# Progress\n")
        with self.assertRaisesRegex(ValueError, "migrate"):
            init_product(self.root)

    def test_init_repairs_the_design_link_and_points_the_example_at_real_files(self):
        (self.root / ".horsemen").mkdir()
        (self.root / ".horsemen/DESIGN.md").write_text(PRODUCT["DESIGN.md"])
        self.assertIn("DESIGN.md", init_product(self.root))
        self.assertTrue(layout.linked(self.root, "DESIGN.md"))
        self.assertIn("](../docs/screenshots/", (self.root / ".horsemen/FEATURES.md").read_text())

    def test_an_optional_record_that_is_not_a_file_is_reported(self):
        seed(self.root, PRODUCT, folder=True)
        (self.root / ".horsemen/DECISIONS.md").unlink()
        self.assertEqual(check_product(self.root), [])
        (self.root / ".horsemen/DECISIONS.md").mkdir()
        self.assertEqual([f["code"] for f in check_product(self.root)], ["RECORD_MISSING"])

    def test_check_reads_the_folder_and_reports_a_second_copy(self):
        seed(self.root, PRODUCT, folder=True)
        self.assertEqual(check_product(self.root), [])
        (self.root / "PROGRESS.md").write_text(PRODUCT["PROGRESS.md"])
        found = [(f["path"], f["code"]) for f in check_product(self.root)]
        self.assertEqual(found, [("PROGRESS.md", "RECORD_DUPLICATE")])


class Move(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "shelf"
        self.root.mkdir()
        git(self.root, "init", "-q", "-b", "main")
        git(self.root, "remote", "add", "origin", "https://github.com/example/shelf.git")
        seed(self.root, PRODUCT)

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def read(self, name):
        return (self.root / name).read_text()

    def commit(self):
        git(self.root, "add", "-A")
        git(self.root, "commit", "-qm", "Seed")

    def move(self, **options):
        return folder.move(self.root, **options)

    def test_preview_writes_nothing_then_apply_keeps_every_check_clean(self):
        self.commit()
        report = self.move()
        self.assertEqual(report["findings"], [])
        self.assertFalse(report["applied"])
        self.assertEqual(git(self.root, "status", "--porcelain"), "")
        report = self.move(apply=True)
        self.assertTrue(report["applied"])
        self.assertEqual(sorted(p.name for p in (self.root / ".horsemen").glob("*.md")),
                         ["ANATOMY.md", "BINARY.md", "DECISIONS.md", "DESIGN.md", "FEATURES.md", "PROGRESS.md", "VISION.md"])
        self.assertEqual(sorted(p.name for p in self.root.glob("*.md")), ["AGENTS.md", "CHANGELOG.md", "DESIGN.md", "README.md"])
        self.assertEqual(check_product(self.root), [])
        self.commit()
        again = self.move(apply=True)
        self.assertEqual((again["targets"], again["applied"]), ([], False))

    def test_links_follow_in_both_directions(self):
        self.write("docs/guide.md", "[Plan](../PROGRESS.md#2024-03-02) [Local](notes.md)\n\n[task]: ../FEATURES.md#print\n")
        self.write("docs/notes.md", '<a href="/VISION.md">Why</a> <img src="../docs/shot.png">\n')
        self.write("ANATOMY.md", PRODUCT["ANATOMY.md"].replace(
            "## Map\n", "## Map\n- [`src/`](src/) [Run](./run.py) [Readme](README.md#quick-start) [Vision](VISION.md)\n"
                        "- [Guide](docs/guide.md?plain=1) ![Shot](docs/a%20b.png) [Web](https://example.org/VISION.md)\n"))
        self.commit()
        self.move(apply=True)
        self.assertEqual(self.read("docs/guide.md"),
                         "[Plan](../.horsemen/PROGRESS.md#2024-03-02) [Local](notes.md)\n\n[task]: ../.horsemen/FEATURES.md#print\n")
        self.assertIn('href="../.horsemen/VISION.md"', self.read("docs/notes.md"))
        anatomy = self.read(".horsemen/ANATOMY.md")
        for link in ("(../src/)", "(../run.py)", "(../README.md#quick-start)", "[Vision](VISION.md)",
                     "(../docs/guide.md?plain=1)", "(../docs/a%20b.png)", "(https://example.org/VISION.md)"):
            self.assertIn(link, anatomy)
        self.assertIn("(.horsemen/FEATURES.md#export-a-list)", self.read("README.md"))

    def test_samples_and_other_files_with_the_same_name_stay(self):
        text = ("Run `cat PROGRESS.md`.\n\n```md\n[Plan](PROGRESS.md)\n```\n\n"
                "<!-- [Plan](PROGRESS.md) -->\n[Theirs](brand/DESIGN.md) [Ours](DESIGN.md)\n")
        self.write("CONTRIBUTING.md", text)
        self.write("brand/DESIGN.md", "[Up](../DESIGN.md) [Here](DESIGN.md)\n")
        self.commit()
        self.move(apply=True)
        self.assertEqual(self.read("CONTRIBUTING.md"), text.replace("[Ours](DESIGN.md)", "[Ours](.horsemen/DESIGN.md)"))
        self.assertEqual(self.read("brand/DESIGN.md"), "[Up](../.horsemen/DESIGN.md) [Here](DESIGN.md)\n")

    def test_agent_instructions_name_the_new_place(self):
        self.write("AGENTS.md", "Read `PROGRESS.md`, VISION.md and [the map](ANATOMY.md). Imports: @FEATURES.md\nKeep brand/DESIGN.md.\n")
        (self.root / "CLAUDE.md").symlink_to("AGENTS.md")
        self.commit()
        self.move(apply=True)
        self.assertEqual(self.read("AGENTS.md"),
                         "Read `.horsemen/PROGRESS.md`, .horsemen/VISION.md and [the map](.horsemen/ANATOMY.md). "
                         "Imports: @.horsemen/FEATURES.md\nKeep brand/DESIGN.md.\n")
        self.assertTrue((self.root / "CLAUDE.md").is_symlink())

    def test_own_branch_urls_follow_but_pinned_and_foreign_urls_stay(self):
        keep = ("https://github.com/example/shelf/blob/0123456789012345678901234567890123456789/PROGRESS.md "
                "https://github.com/other/shelf/blob/main/PROGRESS.md")
        self.write("docs/site.mdx", f"[Now](https://github.com/example/shelf/blob/main/PROGRESS.md#today) {keep}\n")
        self.write("src/link.ts", 'export const url = "https://github.com/example/shelf/blob/main/PROGRESS.md";\n')
        self.commit()
        report = self.move(apply=True)
        self.assertEqual(self.read("docs/site.mdx"),
                         f"[Now](https://github.com/example/shelf/blob/main/.horsemen/PROGRESS.md#today) {keep}\n")
        self.assertTrue(any("src/link.ts:1" in gap for gap in report["gaps"]))

    def test_old_pointers_go_and_their_readers_reach_the_record(self):
        self.write("TASTE.md", "<!-- horsemen: compatibility pointer -->\n\n# Moved to [DESIGN.md](DESIGN.md)\n")
        self.write("docs/a.md", "[Taste](../TASTE.md)\n")
        self.commit()
        self.move(apply=True)
        self.assertFalse((self.root / "TASTE.md").exists())
        self.assertEqual(self.read("docs/a.md"), "[Taste](../.horsemen/DESIGN.md)\n")

    def test_code_that_opens_a_moved_record_is_listed_once_per_file(self):
        self.write("app/load.ts", 'const a = read("VISION.md");\nconst b = read(`${root}/PROGRESS.md#today`);\n')
        self.write("ops/product.json", '{"brand": "../DESIGN.md", "note": "Rules: DESIGN.md Typography says so"}\n')
        self.write("ci.yml", "paths:\n  - FEATURES.md\n")
        self.write("proto.html", "<p>ANATOMY.md and VISION.md</p>\n")
        self.write("other.py", 'open("docs/VISION.md"); open("REVISION.md")\n')
        self.commit()
        gaps = [gap for gap in self.move()["gaps"] if "may open a moved record" in gap]
        self.assertEqual(gaps, ["app/load.ts:1,2: may open a moved record. Check the path.",
                                "ci.yml:2: may open a moved record. Check the path.",
                                "ops/product.json:1: may open a moved record. Check the path."])

    def test_raw_urls_and_another_default_branch_follow(self):
        raw = "https://raw.githubusercontent.com/example/shelf/{}/VISION.md"
        git(self.root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk")
        self.write("docs/a.md", f"[a]({raw.format('main')}) [b](https://github.com/example/shelf/blob/trunk/VISION.md) "
                                f"[c]({raw.format('0123456')}) [d]({raw.format('refs/heads/main')})\n")
        self.commit()
        self.move(apply=True)
        moved = raw.replace("VISION", ".horsemen/VISION")
        self.assertEqual(self.read("docs/a.md"),
                         f"[a]({moved.format('main')}) [b](https://github.com/example/shelf/blob/trunk/.horsemen/VISION.md) "
                         f"[c]({raw.format('0123456')}) [d]({moved.format('refs/heads/main')})\n")

    def test_a_canvas_of_a_nested_project_keeps_its_own_paths(self):
        node = '{"nodes":[{"type":"file","file":"PROGRESS.md"}]}'
        self.write(".horsemen/canvas/plan.canvas", node)
        self.write("docs/fixture/.horsemen/canvas/plan.canvas", node)
        self.commit()
        self.move(apply=True)
        self.assertIn('".horsemen/PROGRESS.md"', self.read(".horsemen/canvas/plan.canvas"))
        self.assertEqual(self.read("docs/fixture/.horsemen/canvas/plan.canvas"), node)

    def test_a_page_too_large_to_rewrite_is_named(self):
        self.write("docs/history.md", "[Vision](../VISION.md)\n" + "x" * folder.MAX_FILE)
        self.commit()
        self.assertIn("docs/history.md: too large to read. Check its links to moved records.", self.move()["gaps"])

    def test_an_ignored_record_is_not_in_git_so_it_blocks_the_move(self):
        self.write(".gitignore", "/VISION.md\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-qm", "Seed")
        self.assertEqual([(f["path"], f["code"]) for f in self.move(apply=True)["findings"]], [("VISION.md", "MIGRATE_DIRTY")])
        self.assertTrue((self.root / "VISION.md").exists())

    def older(self):
        """A project with the records of version 2."""
        for name in ("FEATURES.md", "DESIGN.md", "DECISIONS.md", "CHANGELOG.md", "README.md", "BINARY.md"):
            (self.root / name).unlink()
        self.write("USAGE.md", "# Usage\n## Start\nSign in.\n## Features\n### Print\n1. Open it.\n")
        self.write("PROGRESS.md", "# Progress\n\nNext action: Test.\n\n## Shipped\n- 2024-03-02: Print is live.\n")
        self.write("ANATOMY.md", "# Anatomy\n## Stack\nPython\n## Map\nOne\n## How it connects\nOne\n## Run\nrun\n")
        self.write("docs/guide.md", "Read the [vision](../VISION.md) and the [tasks](../USAGE.md#print).\n")

    def refuse(self, *codes):
        before = git(self.root, "status", "--porcelain")
        for apply in (False, True):  # The preview already says what stops the change.
            report = cli._convert(self.root, apply)
            self.assertEqual({f["code"] for f in report["findings"]}, set(codes))
            self.assertFalse(report["applied"])
        self.assertEqual(git(self.root, "status", "--porcelain"), before)
        return [f["path"] for f in report["findings"]]

    def test_an_older_project_changes_completely_or_not_at_all(self):
        self.older()
        self.write(".gitignore", ".horsemen/\n")
        self.commit()
        self.refuse("MIGRATE_IGNORED")
        (self.root / ".gitignore").unlink()
        self.commit()
        self.write("VISION.md", PRODUCT["VISION.md"] + "Unsaved.\n")
        self.assertEqual(self.refuse("MIGRATE_DIRTY"), ["VISION.md"])
        git(self.root, "checkout", "-q", "VISION.md")
        # The first half does not touch this page. The second half does.
        self.write("docs/guide.md", self.read("docs/guide.md") + "Unsaved.\n")
        self.assertEqual(self.refuse("MIGRATE_DIRTY"), ["docs/guide.md"])
        git(self.root, "checkout", "-q", "docs/guide.md")
        preview = cli._convert(self.root, False)
        report = cli._convert(self.root, True)
        self.assertTrue(report["applied"])
        self.assertEqual(preview["targets"], report["targets"])
        self.assertTrue((self.root / ".horsemen/FEATURES.md").exists())
        self.assertFalse((self.root / "USAGE.md").exists())
        self.assertIn("](../.horsemen/VISION.md)", self.read("docs/guide.md"))
        self.assertIn("](../.horsemen/FEATURES.md#print)", self.read("docs/guide.md"))
        self.assertEqual(cli._convert(self.root, False)["targets"], [])

    def test_a_folder_copy_of_a_record_that_the_change_creates_blocks_it(self):
        self.older()
        self.write(".horsemen/FEATURES.md", "# Newer\n")
        self.commit()
        self.assertEqual(self.refuse("MIGRATE_CONFLICT"), ["FEATURES.md"])

    def test_a_failed_write_restores_an_older_project(self):
        self.older()
        self.commit()
        real, calls = os.replace, []

        def fail(source, target):
            calls.append(target)
            if len(calls) == 6:
                raise OSError("disk full")
            return real(source, target)

        os.replace = fail
        try:
            with self.assertRaises(OSError):
                cli._convert(self.root, True)
        finally:
            os.replace = real
        self.assertEqual(git(self.root, "status", "--porcelain"), "")

    def test_a_deleted_folder_record_blocks_the_move(self):
        self.write(".horsemen/VISION.md", "# Newer\n")
        self.commit()
        for step in ("unstaged", "staged"):
            if step == "staged":
                git(self.root, "rm", "-q", "--cached", ".horsemen/VISION.md")
            else:
                (self.root / ".horsemen/VISION.md").unlink()
            report = self.move(apply=True)
            self.assertEqual([(f["path"], f["code"]) for f in report["findings"]], [(".horsemen/VISION.md", "MIGRATE_DIRTY")], step)
            self.assertFalse(report["applied"])

    def test_only_the_exact_file_name_follows_a_record(self):
        web, raw = "https://github.com/example/shelf/blob/main/", "https://raw.githubusercontent.com/example/shelf/main/"
        self.write("docs/links.md", "\n".join([f"{raw}VISION.md.bak", f"{web}VISION.md-old", f"{web}VISION.md/x",
                                              f"See {web}VISION.md.", f"<{raw}VISION.md>", f"[x]({web}VISION.md#why)", f"{raw}VISION.md?raw=1"]) + "\n")
        self.write("AGENTS.md", "Read VISION.md. Ignore VISION.md.bak.\n")
        self.commit()
        self.move(apply=True)
        f = ".horsemen/VISION.md"
        self.assertEqual(self.read("docs/links.md").splitlines(), [
            f"{raw}VISION.md.bak", f"{web}VISION.md-old", f"{web}VISION.md/x",
            f"See {web}{f}.", f"<{raw}{f}>", f"[x]({web}{f}#why)", f"{raw}{f}?raw=1"])
        self.assertTrue(self.read("AGENTS.md").startswith(f"Read {f}. Ignore VISION.md.bak."))

    def test_a_vault_entry_can_link_through_the_design_link(self):
        entry = """# Binary
## Assets
### stall-photo
- **Title:** Stall photo
- **Kind:** image
- **Store:** drive
- **Locator:** `{"fileId":"abc123"}`
- **Open:** https://drive.google.com/file/d/abc123/view
- **Account:** archive
- **Purpose:** Print the poster.
- **Verified:** 2024-03-01
- **Used by:** [Design](%s#overview)
"""
        self.commit()
        self.move(apply=True)
        for link in ("DESIGN.md", "../DESIGN.md"):
            self.write(".horsemen/BINARY.md", entry % link)
            self.assertNotIn("ASSET_USED_BY", [f["code"] for f in binary.check_binary(self.root)], link)

    def test_uncommitted_work_blocks_the_move(self):
        self.commit()
        self.write("PROGRESS.md", PRODUCT["PROGRESS.md"] + "\nUnsaved.\n")
        report = self.move(apply=True)
        self.assertEqual({f["code"] for f in report["findings"]}, {"MIGRATE_DIRTY"})
        self.assertTrue((self.root / "PROGRESS.md").exists())
        self.assertFalse(report["applied"])

    def test_an_existing_folder_copy_blocks_the_move(self):
        self.write(".horsemen/VISION.md", "# Newer\n")
        self.commit()
        report = self.move(apply=True)
        self.assertEqual({f["code"] for f in report["findings"]}, {"MIGRATE_CONFLICT"})
        self.assertEqual(self.read(".horsemen/VISION.md"), "# Newer\n")
        self.assertTrue((self.root / "PROGRESS.md").exists())

    def test_an_ignored_folder_blocks_the_move(self):
        self.write(".gitignore", ".horsemen/\n")
        self.commit()
        report = self.move(apply=True)
        self.assertEqual({f["code"] for f in report["findings"]}, {"MIGRATE_IGNORED"})
        self.assertTrue((self.root / "VISION.md").exists())

    def test_a_failed_write_restores_every_file(self):
        self.commit()
        real, calls = os.replace, []

        def fail(source, target):
            calls.append(target)
            if len(calls) == 4:
                raise OSError("disk full")
            return real(source, target)

        os.replace = fail
        try:
            with self.assertRaises(OSError):
                self.move(apply=True)
        finally:
            os.replace = real
        self.assertEqual(git(self.root, "status", "--porcelain"), "")

    def test_design_tools_still_find_design_in_the_root(self):
        self.commit()
        report = self.move(apply=True)
        link = self.root / "DESIGN.md"
        self.assertTrue(link.is_symlink())
        self.assertEqual(os.readlink(link), ".horsemen/DESIGN.md")
        self.assertEqual(link.read_text(), self.read(".horsemen/DESIGN.md"))
        self.assertTrue(any("DESIGN.md: a link" in line for line in report["rewrites"]))
        self.assertNotIn("RECORD_DUPLICATE", {f["code"] for f in check_product(self.root)})
        self.assertEqual(self.move(apply=True)["targets"], [])  # The link is not a record to move again.
        self.assertTrue(link.is_symlink())

    def test_linked_records_are_refused(self):
        (self.root / "VISION.md").rename(self.root / "why.md")
        (self.root / "VISION.md").symlink_to("why.md")
        self.commit()
        report = self.move(apply=True)
        self.assertEqual({f["code"] for f in report["findings"]}, {"MIGRATE_CONFLICT"})


if __name__ == "__main__":
    unittest.main()
