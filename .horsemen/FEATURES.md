# Features

## Start

Install the [v3 CLI](../README.md#quick-start). Start in a plain folder or
Git repository with one checkout per product. Examples use a fictional workspace, Farm,
with a child named `pear`. Replace these names with yours.

## Features

### Start a workspace

1. In the master, run `horsemen init --workspace . --dry-run`. Give the ID, display name, GitHub owner and vision.
2. Review proposed paths and ownership conflicts. Repeat without `--dry-run`.
3. Complete the shared Vision, Anatomy and Binary prompts. Review each child’s membership before committing it there.

**Result:** Open `.horsemen/rollup.md` for the latest day in each product. The last link printed is the hosted workspace address.

**Example:** In an existing Git master with a `pear/` checkout, run:

```sh
horsemen init --workspace . --id farm --name Farm --owner example --vision "We help growers sell locally."
git check-ignore pear
horsemen
```

Git prints `pear`. The refresh prints `No changes.` and `https://horsemen.forsvn.com/example/~farm`.
If you add Git to an existing workspace yourself, run `horsemen` before staging files.

**Tip:** The default clock is Asia/Ho_Chi_Minh. Use `--timezone UTC` at setup to change it. If AGENTS.md is linked, paste the printed block in its target yourself. To keep a personal checkout in the master without an owner error, list its path in `.horsemen/workspace.json`, for example `"external": ["dotfiles"]`. Horsemen then skips it.

**Limits:** Horsemen never initializes Git, creates a remote or stages files. Only a Git master gets a managed child block in `.gitignore`. Keep the local index and roll-up out of commits. Run `horsemen check` before committing: ignore rules cannot remove tracked files or gitlinks. Follow the reported fix in the master. Commit each product separately. Ambiguous origins and other owners are excluded from membership. The hosted site needs committed memberships and a compatible deployment.

### Open the Library

1. Run `horsemen open` in the master, or anywhere inside it. Your browser opens <http://127.0.0.1:8788/library/>.
2. Expand a project in the tree on the left. Select a document.
3. Press `t` to choose a theme. **All projects** applies it to the workspace, and **Only Pear** keeps it for the project you are in. **Mix** gives each document the theme that suits it.

**Result:** Every document of every project, set as a gazette, a manifesto, a magazine, a diary, a blueprint, a transit map, a cartridge game, teletext, a codex, a star atlas, a case file or a field guide. The facts, links and diagrams are the same in each one.

**Example:** `horsemen open --demo` shows the fictional Farm without a master. `horsemen open --port 8800 --no-browser` prints the address only.

**Tip:** Press `/` or Command+K to search every document, `,` and `.` for the next theme, `[` and `]` for the next project, the left and right arrows for documents, `n` for the next new entry and `?` for all keys. In Teletext, type a 3-digit page number.

**Limits:** Local and read-only, on loopback. Themes and read marks stay in one browser. An unindexed folder of checkouts opens too, without a roll-up.

### Read as an agent

1. Run `horsemen ls` for the projects and their documents.
2. Run `horsemen read pear/progress` for a document, or `horsemen read pear/anatomy#run` for one section.
3. Run `horsemen find offline` to search all of them, or `horsemen vault pear` to list the originals outside Git.

**Result:** Each command prints text, or JSON with `--json`. All four work from any folder inside the master. A path that `ls` or `find` prints also works in `read`.

**Example:** Register the same four reads as MCP tools in your agent's settings:

```json
{"mcpServers": {"horsemen": {"command": "horsemen", "args": ["mcp", "--root", "/path/to/master"]}}}
```

**Tip:** A project alone works too: run the commands inside it without a master.

**Limits:** Read-only. The server speaks stdio, opens no port and reads only the documents. To change a document, edit the file.

### Add a product

1. Place the checkout inside the master. Verify its origin.
2. Run `horsemen add pear --dry-run`, then repeat without the flag.

**Result:** The index and roll-up include Pear. Its color and ID travel with the checkout.

**Example:** `horsemen add pear --color '#287547'` sets a unique color or reports a conflict.

**Tip:** Use `--id pear` to name a new product. Run `add` after verifying a moved checkout.

**Limits:** Existing IDs are permanent. Use a relative path without symlinks.

### Initialize child records

1. Check for old records. If present, use migration instead.
2. Run `horsemen init --product pear` and fill each prompt from owner input or evidence.

**Result:** Only missing records are created. Existing README and release history survive.

**Example:** `horsemen init --product pear --dry-run` lists missing templates.

**Tip:** Ask the owner for the promise and a real trade-off before editing Vision.

**Limits:** Templates are drafts. They fail checks until you replace the prompts.

### Migrate a product

1. Save any edits to migration targets. Run `horsemen migrate pear`. It converts v2 records, if there are any, and moves the documents into `.horsemen/`.
2. Check the source commit, planned files, link changes and review gaps. Resolve conflicts first. A gap that says a file may open a moved record names code to check by hand.
3. Run `horsemen migrate pear --apply`. Review the diff, fill the gaps, check the child and commit it separately.

**Result:** One `.horsemen/` folder holds the documents, and every relative link follows. For v2 records, FEATURES replaces USAGE, dated days replace the old queue, and off-Git originals get BINARY entries for verification.

**Example:** `horsemen migrate --all` previews indexed children and reports conflicts separately.

**Tip:** Repeat the preview. A converted product says `No changes.` Refresh the master with `horsemen`.

**Limits:** A dirty target or conflicting destination blocks that product. Review gaps need a person. See the [migration guide](../horsemen/references/migrate.md).

### CLI

1. Run `horsemen check pear` to check a product or `horsemen check` for the master.
2. Follow each file and line to the suggested fix. Repeat after editing.

**Result:** Exit 0 means clean or warnings only, 1 means findings, and 2 means a bad invocation or unreadable root.

**Example:** `horsemen check --all --json` prints a sorted array of findings. A clean run prints `[]`.

**Tip:** `horsemen update pear` lists evidence gaps for review. `horsemen` inside Pear prints its handoff and record links.

**Limits:** Offline checks do not prove delivery, current access or the owner’s intent.

### Agent skill

1. Copy the [skill](../horsemen/) into your agent’s skills folder. Start the session in the master.
2. Read the roll-up and workspace vision, then the chosen child’s newest day.
3. Edit changed facts. Merge today’s results into one entry with proof. Check the child, then run `horsemen` in the master.

**Result:** The next reader sees the new handoff without searching chat.

**Example:** `horsemen rollup` rebuilds the indexed handoffs. A second run reports `No changes.` if the files match.

**Tip:** `horsemen update` in the master also discovers new children.

**Limits:** The skill gives instructions. It cannot run a session or commit for you.

### Viewer

1. Run `horsemen serve` and open <http://127.0.0.1:8787>.
2. Open the workspace. Select **Blocked** or **Missing records**, then choose a product.
3. Open a record, or use **Jump** to find a heading. Refresh after edits.

**Result:** You see local working files, including uncommitted changes.

**Example:** `horsemen serve --port 8790` prints the loopback URL on port 8790.

**Tip:** On a [hosted instance](../worker/README.md), sign in with GitHub. Use `/example/~farm` for Farm or `/example/pear` for Pear.

**Limits:** Both viewers are read-only. Hosted records come from accessible default branches. Shared master files stay local.

### Read the Press

1. Run `horsemen press` in the master and open <http://127.0.0.1:8788/press/home/>.
2. Open a closet. Pick a medium: **Gazette** (what shipped), **Manifesto** (vision and decisions), **Diary** (next and blocked), **Blueprint** (stack and sources) or **Magazine** (features).
3. Select **Mark read** to cross an item out. Select **Next unread** or press `n` until the bar says **You are current**.

**Result:** Every product's records read as one newsstand. Unread counts show on closet doors and media tabs.

**Example:** `horsemen press --demo` opens the fictional Farm workspace without a master. `horsemen press --capture` first screenshots each product's public pages with `agent-browser` into `.horsemen/shots/`.

**Tip:** Press `/` to switch closets, `[` and `]` for the previous or next closet, `1`–`5` for media and `?` for all keys. On a phone, the media sit in a bottom tab bar.

**Limits:** Local only, on loopback. Read marks stay in one browser. Screenshots show only pages linked in records that answer without sign-in. Relative record links open on GitHub.

### Try a shipped change

1. Open a product’s **Diary** and select **Try it** for the outcome.
2. Follow the steps and compare the result with the linked proof.

**Result:** A feature link opens its task. A live link opens the published action.

**Example:** `horsemen serve` starts the viewer. In Horsemen’s diary, the December 13 link opens [Start a workspace](#start-a-workspace).

**Tip:** Open Changelog to distinguish a preview from a release.

**Limits:** A merge alone does not prove deployment. Historical tasks may have [retired](../CHANGELOG.md#unreleased).

### Find an original

1. Open **Binary**, search by title or use, then choose **Open original** or **Copy recipe**.
2. Match the named account in Anatomy and verify the exact target before using it.

**Result:** You can find the editable source and see when someone last checked it.

**Example:** `horsemen check pear --online` reports unverified entries when no authorized reader is configured.

**Tip:** Use `horsemen update pear --verify-assets` to review changed revisions. Record only confirmed dates and revisions. See the [reader contract](ANATOMY.md#run).

**Limits:** Offline evidence expires after 30 days unless pinned. Provider access is separate. The CLI never renews a date automatically.

### Design and taste

1. Look up the surface in [Design](DESIGN.md#surface-map). Follow the code and original links.
2. Compare the production rule with the owner’s evidence before proposing a change.

**Result:** You can tell a preference from a rule that applies today.

**Example:** `horsemen check pear` reports a surface with two production versions.

**Tip:** Use [05 Bauhaus](BINARY.md#05-bauhaus) for the selected direction.

**Limits:** The check validates structure. The owner decides which preferences become rules.
