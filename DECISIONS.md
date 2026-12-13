# Decisions

Newest first. One line for each decision that a future reader would ask about.

- 2026-12-13 · Horsemen runs the master workspace and is applied to it; the per-repo concept, v2 rendering and the canvas workspace are retired · Why: the owner orchestrates almost all work from the master folder · By: the owner · Discussion: [v3 spec](docs/v3/spec.md#direction)
- 2026-12-13 · Horsemen v3 uses the Bauhaus design (05) for the viewer and brand · Why: the owner chose it from ten Doop directions; Swiss and Heraldry were runners-up · By: the owner · Discussion: [Doop canvas](https://doop.design/c/MEZiTzxboK?page=OfJ9PpBA36), [design exports](design/v3/05-bauhaus/)
- 2026-12-13 · Master projects stay plain folders; each child repo declares its workspace in `.horsemen/product.json` · Why: Horsemen is a framework and never owns a master project · By: the owner · Discussion: [v3 spec](docs/v3/spec.md#master-workspace)
- 2026-12-07 · DESIGN.md includes taste and rationale · Why: operators can find production rules and the owner’s reasons in one record · By: the owner · Discussion: [PR #75](https://github.com/forsvn-labs/horsemen/pull/75), [design template](horsemen/references/design.md)
- 2026-12-05 · The catch-up home is the record map with a change overlay (Option C), one project per view ·
  Why: the map shows space and the overlay adds time · By: the owner ·
  Discussion: [catch-up proposal](docs/product/catch-up.md), [PR #67](https://github.com/forsvn-labs/horsemen/pull/67) · Shipped: [Home overlay](web/catchup-view.js), [PR #68](https://github.com/forsvn-labs/horsemen/pull/68)
- 2026-12-05 · DECISIONS.md is an optional fifth record; changes are derived, not logged ·
  Why: agents do not keep logs short · By: the owner ·
  Discussion: [catch-up proposal](docs/product/catch-up.md)
- 2026-12-04 · Design originals live in Doop; the repository keeps DESIGN.md and TASTE.md (file split superseded on 2026-12-07) ·
  Why: one home for designs · By: the owner ·
  Discussion: [PR #66](https://github.com/forsvn-labs/horsemen/pull/66), [design records](horsemen/references/design.md)
- 2026-12-02 · Four lean records, no BRAIN and no hooks (v2) · Why: long logs cost every reader ·
  By: the owner · Discussion: [PR #64](https://github.com/forsvn-labs/horsemen/pull/64)
- 2026-11-19 · A phone opens in List view; the canvas stays one tap away ·
  Why: Fit drew card text 4px high · By: the owner · Discussion: [design audit](docs/product/design-audit.md)
