# Decisions

Newest first. The [workspace direction](../docs/v3/spec.md#direction) replaces the v2 product and canvas decisions.

## 2026-12-24 — One folder, `.horsemen/`, holds each project's documents

- **Status:** decided
- **Why:** people and agents catch up faster when everything is in one place, and the list stays short
- **By:** the owner
- **Discussion:** [One folder](../docs/v3/spec.md#one-folder)
- **Affects:** [Layout](../horsemen_core/layout.py), [the move](FEATURES.md#migrate-a-product), [hosted reader](../web/hosted-reader.js)

## 2026-12-24 — README and CHANGELOG stay in the root, and DESIGN.md leaves a link there

- **Status:** open
- **Why:** GitHub, release tools and design tools look for these names in the root. The link keeps one real copy
- **By:** the agent, for the owner to confirm
- **Discussion:** [One folder](../docs/v3/spec.md#one-folder)
- **Affects:** [Layout](../horsemen_core/layout.py)

## 2026-12-24 — The Library is the local reader, and agents use the CLI or MCP

- **Status:** decided
- **Why:** reading must not need a GitHub connection, and must be fun enough to do every day
- **By:** the owner
- **Discussion:** [The Library](../docs/v3/spec.md#the-library)
- **Affects:** [Open the Library](FEATURES.md#open-the-library), [read as an agent](FEATURES.md#read-as-an-agent)

## 2026-12-13 — The master can have its own Git history

- **Status:** decided
- **Why:** the owner can version shared records while each team maintains its own product repository
- **By:** the owner
- **Discussion:** [Master workspace](../docs/v3/spec.md#master-workspace)
- **Affects:** [Setup and child isolation](FEATURES.md#start-a-workspace), [discovery](../horsemen_core/workspace.py)

## 2026-12-13 — Horsemen runs the master workspace and is applied to it; the per-repo concept, v2 rendering and the canvas workspace are retired

- **Status:** decided
- **Why:** the owner orchestrates almost all work from the master folder
- **By:** the owner
- **Discussion:** [v3 spec](../docs/v3/spec.md#direction)
- **Affects:** [CLI](../horsemen_core/cli.py), [agent workflow](../horsemen/SKILL.md), [viewer](../web/viewer.js)

## 2026-12-13 — Horsemen v3 uses the Bauhaus design (05) for the viewer and brand

- **Status:** decided
- **Why:** the owner chose it from ten Doop directions; Swiss and Heraldry were runners-up
- **By:** the owner
- **Discussion:** [Doop canvas](BINARY.md#05-bauhaus), [design exports](../design/v3/05-bauhaus/)
- **Affects:** [Design](DESIGN.md), [viewer styles](../web/catalog.css)

## 2026-12-13 — Each child declares its workspace in `.horsemen/product.json`

- **Status:** decided
- **Why:** Horsemen is a framework and never owns a master project
- **By:** the owner
- **Discussion:** [Membership](../docs/v3/spec.md#membership-contract). The [Git master decision](#2026-12-13--the-master-can-have-its-own-git-history) replaces the original plain-folder restriction.
- **Affects:** [Local discovery](../horsemen_core/workspace.py), [hosted discovery](../web/hosted-reader.js)

## 2026-12-07 — DESIGN.md includes taste and rationale

- **Status:** decided
- **Why:** operators can find production rules and the owner’s reasons in one record
- **By:** the owner
- **Discussion:** [PR #75](https://github.com/forsvn-labs/horsemen/pull/75), [design template](../horsemen/references/design.md)
- **Affects:** [Taste and rationale](DESIGN.md#taste-and-rationale)

## 2026-12-05 — The catch-up home is the record map with a change overlay (Option C), one project per view

- **Status:** decided
- **Why:** the map shows space and the overlay adds time
- **By:** the owner
- **Discussion:** [catch-up proposal](../docs/product/catch-up.md), [PR #67](https://github.com/forsvn-labs/horsemen/pull/67)
- **Affects:** [Earlier Home overlay](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/catchup-view.js), [PR #68](https://github.com/forsvn-labs/horsemen/pull/68)

## 2026-12-05 — DECISIONS.md is an optional fifth record; changes are derived, not logged

- **Status:** decided
- **Why:** agents do not keep logs short
- **By:** the owner
- **Discussion:** [catch-up proposal](../docs/product/catch-up.md)
- **Affects:** [Decision template](../horsemen_core/templates_v3/DECISIONS.md)

## 2026-12-04 — Design originals live in Doop; the repository keeps DESIGN.md and TASTE.md (file split superseded on 2026-12-07)

- **Status:** decided
- **Why:** one home for designs
- **By:** the owner
- **Discussion:** [PR #66](https://github.com/forsvn-labs/horsemen/pull/66), [design records](../horsemen/references/design.md)
- **Affects:** [Originals](BINARY.md#assets), [design rules](DESIGN.md)

## 2026-12-02 — Four lean records, no BRAIN and no hooks (v2)

- **Status:** decided
- **Why:** long logs cost every reader
- **By:** the owner
- **Discussion:** [PR #64](https://github.com/forsvn-labs/horsemen/pull/64)
- **Affects:** [Migration from v2](../docs/v3/spec.md#migration-from-v2)

## 2026-11-19 — A phone opens in List view; the canvas stays one tap away

- **Status:** decided
- **Why:** Fit drew card text 4px high
- **By:** the owner
- **Discussion:** [design audit](../docs/product/design-audit.md)
- **Affects:** [Retired viewer](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/app.js)
