"""Documents for agents: one tree, exact reads, honest search, the vault and the MCP server.

Failure modes: reading outside the workspace, a guessed name that silently opens the wrong document,
a missing document reported as empty, search hits inside code samples presented as headings, credentials
in output, protocol noise on stdout, and a client from either MCP generation left without an answer.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from horsemen_core import library, mcp
from support import PRODUCT, git, seed

SOURCE = Path(__file__).resolve().parents[1]
CLI = [sys.executable, "-B", str(SOURCE / "horsemen_core")]
VAULT = """# Binary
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
- **Revision:** `7`
"""


def orchard(root):
    for name in ("pear", "hive"):
        child = root / name
        child.mkdir(parents=True)
        git(child, "init", "-q")
        seed(child, PRODUCT, folder=name == "pear")
        (child / ".horsemen").mkdir(exist_ok=True)
        (child / ".horsemen/product.json").write_text(json.dumps(dict(version=3, id=name, name=name.title(), color="#287547")))
    git(root / "pear", "remote", "add", "origin", "https://user:secret@github.com/example/pear.git")
    (root / "pear/.horsemen/BINARY.md").write_text(VAULT)
    (root / ".horsemen").mkdir()
    (root / ".horsemen/VISION.md").write_text("# Farm\n\n## Our mission\n\nWe feed the town.\n")
    (root / ".horsemen/workspace.json").write_text(json.dumps(dict(
        version=3, id="farm", name="Farm", owner="example",
        children=[dict(id="pear", path="pear", github=None), dict(id="hive", path="hive", github=None)])))


class Farm(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "farm"
        self.root.mkdir()
        orchard(self.root)
        self.data = library.load(self.root)

    def cli(self, *args, status=0, text=None):
        result = subprocess.run([*CLI, *args], cwd=self.root / "pear", capture_output=True, text=True, input=text, timeout=20)
        self.assertEqual(result.returncode, status, result.stdout + result.stderr)
        return result


class Documents(Farm):
    def test_tree_lists_the_workspace_then_projects_in_both_layouts(self):
        tree = library.tree(self.data)
        self.assertEqual([p["id"] for p in tree], ["farm", "pear", "hive"])
        paths = {d["document"]: d["path"] for d in tree[1]["documents"]}
        self.assertEqual(paths["vision"], "pear/.horsemen/VISION.md")
        self.assertEqual(paths["readme"], "pear/README.md")
        self.assertEqual({d["document"]: d["path"] for d in tree[2]["documents"]}["vision"], "hive/VISION.md")
        self.assertEqual(tree[1]["next"], "Test with more readers.")
        self.assertNotIn("secret", json.dumps(tree))

    def test_read_a_document_or_one_section(self):
        whole = library.read(self.data, "pear", "progress")
        self.assertEqual(whole["text"], PRODUCT["PROGRESS.md"])
        for name in ("FEATURES.md", ".horsemen/FEATURES.md", "Features"):
            self.assertEqual(library.read(self.data, "Pear", name, "print")["section"], "Print")
        part = library.read(self.data, "pear", "features", "Export a list")["text"]
        self.assertTrue(part.startswith("### Export a list"))
        self.assertNotIn("### Print", part)
        self.assertIn("feed the town", library.read(self.data, "farm", "vision")["text"])

    def test_wrong_names_say_what_exists(self):
        for args, expected in ((("plum", "vision"), "pear"), (("pear", "roadmap"), "progress"),
                               (("pear", "../../secret"), "progress"), (("pear", "features", "fly"), "export-a-list"),
                               (("farm", "progress"), "vision")):
            with self.subTest(args=args), self.assertRaisesRegex(LookupError, expected):
                library.read(self.data, *args)

    def test_search_needs_every_word_and_points_at_the_section(self):
        hits = library.search(self.data, "Export CSV")
        self.assertEqual({(h["project"], h["document"]) for h in hits} & {("pear", "features")}, {("pear", "features")})
        self.assertEqual(hits[0]["section"], "Export a list")
        self.assertEqual(library.search(self.data, "export unicorn"), [])
        only = library.search(self.data, "books readers", project="pear", document="vision")
        self.assertLessEqual({h["project"] for h in only}, {"pear"})
        with self.assertRaises(ValueError):
            library.search(self.data, "  ")
        self.assertEqual(len(library.search(self.data, "a", limit=2)), 2)

    def test_vault_keeps_the_way_in_and_never_a_credential(self):
        entry, = library.vault(self.data, "pear")
        self.assertEqual((entry["id"], entry["store"], entry["open"]),
                         ("stall-photo", "drive", "https://drive.google.com/file/d/abc123/view"))
        self.assertEqual(entry["project"], "pear")
        self.assertIn("fetch", entry)

    def test_a_folder_without_setup_and_a_single_project_still_open(self):
        (self.root / ".horsemen/workspace.json").unlink()
        self.assertEqual({p["id"] for p in library.load(self.root)["products"]}, {"pear", "hive"})
        alone = library.load(self.root / "pear")
        self.assertEqual([(p["id"], p["path"]) for p in alone["products"]], [("pear", ".")])
        self.assertEqual(library.tree(alone)[0]["documents"][0]["path"], ".horsemen/VISION.md")

    def test_the_nearest_workspace_answers_from_inside_a_child(self):
        deep = self.root / "pear/docs"
        self.assertEqual(library.find_root(deep), self.root)
        (self.root / ".horsemen/workspace.json").unlink()
        self.assertEqual(library.find_root(deep), self.root / "pear")

    def test_a_linked_document_folder_is_never_read(self):
        secret = self.root / "outside"
        secret.mkdir()
        (secret / "VISION.md").write_text("# Secret\n")
        project = self.root / "linked"
        project.mkdir()
        git(project, "init", "-q")
        (project / ".horsemen").symlink_to(secret)
        self.assertNotIn("Secret", json.dumps(library.load(project)))

    def test_a_short_child_path_still_beats_the_workspace(self):
        data = {"workspace": {"id": "farm", "paths": {"VISION": ".horsemen/VISION.md"}, "records": {"VISION": "# Farm"}},
                "products": [{"id": "x-ray", "path": "x", "paths": {"VISION": ".horsemen/VISION.md"}, "records": {}}]}
        self.assertEqual(library.locate(data, "vision", "x/src"), ("x", "vision"))
        self.assertEqual(library.locate(data, "vision", "other"), (".", "vision"))

    def test_a_child_with_the_name_of_the_workspace_keeps_its_own_documents(self):
        place = {"VISION": ".horsemen/VISION.md"}
        data = {"workspace": {"id": "farm", "name": "Farm", "paths": place, "records": {"VISION": "# All"}},
                "products": [{"id": "farm", "name": "Farm", "path": "farm", "paths": place, "records": {"VISION": "# One"}}]}
        for item in library.tree(data):
            path = item["documents"][0]["path"]
            self.assertEqual(library.read(data, *library.locate(data, path))["path"], path)
            self.assertEqual(library.read(data, item["path"], "vision")["path"], path)

    def test_cli_for_agents(self):
        out = self.cli("ls").stdout
        self.assertIn("pear/.horsemen/VISION.md", out)
        self.assertIn("hive", out)
        self.assertEqual([p["id"] for p in json.loads(self.cli("ls", "pear", "--json").stdout)], ["pear"])
        self.assertEqual(self.cli("read", "pear", "progress").stdout, PRODUCT["PROGRESS.md"])
        self.assertTrue(self.cli("read", "pear", "features#print").stdout.startswith("### Print"))
        self.assertIn("pear", self.cli("read", "plum", "vision", status=2).stderr)
        # Every path that ls or find prints works in read. Without a project, the checkout you are in answers.
        paths = [line.strip() for line in out.splitlines() if line.startswith("  ")]
        self.assertGreater(len(paths), 10)
        for path in (*paths[:4], *paths[-3:]):
            self.assertEqual(self.cli("read", path).stdout, (self.root / path).read_text())
        self.assertTrue(self.cli("read", "pear/features#print").stdout.startswith("### Print"))
        self.assertEqual(self.cli("read", "progress").stdout, PRODUCT["PROGRESS.md"])
        self.assertIn("feed the town", self.cli("read", "farm/vision").stdout)
        self.assertIn("feed the town", self.cli("read", "vision", "--root", "..").stdout)
        for wrong in ("plum/vision", "pear/../secret", "pear/diary"):
            self.assertIn("Choose one of", self.cli("read", wrong, status=2).stderr)
        self.assertIn("Export a list", self.cli("find", "export", "csv").stdout)
        self.assertEqual(self.cli("find", "unicorn", status=1).stdout, "No match.\n")
        self.assertIn("stall-photo", self.cli("vault", "--json").stdout)


class Protocol(Farm):
    META = {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}}

    def talk(self, *messages):
        lines = "".join((m if isinstance(m, str) else json.dumps(m)) + "\n" for m in messages)
        result = self.cli("mcp", text=lines)
        self.assertEqual(result.stderr, "")
        return [json.loads(line) for line in result.stdout.splitlines()]

    def call(self, name, arguments, **extra):
        return dict(jsonrpc="2.0", id=1, method="tools/call", params=dict(name=name, arguments=arguments, **extra))

    def test_a_current_client_needs_no_handshake(self):
        meta = dict(_meta=self.META)
        found, tools, read = self.talk(
            dict(jsonrpc="2.0", id="d", method="server/discover", params=meta),
            dict(jsonrpc="2.0", id=2, method="tools/list", params=meta),
            self.call("read_document", dict(project="pear", document="vision"), **meta))
        self.assertEqual(found["id"], "d")
        self.assertIn("2026-07-28", found["result"]["supportedVersions"])
        self.assertEqual(found["result"]["capabilities"], {"tools": {}})
        for reply in (found, tools, read):
            self.assertEqual(reply["result"]["resultType"], "complete")
        self.assertEqual([t["name"] for t in tools["result"]["tools"]],
                         ["list_projects", "read_document", "search_documents", "list_vault"])
        self.assertTrue(all(t["annotations"]["readOnlyHint"] for t in tools["result"]["tools"]))
        self.assertEqual(read["result"]["structuredContent"]["path"], "pear/.horsemen/VISION.md")
        self.assertIn("We help readers share lists.", read["result"]["content"][0]["text"])

    def test_an_older_client_gets_its_handshake(self):
        first, listed = self.talk(
            dict(jsonrpc="2.0", id=0, method="initialize", params=dict(protocolVersion="2025-06-18", capabilities={}, clientInfo={})),
            dict(jsonrpc="2.0", method="notifications/initialized"),
            dict(jsonrpc="2.0", id=1, method="tools/list"))
        self.assertEqual(first["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(first["result"]["serverInfo"]["name"], "horsemen")
        self.assertEqual(len(listed["result"]["tools"]), 4)
        newer, = self.talk(dict(jsonrpc="2.0", id=0, method="initialize", params=dict(protocolVersion="2099-01-01")))
        self.assertEqual(newer["result"]["protocolVersion"], mcp.LEGACY[0])

    def test_errors_keep_the_connection_usable(self):
        bad = dict(self.META, **{"io.modelcontextprotocol/protocolVersion": "2031-01-01"})
        replies = self.talk(
            "not json", "[]", "7",
            dict(jsonrpc="2.0", id=3, method="resources/list"),
            self.call("delete_everything", {}),
            self.call("read_document", dict(project="plum", document="vision")),
            self.call("read_document", dict(project="pear")),
            self.call("read_document", dict(project="pear", document="vision", path="/etc/passwd")),
            self.call("search_documents", dict(query=7)),
            dict(jsonrpc="2.0", id=4, method="tools/list", params=dict(_meta=bad)),
            self.call("list_projects", {}))
        self.assertEqual([r["error"]["code"] for r in replies[:5]], [-32700, -32600, -32600, -32601, -32602])
        self.assertTrue(all(r["result"]["isError"] for r in replies[5:9]))
        self.assertIn("pear", replies[5]["result"]["content"][0]["text"])
        self.assertEqual(replies[9]["error"]["code"], -32022)
        self.assertEqual(replies[9]["error"]["data"]["requested"], "2031-01-01")
        self.assertEqual(replies[10]["result"]["structuredContent"]["projects"][1]["id"], "pear")

    def test_every_call_reads_the_files_again(self):
        server = mcp.Server(self.root)
        ask = self.call("read_document", dict(project="hive", document="vision"))
        self.assertIn("readers", server.answer(ask)["result"]["content"][0]["text"])
        (self.root / "hive/VISION.md").write_text("# Vision\n\nBees first.\n")
        self.assertIn("Bees first.", server.answer(ask)["result"]["content"][0]["text"])


if __name__ == "__main__":
    unittest.main()
