---
name: horsemen
description: Use for Horsemen commands, for reading or updating a project's documents in .horsemen/, and when starting or finishing work in a Horsemen master workspace.
---

# Horsemen v3

Every project keeps its documents in one folder, `.horsemen/`. A master folder has the same folder, with its children under `.horsemen/projects/`.

## Start of work

In the master folder read `.horsemen/rollup.md` and `.horsemen/VISION.md` first. Choose and enter the child repo. Migrate legacy records before other record work. Read the newest diary day, then only relevant features, decisions, sources and assets. Confirm code and access before acting.

Without file access, use `horsemen ls`, `read PROJECT/DOCUMENT[#section]`, `find WORDS`, `vault`, or the same four tools through `horsemen mcp`.

## Documents

Follow the [writing standard](references/standard.md).

| `.horsemen/` | Voice |
| --- | --- |
| VISION.md | Owner's manifesto: pain, promise, choice |
| PROGRESS.md | Warm daily letter without jargon |
| FEATURES.md | Steps for every shipped task |
| ANATOMY.md | Exact [operator map](references/anatomy.md): tools, structure, diagrams |
| BINARY.md | [Vault map](references/binary.md) of originals outside Git |
| DESIGN.md | [Rules and taste](references/design.md) with evidence |
| DECISIONS.md | Optional |

README.md (welcome) and CHANGELOG.md (release notes) stay in the root. Add no other documents. Ask the owner before changing VISION or adopting a preference.

## End of work

Update only changed facts. Merge today's evidence into one diary entry. Return to master, check the child and run `horsemen` to refresh the roll-up. Report gaps.

## Commands

Never run `git init`, create a remote or commit in master. Preview writes with `--dry-run`.

- `horsemen init --workspace .`: start a master. `horsemen add PATH`: reconcile a child.
- `horsemen init --product PATH`: add missing [records](references/templates.md).
- `horsemen update [PATH]`: reconcile evidence.
- `horsemen migrate [PATH] [--all]`: [preview](references/migrate.md) before `--apply`.
- `horsemen check [PATH] [--all] [--online]`. Fallback: `sh scripts/check.sh PATH`.
- `horsemen open`: read everything in the local Library. `--demo` needs no master.
