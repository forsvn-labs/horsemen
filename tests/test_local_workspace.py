"""Working copies: do not expose legacy content, symlink escapes or stale snapshots."""
from pathlib import Path
import subprocess
import tempfile
import unittest

from horsemen_core import workspace
from horsemen_core.gui import ScanState, ProviderError
from horsemen_core.session_reader import WorkspaceReader


class LocalWorkspace(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.child = self.root / "pear"
        subprocess.run(["git", "init", "-q", self.child], check=True)
        workspace.init_workspace(self.root, "farm", "Farm", "example")
        self.state = ScanState(WorkspaceReader(self.root))

    def load_child(self):
        self.state.scan_sync()
        project, = [p for p in self.state.snapshot()["projects"] if p.get("product")]
        self.assertNotIn("checkout", project)
        self.key = project["id"]
        return self.state.load_project(self.key)

    def test_refresh_and_registered_images_only(self):
        record = self.child / "FEATURES.md"
        record.write_text("# Tasks\n![Pear](pear.png)")
        png = b"\x89PNG\r\n\x1a\n" + bytes(24)
        image = self.child / "pear.png"
        image.write_bytes(png)
        result = self.load_child()
        self.assertNotIn("canvases", result)
        link = result["records"]["features"]["connections"][0]["id"]
        self.assertEqual(self.state.load_image(self.key, link)["bytes"], png)
        with self.assertRaises(ProviderError):
            self.state.load_image(self.key, "other.png")
        image.unlink()
        image.symlink_to(self.root / "outside.png")
        (self.root / "outside.png").write_bytes(png)
        with self.assertRaises(ProviderError):
            self.state.load_image(self.key, link)
        record.write_text("# Revised")
        self.assertEqual(self.load_child()["records"]["features"]["content"], "# Revised")
        with self.assertRaises(ProviderError):
            self.state.load_image(self.key, link)

    def test_an_added_checkout_of_another_owner_is_local_only(self):
        for name, owner in (("ours", "example"), ("theirs", "neighbour")):
            subprocess.run(["git", "init", "-q", self.root / name], check=True)
            subprocess.run(["git", "-C", self.root / name, "remote", "add", "origin", f"https://github.com/{owner}/{name}.git"], check=True)
            workspace.add_product(self.root, name)
        self.state.scan_sync()
        found = {p["product"]["id"]: p["local_only"] for p in self.state.snapshot()["projects"] if p.get("product")}
        self.assertEqual((found["ours"], found["theirs"]), (False, True))

    def test_legacy_only_reports_paths(self):
        for name in workspace.LEGACY:
            (self.child / name).write_text("Private old record")
        result = self.load_child()
        self.assertTrue(result["project"]["legacy"])
        self.assertNotIn("Private old record", str(result))

    def test_git_master_reads_only_indexed_children_without_refresh_writes(self):
        subprocess.run(["git", "init", "-q", self.root], check=True)
        subprocess.run(["git", "init", "-q", self.root / "other"], check=True)
        reader = WorkspaceReader(self.root)
        self.assertEqual(["example/~farm", "example/pear"], [r["full_name"] for r in reader.repositories()])
        self.assertFalse((self.root / ".gitignore").exists())
