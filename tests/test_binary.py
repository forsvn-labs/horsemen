"""Offline asset contract.

Failure modes: examples parsed as entries, ambiguous IDs or fields, malformed
locators, missing accounts or record anchors, stale or invented verification,
unmapped originals, and fetch recipes that lose a selector or leak credentials.
"""
import json
import shutil
import tempfile
import unittest
from unittest.mock import patch
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from horsemen_core.binary import check_binary, external_target, fetch_plan, open_url, parse_binary


FIXTURE = Path(__file__).parent / "fixtures" / "binary"
VERIFIED = date(2026, 3, 1)


class MigrationLinks(unittest.TestCase):
    def test_external_target_extracts_ids_and_selectors_without_guessing_share_ids(self):
        for url, expected in [
            ("https://drive.google.com/file/d/demo47/view", ("drive", "demo47", None)),
            ("https://docs.google.com/spreadsheets/d/book/edit#gid=0", ("drive", "book", "0")),
            ("https://www.figma.com/design/one/App?node-id=1-2", ("figma", "one", "1:2")),
            ("https://miro.com/app/board/b%3D/?moveToWidget=w", ("miro", "b=", "w")),
            ("https://doop.design/c/demo?frame=2", ("doop", "demo", "2")),
            ("https://onedrive.live.com/?cid=d&id=i", ("onedrive", "i", "d")),
            ("https://1drv.ms/u/short", ("onedrive", None, None)),
            ("https://www.dropbox.com/s/short/image.png", ("dropbox", None, None)),
            ("https://github.com/example/demo/pull/42", None),
            ("https://figma.com.example.com/file/a", None),
            ("https://[", None),
        ]:
            with self.subTest(url=url):
                self.assertEqual(external_target(url), expected)

    def test_open_url_extracts_only_safe_https_targets(self):
        url = "https://doop.design/c/demo?frame=2"
        for link in (url, f"<{url}>", f"[Frame]({url})"):
            self.assertEqual(open_url(link), url)
        for link in ("http://example.org", "https://[", "https://u:p@example.org", url + "&token=private"):
            self.assertIsNone(open_url(link))


class Binary(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name) / "studio"
        shutil.copytree(FIXTURE, self.repo)
        self.path = self.repo / "BINARY.md"
        self.text = self.path.read_text(encoding="utf-8")

    def write(self, text):
        self.path.write_text(text, encoding="utf-8")

    def test_online_requires_confirmed_identity_and_never_writes(self):
        from horsemen_core.binary import verify_assets
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(verify_assets(self.repo)[0]["code"], "ASSET_UNVERIFIED")
        with patch.dict("os.environ", HORSEMEN_ASSET_READER="/trusted/reader"), \
                patch("subprocess.run") as run:
            run.return_value.stdout = '{"verified":true,"revision":"38"}'
            self.assertEqual(verify_assets(self.repo)[0]["code"], "ASSET_UNVERIFIED")
            run.return_value.stdout = json.dumps(dict(verified=True, revision="38", account="studio",
                                                      store="drive", locator={"fileId": "demo47"}, kind="video"))
            self.assertEqual(verify_assets(self.repo)[0]["code"], "ASSET_CHANGED")
            self.write(self.text + "\n- **Pinned:** `37`\n")
            self.assertEqual(verify_assets(self.repo)[0]["code"], "ASSET_PIN_CHANGED")
            self.assertEqual(self.path.read_text(), self.text + "\n- **Pinned:** `37`\n")

    def codes(self, text):
        self.write(text)
        return [f["code"] for f in check_binary(self.repo, VERIFIED)]

    def asset(self, store, locator):
        return self.text.replace("drive", store).replace('{"fileId":"demo47"}', json.dumps(locator))

    def test_parse_only_flat_fields_under_assets(self):
        self.write("### unrelated\n" + self.text + """
**Title:** not a list
  - **Title:** nested
<!--
### commented
-->
~~~markdown
### example
- **Store:** miro
~~~
## Other
### ignored
""")
        entry, = parse_binary(self.path)
        self.assertEqual(entry["id"], "board-demo")
        self.assertEqual(entry["title"], "Board demo")
        self.assertEqual(entry["locator"], {"fileId": "demo47"})
        self.assertEqual(entry["revision"], "37")
        self.assertEqual(check_binary(self.repo, VERIFIED), [])

    def test_inventory(self):
        self.assertEqual(self.codes("## Assets\n\nNone\n"), [])
        for missing in ("# Binary", "## Assets\n\nUnknown", "## Assets\n"):
            self.assertEqual(self.codes(missing), ["ASSET_INVENTORY"])

    def test_fields_and_ids(self):
        for line in self.text.splitlines():
            if line.startswith("- **"):
                with self.subTest(line=line):
                    self.assertIn("ASSET_FIELD_MISSING", self.codes(self.text.replace(line, "")))
                    self.assertIn("ASSET_FIELD_DUPLICATE", self.codes(self.text + "\n" + line))
        self.assertEqual(self.codes(self.text + "\n" + self.text[self.text.index("### "):]),
                         ["ASSET_ID_DUPLICATE"])
        for old, new, code in [
            ("board-demo", "Bad slug", "ASSET_ID"),
            ("Board demo", "Unknown", "ASSET_FIELD_MISSING"),
            ("editors", "<owner>", "ASSET_FIELD_MISSING"),
            ("video", "mp4", "ASSET_KIND"),
            ("drive", "box", "ASSET_STORE"),
            ("team", "anyone", "ASSET_ACCESS"),
        ]:
            with self.subTest(new=new):
                self.assertEqual(self.codes(self.text.replace(old, new)), [code])

    def test_locator_shape_and_json(self):
        for raw in ("{", "null", "[]", '"link"', '{"fileId":"a","fileId":"b"}'):
            with self.subTest(raw=raw):
                self.assertEqual(self.codes(self.text.replace('{"fileId":"demo47"}', raw)),
                                 ["ASSET_LOCATOR"])
        for store, locator in [
            ("drive", {"fileId": "https://drive.google.com/open?id=demo47"}),
            ("drive", {"fileId": "\ud800"}),
            ("drive", {"fileId": "x", "driveId": ""}),
            ("drive", {"fileId": "x", "sheetId": True}),
            ("drive", {"fileId": "x", "sheetId": "0"}),
            ("drive", {"fileId": "x", "sheetId": -1}),
            ("figma", {"nodeId": "1:1"}),
            ("figma", {"fileKey": "x", "nodeId": 2}),
            ("miro", {"boardId": "x", "nodeId": "y"}),
            ("dropbox", {"id": "no-prefix"}),
            ("dropbox", {"id": "id:"}),
            ("onedrive", {"itemId": "x"}),
            ("pencil", {"backing": "drive", "source": {}}),
            ("excalidraw", {"backing": "miro", "source": {"boardId": "x"}}),
            ("excalidraw", {"backing": [], "source": None}),
            ("doop", {"canvasId": " ", "frameId": "frame"}),
        ]:
            with self.subTest(locator=locator):
                self.assertEqual(self.codes(self.asset(store, locator)), ["ASSET_LOCATOR"])

    def test_all_references_must_resolve(self):
        for target in ("MISSING.md", "FEATURES.md#hidden", "../FEATURES.md", "https://example.org"):
            with self.subTest(target=target):
                self.assertEqual(self.codes(self.text.replace("ANATOMY.md#sources", target)),
                                 ["ASSET_USED_BY"])
        self.assertEqual(self.codes(self.text.replace("](FEATURES", "](./FEATURES")), [])
        self.assertEqual(self.codes(self.text.replace("studio", "editors")), ["ASSET_ACCOUNT"])
        self.assertEqual(self.codes(self.text + "\n- **Derived from:** [Sketch](#missing)"),
                         ["ASSET_DERIVED_FROM"])
        for link in ("http://example.org", "https://example.org/?token=secret", "https://u:p@example.org"):
            self.assertEqual(self.codes(self.text + "\n- **Open:** " + link), ["ASSET_OPEN"])

    def test_markdown_links_respect_wrapping_and_code(self):
        wrapped = self.text.replace(", [Sources]", ",\n  [Sources]")
        self.assertEqual(self.codes(wrapped), [])
        self.assertEqual(self.codes(wrapped.replace("#sources", "#missing")), ["ASSET_USED_BY"])
        example = self.text.replace("[Export]", "`[Export]").replace("#sources)", "#sources)`")
        self.assertEqual(self.codes(example), ["ASSET_USED_BY"])
        (self.repo / "README.md").write_text('<a id="legacy"></a>', encoding="utf-8")
        self.assertEqual(self.codes(self.text.replace("ANATOMY.md#sources", "README.md#legacy")), [])

    def test_placeholder_account_is_not_an_alias(self):
        path = self.repo / "ANATOMY.md"
        path.write_text(path.read_text(encoding="utf-8").replace("studio", "<alias>"), encoding="utf-8")
        self.assertEqual(self.codes(self.text.replace("studio", "<alias>")), ["ASSET_ACCOUNT"])

    def test_freshness(self):
        for days, expected in [
            (23, []), (24, [("ASSET_DUE", "warning")]), (30, [("ASSET_DUE", "warning")]),
            (31, [("ASSET_STALE", "error")]), (-1, [("ASSET_FUTURE", "error")]),
        ]:
            with self.subTest(days=days):
                findings = check_binary(self.repo, VERIFIED + timedelta(days=days))
                self.assertEqual([(f["code"], f["severity"]) for f in findings], expected)
        local = datetime(2026, 3, 25, 1, tzinfo=timezone(timedelta(hours=7)))
        self.assertEqual(check_binary(self.repo, local), [])
        for old, new, code in [
            ("2026-03-01", "never", "ASSET_NEVER"),
            ("2026-03-01", "2026-02-29", "ASSET_VERIFIED"),
            ("2026-03-01", "20260301", "ASSET_VERIFIED"),
            ("`37`", "`unknown`", "ASSET_REVISION"),
        ]:
            self.assertEqual(self.codes(self.text.replace(old, new)), [code])

    def test_pinned_skips_age_only(self):
        pinned = self.text + "\n- **Pinned:** `37`"
        self.write(pinned)
        for days in (25, 365):
            self.assertEqual(check_binary(self.repo, VERIFIED + timedelta(days=days)), [])
        self.assertEqual(self.codes(pinned.replace("2026-03-01", "never")), ["ASSET_NEVER"])
        self.assertEqual(self.codes(pinned.replace("`37`", "`unknown`", 1)), ["ASSET_REVISION"])
        self.assertEqual(self.codes(self.text + "\n- **Pinned:** unknown"), ["ASSET_REVISION"])

    def test_unlisted_originals_and_sorted_actionable_findings(self):
        (self.repo / "README.md").write_text("""# Getting started
[Video](https://drive.google.com/file/d/demo47/view?usp=sharing)
https://drive.google.com/drive/folders/demo470
<https://docs.google.com/document/d/brief/edit>
![Frame](https://www.figma.com/design/screen/App?node-id=1-2)
https://www.dropbox.com/scl/fi/key/demo.mp4?rlkey=private
https://1drv.ms/x/s!short
https://onedrive.live.com/?cid=drive&id=item
https://example.sharepoint.com/:w:/s/design/file
https://miro.com/app/board/sample/
https://doop.design/c/example?frame=demo
[PR](https://github.com/example/demo/pull/10)
https://example.com/drive.google.com/file/d/demo/view
https://www.figma.com/community
https://miro.com/blog/how-to
https://www.dropbox.com/help
`https://doop.design/c/inline-example`
""", encoding="utf-8")
        self.write(self.text.replace("video", "movie"))
        findings = check_binary(self.repo, VERIFIED)
        self.assertEqual([(f["path"], f["line"], f["code"]) for f in findings],
                         [("BINARY.md", 8, "ASSET_KIND")] +
                         [("README.md", n, "ASSET_UNLISTED") for n in range(3, 12)])
        for f in findings:
            self.assertEqual(set(f), {"repo", "path", "line", "severity", "code", "message", "fix"})
            self.assertEqual((f["repo"], f["severity"]), ("studio", "error"))
            self.assertTrue(f["message"] and f["fix"])
        self.assertIn("board-demo (studio)", findings[0]["message"])
        self.assertNotIn("private", str(findings))

    def test_existing_entries_match_by_provider_id_and_selector_or_open(self):
        for store, locator, link, other in [
            ("drive", {"fileId": "book", "sheetId": 0},
             "https://docs.google.com/spreadsheets/d/book/edit#gid=0", "#gid=2"),
            ("figma", {"fileKey": "design", "nodeId": "1:2"},
             "https://figma.com/file/design/Test?node-id=1-2", "?node-id=1-3"),
            ("miro", {"boardId": "demo=", "itemId": "note"},
             "https://miro.com/app/board/demo%3D/?moveToWidget=note", "?moveToWidget=other"),
            ("doop", {"canvasId": "art", "frameId": "card"},
             "https://doop.design/c/art?frame=card", "?frame=poster"),
            ("onedrive", {"driveId": "d", "itemId": "i"},
             "https://onedrive.live.com/?cid=d&id=i", "?cid=e&id=i"),
            ("pencil", {"backing": "drive", "source": {"fileId": "sketch"}},
             "https://drive.google.com/open?id=sketch", "?id=copy"),
        ]:
            with self.subTest(store=store):
                target = self.repo / "DESIGN.md"
                target.write_text(link, encoding="utf-8")
                self.assertEqual(self.codes(self.asset(store, locator)), [])
                target.write_text(link.split(other[0])[0] + other, encoding="utf-8")
                self.assertEqual(self.codes(self.asset(store, locator)), ["ASSET_UNLISTED"])
        share = "https://www.dropbox.com/scl/fi/share/demo.png"
        target.write_text("[Poster](" + share + ")", encoding="utf-8")
        self.assertEqual(self.codes(self.asset("dropbox", {"id": "id:poster"}) +
                                    "\n- **Open:** [Poster](" + share + ")"), [])


class FetchPlans(unittest.TestCase):
    def plan(self, store, locator, kind="file"):
        steps = fetch_plan({"store": store, "locator": locator, "kind": kind})
        json.dumps(steps)
        return steps

    def test_drive_metadata_then_media_or_native_export(self):
        asset, = parse_binary(FIXTURE / "BINARY.md")
        metadata, media = fetch_plan(asset)
        self.assertEqual((metadata["api"], metadata["method"], metadata["path"]),
                         ("Drive v3", "GET", "/files/demo47?supportsAllDrives=true&fields="
                          "id,name,mimeType,trashed,version,modifiedTime,webViewLink,driveId"))
        self.assertEqual(media["path"], "/files/demo47?supportsAllDrives=true&alt=media")
        for kind, mime in [("doc", "wordprocessingml.document"), ("sheet", "spreadsheetml.sheet"),
                           ("deck", "presentationml.presentation")]:
            steps = self.plan("drive", {"fileId": "a/b"}, kind)
            self.assertTrue(steps[0]["path"].startswith("/files/a%2Fb?"))
            self.assertEqual(steps[1]["when"], "media or Office")
            self.assertEqual(steps[2]["path"], "/files/a%2Fb/export?mimeType=application%2Fvnd."
                             "openxmlformats-officedocument." + mime)
            self.assertEqual(steps[3]["path"], "/files/a%2Fb/export?mimeType=application%2Fpdf")

    def test_drive_tab_and_folder(self):
        _, tab, values = self.plan("drive", {"fileId": "book", "sheetId": 0}, "sheet")
        self.assertEqual((tab["api"], tab["action"], tab["sheetId"]), ("Sheets v4", "spreadsheets.get", 0))
        self.assertEqual(values["action"], "values.get")
        self.assertIn("quoted", values["range"])
        _, folder = self.plan("drive", {"fileId": "f", "driveId": "d"}, "folder")
        self.assertEqual(folder["action"], "files.list")
        self.assertEqual(folder["params"]["q"], "'f' in parents and trashed=false")
        self.assertTrue(folder["params"]["includeItemsFromAllDrives"])
        self.assertEqual(folder["params"]["driveId"], "d")
        self.assertTrue(folder["paginate"])

    def test_figma_and_miro(self):
        steps = self.plan("figma", {"fileKey": "k", "nodeId": "1:2"})
        self.assertEqual([s["path"] for s in steps], [
            "/files/k?depth=1", "/files/k/nodes?ids=1%3A2", "/images/k?ids=1%3A2&format=png"])
        self.assertIn("non-null", steps[1]["action"])
        self.assertIn("immediately", steps[2]["action"])
        self.assertEqual(self.plan("figma", {"fileKey": "k"})[1]["path"], "/files/k")
        board = self.plan("miro", {"boardId": "b=", "itemId": "i/1"})
        self.assertEqual(board[0]["path"], "/boards/b%3D")
        self.assertEqual(board[1]["path"], "/boards/b%3D/items/i%2F1")
        self.assertIn("editable", board[2]["action"])
        self.assertEqual(self.plan("miro", {"boardId": "b"})[1]["paginate"], "cursor")

    def test_dropbox_and_graph(self):
        loc = {"id": "id:demo"}
        meta, download = self.plan("dropbox", loc)
        self.assertEqual((meta["method"], meta["path"], meta["body"]),
                         ("POST", "/files/get_metadata", {"path": "id:demo"}))
        self.assertEqual(download["host"], "content")
        self.assertEqual(download["path"], "/files/download")
        self.assertEqual(json.loads(download["headers"]["Dropbox-API-Arg"]), meta["body"])
        self.assertEqual([s["path"] for s in self.plan("dropbox", loc, "folder")[1:]],
                         ["/files/list_folder", "/files/list_folder/continue"])
        graph = {"driveId": "d", "itemId": "i"}
        meta, download = self.plan("onedrive", graph)
        self.assertEqual(meta["path"], "/drives/d/items/i")
        self.assertEqual(download["path"], "/drives/d/items/i/content")
        self.assertIn("without forwarding credentials", download["action"])
        children = self.plan("onedrive", graph, "folder")[1]
        self.assertEqual((children["path"], children["paginate"]), ("/drives/d/items/i/children", "@odata.nextLink"))

    def test_canvases_fetch_backing_first_and_verify_selection(self):
        locator = {"backing": "onedrive", "source": {"driveId": "d1", "itemId": "i7"}, "elementId": "n2"}
        steps = self.plan("pencil", locator, "canvas")
        self.assertEqual(steps[1]["path"], "/drives/d1/items/i7/content")
        self.assertEqual([s["action"] for s in steps[2:4]], ["open_document", "batch_get"])
        self.assertEqual(steps[-1]["elementId"], "n2")
        drawing = self.plan("excalidraw", locator, "canvas")
        self.assertIn("import", drawing[2]["action"].lower())
        self.assertEqual(drawing[-1]["elementId"], "n2")
        manual = self.plan("doop", {"canvasId": "a/b", "frameId": "f&1"}, "canvas")
        self.assertEqual(manual[0]["url"], "https://doop.design/c/a%2Fb?frame=f%261")
        self.assertIn("manual", manual[-1]["action"])
        self.assertIn("revision", manual[-1]["action"])
        with self.assertRaises(ValueError):
            self.plan("pencil", {"backing": "doop", "source": {"canvasId": "x"}})
