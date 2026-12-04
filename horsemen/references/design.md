# Design records

A project with a visual product keeps two optional records at the root, next
to the four core records. They hold the rules. The designs themselves live in
a design canvas.

| File | Answers | Limit |
| --- | --- | --- |
| DESIGN.md | What are the production tokens and rules? Which design versions exist, and which one ships? | Open [DESIGN.md format](https://github.com/google-labs-code/design.md) |
| TASTE.md | What does the owner like and reject, and why? | About 120 lines |

## Where designs live

- Design originals live in Doop (doop.design), one canvas for each product,
  with the pages Brand, Product UI, Marketing, Social, Explorations, and
  Archive. Do not keep originals in a separate design repo or in Drive.
- ANATOMY `## Sources` links the canvas, with the account that opens it.
- Canvas tokens use the same CSS names as DESIGN.md tokens:
  `colors.brand` is `--color-brand`, `rounded.md` is `--rounded-md`,
  `spacing.sm` is `--spacing-sm`, and `typography.body.fontSize` is
  `--text-body` (also `--font-`, `--font-weight-`, `--leading-`, `--tracking-`).
- The canvas style guides "DESIGN" and "TASTE" mirror the two files. The repo
  file wins when they differ; update the canvas copy.
- Keep frames portable: self-contained HTML and CSS, live text, and CSS custom
  properties named as the tokens. Use Google Fonts, or upload a font and
  record its license in DESIGN.md.
- BRAND.md and CREATIVE-DIRECTION.md fold into these two files. Then delete them.

## DESIGN.md

Follow the open format: YAML front matter with the production tokens, then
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

## TASTE.md

Every line traces to evidence: an owner quote, a review, a decision record,
or a shipped design. Never invent taste. When there is no evidence, write an
open question.

```markdown
# Taste

## North star

<One or two sentences: the feeling the product gives. Source: <where>.>

## References

- <Product, place, or object the owner points to>. Why: <what to take from it>. Source: <where>.

## Always

- <A rule the owner keeps>. Source: <where>.

## Never

- <A thing the owner rejects>. Source: <where>.

## Voice

<How the words sound, in two or three lines. Source: <where>.>

## Decisions

- YYYY-MM-DD: <Decision>. Why: <reason>. Source: <link or name>.

## Open questions

- <A taste question only the owner can answer>
```

Keep all seven headings. An empty section has one line: "None yet."

## Checks

`horsemen check` and `check.sh` report:

- An error when DESIGN.md front matter does not parse, and a warning when it
  has none.
- An error when TASTE.md lacks one of its seven sections, and a warning above
  120 lines.
- A warning when DESIGN.md or TASTE.md exists but ANATOMY `## Sources` links
  no Doop canvas. (Python only.)
