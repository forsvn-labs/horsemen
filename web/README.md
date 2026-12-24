# Workspace viewer

Read a master workspace, open a product and follow a diary entry to its
proof. The local server reads working files, including uncommitted edits.
The [hosted viewer](../worker/README.md) reads GitHub default branches.

## Local preview

From a Horsemen checkout, with Python 3.10+ and Git:

```sh
python3 scripts/serve_gui.py --workspace /path/to/master
```

Open <http://127.0.0.1:8787>. Use `--port 8790` to change ports. Refresh
after edits. Stop the server with Ctrl+C.

Choose a plain or Git master with `.horsemen/workspace.json`. If the index
is missing, run `horsemen init --workspace .` there first. The viewer
uses a dry-run roll-up. It never initializes a repository or writes records.

## Read the workspace

1. Open the workspace. Its shared Vision, Anatomy and Binary links come
   from the local master. Missing or mismatched checkouts show as unavailable.
2. Filter Products by **Blocked** or **Missing records**. The filter stays
   in this tab. Select a product for its mission, handoff and record links.
3. Choose **Diary**, then **Try it** to open the linked feature. Use Jump
   (Ctrl+K or Command+K) to find a record or heading.
4. Open **Anatomy** for the system diagram. Select **View code** for the
   source. A diagram that fails to render still shows the Mermaid code.
5. Open **Binary**, search by asset or use, then select **Copy recipe** or
   **Open original**. The provider checks access. Verification is a recorded
   observation, not a live request.

Legacy products show `horsemen migrate`. Incomplete products need
`horsemen init --product /path/to/child` to create missing records.
Only the eight core records count toward coverage. Decisions are optional.

## Implementation and checks

[Catalog](catalog.js) groups memberships and projects the records.
[Viewer](viewer.js) renders both readers. [Markdown](markdown.js) escapes
source HTML. [Media](media.js) draws strict Mermaid diagrams and loads
registered repository images as blobs. Remote images remain links.
See [Design](../.horsemen/DESIGN.md) for the approved frames and font license.

With Node and `agent-browser` installed, run from the repository root:

```sh
node --test worker/test/catalog.test.js tests/test_gui_media.cjs
python3 -B scripts/test_catalog_e2e.py --output /private/tmp/horsemen-v3-e2e/
```

The browser check uses disposable fictional checkouts and writes full-page
screenshots outside the repository at 1440px and 390px.
