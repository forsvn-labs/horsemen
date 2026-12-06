# Anatomy

One repository holds the agent skill (Markdown instructions), a Python CLI
with a local viewer, and a hosted viewer on a Cloudflare Worker.

## Stack

- Skill: Markdown and a POSIX shell check. Nothing runs in an agent session
  unless the agent runs it.
- CLI and local viewer: Python 3.10+ standard library only; Git optional.
  setuptools builds the wheel.
- Viewer: static HTML, CSS, and JavaScript with no build step. Mermaid 12.3.0
  and the fonts are vendored in `web/vendor/` and `web/assets/`.
- Hosted viewer: a Cloudflare Worker (Wrangler 4.165.0, installed with Bun)
  for GitHub App sign-in, a read-only proxy, and one canvas write route.
- Agent tools: an MCP stdio server (protocol 2025-06-18) with `read` and `canvas_edit`.
- Canvas files: JSON Canvas 1.0 with the Horsemen profile, one element on
  each line so Git diffs stay small.
- CI: GitHub Actions on Linux and macOS with Python 3.10 and 3.14 and Node.js 20+.

## Map

- `horsemen/`: the installable skill: `horsemen/SKILL.md`,
  `horsemen/references/`, and `horsemen/scripts/check.sh`.
- `horsemen_core/`: the CLI package. `records.py` checks records, `cli.py`
  holds the commands, `gui.py` and `session_reader.py` serve the local viewer,
  `canvas.py` reads canvas files, and `agent_tools.py` and `mcp.py` serve agents.
- `web/`: the viewer for both modes. `web/hosted-reader.js` is the browser
  port of the Python GitHub reader. `web/catchup.js` holds the catch-up signal
  rules (pure); `web/catchup-view.js` draws them on Home.
- `worker/`: the Worker for horsemen.forsvn.com.
- `scripts/`: `scripts/verify.py` (release check), `scripts/distribution.py`
  (skill ZIP), browser E2E checks, and `scripts/serve_gui.py`.
- `tests/`: Python and JavaScript unit tests. `tests/fixtures/canvas/` holds
  the cases that both canvas readers must agree on.
- `docs/product/`: viewer requirements, design audit, and the canvas workspace design.
- `.horsemen/canvas/`: this project's own canvases.

## How it connects

1. Agents follow `horsemen/SKILL.md` and edit the records with their own tools.
2. `horsemen/scripts/check.sh` and `horsemen check` apply the same budgets.
   The CLI adds link, path, date, and canvas checks.
3. The viewer reads records and canvas files from GitHub: locally through
   `gh`, hosted through the Worker with the user's own token.
4. Catch-up: both readers return raw history since an anchor (`/api/changes`);
   `web/catchup.js` turns it into plates and the change rail. The anchor lives
   in browser storage, per project.
5. A hosted canvas save is one commit by the person who saves.
6. One version in `horsemen_core/__init__.py` names the wheel and the skill ZIP.

## Run

- Set up once: `python3 -m venv .venv`, then
  `.venv/bin/python -m pip install 'setuptools==78.1.1' wheel`.
- Verify: `.venv/bin/python -B scripts/verify.py --output DIR` with a new
  directory outside the checkout. It runs every unit test, builds the wheel
  and the skill ZIP, and tests the installed CLI.
- Check records: `sh horsemen/scripts/check.sh .` or `python3 -B -m horsemen_core check`.
- Local viewer: `python3 scripts/serve_gui.py`, then open <http://127.0.0.1:8787>.
- Browser checks (need agent-browser): `python3 scripts/test_gui_e2e.py --output DIR`
  and `python3 scripts/test_hosted_e2e.py --output DIR`.
- Real agent sessions: `python3 -B scripts/agent_sessions.py --output DIR`.
  It uses real Claude Code and Codex accounts and costs tokens, so
  verification does not run it.
- Deploy the Worker: `cd worker && bunx wrangler deploy`. See [worker/README.md](worker/README.md).

## Sources

- Cloudflare Worker `horsemen`: serves horsemen.forsvn.com. Access: the owner's Cloudflare account, through the wrangler sign-in.
- GitHub App `horsemen-viewer` (Horsemen Viewer): sign-in, reads, and canvas
  saves with Contents read and write. Access: the owner's GitHub account; its settings live only in Worker secrets.
- Linear issue previews in the local viewer: a local `LINEAR_API_KEY`.
- Doop canvas [Horsemen](https://doop.design/c/-lKBXHE2cs): Engraved Bone tokens and the catch-up home options (2026-12-05). Fictional "Lantern" data only. Access: the owner's Doop account (free plan: 2 font families, so frames load fonts from jsDelivr).

## Gotchas

- This repository is public. Use fictional data in fixtures and tests. Never
  copy private records or account details.
- `web/hosted-reader.js` must match `horsemen_core/gui.py`;
  `tests/test_hosted_reader.cjs` compares them. Change both together.
- The Python and JavaScript canvas readers share `tests/fixtures/canvas/`.
  Add a new case there, not in one language only.
- Every GitHub call the hosted reader makes needs a route with strict query
  rules in `worker/src/index.js`. Add Worker tests for allowed and refused queries.
- The viewer's internal key for Anatomy is `structure`; share links use
  `?record=anatomy`, and the old spelling still opens.
- The hosted viewer stores no project data. Saves write only canvas and media files
  under .horsemen and never force or delete a branch.
- A passing build is not a release. PyPI, skill installs, and Worker deploys
  are separate actions.
