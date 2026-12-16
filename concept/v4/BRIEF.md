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

---

# Round 2: real screenshots and one navigation model

The owner loved round 1. Two asks: real screenshots of the apps, and
navigation and UX that feel effortless. Read the new parts of
`shared/press.js` and `shared/chrome.css` first.

## What changed in shared (already done, do not edit shared/)

- **Data loader.** Replace `<script src="../data/workspace.js"></script>`
  with `<script src="../shared/load-data.js"></script>` in your
  `index.html`. With `?demo` (or when `data/` is missing, as in a public
  clone) it loads the fictional Farm sample from `sample/workspace.js`.
  Keep `?demo` working: always build links with `Press.href(medium, id)`
  and `Press.home(openId)`, never by hand.
- **Screenshots.** `p.shots[]` holds real captures of live pages:
  `{url, kind: 'desktop'|'phone', title, file}`. Use
  `Press.shotFor(p, markdownText, kind)` to get `{src, url, title}` for
  the page a story or feature links to, else the product's home page, or
  `null`. `Press.shots(p, kind)` lists them. Fall back in this order:
  shot → `p.images` → `Press.terminal(p)` (a quick-start shell snippet,
  show it as a real terminal window) → your generated plate.
- **Keyring bar v2.** `Press.mountChrome(medium)` now gives every page a
  closet switcher (with search), media tabs with icons and counts, a
  phone bottom tab bar, a "Next unread" button, undo toasts for every
  read change, and keys (`n`, `/`, `[` `]`, `1`–`5`, `h`, `?`).
- **Deep links.** `#<itemId>` scrolls to and highlights the element whose
  `id` (or `data-item`) equals that item ID. "Next unread" uses it.
- **Read state.** `Press.setRead`, `toggleRead` and `markAll` now show an
  undo toast themselves. Remove any toast or undo you built. `markAll`
  skips items already in that state.

## Your job this round

1. **Real pictures.** Show screenshots as the hero of your medium, framed
   in a way that fits your genre (a halftone press photo in the paper, a
   taped polaroid in the diary, a full-bleed photo spread or a phone in
   hand in the magazine, a "site photo" pinned to the drawing in the
   blueprint, and so on). Caption each with the page title and a link to
   the live URL. Use phone shots where they look better. Use `loading=
   "lazy"`, `alt` text, and fixed aspect ratios so the layout never jumps.
2. **Anchors.** Put `id="<itemId>"` on the container of every readable
   unit (story, day, feature, decision, the vision, the drawing) so deep
   links and "Next unread" land on it. Exactly one element per item ID.
3. **Navigation and UX.** Make the page self-explanatory for a first-time
   reader:
   - Remove in-page navigation that the bar now does (closet pickers,
     duplicate medium links). Keep one clear "back to all" link in your
     genre's voice that uses `Press.href(medium)` (the workspace view of
     your medium), and label it with the destination.
   - In the product view, add a compact in-page table of contents or index
     that jumps to items (`#itemId` links) and shows read and unread.
   - At the end of the page, add a "Continue reading" footer: the next
     unread item (`Press.queue(medium)[0]`), plus the same product in the
     next medium. Never a dead end.
   - Read controls: same words in every medium. "Mark read" and, when
     read, "Read" with a check and `aria-pressed="true"`. Hit area at least
     40 by 40 px. Keep your genre's strike or stamp.
   - Empty and odd states: product with no items, no shots, a record
     that does not parse. Show a short helpful line, never a blank panel.
   - Check the page with the phone bottom bar: nothing hidden behind it.
4. Verify in a real browser at 1440 and 390 px, with `?p=` for at least
   three products (one with shots, one without), the workspace view, and
   `?demo` once the sample exists. Click every link you add. Run your
   checks again.

Report as before, plus the URLs you checked.

---

# Round 3: motion, effects and craft (10x)

The owner wants this to feel like the best product of the decade. Motion
must come from the object each medium imitates. No generic fade-and-rise
on every section, no hover lifts, no parallax for its own sake.

## Shared motion system (done, in shared/; do not edit)

- Cross-page **View Transitions** for every page (`chrome.css`). Along the
  media tabs the next medium slides in from its side; entering a closet,
  the doors part from the middle; leaving, they close. The top bar holds
  still and the red tab underline glides to the new tab.
- **Shared element:** put `data-vt="product-name"` on exactly one element
  per page: the main product title (home: the open closet's title). The
  name then morphs between pages. Never on more than one element.
- Tokens: `--press-ease: cubic-bezier(.16,1,.3,1)` (arrivals),
  `--press-ease-in` (exits), `--press-view: 460ms`. Use them.
- Feedback that exists already: count ticks, the highlighter sweep on
  deep-link arrival, the "Current" stamp, undo toasts.

## Your job: one authored focal moment, plus honest feedback

1. **Focal moment** (500–800 ms, once per page load or per action, never
   looping). Make it specific to your object (see your task).
2. **Read feedback.** Marking read is the core action: make the strike,
   stamp or tick physically convincing (SVG stroke drawn with
   `stroke-dashoffset` and a slight hand wobble, ink spread with a mask,
   a stamp that lands with weight). Unmarking reverses it quickly.
3. **Supporting motion** only where it explains state: opening, closing,
   expanding, switching. 150–300 ms. Exit faster than entrance.
4. **Material.** Reach past transform and opacity where it fits: clip-path
   reveals, masks, filters, light and shadow, SVG strokes, scroll-driven
   animation (`animation-timeline: view()`) only when scroll position
   carries meaning, with a static fallback.
5. **Craft details.** Theme the browser surfaces from your palette: text
   `::selection`, `caret-color`, scrollbars, focus rings, link underline
   offset, tabular numerals.
6. **Performance and access.** Content is visible by default (a failed
   script never hides it). Animate transform, opacity, clip-path, filter
   in bounded regions; `will-change` only during the animation. Every
   effect has a `prefers-reduced-motion` path that keeps meaning (state
   and color changes) and drops spatial movement. No layout jumps.
7. **Verify.** Watch it in a real browser: record frames or a filmstrip
   (`agent-browser` screenshots in sequence, or the `record`/video
   feature if available) of the focal moment and the read action, once
   normally and once with reduced motion (`agent-browser` can emulate
   media features; or temporarily force the media query). Fix jank,
   flashes and clipping. Check 1440 and 390 px.

Report as before, plus: the focal moment in one line, and how to see it.
