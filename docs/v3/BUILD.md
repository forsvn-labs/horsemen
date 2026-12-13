# Horsemen v3 build brief

Every v3 build worker reads this file first.

## Sources of truth

- Spec: [spec.md](spec.md). Record templates: [templates/](templates/).
- Decisions: [DECISIONS.md](../../DECISIONS.md). The design is 05 Bauhaus:
  [design/v3/05-bauhaus/](../../design/v3/05-bauhaus/) (frame HTML exported
  from Doop canvas `MEZiTzxboK`, page `OfJ9PpBA36`).
- How to develop and verify: [CONTRIBUTING.md](../../CONTRIBUTING.md) and
  [ANATOMY.md](../../ANATOMY.md).

## Master projects

| Master project | Local folder | GitHub owner of children |
| --- | --- | --- |
| FORSVN | `~/agents-forsvn` | `forsvn-labs` |
| IPSE | `~/agents-ipse` | `hungv47` |
| Katalon | `~/agents-katalon` | `hungv47` |

Horsemen never runs `git init` in a master folder, never creates a GitHub
repo, and never commits in a master folder. Do not change any repo other
than horsemen. Use the real repos only as read-only test input.

## Module ownership

Each worker owns only its files. Do not edit files that another worker owns.
The integrator (the orchestrator) wires modules into `horsemen_core/cli.py`
and resolves merges.

| Worker | Owns |
| --- | --- |
| W1 Workspace | `horsemen_core/workspace.py`, its tests |
| W2 Records | `horsemen_core/records_v3.py`, `horsemen_core/migrate_v3.py`, `horsemen_core/templates_v3/`, their tests |
| W3 Anatomy | `horsemen_core/anatomy_scan.py`, its tests and fixtures |
| W4 Binary | `horsemen_core/binary.py`, its tests and fixtures |
| W5 Skill | `horsemen/` (SKILL.md, references, scripts/check.sh) |
| W6 Viewer | `web/`, `worker/`, `DESIGN.md`, browser E2E scripts |

Each Python module exposes plain functions that return findings as
dictionaries with `repo`, `path`, `line`, `code`, `severity`, `message` and
`fix`, sorted by path, line and code. Use the Python standard library only.
Python 3.10 or later.

## Working rules

1. List the failure modes, then write failing tests, then write the code.
2. Run the full verification from CONTRIBUTING.md before you open a PR.
3. Commit as you go. Push your branch. Open one PR against `v3`, not
   `main`, with `gh pr create --base v3`. Never force-push.
4. In the PR body, list what works, how to try it, the exact test command
   with its result, and the limits.
5. Keep records current only for facts your change makes true. Do not edit
   PROGRESS.md or DECISIONS.md; the integrator does that.
