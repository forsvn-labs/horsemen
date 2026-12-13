# Horsemen v3: one workspace, many products

Product specification · Proposed contract · Information architecture only

## Problem and success test

An owner returns to a folder of products. Which one needs help today? What
can customers use? Where is the editable original? In v2 the owner must open
each repository, reconstruct the day from a short queue and guess which
account opens a link. A clean record check can still miss an entire service.

**Success:** run `horsemen` once at the parent. Every product appears, even
one with no records. From the hosted home, open a blocker, try the affected
feature and find its original without searching chat. Clone just that product
and the same instructions still work. Adding an undocumented tool or losing
an asset must produce a specific, actionable check failure.

## Master workspace

One small Git repository coordinates independent child repositories. The
master describes the shared mission, infrastructure and assets. Children own
all product facts. Neither side imports the other's Git history.

```text
FORSVN/
  .git/  .gitignore
  .horsemen/workspace.json        tracked index
  .horsemen/rollup.md             generated, ignored
  VISION.md  ANATOMY.md  BINARY.md
  conquistador/
    .git/
    VISION.md  ANATOMY.md  BINARY.md  DESIGN.md
    PROGRESS.md  FEATURES.md  README.md  CHANGELOG.md
    DECISIONS.md                  optional
  nook/
    .git/  …                      same product contract
```

### Index contract

`.horsemen/workspace.json` is UTF-8 JSON. Example identifiers and remotes
are illustrative. The hosted reader needs no local paths outside this file.

```json
{
  "version": 3,
  "id": "studio",
  "name": "Studio",
  "timezone": "Asia/Ho_Chi_Minh",
  "children": [
    {"id":"atlas","name":"Atlas","path":"apps/atlas","github":"example/atlas","color":"#2b679e"},
    {"id":"folio","name":"Folio","path":"folio","github":null,"color":"#96562b"}
  ]
}
```

- IDs are permanent lowercase ASCII slugs, unique in scope. Use the folder
  slug initially; suffix collisions `-2`, `-3` in sorted path order. `path`
  is a relative POSIX directory. Resolve inside the master; reject absolute
  paths, `..`, symlink escapes and case-folded duplicates. `github` is a
  unique `owner/repo` or `null` for local-only. Never store raw remote URLs.
  Use an IANA time zone; seed it from the machine, falling back to `UTC`.
- Walk directories in lexical order, including groups such as `apps/`. Detect
  `.git` directories and files; verify the directory is its own Git worktree
  root. Stop at that boundary. Skip Git internals, dependency/build caches,
  bare repos and symlinks. Do not skip a child because the master ignores it.
  Report unreadable subtrees. Group linked worktrees by Git common directory;
  prefer the indexed checkout. Flag separate clones of one remote for selection.
- Match by existing path and normalized GitHub origin; a unique origin can
  reattach a moved checkout. A changed origin, ambiguity or missing checkout
  needs reconciliation; keep the old identity and flag it. Never silently
  remove, retarget or recolor a product. For new IDs start at
  `SHA-256(id)`'s first 24 bits as `#rrggbb`; on collision try `id:1`, etc.
  Persist the result. An owner can set a unique replacement. Always show names.
- Create missing master records from the three shared templates. Add
  anchored, escaped child-directory excludes and the roll-up path to a
  managed block in the master's `.gitignore`. Never stage children, create
  gitlinks, untrack files or overwrite existing rules. Stop on tracked child
  contents or a conflicting master. No implicit commits, pushes or repo creation
  on GitHub. Publish the master to GitHub and grant the App access to it and
  the desired children to enable the hosted workspace.

### Roll-up

Generate one row per indexed ID: name/color, record state (`v3`, `v2`,
`incomplete`, `missing`), latest day, shipped outcome, next action, blocker,
proof and links to the product and its records. Show blocked products first,
then most recent day, then ID. Show totals by state and number blocked.
Use the newest diary section, not Git activity. A complete eight-file set
with the diary format is v3; USAGE plus the other three old records is v2.
No records means missing; other partial sets are incomplete. For v2 read Next action,
Shipping and latest Shipped. Mark unknown values as unknown, never “clear.”

Local runs rebuild `.horsemen/rollup.md` from working files with relative
links. Replace atomically only on content change. A missing checkout keeps
its row, not its old claims. The hosted view computes the same projection
from accessible default-branch commits at read time. **Never commit child
summaries to the master:** a reader of the index may lack child access.
Even names and remotes are visible in Git; keep the master within the audience
allowed to see that directory.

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

**Diary.** One `## YYYY-MM-DD` per active day in workspace time (standalone:
use the product team's local date). Merge same-day contributions. No idle-day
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
verification older than 30 days. Warn at 24 days. Detect unsupported external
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
| `horsemen` | In a master folder, initialize or adopt, discover, assign colors, write index and roll-up, print the hosted URL or publication steps. Repeat to refresh. In a product, show the latest handoff and record links. |
| `horsemen init --workspace [PATH]` | Start an empty master or discover an existing folder. Initialize Git only if absent. `--adopt` explicitly reuses an existing master Git root, preserving history and unrelated files. Never convert a product implicitly. |
| `horsemen init --product [PATH]` | Create only missing child records from templates. Mark unknown facts, ask the owner for mission and evidence. Do not initialize every child during discovery. |
| `horsemen add PATH [--id ID] [--color HEX]` | Validate a child under this master, add or explicitly reconcile its index entry and regenerate the roll-up. Repeating the same request is a no-op. |
| `horsemen update [PATH]` | At master, rediscover and refresh shared records and roll-up. At child, reconcile records with evidence. `--verify-assets` requests provider reads. Show proposed edits for facts requiring human judgment. |
| `horsemen check [PATH] [--online] [--json]` | Check one repo. At master also validate index, discovery coverage, ignore rules and roll-up. `--all` checks each child independently and aggregates results. |
| `horsemen migrate [PATH] [--all] [--apply]` | Preview v2 conversions by default. Apply per repository only when requested. `--all` walks indexed children and reports each result. |

An indexed master takes precedence, then an existing product, then a folder
with children or an empty non-repo. Ask which scope to use for ambiguous
roots. All writes support `--dry-run`. The CLI handles deterministic edits;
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

**Start of work:** identify the Git root and scope. At master read the roll-up,
choose the target and enter that repo. Read the newest diary day first, then
only relevant features, decisions, sources and assets. Confirm code and access
before acting. Use v2 handoff rules until migration.

**End of work:** edit only changed facts. Update feature steps, media, stack,
accounts and diagrams where affected. Merge today's evidence into one entry;
update release notes when appropriate. Ask the owner before changing VISION
or adopting a preference. Check the touched repo and refresh the local roll-up
if present. Report unresolved gaps. No session log or required hooks.

## Hosted viewer

`horsemen.forsvn.com` is the primary UI. The Cloudflare Worker uses the
GitHub App and the signed-in reader's permissions, including for authorized
Katalon repositories. Resolve default branches to commit IDs per refresh.
Read the master first, then authorized children independently. Pin links to
source commits for evidence. No server-side project database or asset mirror.

| Screen | What the reader sees and can do |
| --- | --- |
| Home | Sign in, select GitHub account, open a workspace or a standalone product, see why an installation lacks access. |
| Workspace | Shared Vision, Anatomy and Binary; product index with colors, roll-up, filters for blockers and missing records, and latest outcomes with proof. Open a product without losing the filter. |
| Product | Mission, latest day, next action, blocker, Try it and all record links. Show v2 and incomplete products with a migration or setup action. Direct links work without master access. |
| Diary and releases | Browse by date, open proof and the exact instructions, switch to release history or linked decisions. |
| Features and design | Search tasks, follow steps and screenshots, trace a surface to its rules, implementation and editable frame. |
| System and assets | Follow Mermaid connections to tools, account aliases and sources. Search assets by title, kind, store, use or verification age. Open the original with provider access or copy the fetch recipe. |

Use `/{owner}/{repo}` for either root; `?record=features#export-a-board`
addresses a section. Preserve v2 `usage` and `structure` routes as aliases.
Retry partial reads independently. Show local-only, unavailable and rate-limited
states without exposing private child content, inferred blockers or stale cached
results. Never treat master access as child or provider access. Fetch private
media only on request through the user's provider session.

## Migration from v2

1. Adopt the master first. Index all children without modifying them. Preview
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
   Rerun with zero diff, then refresh the master. Roll back by reverting that
   repo's migration commit; the viewer still reads v2.

## Delivery plan

| Phase | Usable result and acceptance gate |
| --- | --- |
| 1. Workspace | Run once, publish the master, open a hosted roll-up over existing v2 and empty repos. A second run produces no diff; a denied child reveals no progress. |
| 2. Product | Initialize or migrate one repo, read all eight records online and follow a diary entry to a feature and proof. Verify same-day merges and lossless migration before bulk conversion. |
| 3. Inventory | Run offline checks in CI. Removing a declared package, account alias, diagram, screenshot or asset reference produces a precise finding. Test nested packages and lock-only transitives. |
| 4. Originals | Ship provider resolution, manual evidence and hosted asset lookup together. Fetch a sheet, frame, board and media file; distinguish moved, deleted, denied and stale targets. Enable bulk migration with per-repo results. |

## Owner questions

1. Which GitHub repository and audience should own each master index? Even
   a local-only child name is visible to everyone who can clone the master.
2. Is 30 days the right verification interval for both working files and
   archived evidence, or should pinned releases have a longer interval?
3. Should the hosted reader eventually edit records through pull requests?
   The first release reads GitHub; authors update records in their repos.
