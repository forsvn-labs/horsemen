---
name: horsemen
description: Use for Horsemen commands and when starting or finishing work in a Horsemen master workspace.
---

# Horsemen v3

## Start of work

In the master folder read `.horsemen/rollup.md` and workspace VISION.md first. Choose and enter the child repo. Migrate legacy records before other record work. Read the newest diary day, then only relevant features, decisions, sources and assets. Confirm code and access before acting.

## Eight child records

Follow the [writing standard](references/standard.md).

| File | Voice |
| --- | --- |
| VISION.md | Owner's manifesto: pain, promise, choice |
| ANATOMY.md | Exact [operator map](references/anatomy.md) |
| BINARY.md | Exact [asset directory](references/binary.md) |
| DESIGN.md | [Rules and taste](references/design.md) with evidence |
| PROGRESS.md | Warm daily letter without jargon |
| FEATURES.md | Step-by-step playbook for every shipped task |
| README.md | Public welcome and quick start |
| CHANGELOG.md | Dated release notes for users |

DECISIONS.md is optional. The owner sets VISION. Ask the owner before changing direction or adopting a preference.

## End of work

Update only changed child facts: steps, media, stack, accounts, diagrams and release notes. Merge today's evidence into one diary entry. Return to master, check the child and run `horsemen` to refresh the roll-up. Report gaps.

## Master commands

Run `horsemen` only on request. Never run `git init`, create a remote or commit in master. Ask for workspace ID, name, GitHub owner and vision. Create missing VISION.md, ANATOMY.md and BINARY.md in master. Manage only the `<!-- horsemen:start -->` to `<!-- horsemen:end -->` block in AGENTS.md. Discover children, write missing `.horsemen/product.json` with color (unstaged), refresh `.horsemen/workspace.json` and the roll-up.

Preview writes with `--dry-run`.

- `horsemen init --workspace .`: start a plain or Git master. Git masters ignore children. `horsemen add PATH`: reconcile a child.
- `horsemen init --product PATH`: add missing [records](references/templates.md).
- `horsemen update [PATH]`: reconcile evidence. `--verify-assets` requests reads.
- `horsemen migrate [PATH] [--all]`: [preview](references/migrate.md) before `--apply`.
- `horsemen check [PATH] [--json]`: offline. `--online` checks assets; `--all` checks children. Fallback: `sh scripts/check.sh PATH`.
- `horsemen press`: read records as a newspaper and cross items out. `--demo` needs no master.
