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
cd /path/to/master && python3 -m http.server 8899
open http://127.0.0.1:8899/horsemen/concept/v4/home/
```

`data/workspace.js` holds private records. It is git-ignored.

## Limits

- The prototype reads a local copy of the records. It does not call GitHub.
- Read state lives in one browser.
- The Gazette uses images that already exist in each repository. Most
  products have none yet, so the paper uses typographic plates instead.
- Records written before v3 parse less well. The media show the raw text
  when a field is missing.

## If the owner likes it: path to ship

1. Pick the media to keep. Port them into `web/` as views of the hosted viewer.
2. Add a read-state table to the Worker, keyed by GitHub user and item ID.
3. Let the skill ask for one "picture" per shipped day (a screenshot path),
   so the Gazette has photos.
4. Add a weekly Gazette email or RSS feed per closet for stakeholders.
