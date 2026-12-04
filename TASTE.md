# Taste

The owner's taste for the Horsemen viewer. Each line names its evidence.
Rules and tokens are in [DESIGN.md](DESIGN.md).

## North star

An engraved field map: the next action first, then the map, then the
evidence. Source: [DESIGN.md](DESIGN.md) Overview; [VISION.md](VISION.md).

## References

- Engraving and old maps: seals, hatching, a ridge of four riders. Why: the
  record metaphor (Vision is Conquest). Source: the Engraved theme and
  `web/assets/horsemen-ridge.webp`, [PR #20](https://github.com/forsvn-labs/horsemen/pull/20).

## Always

- Engraved is the default; other themes are reader options. Source: [PR #20](https://github.com/forsvn-labs/horsemen/pull/20).
- A seal goes with a text label. Source: [DESIGN.md](DESIGN.md) Components.
- Text is 11px or larger; focus looks different from selection. Source: [design audit](docs/product/design-audit.md) findings 1 and 5.
- Fonts ship with their OFL license, and each theme loads only its own fonts. Source: `web/assets/fonts/NOTICE.txt`.

## Never

- Fictional demo data that describes a live project. Source: [DESIGN.md](DESIGN.md) Do's and Don'ts.
- A light palette hard-coded into shared components. Source: [DESIGN.md](DESIGN.md) Do's and Don'ts.
- Copies of users' project data on a service. Source: [VISION.md](VISION.md) Never.

## Voice

Plain words, present tense, one idea per line. Source: the
[writing standard](horsemen/references/standard.md).

## Decisions

- 2026-11-19: Keep the kicker, numeral, seal, and watermark on each record, against the audit's craft rule. Why: they are the owner's engraved identity. Source: [design audit](docs/product/design-audit.md) finding 9.
- 2026-11-19: A phone opens in List view; the canvas stays one tap away. Why: Fit drew card text 4px high. Source: [design audit](docs/product/design-audit.md) finding 2.

## Open questions

- Fewer labels on each card (seal and name only)? Source: [design audit](docs/product/design-audit.md), larger idea 2.
- Should Horsemen have a Doop canvas for its own screens? None exists yet.
