# Anatomy

The CLI reads child checkouts and writes a local handoff. The hosted viewer
builds a fresh view from the GitHub repositories its reader can access.

## Stack

| ID | Version | Job | Source |
| --- | --- | --- | --- |
| `runtime:python` | >=3.10 | CLI, local HTTP server and unittest | [Package](../pyproject.toml) |
| `cli:git` | 2 | Identify worktrees, inspect tracked files and protect migration targets | [Discovery](../horsemen_core/workspace.py) |
| `cli:sh` | managed | Run the portable skill check | [Checker](../horsemen/scripts/check.sh) |
| `cli:awk` | managed | Check headings, dates and managed blocks | [Checker](../horsemen/scripts/check.sh) |
| `cli:grep` | managed | Detect master instructions | [Checker](../horsemen/scripts/check.sh) |
| `cli:head` | managed | Recognize migration pointers | [Checker](../horsemen/scripts/check.sh) |
| `manager:uv` | managed | Provision Python and build tools in CI | [Workflow](../.github/workflows/verify.yml) |
| `pypi:pip` | managed | Build and install the wheel in isolation | [Verification](../scripts/verify.py) |
| `pypi:setuptools` | >=78.1.1,<85 | Wheel backend and package data | [Build](../pyproject.toml) |
| `pypi:wheel` | managed | Wheel build support | [Prerequisites](../CONTRIBUTING.md#verify) |
| `runtime:node` | >=20 | Worker and browser-reader unit tests | [Verification](../scripts/verify.py) |
| `manager:bun` | 1 | Install Worker and test tools | [Worker](../worker/README.md) |
| `runtime:bun` | 1 | Host CLI model tests | [Verification](../scripts/verify.py) |
| `npm:@anomaly/tear` | 0.3.1 | Generate and replay property and process tests | [Test dependencies](../tests/package.json) |
| `action:oven-sh/setup-bun` | 2 | Provision Bun for verification | [Workflow](../.github/workflows/verify.yml) |
| `npm:wrangler` | 4 | Serve, configure and publish the Worker | [Dependencies](../worker/package.json) |
| `cli:open` | managed | Open the optional GitHub App setup page on macOS | [Registration](../worker/scripts/create-github-app.mjs) |
| `cli:agent-browser` | managed | Drive browser checks and capture Press screenshots | [Press capture](../horsemen_core/press_shots.py) |
| `cli:mkdir` | managed | Create the Press promo screenshot folder | [Promo capture](../scripts/press_promo.sh) |
| `cli:mv` | managed | Replace Press promo screenshots after a full capture | [Promo capture](../scripts/press_promo.sh) |
| `cli:command` | managed | Detect an image encoder for Press promo screenshots | [Promo capture](../scripts/press_promo.sh) |
| `cli:cwebp` | managed | Encode Press promo screenshots as WebP | [Promo capture](../scripts/press_promo.sh) |
| `cli:sips` | managed | Encode Press promo screenshots on macOS when cwebp is missing | [Promo capture](../scripts/press_promo.sh) |
| `npm:mermaid` | 12 | Draw diagrams in strict mode | [Bundled library](../web/vendor/mermaid.min.js) |
| `service:github` | managed | Code, review evidence and reader authorization | [GitHub App](../worker/README.md#deploy) |
| `action:actions/checkout` | 4 | Fetch source | [Workflow](../.github/workflows/verify.yml) |
| `action:astral-sh/setup-uv` | 5 | Install and cache uv | [Workflow](../.github/workflows/verify.yml) |
| `action:actions/upload-artifact` | 4 | Save verification receipts | [Workflow](../.github/workflows/verify.yml) |
| `service:cloudflare-workers` | managed | Serve horsemen.forsvn.com and proxy allowed GitHub reads | [Routing](../worker/wrangler.jsonc) |
| `service:cloudflare-assets` | managed | Serve static viewer files through ASSETS | [Binding](../worker/wrangler.jsonc) |
| `service:doop` | managed | Edit design originals and export approved frames | [Frame index](../design/v3/05-bauhaus/NOTES.md#doop-frames) |

Lock inventories: [Worker](../worker/bun.lock), [test tools](../tests/bun.lock).

## Map

- [Skill](../horsemen/SKILL.md): agent instructions, examples and a basic shell check.
- [CLI](../horsemen_core/cli.py): command routing. [Workspace](../horsemen_core/workspace.py) owns discovery, membership, shared records and roll-up order.
- `.horsemen/workspace.json` identifies the master, with or without Git. Discovery skips its `.git` and stops at each child checkout. In a Git master, refresh lists checkout paths between `# horsemen:children:start` and `# horsemen:children:end` in `.gitignore`, including linked worktrees and rejected candidates.
- [Layout](../horsemen_core/layout.py) is the one rule for where a document lives; `paths` in the [catalog](../web/catalog.js) is its twin. [Folder](../horsemen_core/folder.py) moves documents into `.horsemen/` and rewrites links.
- [Library](../horsemen_core/library.py) finds, reads and searches documents. The CLI (`ls`, `read`, `find`, `vault`), the [MCP server](../horsemen_core/mcp.py) and the website share it.
- [Library pages](../web/library/) are one page with hash routes: [model](../web/library/model.js), [blocks](../web/library/blocks.js), [shell](../web/library/library.js) and one CSS and JS pair for each of the 12 [themes](../web/library/themes/).
- [Templates](../horsemen_core/templates_v3/) and [record checks](../horsemen_core/records_v3.py) define product records. [Migration](../horsemen_core/migrate_v3.py) plans changes before replacing files.
- [Tool scanner](../horsemen_core/anatomy_scan.py) reads manifests. [Asset checks](../horsemen_core/binary.py) read BINARY and build provider recipes.
- [Local reader](../horsemen_core/session_reader.py) serves working files through the [loopback API](../horsemen_core/gui.py).
- [The Press](../horsemen_core/press.py) builds one data script from indexed children and serves the [Press pages](../web/press/) on loopback. Records, image paths and screenshots go only to same-origin requests (`Sec-Fetch-Site`, `Cross-Origin-Resource-Policy`). Images come from an allowlist built with the data. [Capture](../horsemen_core/press_shots.py) writes screenshots to `.horsemen/shots/` in the master. Read marks stay in the browser under `horsemen.read.v1`.
- [Viewer](../web/viewer.js) renders the [catalog](../web/catalog.js). The [hosted reader](../web/hosted-reader.js) uses the [Worker](../worker/src/index.js) for GitHub access. The [hosted catalog](../web/hosted-catalog.js) saves each repository's last result in the browser, keyed by account and `pushed_at`. It never saves record text and clears on sign-out. A first visit reads 5 repositories per request, in parallel, through the Worker's `/gh/heads`; a repository that read cannot answer exactly takes the REST reads.
- [Verification](../scripts/verify.py) runs [tests](../tests/), builds the [skill ZIP](../scripts/distribution.py) and tests the wheel. Both use [one version](../horsemen_core/__init__.py).

## How it connects

```mermaid
flowchart LR
  owner[Owner] -->|runs Horsemen| cli[CLI]
  cli -->|verifies membership| children[Child checkouts]
  children -->|newest diary day| cli
  cli -->|writes local summary| rollup[Roll-up]
  rollup -->|shows blockers and next actions| owner
  owner -->|opens a product| viewer[Viewer]
  viewer -->|links to a task and proof| owner
```

```mermaid
flowchart LR
  documents[.horsemen folders] -->|one reader| library[Library module]
  library -->|ls, read, find, vault| cli[CLI]
  library -->|the same four tools| mcp[MCP over stdio]
  library -->|loopback only| site[Library website]
  cli --> agent[Agent]
  mcp --> agent
  site -->|12 themes| person[Person]
```

```mermaid
flowchart LR
  browser[Browser] -->|working files| local[Loopback server]
  local -->|reads verified members| disk[Master folder]
  browser -->|sign-in and allowed reads| worker[Cloudflare Worker]
  worker -->|reader grants and commit IDs| github[GitHub]
  worker -->|page files| assets[Static assets]
  browser -->|user opens original| doop[Doop]
```

| Caller | Destination | Data or action | Account |
| --- | --- | --- | --- |
| CLI | `cli:agent-browser` | Open and screenshot public pages linked in child records (`horsemen press --capture`) | none |
| Agent | CLI | Read documents over stdio (`horsemen mcp`) or as commands | none |
| CLI | `cli:git` | Worktree roots, origins, status, manifest paths, tracked children (`ls-files`) and effective ignores (`check-ignore --no-index`) | none |
| Browser | `service:cloudflare-workers` | Sign in and request repository data | github-reader |
| Worker | `service:github` | OAuth and private reads as the signed-in reader | github-app |
| Worker | `service:github` | Recheck public visibility for anonymous reads | github-public |
| Worker | `service:cloudflare-assets` | Load the viewer bundle | none |
| GitHub Actions | `service:github` | Check out source and save verification results | ci |
| Operator | `service:cloudflare-workers` | Manage settings and deployments | worker-admin |
| Designer | `service:doop` | Inspect and export frames | design-owner |

## Run

- Start: [install the CLI](../README.md#quick-start). Run `horsemen init --workspace . --dry-run` in the master. Review changes and repeat without `--dry-run`. Refresh with `horsemen`.
- Preview: `horsemen serve` binds to `127.0.0.1:8787`. Stop with Ctrl+C.
- Library: `horsemen open` binds to `127.0.0.1:8788` and opens the browser. `--demo` shows the fictional Farm. Check every page in every theme with `python3 -B scripts/test_library_e2e.py --output DIR`; add `--root MASTER` for real documents.
- Press: `horsemen press` binds to `127.0.0.1:8788`. `--demo` shows the fictional Farm. `--capture` needs `agent-browser`. Refresh the promo gallery with `sh scripts/press_promo.sh` while `horsemen press --demo` runs.
- Check: `horsemen check horsemen` from the master. Use `sh horsemen/scripts/check.sh .` inside this checkout for the basic format check.
- Online checks: set `HORSEMEN_ASSET_READER` to the absolute path of an authorized read-only program. It receives JSON on stdin with `account`, `store`, `kind`, `locator`, `open` and `plan`. Resolve the alias independently. Use only [provider APIs](../horsemen/references/binary.md#fetch-recipes), confirm identity, kind, selector and any Open target, then return the first five fields, `verified: true` and the observed `revision` string as JSON. Exit nonzero on failure. No reader is bundled. Doop uses dated `manual:` revision evidence.
- Verify: follow [Contributing](../CONTRIBUTING.md#verify). Browser checks need `agent-browser`: run `python3 -B scripts/test_catalog_e2e.py --output DIR` and `python3 -B scripts/test_catalog_hosted.py --output DIR`. The latter needs `bun install` in `worker/` and a free port 8797. Both use fictional checkouts.
- Ship: the owner reviews package receipts and authorizes publication separately. Follow [Worker setup](../worker/README.md#deploy) for a hosted release. Check `/healthz`, then sign in and open a known workspace. A local run proves no deployment.

## Accounts

| Alias | Service ID | Environment | Owner and role | Access route | Credential name |
| --- | --- | --- | --- | --- | --- |
| github-reader | `service:github` | Hosted | Reader with repository access | Viewer sign-in and installation picker | GitHub session |
| github-app | `service:github` | Hosted | Operator manages Horsemen Viewer | GitHub App settings and Worker secrets | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG` |
| github-public | `service:github` | Hosted public reads | Operator manages optional read token | Worker secrets | `GITHUB_PUBLIC_TOKEN` or none |
| worker-admin | `service:cloudflare-workers` | Hosted | Operator manages worker and cookies | Cloudflare dashboard or Wrangler | Wrangler login, `SESSION_KEY` |
| ci | `service:github` | CI | Workflow with read-only contents | GitHub Actions | `GITHUB_TOKEN` |
| design-owner | `service:doop` | Design | Owner edits originals | Select the owner’s Doop account | Doop session |

## Sources

- [05 Bauhaus](BINARY.md#05-bauhaus) and [earlier Home studies](BINARY.md#doop-originals). Compare [frame exports](../design/v3/05-bauhaus/) and the [Outfit license](../web/assets/fonts/Outfit-OFL.txt).
- [Owner decisions](DECISIONS.md), [workspace specification](../docs/v3/spec.md) and [design rules](DESIGN.md) govern changes.
- [GitHub App authentication](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app) and [Worker static assets](https://developers.cloudflare.com/workers/static-assets/) explain hosted access.
