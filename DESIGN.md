---
name: Horsemen viewer
description: The record canvas and reader for Horsemen projects.
colors:
  ground: "#f1ebdf"
  surface: "#fbf8f2"
  ink: "#16130f"
  secondary-ink: "#574f43"
  primary: "#16130f"
  vision: "#7a5808"
  progress: "#a8301d"
  brain: "#33407a"
  anatomy: "#22604f"
typography:
  body:
    fontFamily: Vellum
    fontSize: 1.03125rem
  controls:
    fontFamily: Halden
    fontSize: 0.875rem
  metadata:
    fontFamily: Signal
    fontSize: 0.75rem
  section:
    fontFamily: Cleft
    fontSize: 1.25rem
  lead:
    fontFamily: Cleft
    fontSize: 1.625rem
rounded:
  control: 7px
  panel: 10px
  sheet: 16px
  chip: 99px
  card: 12px
---

# Horsemen viewer

## Overview

Lead with the next action, then show the map and its evidence. The canvas
orients; the reader supplies detail. This file follows the open
[DESIGN.md format](https://github.com/google-labs-code/design.md).

## Colors

These tokens describe Engraved Bone, the default light palette. Use record
colors for emphasis, not as a substitute for the record’s name and seal. Use
the active light or dark palette in [the stylesheet](web/style.css).

## Typography

Engraved uses Vellum for long reading, Halden for controls, and Signal for
code. Text starts at 11px. Give keyboard focus and selection distinct treatments.
[Design audit, findings 1 and 5](docs/product/design-audit.md). Other themes can change typefaces without changing hierarchy.

## Layout

Keep the four core records prominent and supporting material separate. Offer
a path to the source and evidence from both the canvas and the reader.

Fonts are OFL 1.1 files in `web/assets/fonts/`; the license is in
[OFL.txt](web/assets/fonts/OFL.txt). Each theme loads only its own fonts.
[Font notice](web/assets/fonts/NOTICE.txt).

## Components

Pair each record seal with a text label. A section card opens the right part
of the reader. The Junction icon remains four connected core records.

## Do's and Don'ts

- Do preserve keyboard focus and respect reduced-motion choices.
- Do check the reader at desktop and narrow widths.
- Don't hard-code the light palette into shared components.
- Don't use fictional demo data to describe a live project. Keep users’ project data in their own sources. [Vision](VISION.md#never).

## Versions

| Version | Status | Doop frames | Notes |
| --- | --- | --- | --- |
| Engraved (Bone palette) | production | None yet | Default since [PR #20](https://github.com/forsvn-labs/horsemen/pull/20). Other themes are reader options, not versions. |

## Surface map

| Surface | Where in code | Doop page |
| --- | --- | --- |
| Local workspace | `web/`, served by `horsemen_core/gui.py` | Product UI |
| Hosted viewer | `web/` on `worker/` | Product UI |
| Sign-in page | `worker/src/index.js` | Product UI |

## Taste and rationale

- **Identity.** Engraved maps inspired the seals, hatching and the [ridge of four riders](web/assets/horsemen-ridge.webp). Vision represents Conquest. On 2026-11-19 the owner kept the kicker, numeral, seal and watermark together. [Shipped theme](https://github.com/forsvn-labs/horsemen/pull/20) · [Owner decision, finding 9](docs/product/design-audit.md)
- **Reading order.** Lead with the next action, then the map, then evidence. The 2026-11-19 phone decision put List first, one tap from the canvas, because fitting the map made card text 4px high. [Vision](VISION.md) · [Design audit, finding 2](docs/product/design-audit.md)
- **Voice.** Use plain words, present tense and one idea per line. [Writing standard](horsemen/references/standard.md)
- **Open question.** Would the seal and name alone be enough on each card? [Design audit, larger idea 2](docs/product/design-audit.md)
