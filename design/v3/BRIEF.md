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

## Required screens (one HTML file, navigable between screens)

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

## Constraints

- One self-contained file: design/v3/<NN-slug>/index.html. Put CSS and JS
  inline. Load fonts only from Google Fonts. Load nothing else from outside
  the file. Do not use images except inline SVG or CSS.
- The page must work at 1440 px wide and at a phone width of 390 px, without
  horizontal scroll.
- Define color tokens on :root. Dark mode is optional, but if you add it, do
  it well.
- Use real hierarchy, real typography and real craft. Avoid generic SaaS
  dashboard tropes: no default card grids with emoji, and no purple
  gradients unless your direction requires them.
- Also write design/v3/<NN-slug>/NOTES.md (at most 120 words). It must give
  the direction, the type and color choices, why the design fits Horsemen,
  and its weak spots.
- Do not edit files outside your own folder. Do not commit.
- When you finish, open the page in a headless browser
  (`agent-browser`, or `npx playwright screenshot` if that is not available).
  Take screenshots at 1440 and 390 px, save them as
  design/v3/<NN-slug>/shot-desktop.png and shot-mobile.png, and fix any
  layout breaks that you see.
