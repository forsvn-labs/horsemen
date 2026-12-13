# Anatomy

One repository holds the agent skill (Markdown instructions), a Python CLI
with a local viewer, and a hosted viewer on a Cloudflare Worker.

## Stack

- Agent skill — Markdown instructions and a POSIX shell check. Node.js and npm's `npx skills` install it. Claude Code and Codex can also register the local MCP server (stdio, protocol 2025-06-18).
- CLI and local viewer — Python 3.10+ standard library, Git for repository state and GitHub CLI (`gh`) for remote reads. [Build system and wheel dependencies](pyproject.toml).
- Browser — HTML, CSS and JavaScript, JSON Canvas 1.0, vendored Mermaid 12, [cn/lite 0.5.2](web/vendor/cn.LICENSE.txt) and [Fontzz fonts and licenses](web/assets/fonts/NOTICE.txt).
- Hosted viewer — Cloudflare Workers and static assets. Bun installs Wrangler 4. [Direct tools and overrides](worker/package.json) · [Resolved dependencies](worker/bun.lock).
- Verification — GitHub Actions, uv, pip, setuptools, wheel, Python unittest and Node.js tests on Linux and macOS. [Versions and build steps](.github/workflows/verify.yml). Browser E2E uses agent-browser.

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

```mermaid
flowchart LR
  viewer["Viewer"] -->|read/save| worker["Worker"]
  worker -->|GitHub App| github["GitHub API"]
  viewer -->|read| local["Local server"]
  local -->|gh| github
  local -->|preview| repo["Project files"]
  local -->|issue| linear["Linear API"]
  viewer -->|play| media["Media host"]
  agent["Agent + skill"] -->|edit| repo
  agent -->|MCP stdio| cli["CLI"]
  cli -->|check/edit| repo
```

- Catch-up compares GitHub history with a commit saved in browser storage per project.
- One version in `horsemen_core/__init__.py` names the wheel and the skill ZIP.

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

- Hosted sign-in and saves use the Horsemen Viewer GitHub App. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG` and `SESSION_KEY` in Cloudflare Worker secrets via Wrangler. Optional public reads use `GITHUB_PUBLIC_TOKEN`. [Setup and legacy editor settings](worker/README.md#deploy).
- Local Linear previews use `LINEAR_API_KEY` in the server environment. Media cards use provider-managed access for YouTube, Vimeo, Loom, Figma and Google Drive, Docs, Sheets and Slides. [Supported links](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#players-and-tables).
- [Decisions](DECISIONS.md) connects discussions to implementation. For Home, follow the [approved proposal](docs/product/catch-up.md) to the [shipped change and screenshots](https://github.com/forsvn-labs/horsemen/pull/68) and [view code](web/catchup-view.js).
- [Doop originals](https://doop.design/c/-lKBXHE2cs) hold Engraved Bone and Home explorations. The owner's Doop account edits them. Frames load fonts via jsDelivr. [Brand rules and versions](DESIGN.md) · [Taste and rationale](DESIGN.md#taste-and-rationale).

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
