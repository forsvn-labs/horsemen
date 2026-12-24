"""Plain and Git masters keep product checkouts independent."""
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from horsemen_core import v3util, workspace


V3 = "VISION ANATOMY BINARY DESIGN PROGRESS FEATURES README CHANGELOG".split()
DIARY = """## 2026-09-10

**Shipped:** Export fruit | prices.

**For people:** Shops can compare prices.

**Next:** Ask the stores
for feedback.

**Blocked:** None

**Proof:** [Release](https://example.invalid/release) · [Try it](FEATURES.md#export)
"""
OLD = """# Progress
Next action: Pick
the apples.

## Shipping
- Picking in progress.

## Shipped
- 2026-01-05: Old result.
- 2026-11-06: Pack apples.
  [PR](https://example.invalid/pr)
"""


class WorkspaceTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "orchard"
        self.root.mkdir()
        self.outside = self.root.parent / "outside"
        self.outside.mkdir()
        self.index = self.root / ".horsemen/workspace.json"
        self.rollup = self.root / ".horsemen/rollup.md"
        config = patch.dict(os.environ, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        config.start()
        self.addCleanup(config.stop)

    def git(self, root, *args):
        return subprocess.check_output(
            ["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid", *args],
            cwd=root, text=True,
        )

    def repo(self, path, remote=None):
        root = self.root / path
        root.mkdir(parents=True)
        self.git(root, "init", "-q", "-b", "main")
        if remote:
            self.git(root, "remote", "add", "origin", remote)
        return root

    def records(self, root, text=DIARY, names=V3):
        for name in names:
            (root / f"{name}.md").write_text(text if name == "PROGRESS" else f"# {name}\n")

    def init(self, dry_run=False):
        return workspace.init_workspace(self.root, "orchard", "Orchard", "fruit", dry_run)

    def membership(self, tree, **overrides):
        target = tree / ".horsemen/product.json"
        target.parent.mkdir()
        data = dict(version=3, id=tree.name, name="Pear Tree", color="#529890",
                    workspace=dict(id="orchard", name="Orchard", owner="fruit"))
        target.write_text(json.dumps({**data, **overrides}))
        return target

    def snapshot(self):
        return {path: (path.stat().st_mtime_ns, path.read_bytes())
                for path in [*self.root.rglob(".horsemen/*"), *self.root.glob("*.md")] if path.is_file()}

    def test_read_product_returns_valid_membership_only(self):
        tree = self.repo("pear")
        self.assertIsNone(workspace.read_product(tree))
        path = self.membership(tree)
        self.assertEqual(json.loads(path.read_text()), workspace.read_product(tree))
        path.write_text('{"id": "pear"}')
        with self.assertRaises(ValueError):
            workspace.read_product(tree)
        path.unlink()
        path.symlink_to(self.outside / "product.json")
        with self.assertRaises(ValueError):
            workspace.read_product(tree)

    def test_add_targets_one_child_and_reconciles_moves_and_origins(self):
        self.init()
        tree = self.repo("pear", "https://github.com/fruit/pear.git")
        other = self.repo("second")
        before = self.snapshot()
        plan = workspace.add_product(self.root, "pear", "orchard-pear", "#112233", dry_run=True)
        self.assertEqual(before, self.snapshot())
        result = workspace.add_product(self.root, "pear", "orchard-pear", "#112233")
        self.assertEqual(plan, result)
        self.assertEqual([], result["findings"])
        self.assertFalse((other / ".horsemen").exists())
        self.assertEqual("orchard-pear", workspace.read_product(tree)["id"])
        self.assertEqual("#112233", workspace.read_product(tree)["color"])
        self.assertEqual([], workspace.add_product(self.root, "pear", "orchard-pear", "#112233")["changes"])
        self.git(tree, "remote", "set-url", "origin", "https://github.com/fruit/pears.git")
        result = workspace.add_product(self.root, "pear", color="#abcdef")
        self.assertEqual("fruit/pears", result["index"]["children"][0]["github"])
        self.assertIn("#abcdef", self.rollup.read_text())
        tree.rename(self.root / "moved")
        self.assertTrue(self.init()["findings"])
        result = workspace.add_product(self.root, "moved")
        self.assertEqual([], result["findings"])
        self.assertEqual(["moved", "second"], [c["path"] for c in result["index"]["children"]])
        self.assertEqual([], workspace.check_workspace(self.root))

    def test_add_rejects_unsafe_paths_identity_changes_and_duplicate_colors(self):
        self.repo("apple")
        self.repo("pear")
        self.init()
        self.repo("foreign", "git@github.com:elsewhere/pear.git")
        before = self.snapshot()
        for path in ("../outside", "/absolute", "apple/.git", "unknown"):
            with self.assertRaises(ValueError):
                workspace.add_product(self.root, path)
        for params in (dict(path="pear", id="renamed"), dict(path="pear", color="#529890"),
                       ):
            result = workspace.add_product(self.root, **params)
            self.assertTrue(result["findings"])
            self.assertEqual([], result["changes"])
        self.assertEqual(before, self.snapshot())

    def test_shared_templates_and_managed_instructions_preserve_user_files(self):
        vision = self.root / "VISION.md"
        vision.write_text("We grow fruit.")
        agents = self.root / "AGENTS.md"
        agents.write_bytes(b"Local instructions\r\n")
        self.init()
        self.assertEqual("We grow fruit.", vision.read_text())
        for name in ("ANATOMY.md", "BINARY.md"):
            template = Path(workspace.__file__).parent / "templates_v3" / name
            self.assertEqual(template.read_bytes(), (self.root / name).read_bytes())
        content = agents.read_bytes()
        self.assertTrue(content.startswith(b"Local instructions\r\n"))
        self.assertEqual(1, content.count(b"<!-- horsemen:start -->"))
        self.assertIn(b".horsemen/rollup.md", content)
        self.assertIn(b"`horsemen`", content)
        before, after = b"Before\r\n<!-- horsemen:start -->", b"<!-- horsemen:end -->\r\nAfter"
        agents.write_bytes(before + b"\nold\n" + after)
        self.assertEqual(["AGENTS.md"], workspace.rollup(self.root)["changes"])
        self.assertTrue(agents.read_bytes().startswith(before))
        self.assertTrue(agents.read_bytes().endswith(after))
        self.assertNotIn(b"old\n", agents.read_bytes())
        self.assertEqual([], self.init()["changes"])
        agents.write_text("<!-- horsemen:start -->\nUnfinished owner notes\n")
        before = self.snapshot()
        self.assertTrue(workspace.rollup(self.root)["findings"])
        self.assertEqual(before, self.snapshot())

    def test_linked_agent_instructions_stay_owned_by_the_child(self):
        real = self.repo("settings") / "AGENTS.md"
        real.write_text("Shared instructions\n")
        alias = self.root / "AGENTS.md"
        alias.symlink_to(real)
        result = self.init()
        self.assertEqual(["AGENTS_LINKED"], [f["code"] for f in result["findings"]])
        self.assertEqual("warning", result["findings"][0]["severity"])
        self.assertIn(workspace.GUIDANCE, result["findings"][0]["fix"])
        self.assertTrue(alias.is_symlink())
        self.assertEqual("Shared instructions\n", real.read_text())

    def test_linked_agent_instructions_with_the_block_need_no_warning(self):
        real = self.repo("settings") / "AGENTS.md"
        real.write_text("Shared instructions\n\n" + workspace.GUIDANCE + "\n")
        before = real.read_text()
        (self.root / "AGENTS.md").symlink_to(real)
        result = self.init()
        self.assertEqual([], [f["code"] for f in result["findings"]])
        self.assertEqual(before, real.read_text())

    def test_reject_bare_repo_as_master_and_preserve_its_files(self):
        self.git(self.root, "init", "-q", "--bare")
        with self.assertRaises(ValueError):
            self.init()
        self.assertFalse(self.index.parent.exists())
        self.assertFalse((self.root / "AGENTS.md").exists())

    def test_git_master_ignores_checkouts_even_when_not_adopted(self):
        self.git(self.root, "init", "-q")
        self.repo(".git/hidden")
        tree = self.repo("group/pear")
        self.git(tree, "commit", "-q", "--allow-empty", "-m", "start")
        self.git(tree, "worktree", "add", "-q", "--detach", str(self.root / "linked"))
        self.repo("group/pear/nested")
        self.repo("foreign", "git@github.com:other/berry.git")
        self.repo("ambiguous", "https://example.invalid/berry")
        self.repo("a[1]*?")
        (self.root / "a1x").write_text("Keep visible")
        ignore = self.root / ".gitignore"
        before, after = b"# owner \xff\r\n", b"\r\n*.log\r\n# last"
        ignore.write_bytes(before + b"# horsemen:children:start\r\n/old/\r\n# horsemen:children:end" + after)
        original = ignore.read_bytes()
        plan = self.init(dry_run=True)
        self.assertEqual(original, ignore.read_bytes())
        self.assertIn(".gitignore", plan["changes"])
        self.assertEqual(plan, self.init())
        self.assertEqual(["a[1]*?", "group/pear"], plan["verified"])
        self.assertEqual(before + b"# horsemen:children:start\n/a\\[1]\\*\\?/\n/ambiguous/\n"
                         b"/foreign/\n/group/pear/\n/linked/\n# horsemen:children:end" + after,
                         ignore.read_bytes())
        self.assertEqual([], self.init()["changes"])
        self.assertEqual("", self.git(self.root, "ls-files"))
        self.git(self.root, "add", "-A")
        self.assertEqual("a1x\n", self.git(self.root, "ls-files", "--", "a1x"))
        self.assertEqual("", self.git(self.root, "ls-files", "--", "group", "linked", "foreign",
                                      "ambiguous", "a[[]1]*"))

    def test_git_check_detects_gitlinks_files_and_effective_unignore(self):
        self.git(self.root, "init", "-q")
        (self.root / "group/pear").mkdir(parents=True)
        (self.root / "group/pear/notes").write_text("Tracked before checkout")
        self.git(self.root, "add", "group/pear/notes")
        self.git(self.root / "group/pear", "init", "-q")
        apple = self.repo("apple")
        self.git(apple, "commit", "-q", "--allow-empty", "-m", "start")
        self.git(self.root, "update-index", "--add", "--cacheinfo",
                 "160000," + self.git(apple, "rev-parse", "HEAD").strip() + ",apple")
        self.repo("plum")
        tracked = self.git(self.root, "ls-files", "-s")
        self.init()
        ignore = self.root / ".gitignore"
        content = ignore.read_bytes() + b"!/plum/\n"
        ignore.write_bytes(content)
        issues = workspace.check_workspace(self.root)
        self.assertEqual({"apple", "group/pear"}, {f["path"] for f in issues if f["code"] == "CHILD_TRACKED"})
        self.assertEqual(["plum"], [f["path"] for f in issues if f["code"] == "CHILD_NOT_IGNORED"])
        for f in issues:
            self.assertEqual("error", f["severity"])
            self.assertIn("git rm" if f["code"] == "CHILD_TRACKED" else ".gitignore", f["fix"])
        self.assertEqual(content, ignore.read_bytes())
        self.assertEqual(tracked, self.git(self.root, "ls-files", "-s"))

    def test_linked_master_is_not_its_own_product(self):
        self.git(self.root, "init", "-q")
        self.git(self.root, "commit", "-q", "--allow-empty", "-m", "start")
        linked = self.root / "other-branch"
        self.git(self.root, "worktree", "add", "-q", "--detach", str(linked))
        self.repo("other-branch/pear")
        self.assertEqual([], self.init()["verified"])
        self.assertFalse((linked / workspace.PRODUCT).exists())
        self.assertEqual("/other-branch/", (self.root / ".gitignore").read_text().splitlines()[1])
        self.assertEqual(["pear"], workspace.init_workspace(linked, "farm", "Farm", "fruit")["verified"])
        self.assertEqual([], workspace.check_workspace(linked))

    def test_indexed_files_stay_protected_if_child_git_marker_disappears(self):
        self.git(self.root, "init", "-q")
        pear = self.repo("pear")
        self.init()
        (pear / ".git").rename(self.outside / "missing")
        self.assertIn("CHECKOUT_MISSING", {f["code"] for f in self.init()["findings"]})
        self.assertEqual("pear\n", self.git(self.root, "check-ignore", "pear"))
        (self.root / ".gitignore").unlink()
        self.assertIn("CHILD_NOT_IGNORED", {f["code"] for f in workspace.check_workspace(self.root)})
        pear.rename(self.outside / "pear")
        self.init()
        self.assertNotIn("/pear/", (self.root / ".gitignore").read_text())

    def test_ignore_marker_damage_and_symlinks_never_overwrite_owner_files(self):
        self.git(self.root, "init", "-q")
        self.repo("pear")
        ignore = self.root / ".gitignore"
        ignore.write_bytes(b"# horsemen:children:start\nKeep this!\n")
        self.assertIn("GITIGNORE_INVALID", {f["code"] for f in self.init()["findings"]})
        self.assertEqual(b"# horsemen:children:start\nKeep this!\n", ignore.read_bytes())
        ignore.unlink()
        ignore.symlink_to(self.outside / "escape")
        self.assertIn("GITIGNORE_INVALID", {f["code"] for f in self.init()["findings"]})
        self.assertTrue(ignore.is_symlink())
        self.assertFalse((self.outside / "escape").exists())

    def test_interrupted_replace_keeps_prior_rollup_and_removes_temp_file(self):
        tree = self.repo("apple")
        self.init()
        self.records(tree)
        before = self.snapshot()
        # Python 3.10's pathlib caches os.replace before this test runs.
        with patch.object(Path, "replace", side_effect=OSError("read-only")):
            with self.assertRaises(OSError):
                workspace.rollup(self.root)
        self.assertEqual(before, self.snapshot())

    def test_init_dry_run_colors_and_idempotent_refresh(self):
        tree = self.repo("group/apple", "https://github.com/fruit/apple.git")
        saved = self.membership(self.repo("pear"))
        before = self.snapshot()
        plan = self.init(dry_run=True)
        self.assertEqual(before, self.snapshot())
        self.assertFalse((tree / ".horsemen").exists())
        self.assertFalse(self.index.parent.exists())
        result = self.init()
        self.assertEqual([], result["findings"])
        self.assertEqual(plan, result)
        self.assertEqual("https://horsemen.forsvn.com/fruit/~orchard", result["url"])
        self.assertEqual(before[saved], self.snapshot()[saved])
        self.assertEqual({"version": 3, "id": "apple", "name": "Apple", "color": "#0a11e2",
                          "workspace": {"id": "orchard", "name": "Orchard", "owner": "fruit"}},
                         json.loads((tree / ".horsemen/product.json").read_text()))
        self.assertEqual([{"path": "group/apple", "github": "fruit/apple", "id": "apple"},
                          {"path": "pear", "github": None, "id": "pear"}],
                         json.loads(self.index.read_text())["children"])
        self.assertEqual("?? .horsemen/product.json\n", self.git(tree, "status", "--short", "-uall"))
        self.assertEqual([".horsemen", "AGENTS.md", "group", "pear"], sorted(p.name for p in self.root.iterdir()))
        self.assertEqual(["ANATOMY.md", "BINARY.md", "VISION.md", "projects", "rollup.md", "workspace.json"],
                         sorted(p.name for p in self.index.parent.iterdir()))
        self.assertEqual({"apple": "../../group/apple/.horsemen", "pear": "../../pear/.horsemen"},
                         {p.name: os.readlink(p) for p in (self.index.parent / "projects").iterdir()})
        self.assertTrue((self.index.parent / "projects/apple/product.json").is_file())
        self.assertIn("## Our mission", (self.index.parent / "VISION.md").read_text())
        self.assertIn("<!-- horsemen:end -->", (self.root / "AGENTS.md").read_text())
        first = self.snapshot()
        self.assertEqual([], workspace.init_workspace(self.root)["changes"])
        self.assertEqual([], workspace.rollup(self.root)["changes"])
        self.assertEqual([], workspace.check_workspace(self.root))
        self.assertEqual(first, self.snapshot())
        self.index.unlink()
        self.assertEqual(result["index"], self.init()["index"])

    def test_foreign_owner_ambiguous_clones_and_wrong_membership_not_adopted(self):
        other = self.repo("other", "https://github.com/other/secret.git")
        self.records(other)
        for name in ("one", "two"):
            self.repo(name, "git@github.com:fruit/pear.git")
        wrong = self.membership(self.repo("wrong"), workspace=dict(id="other", name="Other", owner="fruit"))
        bad = self.membership(self.repo("malformed"), id="Not a slug", color="red")
        self.repo("good")
        result = self.init()
        codes = {f["code"] for f in result["findings"]}
        self.assertTrue({"OWNER_MISMATCH", "DUPLICATE_REMOTE", "WORKSPACE_MISMATCH", "PRODUCT_INVALID"} <= codes)
        self.assertEqual(["good"], [c["path"] for c in result["index"]["children"]])
        self.assertNotIn("Export fruit", self.rollup.read_text())
        self.assertEqual({wrong, bad, self.root / "good/.horsemen/product.json"},
                         set(self.root.rglob("product.json")))

    def test_an_explicit_add_includes_a_checkout_from_another_owner(self):
        self.repo("other", "https://github.com/other/secret.git")
        self.init()
        result = workspace.add_product(self.root, "other")
        self.assertEqual([], result["findings"])
        self.assertEqual(["other"], [c["path"] for c in result["index"]["children"]])
        self.assertEqual([], self.init()["findings"])
        self.assertEqual([], workspace.check_workspace(self.root))

    def test_project_links_follow_the_index_and_never_replace_real_files(self):
        self.repo("pear")
        self.init()
        links = self.index.parent / "projects"
        (links / "gone").symlink_to("../../gone/.horsemen")
        (links / "pear").unlink()
        (links / "pear").symlink_to("../../elsewhere")
        (links / "notes").write_text("Mine")
        result = self.init()
        self.assertEqual({".horsemen/projects/gone", ".horsemen/projects/pear"}, set(result["changes"]))
        self.assertEqual(["PROJECT_LINK"], [f["code"] for f in result["findings"]])
        self.assertEqual(["notes", "pear"], sorted(p.name for p in links.iterdir()))
        self.assertEqual("../../pear/.horsemen", os.readlink(links / "pear"))
        self.assertEqual("Mine", (links / "notes").read_text())

    def test_git_master_commits_documents_but_not_local_files(self):
        self.git(self.root, "init", "-q")
        self.repo("pear")
        self.assertEqual([], self.init()["findings"])
        seen = self.git(self.root, "status", "--short", "-uall")
        self.assertIn("?? .horsemen/VISION.md", seen)
        for name in ("rollup.md", "workspace.json", "projects"):
            self.assertNotIn(name, seen)
        with (self.root / ".gitignore").open("a") as out:
            out.write("/.horsemen/\n")
        self.assertIn("RECORDS_IGNORED", {f["code"] for f in workspace.check_workspace(self.root)})

    def test_owner_listed_external_checkouts_are_skipped(self):
        other = self.repo("other", "https://github.com/other/secret.git")
        self.records(other)
        self.repo("good")
        self.assertIn("OWNER_MISMATCH", {f["code"] for f in self.init()["findings"]})
        index = json.loads(self.index.read_text())
        index["external"] = ["other"]
        self.index.write_text(json.dumps(index))
        result = self.init()
        self.assertEqual([], [f["code"] for f in result["findings"]])
        self.assertEqual(["other"], result["index"]["external"])
        self.assertEqual(["good"], [c["path"] for c in result["index"]["children"]])
        self.assertNotIn("OWNER_MISMATCH", {f["code"] for f in workspace.check_workspace(self.root)})
        self.assertFalse((other / ".horsemen").exists())
        with self.assertRaisesRegex(ValueError, "external"):  # Say why nothing would change.
            workspace.add_product(self.root, "other")

    def test_reject_unsafe_or_indexed_external_paths(self):
        self.repo("good")
        self.init()
        base = json.loads(self.index.read_text())
        for external in (["../outside"], "other", [3], ["good"]):
            self.index.write_text(json.dumps(dict(base, external=external)))
            self.assertIn("INDEX_INVALID", {f["code"] for f in workspace.check_workspace(self.root)}, external)

    def test_reject_untrusted_paths_and_case_collisions_in_index(self):
        tree = self.repo("apple")
        self.init()
        data = json.loads(self.index.read_text())
        (self.root / "alias").symlink_to(self.outside)
        for path in ("../outside", "/absolute", "C:/elsewhere", "alias/elsewhere", "APPLE", "a/../b", "."):
            with self.subTest(path=path):
                extra = dict(path=path, id="danger", github=None)
                self.index.write_text(json.dumps({**data, "children": [*data["children"], extra]}))
                before = self.snapshot()
                self.assertTrue(workspace.check_workspace(self.root))
                self.assertTrue(self.init()["findings"])
                self.assertEqual(before, self.snapshot())
        self.assertTrue((tree / ".horsemen/product.json").is_file())

    def test_never_write_through_symlinks_or_convert_a_member(self):
        tree = self.repo("apple")
        (tree / ".horsemen").symlink_to(self.outside)
        self.assertTrue(self.init()["findings"])
        self.assertEqual([], list(self.outside.iterdir()))
        self.rollup.unlink()
        self.rollup.symlink_to(self.outside / "escape")
        self.assertTrue(self.init()["findings"])
        self.assertTrue(self.rollup.is_symlink())
        self.assertEqual([], list(self.outside.iterdir()))
        (tree / ".horsemen").unlink()
        self.membership(tree)
        with self.assertRaises(ValueError):
            workspace.init_workspace(tree, "orchard", "Orchard", "fruit")
        self.assertFalse((tree / workspace.INDEX).exists())

    def test_rollup_orders_blocks_dates_and_ids_and_rebases_links(self):
        self.records(self.repo("group a/apple"), DIARY.replace("None", "Needs help"))
        self.records(self.repo("pear"), DIARY.replace("None", "Needs fruit"))
        self.records(self.repo("berry"), OLD, ["VISION", "USAGE", "PROGRESS", "ANATOMY"])
        self.records(self.repo("plum"))
        self.records(self.repo("partial"), names=["README"])
        self.repo("empty")
        self.init()
        text = self.rollup.read_text()
        rows = [line for line in text.splitlines() if "](../" in line]
        self.assertEqual(6, len(rows))
        for row, name in zip(rows, ["Apple", "Pear", "Plum", "Berry", "Empty", "Partial"]):
            self.assertIn(f"[{name}]", row)
        for fragment in ("v3: 3", "legacy: 1", "incomplete: 1", "missing: 1", "blocked: 2",
                         "horsemen migrate", "Export fruit \\| prices", "](../group%20a/apple/FEATURES.md#export)",
                         "](../group%20a/apple/PROGRESS.md)", "#529890"):
            self.assertIn(fragment, text)
        self.assertNotIn("Picking in progress", text)
        self.assertNotIn("Pack apples", text)
        self.assertGreaterEqual(rows[4].count("Unknown"), 5)

    def test_rollup_cell_ends_at_the_next_label_or_heading(self):
        """Only the five fields belong in the roll-up. Text after them stays in the record."""
        tail = {"apple": "\n**Details:** Long story.\n", "pear": "\n### Open work\n\n- Pick pears\n",
                "plum": "\n#### Later\n\n**Blocked by weather.** Rain.\n"}
        for name, text in tail.items():
            self.records(self.repo(name), DIARY + text)
        self.records(self.repo("fig"), DIARY.replace("**Shipped:** Export", "**Shipped:****Figs:** Export"))
        inside = DIARY.replace("Export fruit | prices.", "Two exports:\n\n- **Apples:** by weight\n- Pears: by box\n\n**Both** are live.")
        self.records(self.repo("berry"), inside.replace("**Next:** Ask", "**Try it:** Open the export.\n\n**Next:** Ask"))
        self.init()
        rows = {line.split("]")[0][3:].lower(): line for line in self.rollup.read_text().splitlines() if "](../" in line}
        for name in tail:
            self.assertIn("| [Release](https://example.invalid/release) · [Try it](../%s/FEATURES.md#export) |" % name, rows[name])
        self.assertIn("| Two exports: - **Apples:** by weight - Pears: by box **Both** are live. | Ask the stores for feedback. |", rows["berry"])
        self.assertIn("| **Figs:** Export fruit \\| prices. |", rows["fig"])
        self.assertIn("v3: 5", self.rollup.read_text())

    def test_refresh_keeps_missing_and_changed_origins_without_claims(self):
        tree = self.repo("apple", "git@github.com:fruit/apple.git")
        self.records(tree)
        self.init()
        self.assertIn("Export fruit", self.rollup.read_text())
        index = self.index.read_bytes()
        self.git(tree, "remote", "set-url", "origin", "https://github.com/fruit/other.git")
        self.assertIn("ORIGIN_CHANGED", {f["code"] for f in self.init()["findings"]})
        self.assertNotIn("Export fruit", self.rollup.read_text())
        tree.rename(self.outside / "apple")
        self.assertIn("CHECKOUT_MISSING", {f["code"] for f in self.init()["findings"]})
        self.assertEqual(index, self.index.read_bytes())
        self.assertIn("apple", self.rollup.read_text())
        self.assertNotIn("Export fruit", self.rollup.read_text())

    def test_check_reports_coverage_and_stale_rollup_without_writes(self):
        tree = self.repo("pear")
        self.init()
        self.repo("new")
        self.records(tree)
        before = self.snapshot()
        findings = workspace.check_workspace(self.root)
        self.assertTrue({"UNINDEXED", "ROLLUP_STALE"} <= {f["code"] for f in findings})
        self.assertEqual(before, self.snapshot())
        self.assertEqual([".horsemen/rollup.md"], workspace.rollup(self.root)["changes"])
        self.assertFalse((self.root / "new/.horsemen").exists())
        self.rollup.unlink()
        self.assertIn("ROLLUP_MISSING", {f["code"] for f in workspace.check_workspace(self.root)})
        self.assertFalse(self.rollup.exists())

    def test_handoff_requires_diary_and_uses_latest_real_section(self):
        tree = self.repo("apple")
        self.assertEqual("missing", workspace.handoff(tree)["state"])
        self.records(tree, "# No diary")
        self.assertEqual("incomplete", workspace.handoff(tree)["state"])
        self.records(tree, "## 2026-08-10\n**Blocked:** Stale\n\n" + DIARY
                     + "\n```\n## 2026-10-02\n**Blocked:** Fake\n```\n")
        summary = workspace.handoff(tree)
        self.assertEqual("v3", summary["state"])
        self.assertEqual("2026-09-10", summary["day"])
        self.assertEqual("Ask the stores for feedback.", summary["next"])
        self.assertEqual("None", summary["blocked"])
        self.assertIn("Release", summary["proof"])
        (tree / "BINARY.md").unlink()
        self.assertEqual("incomplete", workspace.handoff(tree)["state"])

    def test_legacy_shows_migration_instead_of_old_claims(self):
        tree = self.repo("apple")
        self.records(tree, OLD, ["VISION", "USAGE", "PROGRESS", "ANATOMY"])
        summary = workspace.handoff(tree)
        self.assertEqual("legacy", summary["state"])
        self.assertIn("horsemen migrate", summary["next"])
        self.assertNotIn("apples", str(summary))
        self.assertNotIn("Picking", str(summary))
        self.assertNotIn("2026", str(summary))

    def test_discovery_groups_worktrees_and_stops_at_boundaries(self):
        tree = self.repo("group/pear", "git@github.com:fruit/pear.git")
        self.git(tree, "commit", "-q", "--allow-empty", "-m", "start")
        self.git(tree, "worktree", "add", "-q", "--detach", str(self.root / "a-link"))
        self.repo("group/pear/nested")
        self.repo("group/node_modules/hidden")
        self.repo("group/.venv/hidden")
        self.repo("dist/hidden")
        self.git(self.root, "init", "-q", "--bare", "bare")
        self.repo("bare/hooks/hidden")
        self.repo("apple")
        (self.root / "alias").symlink_to(self.root / "apple")
        (self.root / "cycle").symlink_to(self.root)
        scan = workspace.discover(self.root)
        self.assertEqual([], scan["findings"])
        self.assertEqual(["apple", "group/pear"], [c["path"] for c in scan["children"]])
        self.assertEqual(["a-link"], scan["children"][1]["worktrees"])
        self.assertEqual("fruit/pear", scan["children"][1]["github"])
        self.assertIsNone(scan["children"][0]["github"])
        self.assertFalse((self.root / ".horsemen").exists())

    def test_linked_worktree_alone_and_two_separate_clones(self):
        source = self.repo(self.outside / "source", "ssh://git@github.com/fruit/apple.git")
        self.git(source, "commit", "-q", "--allow-empty", "-m", "start")
        self.git(source, "worktree", "add", "-q", "--detach", str(self.root / "apple"))
        self.repo("copy", "https://user:secret@github.com/Fruit/APPLE.git")
        scan = workspace.discover(self.root)
        self.assertEqual(["apple", "copy"], [c["path"] for c in scan["children"]])
        self.assertIn("DUPLICATE_REMOTE", {f["code"] for f in scan["findings"]})
        self.assertNotIn("secret", str(scan))

    def test_a_slow_git_stops_the_command_and_is_not_a_fact_about_the_project(self):
        self.repo("apple")
        slow = subprocess.TimeoutExpired(["git"], 1)
        with patch.object(subprocess, "run", side_effect=slow):
            for read in (lambda: v3util.git_top(self.root / "apple"), lambda: workspace.discover(self.root)):
                with self.assertRaisesRegex(TimeoutError, "Git did not answer.*Try again"):
                    read()

    def test_unreadable_and_invalid_roots_are_reported(self):
        bad = self.root / "invalid"
        bad.mkdir()
        (bad / ".git").write_text("gitdir: missing\n")
        self.repo("denied/hidden")
        iterdir = Path.iterdir

        def listing(path):
            if path == self.root / "denied":
                raise PermissionError()
            return iterdir(path)

        with patch.object(Path, "iterdir", listing):
            scan = workspace.discover(self.root)
        self.assertEqual([], scan["children"])
        self.assertEqual(["denied", "invalid"], [f["path"] for f in scan["findings"]])
        for f in scan["findings"]:
            self.assertEqual({"repo", "path", "line", "code", "severity", "message", "fix"}, set(f))
