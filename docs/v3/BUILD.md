# Horsemen v3 build brief

Every v3 build worker reads this file first.

## Sources of truth

- Spec: [spec.md](spec.md). Record templates: [templates/](templates/).
- Decisions: [DECISIONS.md](../../.horsemen/DECISIONS.md). The design is 05 Bauhaus:
  [design/v3/05-bauhaus/](../../design/v3/05-bauhaus/) (frame HTML exported
  from Doop canvas `MEZiTzxboK`, page `OfJ9PpBA36`).
- How to develop and verify: [CONTRIBUTING.md](../../CONTRIBUTING.md) and
  [ANATOMY.md](../../.horsemen/ANATOMY.md).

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
| W2 Records | `horsemen_core/records_v3.py`, `horsemen_core/migrate_v3.py`, `horsemen_core/v3util.py`, `horsemen_core/templates_v3/`, their tests |
| W3 Anatomy | `horsemen_core/anatomy_scan.py`, its tests and fixtures |
| W4 Binary | `horsemen_core/binary.py`, its tests and fixtures |
| W5 Skill | `horsemen/` (SKILL.md, references, scripts/check.sh) |
| W6 Viewer | `web/`, `worker/`, `DESIGN.md`, browser E2E scripts, `scripts/serve_gui.py`, `horsemen_core/gui.py`, `horsemen_core/session_reader.py`, `horsemen_core/gui_links.py` |

Each Python module exposes plain functions that return findings as
dictionaries with `repo`, `path`, `line`, `code`, `severity`, `message` and
`fix`, sorted by path, line and code. Use the Python standard library only.
Python 3.10 or later.

## Working rules

Six workers share one checkout: /Users/hungv47/agents-forsvn/horsemen, on
branch `v3`. Others edit files at the same time as you.

1. Stay on branch `v3`. Never switch branches, and never run `git stash`,
   `git reset`, `git checkout -- <path>`, `git restore`, `git clean`,
   `git rebase`, `git pull` or `git push`. The integrator pushes.
2. Edit only the files you own. If you need a change in a file that
   another worker owns, write it in your final report instead.
3. Commit only your own paths: `git add <your paths>` then
   `git commit -m "..."`. Never `git add -A` or `git add .`. If
   `index.lock` exists, wait a few seconds and retry.
4. List the failure modes, then write failing tests, then write the code.
5. Run your own tests by module, for example
   `.venv/bin/python -m unittest tests.test_workspace -v`. Other workers'
   files may be half written, so the integrator runs the full verification.
6. In your final report, list what works, how to try it, the exact test
   command with its result, your commit SHAs, and the limits.
7. Do not edit PROGRESS.md or DECISIONS.md; the integrator does that.

## Shared helpers

Do not import from `horsemen_core/records.py`. It is v2 and will be
removed. Shared helpers (dates, Git calls, legacy detection) live in
`horsemen_core/v3util.py`, owned by W2. `horsemen_core/yaml_subset.py` stays.
