---
name: horsemen
description: Keep a project's four records (VISION, USAGE, PROGRESS, ANATOMY) short and current. Use when you start work in a project that has them, when you finish work that changes what they say, or for "horsemen init/update/migrate/check".
---

# Horsemen

Four Markdown files at the project root let a new person or agent
understand the project in five minutes.

| File | Answers | Word budget |
| --- | --- | --- |
| VISION.md | Why does this exist? Who is it for? What will it never be? | 300 |
| USAGE.md | What can people do with it, and how? | 800 |
| PROGRESS.md | What is shipping, next, in the backlog, and shipped? | 600 |
| ANATOMY.md | How is it built and run? Where do things live? | 800 |

The owner writes VISION. Agents keep the other three current from evidence.

A project with a visual product adds DESIGN.md (tokens, versions) and
TASTE.md (the owner's taste, with evidence). Design originals live in Doop,
not in a design repo or Drive. See [design records](references/design.md).

## Start of work

Read the top of PROGRESS (the next action and the Shipping section). Open the
other records only when the task needs them. The code is the source of truth
for the details. The records say what the code cannot.

## End of work

If the work changed a fact in a record, edit that line. If not, change
nothing. Do not add dates, logs, or receipts. Do not report this upkeep
unless the user asks.

- Shipped: move the item to Shipped with its date and a link (PR, commit, or URL).
- Feature added or changed: update USAGE.
- Structure, stack, commands, or external sources changed: update ANATOMY.
- Direction changed: ask the owner before you edit VISION.
- If you made or recorded a decision, add one DECISIONS line with its
  discussion link ([format](references/templates.md#decisionsmd)).

## Commands

- `horsemen init`: create the missing records from
  [templates](references/templates.md). Ask the owner for VISION. Do not guess intent.
- `horsemen update`: review all four records against the current code and
  recent work. Fix stale facts. Cut what fails the standard.
- `horsemen migrate`: convert old records. Follow [migrate](references/migrate.md).
- `horsemen check`: run `sh scripts/check.sh <project-root>` from this skill folder.

## Writing standard

Every edit follows the [writing standard](references/standard.md). Short
version: each line must change what a reader does. Link, do not copy. Delete
what is stale; Git keeps the history.
