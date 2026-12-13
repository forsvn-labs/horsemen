# Progress

## 2026-12-13

**Shipped:** Nothing shipped to the live site today. In the v3 preview, you can now keep a history of shared notes in the master folder.

**For people:** Start tomorrow in the folder you already use. You can see which product needs a hand and which ones still have no notes. Each team keeps its own history. Before you save shared changes, run `horsemen check` to catch a product included by mistake.

**Next:** Please review the FORSVN preview and tell us what promise belongs at the top of the workspace.

**Blocked:** We need the owner’s vision before the first live FORSVN setup.

**Proof:** [Workspace commands](https://github.com/forsvn-labs/horsemen/commit/eb7321c8625b88572158e3948d5843aab7e4d9d6) · [Viewer](https://github.com/forsvn-labs/horsemen/commit/0f6eabf47a138ff8a599b3969a10c4f2b858f4f4) · [Separate histories](https://github.com/forsvn-labs/horsemen/commit/9369b4512cea71e2adc993466b3ad8d0cda58ccc) · [Try it](FEATURES.md#start-a-workspace)

## 2026-12-07

**Shipped:**
- Shipped user-facing changes now link straight to the feature or its instructions.
- The repository skill now keeps a feature guide, tool map and shipped diary with links to proof and decisions. DESIGN.md now includes taste and rationale.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #75](https://github.com/forsvn-labs/horsemen/pull/75) · [Try it](FEATURES.md#try-a-shipped-change) · [Design merge](https://github.com/forsvn-labs/horsemen/pull/75) · [Skill change](https://github.com/forsvn-labs/horsemen/commit/2bf836655349e47124c057a5598466bf344054e5) · [Try it](FEATURES.md#agent-skill)

## 2026-12-06

**Shipped:**
- Verification now runs tests in parallel, caches CI setup, and supports the merge queue and a local pre-push check.
- The Worker dependency tree pins ws 8.23.1. The build requires setuptools 78.1.1 through 84.x. The pre-push check isolates test repositories.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [Test runner](https://github.com/forsvn-labs/horsemen/pull/70) · [CI and hook](https://github.com/forsvn-labs/horsemen/pull/72) · [Worker lock](https://github.com/forsvn-labs/horsemen/pull/73) · [Build and hook](https://github.com/forsvn-labs/horsemen/pull/74)

## 2026-12-05

**Shipped:** Catch-up home is live on horsemen.forsvn.com (Worker version 2c0c368b): DECISIONS.md as an optional fifth record, changes since an anchor, five signal rules, and the Home overlay with Since and Mark caught up.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #68](https://github.com/forsvn-labs/horsemen/pull/68) · [Home screenshot](https://github.com/user-attachments/assets/49728130-bd73-45c5-aeb5-2a23ef878769) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen)

## 2026-12-04

**Shipped:** TASTE.md joins DESIGN.md as an optional design record; `horsemen check` validates both, and the viewer shows a Taste card.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #66](https://github.com/forsvn-labs/horsemen/pull/66) · [Try it](FEATURES.md#design-and-taste)

## 2026-12-02

**Shipped:**
- ANATOMY draws its connections in Mermaid and gives major versions; code blocks do not count against budgets.
- Horsemen v2: four lean records, no BRAIN, no hooks.
- `horsemen check` accepts a record dated today in any time zone.
- One GitHub sign-in reads and saves canvases; there is no second editor app.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #65](https://github.com/forsvn-labs/horsemen/pull/65) · [Try it](ANATOMY.md#how-it-connects) · [PR #64](https://github.com/forsvn-labs/horsemen/pull/64) · [Try it](FEATURES.md#start) · [PR #63](https://github.com/forsvn-labs/horsemen/pull/63) · [Try it](FEATURES.md#cli) · [PR #50](https://github.com/forsvn-labs/horsemen/pull/50) · [Try it](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#edit-a-canvas-hosted)
