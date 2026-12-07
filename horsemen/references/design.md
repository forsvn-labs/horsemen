# Design record

For a visual product, keep production rules and the owner's preferences in
one optional DESIGN.md. The production sections describe what ships. Taste
and rationale records preferences, their sources and questions still open.
Move a preference into the production rules when the owner adopts it.

## Where designs live

- Design originals live in Doop (doop.design), one canvas for each product,
  with the pages Brand, Product UI, Marketing, Social, Explorations, and
  Archive. Do not keep originals in a separate design repo or in Drive.
- ANATOMY `## Sources` links the canvas, with the account that opens it.
- Canvas tokens use the same CSS names as DESIGN.md tokens:
  `colors.brand` is `--color-brand`, `rounded.md` is `--rounded-md`,
  `spacing.sm` is `--spacing-sm`, and `typography.body.fontSize` is
  `--text-body` (also `--font-`, `--font-weight-`, `--leading-`, `--tracking-`).
- Keep canvas style guides in sync with DESIGN.md. The repository holds the rules.
- Keep frames portable: self-contained HTML and CSS, live text, and CSS custom
  properties named as the tokens. Use Google Fonts, or upload a font and
  record its license in DESIGN.md.
- For existing brand and taste records, follow the [migration guide](migrate.md).

## DESIGN.md

Follow the [open DESIGN.md format](https://github.com/google-labs-code/design.md). Use YAML front matter for the production tokens, then
short prose sections. Keep each rule to one line. Add two tables:

```markdown
## Versions

| Version | Status | Doop frames | Notes |
| --- | --- | --- | --- |
| v2 Paper | production | [Home](https://doop.design/c/<canvas>?frame=<id>) | Ships since 2026-11-02 |
| v3 Ink | candidate | [Home](https://doop.design/c/<canvas>?frame=<id>) | Owner review open |

## Surface map

| Surface | Where in code | Doop page |
| --- | --- | --- |
| Web app | `src/app/` | Product UI |
| Landing page | `site/` | Marketing |
```

Status is `production`, `candidate`, or `retired`. Exactly one version is
`production` for each surface.

## Taste and rationale

Add this section to DESIGN.md when there is evidence. Keep one reason and
one source per preference. Link an existing decision for its full history.
When a preference already ships as a rule, keep its reason beside that rule.

```markdown
## Taste and rationale

- **Voice.** Use the verb on each button so the next action is clear. [Owner review](<link>)
- **Open question.** Should a first-time user see examples? [Research notes](<link>)
```

## Checks

- The CLI parses DESIGN.md front matter, checks local evidence links, and
  warns when ANATOMY Sources lacks a Doop canvas.
- Both checkers warn when DESIGN.md lacks front matter or a legacy TASTE.md
  still exists. Existing projects can read the standalone Taste card during migration.
