# Horsemen v4 concept: The Press

Status: concept for the owner's review. Nothing here is shipped.

## The idea in one line

Horsemen turns a project's records into the things people already like to
read: a newspaper, a manifesto, a diary, a blueprint and a magazine.

## Why

Nobody wants to read a changelog. People read the news. Today Horsemen shows
Markdown records with a nice frame. The record is still a file, so the
reader still does the work. v4 changes the unit from "file" to "medium".
Each medium has a reading habit that people learned long before software:

| You want to know | You pick up | Built from |
| --- | --- | --- |
| What changed | **The Gazette**, a newspaper with headlines, pictures and an index | PROGRESS (shipped), CHANGELOG |
| Why it exists | **The Manifesto**, a declaration with signed articles and amendments | VISION, DECISIONS |
| What is going on | **The Diary**, a dated journal of what is open, next and stuck | PROGRESS (next, blocked, for people) |
| How it is built | **The Blueprint**, a technical drawing with a bill of materials | ANATOMY, BINARY |
| What it can do | **The Magazine**, feature spreads, how-tos and a style lookbook | FEATURES, DESIGN |

The records stay as they are. Agents keep writing short Markdown with the
Horsemen skill. Only the reading surface changes. The skill becomes the
newsroom; the viewer becomes the newsstand.

## The keyring and the closets

- **The master key** is your GitHub profile or organization. One sign-in
  opens everything you can read.
- **Each project is a closet.** A closet door shows the project color, the
  newest headline and how many unread items wait inside.
- **Inside a closet** sit the five media. Open any one. The keyring bar at
  the top always takes you back, and moves you between media in one tap.
- **The Morning Edition** is the Gazette for all closets at once: the front
  page of everything you own.

## Read it, cross it out

Every headline, diary day, feature and decision has a stable ID. Mark it as
read and it is struck through, like a finished item on a paper list. Unread
counts appear on closet doors and on the keyring bar. Catching up becomes a
task you can finish: zero unread means you are current.

The prototype keeps read state in the browser (`localStorage`). A shipped
version syncs it per GitHub user, so it follows the reader across devices.

## Who it is for (promotion angle)

Horsemen started for one operator with many products. The Press makes it
useful to anyone who has to stay on top of work they did not do themselves:

- Founders and operators who run several products.
- Investors, clients and stakeholders who get a weekly Gazette instead of a
  status meeting.
- New teammates and agents, who read the Manifesto and the Blueprint on day
  one.
- Open-source maintainers who want a readable front page for contributors.

Tagline candidates:

1. **Horsemen. The newsstand for everything you build.**
2. Stop reading changelogs. Read the paper.
3. Your projects, in print.

## Navigation: never lost, never a dead end

- **The keyring bar** sits on every page: the key (home), a closet
  switcher with search, the five media with unread counts, and **Next
  unread**, one button that walks you through everything you have not read.
- **On phones** the media move to a bottom tab bar, like a native app.
- **Deep links** open one story, day or feature, and a highlighter marks it.
- **Undo** follows every read change. Every page ends with "Continue
  reading".
- **Keys:** `n` next unread, `/` switch closet, `[` `]` previous or next
  closet, `1`–`5` media, `h` home, `?` help.

## Pictures: the products, live

Stories, covers and diary pages show real screenshots of each product's
live site, captured at desktop and phone size from links in its records.
A product with no site shows its quick start as a terminal window.

## Motion: each medium moves like its object

One shared system: along the media tabs the next medium slides in like the
next object on a shelf; entering a closet the doors part; the product name
travels between pages. Each medium has one authored moment:

| Medium | Moment |
| --- | --- |
| Home | The master key turns; closet doors swing on a hinge |
| Gazette | The press run; a red pencil strikes what you read |
| Manifesto | Signing draws the signature and presses a wax seal |
| Diary | Pages turn at the spine; polaroids develop |
| Blueprint | A pen plotter draws the system |
| Magazine | The cover turns open; read pages dog-ear |
| Promo | Scrolling turns a changelog into a front page |

Every effect has a reduced-motion path.

## What the prototype proves

`concept/v4/` holds a clickable study. Each medium is a separate page with
its own genre design. They share one data loader, one read-state store and
one keyring bar (`shared/press.js`, `shared/chrome.css`).

| Folder | Surface |
| --- | --- |
| `home/` | The keyring and the closets |
| `gazette/` | The Gazette and the Morning Edition |
| `manifesto/` | The Manifesto |
| `diary/` | The Diary |
| `blueprint/` | The Blueprint |
| `magazine/` | The Magazine |
| `promo/` | A public landing page with fictional data |

### Run it

```sh
python3 horsemen/concept/v4/scripts/build-data.py /path/to/master
python3 horsemen/concept/v4/scripts/capture-shots.py    # optional: live screenshots
python3 horsemen/concept/v4/scripts/build-data.py /path/to/master
cd /path/to/master && python3 -m http.server 8899
open http://127.0.0.1:8899/horsemen/concept/v4/home/
```

`data/` holds private records and screenshots. It is git-ignored. Add
`?demo` to any page (or run without `data/`) to use the fictional Farm
workspace in `sample/`.

### Check it

- `node --test concept/v4/scripts/press.test.js` (shared logic)
- `sh concept/v4/gazette/check.sh`, `sh concept/v4/magazine/check.sh`,
  `sh concept/v4/promo/check.sh`, `node concept/v4/blueprint/check.cjs`
  (browser checks; need the server and `agent-browser`)
- `sh concept/v4/promo/capture.sh` refreshes the promo screenshots from `?demo`.

## Limits

- The prototype reads a local copy of the records. It does not call GitHub.
- Read state lives in one browser.
- Screenshots come from public pages only. Pages behind sign-in, and
  products without a site, fall back to terminal windows or drawn plates.
- Tested in Chromium at 1440 and 390 px. Safari, Firefox and physical
  phones are not tested. Cross-page transitions need a browser with
  cross-document View Transitions; others just navigate.
- Records written before v3 parse less well. The media show the raw text
  when a field is missing.

## If the owner likes it: path to ship

1. Pick the media to keep. Port them into `web/` as views of the hosted viewer.
2. Add a read-state table to the Worker, keyed by GitHub user and item ID.
3. Capture screenshots in the hosted Worker on each push, and let the
   skill name one "picture" per shipped day.
4. Add a weekly Gazette email or RSS feed per closet for stakeholders.
