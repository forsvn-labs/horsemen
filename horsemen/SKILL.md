---
name: horsemen
description: Keep a project's four records (VISION, USAGE, PROGRESS, ANATOMY) short and current. Use when you start work in a project that has them, when work changes a recorded fact, or for "horsemen init/update/migrate/check".
---

# Horsemen

Four Markdown files let a returning operator or agent catch up in five minutes.

| Record | What the reader finds | Words |
| --- | --- | --- |
| VISION.md | Intended user, outcome, trade-offs and boundaries | 300 |
| USAGE.md | Every shipped feature, how to use it and what to expect | 800 |
| PROGRESS.md | Next action, active work, commitments, ideas and shipped changes | 600 |
| ANATOMY.md | Code map, tools, connections, access and original sources | 800 |

## Start of work

Read the next action and Shipping in PROGRESS. Follow links for the task at hand.

## End of work

Edit the affected facts from evidence. Follow the [writing standard](references/standard.md).

- For each shipped outcome, add its date and proof to Shipped. For a user-facing change, add a **Try it** link to the feature or its exact Usage instructions. For visible changes, link a screenshot or recording when available. Keep the latest ten here and preserve older entries in the linked changelog.
- Add, change or retire the feature's USAGE entry. Update ANATOMY when a component, integration, credential name, connection or source changes.
- Keep ideas in Backlog with their discussion. Move them to Next when committed, then Shipping when work starts.
- Record decisions and open questions in optional [DECISIONS.md](references/templates.md#decisionsmd). Link the discussion and the affected work. In optional [DESIGN.md](references/design.md), keep production rules and the owner’s taste with its evidence.
- The owner sets VISION. Ask before changing direction.

## Commands

- `horsemen init`: create missing records from the [templates](references/templates.md). Ask the owner for VISION.
- `horsemen update`: reconcile features with product entry points, tools with manifests and config, and progress with shipped work and discussions. Flag gaps in the available evidence.
- `horsemen migrate`: follow the [migration guide](references/migrate.md).
- `horsemen check`: from this skill folder run `sh scripts/check.sh <project-root>`. Check coverage against the sources by hand.
