# Usage

Start with [Progress](PROGRESS.md) to catch up. Open [Vision](VISION.md) for direction or [Anatomy](ANATOMY.md) for tools, connections and original sources.

## Start

Open the [Horsemen workspace](https://horsemen.forsvn.com/forsvn-labs/horsemen) to try a public project. To keep records in your own project, install the agent skill with Node.js and npm:

```sh
npx skills add forsvn-labs/horsemen --skill horsemen
```

Or copy the [skill folder](horsemen/) into your agent’s skills directory. Start a new session.

## Features

### Agent skill

| Ask your agent | Result |
| --- | --- |
| `horsemen init` | Creates missing records. Supply the vision and boundaries. |
| `horsemen update` | Checks the records against product features, tools, discussions and shipped work. |
| `horsemen migrate` | Moves legacy records into the four records and preserves links and history. |
| `horsemen check` | Runs the shell check for record presence, budgets, shipped count, legacy files and decision format. |

Record a choice, reason, owner and discussion in optional [Decisions](DECISIONS.md). The skill runs when an agent uses it. The checker can validate format. Coverage needs comparison with the product.

#### Design and taste

For brand and UI, open [Design](DESIGN.md) for production rules and [Taste and rationale](DESIGN.md#taste-and-rationale) for the owner’s preferences and evidence. Older projects can open their Taste card until they migrate.

### Viewer

#### Try a shipped change

Open **Progress → Shipped**. Choose **Try it** beside the proof to open the feature or its usage instructions. The same link follows the entry into **Daily changes**. Internal changes list proof only.

| To | Use |
| --- | --- |
| Open or share a project | Choose a project or select **Copy link** in the hosted viewer. Sign in with GitHub for private repositories. Use the account menu to choose repositories, add or switch accounts, refresh, or sign out. [Public view](https://github.com/forsvn-labs/horsemen/pull/25) |
| Catch up | On Home choose **Since** (last visit, 24 hours, 7 days, 30 days or a commit). Follow record changes, PRs and decisions. **Mark caught up** saves the commit in this browser. Public views omit PR checks. [Home screenshot](https://github.com/user-attachments/assets/49728130-bd73-45c5-aeb5-2a23ef878769) |
| Read the diary | Open **Daily changes** and expand a date for outcomes and proof. [Daily changes screenshot](https://github.com/user-attachments/assets/fc7484a7-3c35-4db7-9b5b-3ea3abd48354) |
| Find or read a passage | Use **Jump** (⌘/Ctrl+K). Open a card in Canvas or List. Follow a related file and use Back to resume. The reader menu offers overview, full document, Markdown and reading settings. [Reader screenshot](https://github.com/user-attachments/assets/aa853eae-8f14-4a1b-aa03-b843126a2dd4) |
| Navigate a board | Select a board in the rail. Pan, zoom, follow connectors or switch to List on a phone. Press `?` for shortcuts. Choose a theme in the account menu. [Example board](https://horsemen.forsvn.com/forsvn-labs/horsemen?canvas=roadmap) |
| Inspect evidence | Select a media or document player to load it. Open CSV/TSV tables, image cards, or a record section with a Mermaid diagram. For a local Linear issue preview, set `LINEAR_API_KEY`. [Players and tables](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#players-and-tables) |
| Edit a canvas | With hosted write access select **Edit**. Move, add, connect or delete cards. Paste links, drop images or tables, then **Save → Commit**. Protected branches offer a PR. [Save preview](https://github.com/user-attachments/assets/9c740ea3-27e5-46d4-89cb-cdcc62dd06b5) |

The viewer reads the default branch. A project needs at least two core records. Run a read-only local viewer with `python3 scripts/serve_gui.py` and a `gh` sign-in. Add `--project .` to preview working files without catch-up history. [Local setup](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#discuss-a-working-copy) · [Self-hosting](worker/README.md)

### CLI

From a clone, use Python 3.10+ on Linux or macOS. Install in a virtual environment or run `python3 -B -m horsemen_core --help` from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/horsemen check .
```

| Command | Result |
| --- | --- |
| `horsemen check [PATH]` | Checks records, links, paths, dates, design records and canvas files. Add `--json`. Exit 0 for clean, 1 for errors, 2 for bad input. |
| `horsemen inspect [PATH]` | Adds local Git state and the top of Progress. |
| `horsemen vision`, `usage`, `progress`, `anatomy` | Prints the named record and findings. |
| `horsemen show 'progress#Next'` | Prints one section. Omit the target for the index, or name a canvas or element. |
| `horsemen canvas apply NAME --ops FILE` | Validates and writes local canvas edits. Commit them separately. |
| `horsemen mcp install` | Registers the local server with Claude Code and Codex. Use `mcp status` to inspect registration or `horsemen mcp` to serve `read` and `canvas_edit` over stdio. |
