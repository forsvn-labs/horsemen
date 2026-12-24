# Horsemen v3: one workspace, many products

Product specification · Proposed contract · Information architecture only

## Direction

Horsemen runs a master workspace: one folder, such as `~/agents-forsvn`,
that holds every child repo of a master project. The owner and their agents
orchestrate almost all work from that folder. Horsemen keeps the whole
workspace current, and it is applied to the master workspace itself.

The v2 idea of Horsemen as a per-repo tool is retired. A child repo still
keeps its own records, because they travel with its code, but no flow
starts from a single repo. v2 records are only migration input. The v2
canvas workspace is not part of v3.

## Problem and success test

The owner sits in a master folder of products. Which one needs help today?
What can customers use? Where is the editable original? Today the owner
opens each repo, rebuilds the day from old chats, and guesses which account
opens a link. A clean record check can still miss a whole service.

**Success:** run `horsemen` in the master folder. Every child repo appears,
even one with no records. An agent that starts a session in the master
folder reads the roll-up first, picks the right child, does the work, and
leaves the child records and the roll-up current. From the hosted workspace,
open a blocker, try the affected feature, and find its original without
searching chat. Adding an undocumented tool or losing an asset produces a
specific, actionable check failure.

## Master workspace

Horsemen is a framework. It never owns a master project. A master project
is a folder of child Git repos, such as `~/agents-forsvn/`, the IPSE folder
or the Katalon folder. The owner runs `horsemen` in a master folder whenever
they want to. Until then, Horsemen does not touch the folder.

The owner can use a separate Git repo for the master or keep a plain folder.
Horsemen never initializes Git, creates a remote, stages files or moves a child. Each child
repo owns its own records and states which master project it belongs to, so
membership travels with the code.

| Master project | GitHub owner of its children |
| --- | --- |
| FORSVN | `forsvn-labs` |
| IPSE | `hungv47` |
| Katalon | `hungv47` |

```text
agents-forsvn/                    master folder
  .git/                           optional, created by the owner
  .gitignore                      managed child rules only in a Git master
  .horsemen/
    workspace.json                written only when the owner runs horsemen
    rollup.md                     generated
    VISION.md  ANATOMY.md  BINARY.md   shared records, created only on request
    projects/                     local links, one for each child's .horsemen/
      conquistador -> ../../conquistador/.horsemen
  conquistador/                   child repo
    .git/
    README.md  CHANGELOG.md       GitHub and release tools read these here
    .horsemen/
      product.json                declares workspace membership and color
      VISION.md  PROGRESS.md  FEATURES.md  ANATOMY.md  BINARY.md  DESIGN.md
      DECISIONS.md                optional
  nook/
    .git/  …                      same product contract
```

### One folder

`.horsemen/` holds every document of a project, and a master has the same
folder. There are 6 required documents, 1 optional one, and no others, so a
person can catch up in one sitting. BINARY.md is the vault: it maps
originals that live outside Git. The rule for finding a document is one
function (`horsemen_core/layout.py`, and `paths` in `web/catalog.js`): if any
document is in `.horsemen/`, the whole set is; otherwise the root is still
read, and `check` asks for the move.

README.md and CHANGELOG.md stay in the root, where GitHub and release tools read
them. DESIGN.md leaves one link in the root for design tools. The link is not a
second copy.

`.horsemen/projects/` holds relative links to each child's folder, so a file
browser or an agent opens every project's documents from the master. The
links, the index and the roll-up are local. In a Git master
`.horsemen/.gitignore` keeps them out, and the shared records can be committed.

### Membership contract

Each child declares membership in `.horsemen/product.json`, committed in
that child. The hosted viewer groups repos by this file, so two master
projects with the same GitHub owner (IPSE and Katalon) stay separate.

```json
{
  "version": 3,
  "id": "conquistador",
  "name": "Conquistador",
  "workspace": {"id": "forsvn", "name": "FORSVN", "owner": "forsvn-labs"},
  "color": "#2b679e"
}
```

- `id` is a permanent lowercase ASCII slug, unique in its workspace.
  `workspace.id` is a permanent slug. `workspace.owner` is the GitHub
  account that owns the children. The viewer reads only repos of that owner
  whose `product.json` names the same `workspace.id`.
- Color: the first 24 bits of `SHA-256(workspace.id + ":" + id)` as
  `#rrggbb`. On collision inside the workspace, try `id:1`, and so on. Persist
  the result. The owner can set a unique replacement. Always show names next
  to colors.

### Local index

`.horsemen/workspace.json` is a local, untracked convenience for one
machine. It lists discovered children with their relative paths. It is not
the source of truth: rebuild it at any time from the children's
`product.json` files.

```json
{
  "version": 3,
  "id": "forsvn",
  "name": "FORSVN",
  "owner": "forsvn-labs",
  "timezone": "Asia/Ho_Chi_Minh",
  "children": [
    {"id": "conquistador", "path": "conquistador", "github": "forsvn-labs/conquistador"},
    {"id": "nook", "path": "nook", "github": "forsvn-labs/nook"}
  ]
}
```

- Discovery skips the master's `.git` and walks directories in lexical order. It detects child `.git`
  directories and files, verifies that each one is its own worktree root,
  and stops at that boundary. It skips Git internals, dependency and build
  caches, bare repos and symlinks. It reports unreadable subtrees, groups
  linked worktrees by their common Git directory, and flags separate clones
  of one remote.
- In a Git master, refresh writes sorted, root-relative child directory rules
  between `# horsemen:children:start` and `# horsemen:children:end` in `.gitignore`.
  Keep other bytes intact. Check for tracked children (files or gitlinks) and
  missing or overridden ignores. Never commit children in the master.
- `path` is a relative POSIX directory inside the master folder. Reject
  absolute paths, `..`, symlink escapes and case-folded duplicates. `github`
  is `owner/repo` or `null` for a local-only repo. Never store raw remote
  URLs.
- A child whose remote owner differs from the workspace owner is reported,
  not adopted. A changed origin, an ambiguity or a missing checkout needs
  reconciliation. Never silently remove, retarget or recolor a product.
- The first run in a master folder creates the workspace VISION, ANATOMY
  and BINARY there from the shared templates, and asks the owner for the
  workspace vision. Later runs keep them and the roll-up current. They are
  plain local files. Horsemen commits nothing in the master folder.
- Horsemen adds a short managed block to the master folder's `AGENTS.md`
  (create it if missing), between `<!-- horsemen:start -->` and
  `<!-- horsemen:end -->`. The block tells every agent session to read
  `.horsemen/rollup.md` first and to keep child records and the roll-up
  current. Horsemen never changes text outside the block.

### Roll-up

Generate one row per child: name and color, record state (`v3`, `legacy`,
`incomplete`, `missing`), latest day, shipped outcome, next action, blocker,
proof, and links to the product and its records. Show blocked products first,
then the most recent day, then the ID. Show totals by state and the number
blocked. Use the newest diary section, not Git activity. A complete
eight-file set with the diary format is v3. USAGE plus the other three old
records is `legacy` and needs `horsemen migrate`. No records means missing. Any other partial set is
incomplete. Mark unknown values as unknown, never as "clear".

Local runs rebuild `.horsemen/rollup.md` from working files with relative
links. Replace the file atomically, and only when its content changes. A
missing checkout keeps its row, but not its old claims. The hosted viewer
computes the same projection at read time from the default-branch commits
that the reader can access. It shows only children that the signed-in reader
may read.

## Records

The linked templates define exact headings and repeated fields. Replace
placeholders with evidence. Use `None` for a verified empty collection and
`Unknown` for a gap; unknown required facts fail checks. No word quotas.
The three shared templates work at either scope. A product must describe
its own use of shared accounts and assets so it works without its parent.

| Record and template | Purpose, voice and required content |
| --- | --- |
| [VISION](templates/VISION.md) | The owner's manifesto, in “we.” Who we serve, the future we want, our mission and a choice that costs us something. Write for the person who feels the problem. Cut any sentence that could describe any company. |
| [ANATOMY](templates/ANATOMY.md) | Operator's map. Stack, code map, connections, run instructions, accounts, sources. Name every tool, integration, account and job, including manual work. Draw the journey from user action to outcome, then the supporting systems in Mermaid. |
| [BINARY](templates/BINARY.md) | Asset directory. One stable entry per off-Git original or independently used export. Say what to open, why, who can fetch it and how to know it is current. |
| [DESIGN](templates/DESIGN.md) | Rules for what ships. Production tokens, overview, colors, typography, layout, components, do's and don'ts, versions and surface map. Evidence-backed taste stays distinct from rules. |
| [PROGRESS](templates/PROGRESS.md) | Warm daily letter to a teammate. Shipped, effect on people, next, blocked, proof. Explain the experience without implementation terms. |
| [FEATURES](templates/FEATURES.md) | Task playbook. Start, then every shipped feature: steps, result, screenshot or runnable example, tip and limits. Use direct verbs. Replaces USAGE. |
| [README](templates/README.md) | Public front door. What it does and for whom, quick start, record links, contribution and license terms. Preserve ecosystem-specific setup. |
| [CHANGELOG](templates/CHANGELOG.md) | Release notes. Unreleased work, then dated versions or releases, newest first. Group user-visible changes and link the release evidence. |
| [DECISIONS](templates/DECISIONS.md) | Optional: keep dated choices, owners, reasons, discussions and affected work together because a choice can govern several records. |

Fold TASTE into DESIGN because a preference needs its evidence beside the rule it may become.

**Diary.** One `## YYYY-MM-DD` per active day in workspace time . Merge same-day contributions. No idle-day
entries, truncation or invented releases. “Nothing shipped today” is valid.
Link proof per outcome; a merged PR proves a merge, a release or live check
proves delivery. Add **Try it** to the exact feature or live action for each
user-facing shipment. Carry unresolved blockers forward; use `None` only
when clear. The latest day is the current handoff. A linked issue list can
hold uncommitted ideas. Keep history in place.

**Features.** Use one unique task heading per feature, including commands,
APIs and settings. Compare with actual entry points during update. Keep small,
sanitized screenshots in `docs/screenshots/<feature-slug>.webp` (≤250 KiB
each). Put larger images, recordings and editable originals in BINARY.
Give every image alt text or a descriptive asset link. A command example
must show the expected result. Update references on rename; link retired
tasks to the release explaining the change.

**Design.** Follow the [existing DESIGN.md standard](../../horsemen/references/design.md):
open-format YAML tokens, matching CSS names, one rule per line, exactly one
production version per shipped surface. Other statuses: `candidate`, `retired`.
Link frames through BINARY and code through the surface map. Preserve Doop
originals, page names and font licenses. Support other canvases without moving
the original. For a text-only product describe its output and interaction
rules; use empty token maps and explain inapplicable visual sections.

## ANATOMY coverage

Use the template's Markdown tables. A stack row has a canonical `type:name`,
major or range (or `managed`), job, and linked source. Give each account a
safe alias, service ID, role, access route and credential **name** or vault
reference. Include separate environments, owners and manual tools. Each
connection names caller, destination, data/action and account alias or `none`.
Use labeled Mermaid edges, including external services; split large flows by
job. Sources links to BINARY IDs, upstream documentation and decisions.

`horsemen check` scans the selected Git tree plus non-ignored new files,
recursively across packages, stopping at child boundaries. Parse data, never
run project code. Use the same versioned detector rules locally and in CI.

| Evidence | Emit |
| --- | --- |
| `package.json`, workspace manifests, `bun.lock`, npm/pnpm/Yarn locks | Direct, dev, optional and peer package IDs, runtimes, managers and script executables. Resolve lock roots and aliases. |
| `pyproject.toml`, `requirements*.txt`, Python locks, `Cargo.toml`/`Cargo.lock`, `go.mod`/`go.sum` | Build tools, direct dependencies including extras, dev groups, renamed crates and module replacements; language/runtime IDs. |
| `Dockerfile*`, Compose, `.github/workflows/*`, scripts, Makefiles | Base images, services, actions, reusable workflows, installers and invoked tools. |
| `wrangler.toml`, `wrangler.json[c]`, deployment config, `.env.example`, MCP JSON/TOML | Hosts, binding types, known provider variable prefixes, MCP server names, binaries and service hosts. Inspect names only for credentials. |

1. Normalize by ecosystem (e.g. Python package separators and case, scoped
   npm names intact, action refs split from versions). Map known aliases
   such as `tsc` → `npm:typescript`. Deduplicate IDs and retain all source
   paths, lines and versions. Record every directly used tool. For purely
   transitive packages require a linked lockfile inventory per workspace;
   promote any directly invoked or imported package to an individual row.
2. Compare IDs by exact match, never prose search. Fail on any uncovered
   detection, missing linked inventory, incompatible documented major,
   unmapped account reference or unparsed supported manifest. Ambiguous
   signals need an explicit source, token and reason in `## Detection notes`
   mapping to an existing ID or proving a non-tool (e.g. test fixture).
   No wildcard exclusions or suppressions of real tools. Warn on stale notes.
3. **Acceptance examples:** Conquistador's root `package.json` requires
   `npm:jose`, `npm:pele` and `runtime:node`. Nook's `app/package.json`
   requires `npm:react` and `npm:@playwright/test`; `app/wrangler.jsonc`
   adds `service:cloudflare-workers`. A root-only scan fails this test.
   Removing React's row yields `TOOL_MISSING npm:react app/package.json:53`
   pointing to `ANATOMY.md#stack`, even if a diagram mentions React.

The scanner proves coverage of detected evidence, not completeness of human
knowledge. During update, reconcile vendor licenses, imports, dashboards,
manual tools and account lists with an operator. Never infer an active
subscription or deployment from an installed package.

## BINARY: find the original

Track product material outside Git: research, spreadsheets, docs, decks,
folders, PNGs, video, MP3s, audio masters, design canvases and exports.
Do not inventory customers' files, credentials or reproducible build output.
The provider owns the bytes and permissions. Git owns the map.

### Entry contract

Under `## Assets`, each `### <id>` starts one entry. Parse Markdown headings
and a flat list of **Field:** values, not arbitrary paragraphs. Required
keys occur once. Only `Locator` is inline JSON; everything else reads as
ordinary Markdown. The heading is the stable GitHub anchor. For example:

```markdown
### board-export-demo

- **Title:** Export a board in 30 seconds
- **Kind:** video
- **Store:** drive
- **Locator:** `{"fileId":"exampleFile47"}`
- **Owner:** product-education
- **Account:** studio-drive
- **Access:** team
- **Purpose:** Show where the downloaded board appears.
- **Used by:** [Export a board](FEATURES.md#export-a-board)
- **Verified:** 2026-12-10
- **Revision:** `37`
```

- `id`: immutable unique slug. Change titles freely. `Kind`: `doc`, `sheet`,
  `deck`, `folder`, `image`, `video`, `audio`, `canvas`, `archive` or `file`.
  A real `.xlsx` is `sheet`, regardless of store. Use separate entries for
  a source and a published derivative; optional `Derived from` links the source.
- `Store` selects the table below. `Locator` contains provider identifiers
  as nonempty strings (except numeric Sheets `sheetId`, which may be zero),
  never just a share URL. Optional `Open` is a canonical HTTPS link without
  secrets. Derive it when possible. `Owner` is the steward role; `Account`
  resolves to an ANATOMY alias. `Access`: `public`, `team`, `restricted` or
  `owner`. Access describes the intended audience, never grants permission.
- `Purpose` says which task needs the asset. `Used by` lists one or more
  working record/feature links. Link back with `[Demo](BINARY.md#board-export-demo)`.
  Index a folder as one collection with scope in Purpose. Give any referenced
  member its own ID. For shared assets repeat the same stable locator in
  each consuming repo; deduplicate by store, locator and selector in the viewer.
- `Verified` is the UTC date an authorized reader last resolved the exact
  target, or `never`. `Revision` is the observed version, ETag, provider
  modification time or content hash. For unversioned folders hash the sorted
  immediate member IDs and revisions. Use `unknown` until verified. Optional
  `Pinned` fixes the required revision for release proof. Replacing a file
  for the same job resets verification; a different job gets a new ID.

### Fetch contract

Resolve the alias in ANATOMY and use that account's authorized, read-only
client. Encode IDs as path segments. Inspect metadata first, check identity,
kind and selector, then fetch only what the task needs. Do not commit fetched
bytes, signed URLs or tokens. Paths below are relative to each provider API.

| Store / locator keys | Resolve and fetch |
| --- | --- |
| `drive` · `fileId`, optional `driveId`, `sheetId` | Drive v3 `GET /files/{fileId}?supportsAllDrives=true&fields=id,name,mimeType,trashed,version,modifiedTime,webViewLink,driveId`. For media or Office files repeat with `alt=media`. Export native Docs, Sheets, Slides via `/files/{fileId}/export?mimeType=…` as DOCX, XLSX, PPTX or PDF using the target MIME type. For a tab resolve `sheetId` via Sheets v4 `spreadsheets.get`, then `values.get` with the quoted tab and range. For folders paginate `files.list` with `'<fileId>' in parents and trashed=false`, adding shared-drive flags when applicable. |
| `figma` · `fileKey`, optional `nodeId` | Figma v1 `GET /files/{fileKey}?depth=1` for version; `/files/{fileKey}/nodes?ids={nodeId}` for a frame. Check the node is non-null. Render via `/images/{fileKey}?ids={nodeId}&format=png`; consume the temporary URL immediately. Without a node fetch `/files/{fileKey}`. |
| `miro` · `boardId`, optional `itemId` | Miro v2 `GET /boards/{boardId}`, then `/boards/{boardId}/items/{itemId}` or paginate `/boards/{boardId}/items` by cursor. Open the board in Miro for the editable original. |
| `dropbox` · `id` including `id:` prefix | Dropbox API v2 `POST /files/get_metadata` with `{"path":"id:…"}`. Read `rev` for files. Use the content host `POST /files/download` with the same JSON in `Dropbox-API-Arg`; for folders call `files/list_folder` then `list_folder/continue`. |
| `onedrive` · `driveId`, `itemId` | Microsoft Graph v1.0 `GET /drives/{driveId}/items/{itemId}` for metadata and `eTag`. Append `/content` and follow the temporary download redirect without forwarding credentials, or `/children` and follow `@odata.nextLink` for folders. |
| `pencil`, `excalidraw` · `backing`, `source`, optional `elementId` | `backing` is `drive`, `dropbox` or `onedrive`; `source` is that row's locator. Download the `.pen` or `.excalidraw` original by ID. Open with Pencil (`open_document`, then `batch_get`) or import the JSON in Excalidraw. Verify the selected element. For encrypted shares register a retrievable source file, never a decryption fragment. |
| `doop` · `canvasId`, optional `frameId` | Open `https://doop.design/c/{canvasId}` in the authorized account, select `?frame={frameId}` when present and confirm the named frame. Record manual verification and the observed revision or export hash. |

For example, a Pencil locator can be
`{"backing":"onedrive","source":{"driveId":"d1","itemId":"i7"},"elementId":"n2"}`.
Moving within a store usually preserves identity; a cross-drive copy may not.
If no supported stable ID exists, flag the gap and ask for the durable original.

### Freshness and failures

`check` is offline by default. Fail missing fields, duplicate IDs, malformed
locators, unresolved references, future dates, `never`, unknown revisions and
verification older than 30 days. Warn at 24 days. An entry with `Pinned`
set never expires; it fails only when its revision no longer resolves. Detect unsupported external
asset links in records and route them to BINARY; ordinary PRs and websites
remain links. A date proves prior access, not current reachability.

`check --online` also resolves each entry and its selector under the named
account, including any supplied Open target. Reject mismatched IDs, trash,
deleted objects, broken links and changed pinned revisions. Report denied
access, concealed 404s, missing credentials, manual checks due, throttling
and timeouts as **unverified**, not deleted. Both dead and unverified fail.
For mutable originals report a newer revision for review. A provider login
page or an HTTP 200 alone is not proof. Use provider endpoints only; never
follow arbitrary links from a repo with credentials.

Checks never write. `update --verify-assets` presents successful observations
for review, including changed revisions; update only confirmed entries. For
manual stores record the operator's confirmation, date and revision; online
checks accept current manual evidence labeled **manual**. Failed attempts
never advance the date. Report asset ID, reason, alias and next step, not
response bodies. Repair access or replace the locator; never broaden sharing.

## Commands and skill

| Command | Result |
| --- | --- |
| `horsemen` | In a master folder, run only when the owner asks: discover child repos, ask for the workspace ID, name and owner on the first run, write each missing `product.json` (as an uncommitted change in that child), assign colors, and write the local index and roll-up. Print the hosted workspace URL. Repeat to refresh. In a product, show the latest handoff and record links. |
| `horsemen init --workspace [PATH]` | Same as `horsemen` in a master folder, for scripts. Never runs `git init` and never creates a GitHub repo. Never converts a product implicitly. |
| `horsemen init --product [PATH]` | Create only missing child records from templates. Mark unknown facts, ask the owner for mission and evidence. Do not initialize every child during discovery. |
| `horsemen add PATH [--id ID] [--color HEX]` | Validate a child under this master, add or explicitly reconcile its index entry and regenerate the roll-up. Repeating the same request is a no-op. |
| `horsemen update [PATH]` | At master, rediscover and refresh shared records and roll-up. At child, reconcile records with evidence. `--verify-assets` requests provider reads. Show proposed edits for facts requiring human judgment. |
| `horsemen check [PATH] [--online] [--json]` | Check one repo. At master, also validate membership, discovery coverage and the roll-up. `--all` checks each child independently and aggregates results. |
| `horsemen ls` · `read PROJECT/DOCUMENT[#section]` · `find WORDS` · `vault [PROJECT]` | Read any document of the workspace from any folder inside it. `--json` for programs. |
| `horsemen mcp` | The same four reads as MCP tools over stdio. Read-only. |
| `horsemen open` | Open the Library, the local website for every document. No GitHub connection. |
| `horsemen migrate [PATH] [--all] [--apply]` | Preview v2 conversions and the move into `.horsemen/` by default. Apply per repository only when requested. `--all` walks indexed children and reports each result. |

A local workspace index takes precedence over the Git root. Use `init --workspace`
for a new Git master. Without an index, `horsemen` in a Git checkout shows
the product handoff. All writes support `--dry-run`. The CLI handles deterministic edits;
the skill drafts prose from evidence. Never invent owner intent or ship code
as a side effect of updating records.

**Check contract.** Exit `0` clean or warnings, `1` findings, `2` invalid
invocation or unreadable root. JSON findings include `repo`, `path`, `line`,
`code`, `severity`, `message` and `fix`. Report all findings, sorted by
repo/path/line/code. In addition to the checks above:

- Require the scope's files, headings and non-placeholder values. Validate
  local paths, anchors, backlinks, duplicate slugs and diagram syntax. Fail
  missing children, unindexed roots, index conflicts and stale local roll-ups.
  A fresh clone without a generated roll-up gets a regeneration hint.
- Check diary order, unique valid dates, proof, Try it for feature shipments,
  feature steps, media size and examples. Check DESIGN token YAML and surface
  coverage. Validate decisions if present. Flag legacy records with migration
  instructions. A passing check cannot judge voice, mission or actual delivery.

**Start of work:** sessions start in the master folder. Read
`.horsemen/rollup.md` and the workspace VISION, choose the target child and
enter that repo. Read the newest diary day first, then
only relevant features, decisions, sources and assets. Confirm code and access
before acting. A legacy child must be migrated before other record work.

**End of work:** edit only changed facts, then refresh the roll-up with `horsemen`. Update feature steps, media, stack,
accounts and diagrams where affected. Merge today's evidence into one entry;
update release notes when appropriate. Ask the owner before changing VISION
or adopting a preference. Check the touched repo and refresh the local roll-up
if present. Report unresolved gaps. No session log or required hooks.

## The Library

`horsemen open` serves a read-only website from `127.0.0.1`. The left tree
nests like the folders: the master, its projects, and each project's
documents. 12 themes show the same documents as 12 different publications.
The reader can set one theme for everything, one for each project, or let
each document take the theme that suits it. Themes change the presentation
only: every fact, link and diagram is present in each one.

## Hosted viewer

`horsemen.forsvn.com` is the shared UI for people without the checkout. The Cloudflare Worker uses the
GitHub App and the signed-in reader's permissions, including for authorized
Katalon repositories. Resolve default branches to commit IDs per refresh.
Find the reader's repos for the workspace owner, keep those whose `product.json` names the workspace, and read each one independently. Pin links to
source commits for evidence. No server-side project database or asset mirror.

| Screen | What the reader sees and can do |
| --- | --- |
| Home | Sign in, select GitHub account, open a master workspace, see why an installation lacks access. |
| Workspace | Shared Vision, Anatomy and Binary; product index with colors, roll-up, filters for blockers and missing records, and latest outcomes with proof. Open a product without losing the filter. |
| Product | Mission, latest day, next action, blocker, Try it and all record links. Show legacy and incomplete products with a migration or setup action. Every product page sits inside its workspace. |
| Diary and releases | Browse by date, open proof and the exact instructions, switch to release history or linked decisions. |
| Features and design | Search tasks, follow steps and screenshots, trace a surface to its rules, implementation and editable frame. |
| System and assets | Follow Mermaid connections to tools, account aliases and sources. Search assets by title, kind, store, use or verification age. Open the original with provider access or copy the fetch recipe. |

Use `/{owner}/{repo}` for either root; `?record=features#export-a-board`
addresses a section.
Retry partial reads independently. Show local-only, unavailable and rate-limited
states without exposing private child content, inferred blockers or stale cached
results. Never treat access to one child as access to another child or to a provider. Fetch private
media only on request through the user's provider session.

## Migration from v2

1. Run `horsemen` in the master folder first. Index all children without changing their records. Preview
   each conversion with source commit, target files, link rewrites and gaps.
   Skip dirty target files and conflicting existing destinations.
2. Preserve the owner's VISION verbatim until they supply or approve new
   language. Remove budget enforcement. Rename USAGE to FEATURES and adapt tasks,
   retaining examples, anchors where possible, screenshots and Try it links.
3. Expand ANATOMY from the scanner and operator inventory. Move off-Git
   originals from Sources, design and feature links into BINARY. Extract IDs,
   deduplicate, keep backlinks and mark unverified until checked. Preserve
   existing Git assets and canvases; never upload or delete originals.
4. Group Shipped by date with proof intact. Keep older release history in
   CHANGELOG. Bring Next action, Shipping, Next and blockers into today's
   handoff; preserve the backlog with discussion links in a linked issue list
   or migration appendix. Use “Not recorded” for missing historical details,
   never fabricate past plans. Preserve README, CHANGELOG and DECISIONS
   content when adapting headings. Create missing records from evidence.
   Merge TASTE into DESIGN, retaining tokens, reasons and sources.
5. Rewrite record, agent-instruction and canvas links. Keep a compatibility
   pointer where external links still depend on it. Validate the proposed
   tree and compare before/after evidence targets. Retire USAGE and TASTE
   only when all references resolve. Apply atomically per repo; leave
   unresolved work in preview. Review and commit each repo separately.
   Rerun with zero diff, then refresh the local roll-up. Roll back by reverting that
   repo's migration commit.

## Delivery plan

| Phase | Usable result and acceptance gate |
| --- | --- |
| 1. Workspace | Run once in a plain or Git master, commit `product.json` in each child, and open a hosted roll-up over legacy and empty repos. A second run produces no diff; a denied child reveals no progress. |
| 2. Product | Initialize or migrate one repo, read all eight records online and follow a diary entry to a feature and proof. Verify same-day merges and lossless migration before bulk conversion. |
| 3. Inventory | Run offline checks in CI. Removing a declared package, account alias, diagram, screenshot or asset reference produces a precise finding. Test nested packages and lock-only transitives. |
| 4. Originals | Ship provider resolution, manual evidence and hosted asset lookup together. Fetch a sheet, frame, board and media file; distinguish moved, deleted, denied and stale targets. Enable bulk migration with per-repo results. |

## Owner decisions

1. Master projects can have their own Git repo. Horsemen runs only when the
   owner asks, and never creates a repo for it. FORSVN children belong to
   `forsvn-labs`; IPSE and Katalon children belong to `hungv47`.
2. Off-Git asset verification expires after 30 days. Assets pinned to a
   release revision never expire.
3. The hosted viewer is read-only at launch. People and agents edit records
   in the repos.
