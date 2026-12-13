# ANATOMY coverage

Start with the [ANATOMY template](templates.md#anatomymd). Read manifests
as data. Never execute project code for discovery. From the master folder,
run `horsemen check PATH` for the child. Resolve findings at the reported
paths and lines.

## Stack

Walk the selected Git tree and non-ignored new files, including nested
packages. Stop at child repo boundaries. Compare each source to the table:

| Read | Look for |
| --- | --- |
| JS manifests, workspaces and Bun, npm, pnpm or Yarn locks | Runtime, package manager, script commands, direct, dev, peer and optional packages, aliases |
| Python manifests, requirements and locks, Cargo and Go files | Runtimes, build tools, extras, dev groups, renamed crates, module replacements |
| Containers, Compose, workflows, scripts and Makefiles | Images, services, reusable workflows, actions, installers, executables |
| Wrangler and deploy config, environment examples, MCP config | Service hosts, bindings, provider prefixes, server names and binaries; credential names only |

Give every directly used tool, library, service and manual job a row:
canonical `type:name`, major version or range (or `managed`), job and linked
source. Match IDs exactly. Normalize Python package case and separators.
Keep npm scopes. Split action versions from IDs. Map `tsc` to
`npm:typescript`. A diagram label never replaces a Stack row.

Combine duplicate IDs and retain source paths, lines and versions. Link
each workspace's lock inventory for transitives. If the project imports or
invokes one directly, give it its own row. Fix missing sources, unsupported
version claims and parse failures rather than hiding them.

Use optional Detection notes only for ambiguity: link the exact source,
quote the token, give an existing ID or `non-tool`, and explain why. For
example, a literal in a parser fixture may be sample input. No wildcards or
exemptions for real tools. Remove stale notes.

## Map, connections and run

Link each code area to its responsibility and entry point. Draw two
Mermaid flows: the person's action through the result, then the supporting
jobs and tools. Label edges with actions or data. Include external systems;
split complex flows by job. In the table, name the caller, destination
service ID, payload or action and account alias (`none` if unauthenticated).

Give start, verification and delivery steps with observable success signals.
Do not claim a deployment from a dependency or run a release to check it.

## Accounts and sources

For each service and environment give a safe alias, matching Stack ID,
owner and role, access route, credential **name** or vault reference.
Never record secret values. Resolve every connection and BINARY account
against this table. Link upstream guides, decisions and original assets
by BINARY ID. Say when to use each.

Ask an operator to reconcile imports, vendored licenses, dashboards,
manual tools, subscriptions and accounts. A clean scan only covers the
evidence it detects.
