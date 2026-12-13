# Horsemen v3 UI variation brief

Horsemen v3 is the control layer for a master workspace, for example a
`FORSVN/` or `Katalon/` folder that holds many child Git repos, one for each
product. The hosted web viewer (horsemen.forsvn.com) renders it. The UI must
be classy, top notch and highly visual. This brief is for one of ten
competing design variations. The owner picks one.

## Records shown for each product

- VISION.md: an emotional mission manifesto (who we serve, what the product
  becomes).
- ANATOMY.md: every tool, integration and account, plus diagrams of how they
  connect.
- BINARY.md: a map of assets outside Git (Google Drive, Figma and design
  canvases, Dropbox or OneDrive), with the store, kind, owner, last verified
  date and how an agent fetches each one.
- DESIGN.md: look and feel (palette, type and rules).
- PROGRESS.md: a daily diary in a human voice (shipped, impact on users,
  next, blockers).
- FEATURES.md: a playbook of every feature, with how-to steps, screenshots,
  tips and tricks.
- README and CHANGELOG.

## Required screens (one Doop frame each)

1. Workspace home: the master overview. Every product has its own color and
   shows a health or freshness state, its latest diary line and its record
   coverage. Include a workspace-level vision line and a combined activity
   feed.
2. Product: a hero with the vision manifesto, and navigation to every
   record.
3. Diary: the PROGRESS timeline, readable like a journal.
4. Anatomy: a visual diagram of tools and integrations (your own SVG, not a
   Mermaid screenshot), plus a complete tool list.
5. Binary map: assets grouped by store, with kind icons, the verified or
   stale state and a "how agents fetch" detail.
6. Features playbook: feature cards with screenshot slots, steps and tips.

## Data

Use real data. Read the records in /Users/hungv47/agents-forsvn/*/
(VISION.md, PROGRESS.md, ANATOMY.md, USAGE.md, DESIGN.md), for example in
conquistador, nook, horsemen, loa, proof and studio. The workspace is
"FORSVN". Invent plausible BINARY entries (Drive sheets, Figma files, demo
videos), because none exist yet, and mark them as sample data in an HTML
comment.

## Brand

Create a new brand for Horsemen from the ground up: an SVG logo mark, a
wordmark and an icon. It must fit your assigned direction. The brand can be
bold, but it must stay classy and never look like a cartoon.

## Tool: Doop (required)

Design in Doop, a live design canvas. The owner watches you build.

- Reach Doop through the Executor MCP server `executor-forsvn`: call
  `tools["doop-design"].<tool>` with
  `accountId: "acc_7fb691b2-a970-4b40-8503-ea5a16581367"` and the tool
  arguments under `input`. Use `search` or `describe` to get exact
  signatures before you call a tool.
- Before any other Doop call, call `get_guide` with topic
  `doop-instructions`, and follow it.
- Canvas: `MEZiTzxboK` ("Horsemen v3 — UI variations"). Work only on the
  page ID in your task. Do not edit or delete other pages or frames.
- Set `agent_name` to "Astra <NN-slug>" on every call.
- Create the design tokens and the components that you need, then make one
  frame for each item: `Brand` (logo mark, wordmark, icon and palette),
  `1 Home`, `2 Product`, `3 Diary`, `4 Anatomy`, `5 Binary`, `6 Features`
  (each 1440 px wide), and `Home — mobile` (390 px wide). Stream each frame
  with `append_frame_html`.
- After each frame, call `get_frame_screenshot`, look at the result, and fix
  overflow, clipping, contrast and spacing. Repeat until the frame is
  polished.
- If Doop is not reachable, stop and report the exact error. Do not fall
  back to local files.

## Constraints

- Use real hierarchy, real typography and real craft. Avoid generic SaaS
  dashboard tropes: no default card grids with emoji, and no purple
  gradients unless your direction requires them.
- Load fonts only from Google Fonts. Use no external images. Use inline SVG
  for logos, icons and diagrams.
- When you finish, save a local copy: write the HTML of each frame
  (`get_frame`) to design/v3/<NN-slug>/<frame-name>.html. Also write
  design/v3/<NN-slug>/NOTES.md (at most 120 words). It must give the
  direction, the type and color choices, why the design fits Horsemen, its
  weak spots, and the frame IDs.
- Do not edit files outside your own folder. Do not commit.
