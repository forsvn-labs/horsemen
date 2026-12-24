# Hosted viewer

The Cloudflare Worker serves a read-only [workspace viewer](../web/README.md).
GitHub stores the records. The Worker keeps no project database, discovery
index, record cache or asset mirror.

## How it works

1. Sign in with GitHub. Use the account menu to switch accounts, choose
   repositories, refresh or sign out. The active user must have access to
   each repository selected in the GitHub App installation.
2. `/` lists workspaces. The browser pages through user installations and
   their repositories, resolves default branches to commits and checks
   `.horsemen/product.json` at the repository root.
3. `/owner/~workspace-id` groups products by owner **and** workspace ID.
   The index reads each matching diary independently. Retry a failed read
   without refreshing other products. Shared master files are local only.
4. `/owner/repo` opens the product inside its declared workspace. Append
   `?record=features#export-a-board` for a task. Source links use the
   scanned commit. Refresh to read new commits.

The Worker keeps GitHub tokens in an encrypted, HttpOnly, Secure, SameSite=Lax
cookie. `/gh/` accepts only allowlisted reads with a session header.
`/gh/heads` reads the record paths and product file of up to 40 repositories
in one fixed GraphQL query; repository names are its only input.
Script and style links carry the deploy's version ID, so browsers cache them
until the next deploy. Images and fonts cache for one day.
`/auth/refresh` rotates expired credentials. Private screenshots load only
after a click. The page keeps just the workspace filter in session storage.

A signed-out visitor can open a public product URL. `/pub/` checks public
visibility before each read and never sends a signed-in user's credentials.
Public links do not enumerate the owner's other repositories.

## Develop and test

From the repository root, install Worker dependencies with `bun install`
in `worker/`. Use Node, Python 3.10+, Git and `agent-browser` for checks:

```sh
node --test worker/test/*.test.js tests/test_hosted_reader.cjs
python3 -B scripts/test_catalog_hosted.py --output /private/tmp/horsemen-v3-e2e/
```

The browser check starts Wrangler locally on port 8797, with a fictional
OAuth server and installation. Pass `--port` to change ports. It needs no
real GitHub credentials.

## Deploy

For a separate instance, set the Worker name and domain in
[wrangler.jsonc](wrangler.jsonc). Register a GitHub App with read-only Contents,
Metadata and Pull requests, user authorization and callback
`https://your.domain/auth/callback`.

The setup utility can create the registration and save the Worker secrets.
Preview permissions first, from `worker/`:

```sh
bun scripts/create-github-app.mjs --origin https://your.domain --print-manifest
```

For a configured Worker, replace `--print-manifest` with `--session-key`
to start registration and generate a session key. The utility saves
`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG` and
`SESSION_KEY`. Install the app on the selected repositories.

## Limits

- Uncommitted memberships, local-only checkouts and master records need
  the local viewer. A missing grant can hide a repository entirely.
- Truncated Git trees and records larger than 512 KiB cannot be read.
- The viewer leaves out a repository whose product file names another
  owner, such as a fork or a mirror. In your own checkout, `horsemen check`
  reports a wrong owner.
- GitHub rate limits apply. Optional `GITHUB_PUBLIC_TOKEN` is for public
  reads only. Use a fine-grained token with no permissions, and renew it before
  it expires. After that date, public reads continue without it, but at a much
  lower limit that GitHub can refuse. A provider account is still required for
  restricted originals.
