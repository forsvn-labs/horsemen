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
  per view. [Approved scope](docs/product/catch-up.md).
- Use Daily changes and the canvas editor on real projects, and note what to improve.
- Hosted viewer: branch and pull request views.

## Backlog

- Public links to private repositories need stored share settings. [Sharing proposal](docs/product/gui-requirements.md#public-sharing-proposal).
- Safe automatic record writes. No date promised.
- Model-written summaries would require an explicit request. [Discussion](docs/product/catch-up.md).

## Shipped

- 2026-12-07: Shipped user-facing changes now link straight to the feature or its instructions. [PR #75](https://github.com/forsvn-labs/horsemen/pull/75) · [Try it](USAGE.md#try-a-shipped-change)
- 2026-12-07: The repository skill now keeps a feature guide, tool map and shipped diary with links to proof and decisions. DESIGN.md now includes taste and rationale. [Design merge](https://github.com/forsvn-labs/horsemen/pull/75) · [Skill change](https://github.com/forsvn-labs/horsemen/commit/2bf836655349e47124c057a5598466bf344054e5) · [Try it](USAGE.md#agent-skill)
- 2026-12-06: Verification now runs tests in parallel, caches CI setup, and supports the merge queue and a local pre-push check. [Test runner](https://github.com/forsvn-labs/horsemen/pull/70) · [CI and hook](https://github.com/forsvn-labs/horsemen/pull/72)
- 2026-12-06: The Worker dependency tree pins ws 8.23.1. The build requires setuptools 78.1.1 through 84.x. The pre-push check isolates test repositories. [Worker lock](https://github.com/forsvn-labs/horsemen/pull/73) · [Build and hook](https://github.com/forsvn-labs/horsemen/pull/74)
- 2026-12-05: Catch-up home is live on horsemen.forsvn.com (Worker version 2c0c368b): DECISIONS.md as an optional fifth record, changes since an anchor, five signal rules, and the Home overlay with Since and Mark caught up. [PR #68](https://github.com/forsvn-labs/horsemen/pull/68) · [Home screenshot](https://github.com/user-attachments/assets/49728130-bd73-45c5-aeb5-2a23ef878769) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen)
- 2026-12-04: TASTE.md joins DESIGN.md as an optional design record; `horsemen check` validates both, and the viewer shows a Taste card. [PR #66](https://github.com/forsvn-labs/horsemen/pull/66) · [Try it](USAGE.md#design-and-taste)
- 2026-12-02: ANATOMY draws its connections in Mermaid and gives major versions; code blocks do not count against budgets. [PR #65](https://github.com/forsvn-labs/horsemen/pull/65) · [Try it](ANATOMY.md#how-it-connects)
- 2026-12-02: Horsemen v2: four lean records, no BRAIN, no hooks. [PR #64](https://github.com/forsvn-labs/horsemen/pull/64) · [Try it](USAGE.md#start)
- 2026-12-02: `horsemen check` accepts a record dated today in any time zone. [PR #63](https://github.com/forsvn-labs/horsemen/pull/63) · [Try it](USAGE.md#cli)
- 2026-12-02: One GitHub sign-in reads and saves canvases; there is no second editor app. [PR #50](https://github.com/forsvn-labs/horsemen/pull/50) · [Try it](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#edit-a-canvas-hosted)

Older entries are in [CHANGELOG.md](CHANGELOG.md).
