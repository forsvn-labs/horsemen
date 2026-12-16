# Swarm brief: Horsemen v4 "The Press" prototype

Read `CONCEPT.md` in this folder first. It is the product idea. This file
is the build contract that every worker shares.

## Goal

Build one clickable, beautiful study of a single medium. The owner will use
it to decide the next version of Horsemen and to promote it. Be bold and
creative inside your genre. It must feel like the real object (a newspaper,
a diary, a blueprint), not a dashboard dressed up. Classy, never a cartoon.

## Files you own

Work only in your own folder: `concept/v4/<your-folder>/`. Put everything
there (`index.html`, CSS, JS, SVG). Do not edit `shared/`, `data/`, other
folders or anything outside `concept/v4/`. If you need a shared change,
say so in your final report instead.

## Page skeleton (required)

```html
<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>… · Horsemen</title>
<link rel="stylesheet" href="../shared/chrome.css">
<link rel="stylesheet" href="style.css">
</head><body>
<main id="app"></main>
<script src="../shared/markdown.js"></script>
<script src="../data/workspace.js"></script>
<script src="../shared/press.js"></script>
<script src="app.js"></script>
</body></html>
```

In `app.js`, call `Press.mountChrome('<medium-id>')` first. It adds the
keyring bar. Then render from `Press.current()` (the product named by
`?p=<id>`) or, with no `?p`, the whole workspace (`Press.DATA.products`).

## Shared API (`shared/press.js`, read it)

- Data: `Press.DATA.workspace` (`name`, `owner`, `vision` Markdown),
  `Press.DATA.products[]` (`id`, `name`, `color`, `records` {VISION,
  PROGRESS, CHANGELOG, ANATOMY, BINARY, FEATURES, DESIGN, DECISIONS, README}
  as raw Markdown, `images[]` master-relative paths, `lastCommit`
  "ISO|subject").
- Parsers: `Press.diary(p)`, `Press.changelog(p)`, `Press.features(p)`,
  `Press.vision(p)`, `Press.decisions(p)`, plus generic `Press.sections(md,
  level)`, `Press.fields(body)`, `Press.bullets(text)`, `Press.empty(text)`.
- Markdown: `Press.render(md)` (block HTML, safe), `Press.inline(md)`,
  `Press.plain(md)` (text only, for headlines).
- Images: `Press.image(path)` turns an `images[]` entry into a URL.
- Links: `Press.href(medium, productId)`.
- Read state: `Press.itemId(productId, medium, key)`, `Press.isRead(id)`,
  `Press.toggleRead(id)`, `Press.markAll(ids)`, `Press.items(p, medium)`,
  `Press.unread(p, medium)`. Listen for the `press:read` event on
  `document` to re-render. Use the item key convention in `Press.items` so
  counts on the keyring bar match your page.

## Read it, cross it out (required)

Each readable unit (story, day, feature, decision) has a clear control to
mark it read. A read unit is struck through or visibly "done" in a way that
fits your genre (a pen strike in the diary, a red pencil line in the paper,
a "filed" stamp on a decision). It stays readable. Provide "mark all read".

## Data rules

- Use only the real data from `Press.DATA`. Never hard-code private record
  text into your files: this repository is public. `data/` is git-ignored.
- Records vary. Handle missing fields, "Not recorded" and "None"
  (`Press.empty`) gracefully. Fall back to `Press.render` of the raw text.
- Most products have no images. Design typographic or generated SVG plates
  (using the product color) so pages never look empty.

## Quality bar

- Works at 1440 px and 390 px. No horizontal scroll on phones.
- Text contrast at least 4.5:1. Real buttons for controls, visible focus,
  `aria-pressed` on read toggles. Respect `prefers-reduced-motion`.
- Fonts: Google Fonts links are fine for this study. Pick fonts that fit
  your genre.
- No build step, no frameworks, no npm. Plain HTML, CSS and JavaScript.

## Preview

A server already runs from the master folder:
`http://127.0.0.1:8899/horsemen/concept/v4/<your-folder>/` (add
`?p=<product-id>`). Do not start another
server on that port. Check your page in a real browser if you have one
(for example `agent-browser`), at both widths, and fix what you see.
At least run `node --check app.js`.

## Report

End with: what you built, the main file, how to open it, design choices in
three lines, known limits, and any shared change you need.
