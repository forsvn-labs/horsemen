# Usage

Keep four short project records current with your agent, check them, and read
them as canvases in a browser.

## Start

Install the skill into your agent (needs Node.js and npm):

```sh
npx skills add forsvn-labs/horsemen --skill horsemen
```

Or copy the `horsemen/` folder of this repository into your agent's skills
folder. In a new session, ask: "Use Horsemen to initialize this project", or
"Use Horsemen to migrate this project's records".

## Features

### Agent skill

The skill tells your agent how to keep VISION, USAGE, PROGRESS, and ANATOMY
short and current. It is instructions only: no hooks and no background
commands. The agent reads the top of PROGRESS when it starts, and edits a
record only when its work changes a fact in that record.

- "horsemen init": create the missing records from the templates. The agent
  asks you for VISION.
- "horsemen update": review all four records against the code and fix stale facts.
- "horsemen migrate": convert v1 records (BRAIN, STRUCTURE, TECHSTACK,
  STATUS, long PROGRESS logs) in one pass.
- "horsemen check": run `sh scripts/check.sh <project>` from the skill folder.
  It reports missing records, word budgets, legacy files, more than 10
  Shipped items, a TASTE.md without its sections, and malformed DECISIONS
  lines, and exits 1 on any problem.

Any project can add DECISIONS.md: one line per decision with its date, why,
who decided, and a discussion link. The agent adds a line when its work makes
or records a decision.

A product with a visual design can add DESIGN.md (tokens, versions) and
TASTE.md (the owner's taste, with evidence). The designs live in Doop, linked
from ANATOMY Sources. See [design records](horsemen/references/design.md).

Limits: nothing enforces the instructions. Run the check in CI if you want
enforcement.

### CLI

Install from a clone into an isolated environment (Python 3.10+, no
dependencies, Git optional):

```sh
git clone https://github.com/forsvn-labs/horsemen.git && cd horsemen
python3 -m venv .venv && .venv/bin/python -m pip install .
```

- `horsemen check [PATH]`: the skill's checks, plus broken links, missing
  paths in ANATOMY, future dates, canvas files, DESIGN.md front matter, and the
  design canvas in Sources. Legacy files are warnings.
  Exit 0 when clean, 1 on errors, 2 on bad input. Add `--json` for scripts.
- `horsemen inspect [PATH]`: check, plus local Git state and the top of
  PROGRESS. It never queries remote services.
- `horsemen vision`, `usage`, `progress`, or `anatomy`: print one record and
  its findings.
- `horsemen show [TARGET]`: a short index, one section (`progress#Next`), or a
  canvas outline, sized for agents.
- `horsemen canvas apply NAME --ops FILE`: change one canvas file in
  `.horsemen/canvas/`. It checks and formats the file and does not commit.
- `horsemen mcp`: run the local MCP server with the tools `read` and
  `canvas_edit`. `horsemen mcp install` registers it with Claude Code and Codex
  through their own commands; `horsemen mcp status` reports it.

Without installing: `python3 -B -m horsemen_core --help` from the repository
root. Linux and macOS are tested; Windows is not.

### Viewer

Open <https://horsemen.forsvn.com> and sign in with GitHub. Choose the
repositories to show. Each project opens as a canvas of its records. Each
record opens as its own canvas with a card for each section, and a card opens
the reading view. Share a link such as
`horsemen.forsvn.com/owner/repo?record=progress`. Public repositories open
without sign-in; private ones need GitHub access.

In the hosted viewer, edit a canvas: move cards, add notes, drop files, and
connect elements. Each save is one commit by you, to the default branch. When
that branch is protected, the save goes to a branch named horsemen/canvas with
a link to open a pull request.

Home shows what changed since you last looked. Choose Since (Last visit, 24
hours, 7 days, 30 days, or a commit); the default is 7 days. Each record card
has a plate with its signal changes and links to the commits and the diff. The
change rail lists pull requests that wait on you, new decisions, and one line
for all other commits. Mark caught up saves this commit as your last visit in
this browser. On a phone, the same items open in the list.

Run the viewer locally with an existing `gh` sign-in:
`python3 scripts/serve_gui.py`, then open <http://127.0.0.1:8787>. Preview a
working copy with `--project .`. The local viewer is read-only. To host your
own, see [worker/README.md](worker/README.md).

Limits: the viewer stores no project data. Catch-up reads GitHub history, so a
working-copy preview has none, and the public view checks no pull requests. It shows the default branch, so
push record changes to see them. A folder is a project when it has at least
two of the four records.
