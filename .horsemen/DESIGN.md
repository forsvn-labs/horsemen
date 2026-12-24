---
name: Horsemen 05 Bauhaus
description: Follow products from a master workspace to their latest outcomes and proof.
colors:
  ink: "#151511"
  paper: "#F7F5EB"
  red: "#F4442B"
  blue: "#1948CE"
  yellow: "#FFCB19"
  green: "#68BA91"
  pink: "#F5A9C1"
  sky: "#88C8F4"
  rule: "#C8C6BB"
  quiet: "#575750"
  warn: "#AF2516"
typography:
  body:
    fontFamily: Outfit, sans-serif
    fontSize: 17px
    fontWeight: 450
    lineHeight: 1.35
  title:
    fontSize: 72px
    fontWeight: 650
    letterSpacing: "-0.04em"
    lineHeight: 1.08
  workspace:
    fontSize: 96px
  product:
    fontSize: 80px
  section:
    fontSize: 32px
  label:
    fontSize: 15px
rounded:
  edge: 0px
spacing:
  page: 64px
  phone: 20px
  panel: 32px
  row: 16px
---

# Horsemen design

## Overview

Start with the workspace name. Show which product needs attention, then
what shipped and how to check it. Repeat the product emblem in Activity
so a reader can follow the same product across the page. The owner chose
[05 Bauhaus](../design/v3/05-bauhaus/NOTES.md) from ten directions.

## Colors

- Use carbon `ink` on warm `paper` for reading and `quiet` for metadata.
- Use `rule` between rows and 2px ink rules between sections.
- Mark the active record with a 4px `red` underline and `aria-current`.
- Use ink on `yellow` for blockers and next actions. Label stale evidence in `warn`.
- Use paper on `blue` for the selected asset details. Keep normal text contrast at least 4.5:1.
- Use the exact product color from `.horsemen/product.json` for the emblem. Pair it with a name and a contrasting silhouette.

## Typography

- Load the local [Outfit variable font](../web/assets/fonts/outfit.woff2) with `sans-serif` fallback. [OFL 1.1](../web/assets/fonts/Outfit-OFL.txt).
- Use 450 for body text, 550 for controls and 650 for headings. Use tabular digits for dates and coverage.
- At 1440px, use 96px for workspaces, 80px for products and 72px for records. Let long names wrap.
- Keep [CSS tokens](../web/catalog.css) in sync with the maps above. For example, `typography.title.fontSize` maps to `--text-title`.

## Layout

- At 1440px, use an 80px header, 64px gutters and a 530 × 224 poster.
- Put Activity in a 390px column after Products, with a 64px gap.
- Give the diary handoff 366px and the Binary detail panel 408px. Stack side panels below the list at 900px or less.
- At 390px, use a 68px header and 20px gutters. Wrap navigation, put the poster below the mission and reduce product emblems from 64px to 48px.
- Keep code, wide tables and diagrams scrollable inside their own containers.

## Components

- The [knight](../web/assets/icons/knight.svg) links to Workspaces. Jump opens with Ctrl+K or Command+K. Escape closes the dialog.
- Pair eight coverage bars with a count. Keep filters active on return to a workspace.
- Sort blockers first. Show unknown, unavailable and legacy states in words. Offer Retry for failed reads.
- Use a date shape for each diary entry. Keep proof and Try it beside the outcome.
- Draw Mermaid with strict security and retain View code. On phones, turn horizontal flows vertically.
- Keep numbered steps beside their real screenshot or example. Ask before loading private GitHub screenshots.
- Group Binary by store. Show verification, account and fetch instructions before opening the original.
- Use [wallpapers](../web/assets/wall/) only on sign-in, the first-visit loading screen and workspace headers. Ridge covers sign-in and loading; Banner heads each workspace. Keep record pages plain.

## Do's and Don'ts

- Do test at 1440px and 390px with keyboard focus visible on paper and colored panels.
- Do use square controls and panels. Reserve circles and triangles for marks, dates and step numbers.
- Don't infer a blocker from missing information or use color alone to identify a product.
- Don't substitute the design frames' sample records, illustrations or verification dates for real evidence.

## Versions

Production here identifies the implementation selected for v3. It does not indicate a live deployment.

| Version | Surface | Status | Frames | Evidence |
| --- | --- | --- | --- | --- |
| 05 Bauhaus | Local workspace | production | [Home, Product, Diary, Anatomy, Binary, Features, mobile](../design/v3/05-bauhaus/NOTES.md#doop-frames) | [Browser checks](../scripts/test_catalog_e2e.py) |
| 05 Bauhaus | Hosted viewer | production | [Home through Features](../design/v3/05-bauhaus/NOTES.md#doop-frames) | [Worker checks](../scripts/test_catalog_hosted.py) |
| 05 Bauhaus | Sign-in page | production | [Brand and Home](../design/v3/05-bauhaus/NOTES.md#doop-frames) | [Sign-in checks](../worker/test/worker.test.js) |
| The Press | The Press | production | No frame. Each medium follows its print genre | [Browser checks](../scripts/test_press_e2e.py) |
| The Library | The Library | production | No frame. Each theme follows its genre | [Browser checks](../scripts/test_library_e2e.py) |
| Engraved Bone | Local workspace | retired | No frame | [Earlier release](https://github.com/forsvn-labs/horsemen/pull/20) |
| Engraved Bone | Hosted viewer | retired | No frame | [Design audit](../docs/product/design-audit.md) |

## Surface map

| Surface | Where in code | Canvas page |
| --- | --- | --- |
| Local workspace | [Working files](../horsemen_core/session_reader.py) and [viewer](../web/viewer.js) | [05 Bauhaus](BINARY.md#05-bauhaus) |
| Hosted viewer | [GitHub reader](../web/hosted-reader.js) and [viewer](../web/viewer.js) | [05 Bauhaus](BINARY.md#05-bauhaus) |
| Sign-in page | [Worker](../worker/src/index.js) and [stylesheet](../web/catalog.css) | [05 Bauhaus](BINARY.md#05-bauhaus) |
| The Press | [Press pages](../web/press/) and [shared bar](../web/press/shared/chrome.css) | No canvas. Each medium keeps its print genre. The Outfit keyring bar and reduced-motion paths are shared. |
| The Library | [Library pages](../web/library/) and [themes](../web/library/themes/) | No canvas. 12 themes share one set of blocks, one tree and one set of keys. Each brings its own type, color, home page and diagram style. |

## Taste and rationale

- **Identity.** The knight replaces the engraved seals, hatching and [ridge of four riders](../web/assets/horsemen-ridge.webp). In the earlier design Vision meant Conquest. On 2026-11-19 the owner kept the kicker, numeral, seal and watermark together. [Earlier theme](https://github.com/forsvn-labs/horsemen/pull/20) · [Finding 9](../docs/product/design-audit.md).
- **Wallpaper.** On 2026-12-14 the owner found the viewer pale and asked for an inspiring background. Ridge brings back four riders at golden hour; Banner puts the brand red, blue and yellow into light over a dark mesa. Paper text sits on an ink fade, and a 48-second drift stops for reduced motion. The images come from ChatGPT image generation, because Google Flow locks a visible Gemini mark on in the owner's region.
- **Themes.** On 2026-12-24 the owner asked for a local reader that is fun to open, with many themes to switch between, like Nook. A theme changes type, color, composition and the home page, never the facts. Each keeps text contrast at 4.5:1 or more and works at 390px. [Browser checks](../scripts/test_library_e2e.py) · [Font credits](../web/assets/fonts/NOTICE.txt).
- **Reading order.** Lead with the next action, then the map, then evidence. On 2026-11-19 the owner chose List first on phones because shrinking the map reduced card text to 4px. [Finding 2](../docs/product/design-audit.md).
- **Voice.** Use plain words, present tense and one idea per line. [Writing standard](../horsemen/references/standard.md).
- **Open question.** Would the seal and name alone be enough on each card? [Earlier proposal](../docs/product/design-audit.md).
