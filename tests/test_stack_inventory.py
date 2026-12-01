import json
import sys
import subprocess
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "horsemen" / "scripts"))
from horsemen_core import legacy


class StackInventoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.put("package.json", json.dumps({"dependencies": {"@example/ui": "^1.0.0"},
                                            "devDependencies": {"test-runner": "2.2.1"}}))
        self.put("bun.lock", '''{
            "workspaces": {"": {"dependencies": {"@example/ui": "^1.0.0"},},},
            "packages": {"@example/ui": ["@example/ui@1.5.0", "", {}, "hash"],},
        }''')

    def put(self, path, content):
        p = self.root / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content)

    def check(self, inventory, **kwargs):
        self.put("ANATOMY.md", "# Anatomy\n\n## Tech stack\n\n" + inventory + "\n")
        return [w["code"] for w in legacy.check(self.root, **kwargs)["warnings"]
                if w["code"].startswith("stack-inventory")]

    def test_nonempty_summary_still_reports_missing_inventory(self):
        self.assertIn("stack-inventory-missing", self.check("JavaScript and tools."))

    def test_coverage_must_include_evidence_and_correct_declared_and_locked_versions(self):
        self.assertIn("stack-inventory-incomplete", self.check(
            "### Direct dependencies\n| `@example/ui` | `^1.0.0` | `1.2.0` | UI | `package.json` |"
            "\n| `test-runner` | `2.2.1` | unverified | Tests | `package.json` |"))
        self.assertEqual([], self.check(
            "### Direct dependencies\n| `@example/ui` | `^1.0.0` | `1.5.0` | UI | `package.json` |"
            "\n| `test-runner` | `2.2.1` | unverified | Tests | `package.json` |"))

    def test_dependency_mentioned_outside_inventory_is_not_coverage(self):
        self.assertIn("stack-inventory-incomplete", self.check(
            "### Direct dependencies\nNo verified rows yet.\n"
            "### Other tools\n| `@example/ui` | `^1.0.0` | `1.5.0` | UI | `package.json` |"))

    def test_fast_hook_does_not_walk_manifests(self):
        self.assertEqual([], self.check("JavaScript and tools.", fast=True))

    def test_npm_nested_workspace_lock_is_tied_to_the_child_declaration(self):
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        self.put("package.json", "{}")
        (self.root / "bun.lock").unlink()
        self.put("web/package.json", json.dumps({"optionalDependencies": {"plugin": "~1.0.1"}}))
        self.put("package-lock.json", json.dumps({"packages": {
            "": {}, "web": {"optionalDependencies": {"plugin": "~1.0.1"}},
            "node_modules/plugin": {"version": "1.8.0"},
            "web/node_modules/plugin": {"version": "1.0.2"},
        }}))
        subprocess.run(["git", "-C", str(self.root), "add", "web/package.json"], check=True)
        self.assertIn("stack-inventory-incomplete", self.check(
            "### Direct dependencies\n| `plugin` | `~1.0.1` | `1.8.0` | Plugin | `web/package.json` |"))
        self.assertEqual([], self.check(
            "### Direct dependencies\n| `plugin` | `~1.0.1` | `1.0.2` | Plugin | `web/package.json` |"))

    def test_markdown_example_is_not_inventory_coverage(self):
        self.assertIn("stack-inventory-missing", self.check(
            "```md\n### Direct dependencies\n| `@example/ui` | `^1.0.0` | `1.5.0` | UI | `package.json` |"
            "\n```"))

    def test_private_spec_not_required_in_docs(self):
        self.put("package.json", json.dumps({"dependencies": {"private-lib": "https://secret@source.invalid/lib"}}))
        self.assertEqual([], self.check(
            "### Direct dependencies\n| `private-lib` | Private source | unverified | Plugin | `package.json` |"))

    def test_manifest_heading_scopes_rows_without_repeating_the_source(self):
        self.assertEqual([], self.check(
            "### Direct dependencies\n#### `package.json`\n"
            "| `@example/ui` | `^1.0.0` | `1.5.0` | UI |\n"
            "| `test-runner` | `2.2.1` | unverified | Tests |"))
        self.assertIn("stack-inventory-incomplete", self.check(
            "### Direct dependencies\n#### `package.json`\n"
            "| `@example/ui` | `^1.0.0` | `1.5.0` | UI |\n"
            "#### Different source\n| `test-runner` | `2.2.1` | unverified | Tests |"))

    def test_evidence_line_or_standalone_link_can_scope_a_table(self):
        rows = ("| `@example/ui` | `^1.0.0` | `1.5.0` | UI |\n"
                "| `test-runner` | `2.2.1` | unverified | Tests |")
        for source in ("#### App\nEvidence: [package.json](package.json), [bun.lock](bun.lock)\n",
                       "**[`package.json`](package.json)**\nLock evidence: [bun.lock](bun.lock)\n"):
            with self.subTest(source=source):
                self.assertEqual([], self.check("### Direct dependencies\n" + source + rows))
