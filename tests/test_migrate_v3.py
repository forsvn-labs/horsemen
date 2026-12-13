import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from horsemen_core.migrate_v3 import migrate
from horsemen_core.records_v3 import check_product


V2 = {
    "VISION.md": "# Vision\r\n\r\nWe serve readers.  \r\n",
    "USAGE.md": """# Usage
Open [Progress](PROGRESS.md#shipping).
## Start
Sign in.
## Features
### Export
1. Click Export.
**Result:** A file downloads.
**Example:** ![File](docs/screenshots/export.webp)
**Tip:** Choose CSV.
**Limits:** None
### CLI
```sh
book print
```
[Demo](https://drive.google.com/file/d/ex123/view)
""",
    "PROGRESS.md": """# Progress

Next action: Test CSV
with a reader.

## Shipping
- Preview exports.
- Blocked: Need a reviewer.

## Next
- Ship search.

## Backlog
- [Improve titles](https://example.org/issues/6).

## Shipped
- 2024-03-02: Export is live. [Release](https://example.org/r1) · [Try it](USAGE.md#export)
- 2024-03-01: Fixed CI.
  [Build](https://example.org/build)
- 2024-03-02: CLI is live. [Release](https://example.org/r2) · [Try it](USAGE.md#cli)

Earlier work: [Changelog](CHANGELOG.md).
""",
    "ANATOMY.md": """# Anatomy
## Stack
Python 3
## Map
One script
## How it connects
Local files
## Run
Run the script.
## Sources
- [Canvas](https://doop.design/c/original) — use the team account.
- [Demo](https://drive.google.com/open?id=ex123)
- [Guide](https://example.org/help)
## Gotchas
Do not sync.
""",
    "DESIGN.md": """---
name: Shelf
description: Lists
colors:
  ink: "#113355"
typography: {}
rounded: {}
spacing: {}
---
# Design
## Overview
Lists first. [Taste](TASTE.md#preferences)
## Versions
[Art](https://doop.design/c/original)
[Frame](https://doop.design/c/original?frame=fr2)
""",
    "TASTE.md": "# Taste\n## Preferences\nUse ink because [contrast](https://example.org/review).\n",
    "README.md": "# Shelf\nRun `book`. [Export](USAGE.md#export)\n",
    "DECISIONS.md": "# Decisions\n- 2024-02-01 · Keep CSV · Why: portable · By: owner · Discussion: [Proof](https://example.org/1)\n",
    "CHANGELOG.md": "# Changelog\n## v1 — 2024-02-01\n[First book](https://example.org/r0)\n",
    "AGENTS.md": "Read `USAGE.md` and [Taste](TASTE.md). Look at [queue](PROGRESS.md#next).\n",
    ".horsemen/canvas/queue.canvas": '{"nodes":[{"type":"file","file":"USAGE.md","subpath":"#Export"}]}\n',
    "docs/screenshots/export.webp": "fixture",
}


class MigrationTests(unittest.TestCase):
    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True).strip()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        for name, content in V2.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content.encode())
        self.commit()
        now = patch.dict(os.environ, HORSEMEN_TODAY="2024-03-03")
        now.start()
        self.addCleanup(now.stop)

    def commit(self):
        self.git("add", "--update")
        self.git("add", "--", *[p.name for p in self.root.iterdir() if p.name != ".git"])
        self.git("-c", "user.name=Fixture", "-c", "user.email=test@example.org",
                 "-c", "commit.gpgsign=false", "commit", "-qm", "Fixture")

    def files(self):
        return {p.relative_to(self.root).as_posix(): p.read_bytes()
                for p in self.root.rglob("*") if ".git" not in p.parts and p.is_file()}

    def read(self, name):
        return (self.root / name).read_text()

    def test_preview_then_lossless_apply_and_noop(self):
        before = self.files()
        preview = migrate(self.root)
        self.assertFalse(preview["applied"])
        self.assertEqual(preview["source_commit"], self.git("rev-parse", "HEAD"))
        self.assertIn("FEATURES.md", preview["targets"])
        self.assertTrue(any("USAGE.md" in link for link in preview["rewrites"]))
        self.assertTrue(preview["gaps"])
        self.assertEqual(preview["findings"], [])
        self.assertEqual(self.files(), before)
        result = migrate(self.root, apply=True)
        self.assertTrue(result["applied"], result["findings"])
        self.assertEqual(result["targets"], preview["targets"])
        after = self.files()
        self.assertEqual(after["VISION.md"], before["VISION.md"])
        self.assertEqual(after["docs/screenshots/export.webp"], before["docs/screenshots/export.webp"])
        self.assertNotIn("USAGE.md", after)
        self.assertNotIn("TASTE.md", after)
        self.assertIn("```sh\nbook print\n```", self.read("FEATURES.md"))
        self.assertIn("![File](docs/screenshots/export.webp)", self.read("FEATURES.md"))
        self.assertIn("**Result:** Unknown", self.read("FEATURES.md"))
        self.assertIn("Run `book`. [Export](FEATURES.md#export)", self.read("README.md"))
        self.assertIn("First book", self.read("CHANGELOG.md"))
        self.assertIn("Keep CSV", self.read("DECISIONS.md"))
        self.assertIn("## 2024-02-01 — Keep CSV", self.read("DECISIONS.md"))
        self.assertIn("**Why:** portable", self.read("DECISIONS.md"))
        self.assertIn("`FEATURES.md`", self.read("AGENTS.md"))
        self.assertIn("(DESIGN.md#taste-and-rationale)", self.read("AGENTS.md"))
        self.assertEqual(json.loads(self.read(".horsemen/canvas/queue.canvas"))["nodes"][0]["file"], "FEATURES.md")
        self.assertIn('ink: "#113355"', self.read("DESIGN.md"))
        self.assertIn("## Taste and rationale", self.read("DESIGN.md"))
        self.assertIn("Use ink because [contrast](https://example.org/review)", self.read("DESIGN.md"))
        self.assertIn("[Guide](https://example.org/help)", self.read("ANATOMY.md"))
        diary = self.read("PROGRESS.md")
        self.assertEqual([s for s in diary.splitlines() if s.startswith("## ")],
                         ["## 2024-03-03", "## 2024-03-02", "## 2024-03-01"])
        for fragment in ("Test CSV\nwith a reader.", "Preview exports.", "Ship search.",
                         "**Blocked:** Need a reviewer.", "[Improve titles](https://example.org/issues/6)",
                         "Export is live.", "CLI is live.", "Fixed CI.", "Earlier work:",
                         "https://example.org/r1", "https://example.org/r2", "[Build](https://example.org/build)",
                         "[Try it](FEATURES.md#export)", "[Try it](FEATURES.md#cli)", "**Next:** Not recorded"):
            self.assertIn(fragment, diary)
        assets = self.read("BINARY.md")
        self.assertEqual(assets.count("### "), 3)
        self.assertEqual(assets.count("**Verified:** never"), 3)
        self.assertEqual(assets.count('"fileId":"ex123"'), 1)
        self.assertIn('"frameId":"fr2"', assets)
        for name in ("DESIGN.md", "ANATOMY.md", "FEATURES.md"):
            self.assertIn(name, assets)
            self.assertIn("BINARY.md#", self.read(name))
        self.assertFalse([f for f in check_product(self.root) if f["code"] in
                          ("LINK_BROKEN", "ANCHOR_MISSING", "LEGACY_RECORDS", "DIARY_PROOF")])
        self.assertEqual(self.git("diff", "--cached", "--name-only"), "")
        self.assertEqual(migrate(self.root, apply=True)["targets"], [])
        self.assertEqual(self.files(), after)
        self.commit()
        self.assertEqual(migrate(self.root, apply=True)["targets"], [])
        self.assertEqual(self.git("status", "--porcelain"), "")

    def test_merge_today_and_keep_undated_material(self):
        path = self.root / "PROGRESS.md"
        path.write_text(path.read_text().replace("2024-03-02", "2024-03-03") + "\n- Undated item.\n")
        self.commit()
        self.assertTrue(migrate(self.root, apply=True)["applied"])
        diary = self.read("PROGRESS.md")
        self.assertEqual(diary.count("## 2024-03-03"), 1)
        self.assertIn("Undated item.", diary)
        self.assertIn("Preview exports.", diary)

    def assert_blocked(self, code):
        before = self.files()
        result = migrate(self.root, apply=True)
        self.assertFalse(result["applied"])
        self.assertIn(code, [f["code"] for f in result["findings"]])
        self.assertEqual(self.files(), before)

    def test_dirty_record_skips_whole_product(self):
        (self.root / "PROGRESS.md").write_text("Edits\n")
        self.assert_blocked("MIGRATE_DIRTY")

    def test_dirty_instructions_also_block(self):
        (self.root / "AGENTS.md").write_text("Review USAGE.md\n")
        self.git("add", "AGENTS.md")
        self.assert_blocked("MIGRATE_DIRTY")

    def test_unrelated_changes_do_not_block(self):
        (self.root / "draft").write_text("Mine")
        self.assertTrue(migrate(self.root, apply=True)["applied"])
        self.assertEqual(self.read("draft"), "Mine")

    def test_existing_destination_conflict(self):
        (self.root / "FEATURES.md").write_text("Other instructions\n")
        self.commit()
        self.assert_blocked("MIGRATE_CONFLICT")

    def test_unresolved_rewritten_anchor_stays_in_preview(self):
        (self.root / "README.md").write_text("[Missing](USAGE.md#missing)")
        self.commit()
        self.assert_blocked("MIGRATE_LINK")

    def test_instruction_link_must_resolve(self):
        (self.root / "AGENTS.md").write_text("[Missing](./USAGE.md#missing)")
        self.commit()
        self.assert_blocked("MIGRATE_LINK")

    def test_legacy_day_links_and_asset_selectors(self):
        (self.root / "README.md").write_text("# Shelf\n[Latest](PROGRESS.md#shipped) [CLI](./USAGE.md#cli)")
        with (self.root / "ANATOMY.md").open("a") as out:
            out.write("\n## Sources\n[Sheet](https://docs.google.com/spreadsheets/d/sheet3/edit#gid=0)\n")
        self.commit()
        result = migrate(self.root, apply=True)
        self.assertTrue(result["applied"], result["findings"])
        self.assertIn("PROGRESS.md#2024-03-02", self.read("README.md"))
        self.assertIn("./FEATURES.md#cli", self.read("README.md"))
        self.assertIn('"sheetId":0', self.read("BINARY.md"))

    def test_conflicting_daily_progress_is_never_replaced(self):
        (self.root / "PROGRESS.md").write_text("# Progress\n## 2024-01-01\n**Shipped:** Existing v3.\n")
        self.commit()
        self.assert_blocked("MIGRATE_CONFLICT")

    def test_canvas_links_only_and_no_off_git_inventory_for_local_files(self):
        path = self.root / ".horsemen/canvas/queue.canvas"
        path.write_text('{"nodes":[{"type":"file","file":"PROGRESS.md","subpath":"#Shipped"}]}')
        self.commit()
        result = migrate(self.root, apply=True)
        self.assertTrue(result["applied"], result["findings"])
        self.assertEqual(json.loads(path.read_text())["nodes"][0]["subpath"], "#2024-03-02")
        self.assertNotIn(".canvas", self.read("BINARY.md"))

    def test_retain_unmodified_code_samples_and_dedup_page_targets(self):
        with (self.root / "TASTE.md").open("a") as out:
            out.write("\n```md\n## Example\n```\n[Page](https://doop.design/c/original?page=design)\n")
        self.commit()
        self.assertTrue(migrate(self.root, apply=True)["applied"])
        self.assertIn("```md\n## Example\n```", self.read("DESIGN.md"))
        self.assertIn("https://doop.design/c/original?page=design", self.read("BINARY.md"))

    def test_immutable_vision_keeps_compatibility_pointer(self):
        vision = b"We serve [readers](USAGE.md#export).\r\n"
        (self.root / "VISION.md").write_bytes(vision)
        self.commit()
        self.assertTrue(migrate(self.root, apply=True)["applied"])
        self.assertEqual((self.root / "VISION.md").read_bytes(), vision)
        self.assertIn("FEATURES.md#export", self.read("USAGE.md"))
        self.assertEqual(migrate(self.root, apply=True)["targets"], [])

    def test_unmodified_guide_keeps_a_working_pointer(self):
        guide = self.root / "docs/guide.md"
        guide.write_text("[CLI](../USAGE.md#cli)\n")
        self.commit()
        self.assertTrue(migrate(self.root, apply=True)["applied"])
        self.assertIn("FEATURES.md#cli", self.read("USAGE.md"))
        self.assertEqual(guide.read_text(), "[CLI](../USAGE.md#cli)\n")

    def test_incomplete_v2_cannot_eat_a_dirty_deletion(self):
        (self.root / "TASTE.md").unlink()
        self.assert_blocked("MIGRATE_DIRTY")

    def test_symlink_source_is_untouched(self):
        path = self.root / "USAGE.md"
        path.unlink()
        path.symlink_to("README.md")
        self.commit()
        self.assert_blocked("MIGRATE_CONFLICT")
        self.assertTrue(path.is_symlink())

    def test_replace_failure_rolls_back_every_file(self):
        original = os.replace
        before = self.files()
        failed = False

        def interrupted(src, dest):
            nonlocal failed
            if Path(dest).name == "PROGRESS.md" and not failed:
                failed = True
                raise OSError("simulated disk failure")
            return original(src, dest)

        with patch("os.replace", interrupted), self.assertRaisesRegex(OSError, "disk failure"):
            migrate(self.root, apply=True)
        self.assertTrue(failed)
        self.assertEqual(self.files(), before)
        self.assertEqual(self.git("status", "--porcelain"), "")
