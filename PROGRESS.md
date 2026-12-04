# Progress

Next action: the owner signs in on horsemen.forsvn.com, opens a real project,
checks the catch-up rail with review requests and merged PRs, and selects
Mark caught up.

## Shipping

- Canvas workspace: all slices are live. Waiting for the owner's use on real
  projects; open audit items are in the [design audit](docs/product/design-audit.md).

## Next

- Finish migrating the owner's projects to v2, with ANATOMY diagrams and major versions.
- Catch-up: CLI `horsemen catchup` and an MCP `catchup` tool. One project
  per view (owner, 2026-12-05); model-written summaries only if asked.
- Use Daily changes and the canvas editor on real projects, and note what to improve.
- Hosted viewer: branch and pull request views.

## Backlog

- Public links to private repositories. They need stored share settings.
- Safe automatic record writes. No date promised.

## Shipped

- 2026-12-05: Catch-up home is live on horsemen.forsvn.com (Worker version 2c0c368b): DECISIONS.md as an optional fifth record, changes since an anchor, five signal rules, and the Home overlay with Since and Mark caught up. [PR #68](https://github.com/forsvn-labs/horsemen/pull/68)
- 2026-12-04: TASTE.md joins DESIGN.md as an optional design record; `horsemen check` validates both, and the viewer shows a Taste card. [PR #66](https://github.com/forsvn-labs/horsemen/pull/66)
- 2026-12-02: ANATOMY draws its connections in Mermaid and gives major versions; code blocks do not count against budgets. [PR #65](https://github.com/forsvn-labs/horsemen/pull/65)
- 2026-12-02: Horsemen v2: four lean records, no BRAIN, no hooks. [PR #64](https://github.com/forsvn-labs/horsemen/pull/64)
- 2026-12-02: `horsemen check` accepts a record dated today in any time zone. [PR #63](https://github.com/forsvn-labs/horsemen/pull/63)
- 2026-12-02: One GitHub sign-in reads and saves canvases; there is no second editor app. [PR #50](https://github.com/forsvn-labs/horsemen/pull/50)
- 2026-12-01: Page controls and text keep their positions between records. [PR #62](https://github.com/forsvn-labs/horsemen/pull/62)
- 2026-12-01: One click opens a readable card; controls stay fixed while the document scrolls. [PR #61](https://github.com/forsvn-labs/horsemen/pull/61)
- 2026-12-01: Home cards show direction and attention; Jump searches section headings. [PR #60](https://github.com/forsvn-labs/horsemen/pull/60)
- 2026-12-01: Back and breadcrumbs restore your reading place after a related file. [PR #59](https://github.com/forsvn-labs/horsemen/pull/59)

Older entries are in [CHANGELOG.md](CHANGELOG.md).
