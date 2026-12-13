import os
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from horsemen_core import v3util
from horsemen_core.records_v3 import check_product, init_product


PRODUCT = {
    "VISION.md": """# Vision
## Who we serve
We serve readers.
## The future we want
Everyone finds a book.
## Our mission
We help readers share lists.
## What we choose
We choose privacy over reach.
""",
    "ANATOMY.md": "# Anatomy\n## Stack\n## Map\n## How it connects\n## Run\n## Accounts\n## Sources\n",
    "BINARY.md": "# Binary\n## Assets\nNone\n",
    "README.md": """# Shelf
Share your reading list.
## Quick start
Open [Export](FEATURES.md#export-a-list).
## Explore
[Today](PROGRESS.md) · [Install](#quick-start)
## Contributing
Send a patch.
## License
MIT
""",
    "CHANGELOG.md": "# Changelog\n## Unreleased\nNone\n",
    "FEATURES.md": """# Shelf playbook
## Start
Sign in.
## Features
### Export a list
1. Select Export.
**Result:** A CSV downloads.
**Example:** ![Download link](docs/screenshots/export-a-list.webp)
**Tip:** Select a short list first.
**Limits:** None
### Print
1. Open a terminal.
**Example:**
```sh
shelf print
```
**Result:** The list appears in the terminal.
**Tip:** Pipe through less.
**Limits:** Text only.
""",
    "PROGRESS.md": """# Progress
## 2024-03-02
**Shipped:** Readers can export a list.
**For people:** They can share a CSV.
**Next:** Test with more readers.
**Blocked:** Waiting for paper.
**Proof:** [Release](https://example.org/v1) · [Try it](FEATURES.md#export-a-list)
## 2024-02-29
**Shipped:** Nothing shipped today.
**For people:** No change.
**Next:** Ship export.
**Blocked:** Waiting for paper.
**Proof:** None
""",
    "DESIGN.md": """---
name: Shelf
description: Manage lists
colors: {}
typography: {}
rounded: {}
spacing: {}
---
# Shelf design
## Overview
Text only.
## Colors
Follow terminal.
## Typography
Follow terminal.
## Layout
One book per line.
## Components
Book title.
## Do's and Don'ts
Do show author names.
## Versions
| Version | Surface | Status | Frames | Notes |
| --- | --- | --- | --- | --- |
| 1 | CLI | production | None | Initial |
## Surface map
| Surface | Where in code | Canvas page |
| --- | --- | --- |
| CLI | [Script](run.py) | None |
""",
    "DECISIONS.md": """# Decisions
## 2024-01-01 — Offer CSV
- **Status:** decided
- **By:** Owner
- **Why:** Portable
- **Discussion:** [Thread](https://example.org/thread)
- **Affects:** [Export](FEATURES.md#export-a-list)
""",
}


class ProductTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def populate(self):
        for name, text in PRODUCT.items():
            (self.root / name).write_text(text)
        (self.root / "run.py").touch()
        self.image = self.root / "docs/screenshots/export-a-list.webp"
        self.image.parent.mkdir(parents=True)
        self.image.write_bytes(b"x" * (250 * 1024))

    def test_shared_clock_and_git_boundaries(self):
        self.assertIsNone(v3util.git_top(self.root))
        self.assertIsNone(v3util.git(self.root, "rev-parse", "HEAD"))
        self.assertIsNotNone(v3util.git(self.root, "init", "-q"))
        child = self.root / "nested"
        child.mkdir()
        self.assertEqual(v3util.git_top(child), self.root.resolve())
        with patch.dict(os.environ, HORSEMEN_TODAY="2024-02-29"):
            self.assertEqual(v3util.today(), "2024-02-29")
            self.assertEqual(v3util.latest_date(), "2024-02-29")
        self.assertLessEqual(date.fromisoformat(v3util.today()), date.fromisoformat(v3util.latest_date()))

    def test_init_is_additive_and_optional_decisions_stay_optional(self):
        docs = Path(__file__).resolve().parents[1] / "docs/v3/templates"
        packaged = docs.parents[2] / "horsemen_core/templates_v3"
        for name in PRODUCT:
            self.assertEqual((docs / name).read_bytes(), (packaged / name).read_bytes())
        (self.root / "VISION.md").write_bytes(b"Owner\r\n")
        expected = sorted(set(PRODUCT) - {"VISION.md", "DECISIONS.md"})
        self.assertEqual(init_product(self.root, dry_run=True), expected)
        self.assertEqual(len(list(self.root.iterdir())), 1)
        self.assertEqual(init_product(self.root), expected)
        self.assertEqual((self.root / "VISION.md").read_bytes(), b"Owner\r\n")
        self.assertFalse((self.root / "DECISIONS.md").exists())
        self.assertEqual(init_product(self.root), [])
        self.assertIn("PLACEHOLDER", {f["code"] for f in check_product(self.root)})

    def test_complete_product_and_code_examples(self):
        self.populate()
        with (self.root / "README.md").open("a") as out:
            out.write("`[demo](missing.md)`\n```md\n[link](#missing)\n```\n")
        self.assertEqual(check_product(self.root), [])

    def test_missing_and_legacy_records(self):
        findings = check_product(self.root)
        self.assertEqual([f["path"] for f in findings if f["code"] == "RECORD_MISSING"],
                         sorted(set(PRODUCT) - {"DECISIONS.md"}))
        for name in ("USAGE.md", "TASTE.md", "VISION.md", "PROGRESS.md", "ANATOMY.md"):
            (self.root / name).touch()
        findings = check_product(self.root)
        self.assertEqual([f["code"] for f in findings], ["LEGACY_RECORDS"])
        self.assertIn("horsemen migrate", findings[0]["fix"])

    def test_taste_must_be_folded_into_design(self):
        self.populate()
        (self.root / "TASTE.md").write_text("# Taste\n")
        self.assertEqual([f["code"] for f in check_product(self.root)], ["LEGACY_RECORDS"])

    def test_findings(self):
        self.populate()
        cases = [
            ("ANATOMY", "## Accounts", "## People", "HEADING_MISSING"),
            ("BINARY", "## Assets", "## Files", "HEADING_MISSING"),
            ("VISION", "We serve readers.", "Unknown", "PLACEHOLDER"),
            ("VISION", "We serve readers.", "None", "PLACEHOLDER"),
            ("VISION", "We serve readers.", "", "PLACEHOLDER"),
            ("README", "#quick-start", "#absent", "ANCHOR_MISSING"),
            ("README", "#export-a-list", "#missing", "ANCHOR_MISSING"),
            ("README", "PROGRESS.md", "absent.md", "LINK_BROKEN"),
            ("README", "PROGRESS.md", "../", "LINK_BROKEN"),
            ("PROGRESS", "2024-03-02", "2024-02-30", "DIARY_DATE"),
            ("PROGRESS", "2024-03-02", "2024-02-29", "DIARY_DUPLICATE"),
            ("PROGRESS", "2024-03-02", "2024-02-28", "DIARY_ORDER"),
            ("PROGRESS", "**Next:**", "Later", "DIARY_FIELD"),
            ("PROGRESS", "[Release](https://example.org/v1)", "", "DIARY_PROOF"),
            ("PROGRESS", "[Try it](FEATURES.md#export-a-list)", "", "DIARY_TRY_IT"),
            ("PROGRESS", "Waiting for paper.", "None", "DIARY_BLOCKER"),
            ("FEATURES", "### Print", "### Export a list!", "FEATURE_DUPLICATE"),
            ("FEATURES", "1. Select Export.", "Select Export.", "FEATURE_STEPS"),
            ("FEATURES", "1. Select Export.", "1. Unknown", "FEATURE_STEPS"),
            ("FEATURES", "**Result:** A CSV downloads.", "", "FEATURE_RESULT"),
            ("FEATURES", "**Tip:**", "Note:", "FEATURE_FIELD"),
            ("FEATURES", "**Example:**\n```sh\nshelf print\n```", "", "FEATURE_EXAMPLE"),
            ("FEATURES", "docs/screenshots", "images", "SCREENSHOT_PATH"),
            ("FEATURES", "Download link", "", "SCREENSHOT_ALT"),
            ("DESIGN", "spacing: {}", "spacing: [", "DESIGN_TOKENS"),
            ("DESIGN", "colors: {}", "colors: []", "DESIGN_TOKENS"),
            ("DESIGN", "name: Shelf", 'name: "Unknown"', "DESIGN_TOKENS"),
            ("DESIGN", "production", "retired", "DESIGN_SURFACE"),
            ("DECISIONS", "decided", "maybe", "DECISION_INVALID"),
            ("CHANGELOG", "None", "None\n## v1 — 2024-02-30", "RELEASE_INVALID"),
        ]
        for stem, old, new, code in cases:
            with self.subTest(code=code, old=old):
                path = self.root / (stem + ".md")
                text = PRODUCT[path.name]
                path.write_text(text.replace(old, new, 1))
                findings = check_product(self.root)
                self.assertIn(code, [f["code"] for f in findings if f["path"] == path.name])
                path.write_text(text)

    def test_size_and_sorted_diagnostics(self):
        self.populate()
        with self.image.open("ab") as image:
            image.write(b"x")
        (self.root / "VISION.md").unlink()
        findings = check_product(self.root)
        self.assertEqual([(f["path"], f["line"], f["code"]) for f in findings],
                         [("FEATURES.md", 8, "SCREENSHOT_SIZE"), ("VISION.md", 1, "RECORD_MISSING")])
        for f in findings:
            self.assertEqual(f["repo"], self.root.name)
            self.assertEqual(f["severity"], "error")
            self.assertTrue(f["message"] and f["fix"])

    def test_resolved_blocker_and_internal_shipment(self):
        self.populate()
        progress = PRODUCT["PROGRESS.md"].replace("Waiting for paper.", "None", 1)
        progress = progress.replace("Readers can export a list.", "Internal: resolved the paper delay.")
        (self.root / "PROGRESS.md").write_text(progress.replace("[Try it](FEATURES.md#export-a-list)", ""))
        self.assertEqual(check_product(self.root), [])

    def test_multiple_outcomes_need_matching_proofs_and_actions(self):
        self.populate()
        progress = PRODUCT["PROGRESS.md"].replace("Readers can export a list.",
                                                  "\n- Export a list.\n- Import a list.")
        (self.root / "PROGRESS.md").write_text(progress)
        self.assertEqual({f["code"] for f in check_product(self.root)}, {"DIARY_PROOF", "DIARY_TRY_IT"})

    def test_unrelated_blocker_does_not_resolve_the_old_one(self):
        self.populate()
        progress = PRODUCT["PROGRESS.md"].replace("Waiting for paper.", "Need approval.", 1)
        (self.root / "PROGRESS.md").write_text(progress)
        self.assertIn("DIARY_BLOCKER", {f["code"] for f in check_product(self.root)})

    def test_do_not_count_examples_as_required_fields_or_proof(self):
        self.populate()
        (self.root / "FEATURES.md").write_text(PRODUCT["FEATURES.md"].replace(
            "shelf print\n```\n**Result:** The list appears in the terminal.",
            "shelf print\n**Result:** Sample output\n```"))
        (self.root / "PROGRESS.md").write_text(PRODUCT["PROGRESS.md"].replace(
            "[Release](https://example.org/v1)", "`[proof](release)`"))
        self.assertEqual({f["code"] for f in check_product(self.root)}, {"FEATURE_RESULT", "DIARY_PROOF"})
