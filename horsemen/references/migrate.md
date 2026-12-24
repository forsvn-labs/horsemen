# Migrate into `.horsemen/`

`horsemen migrate` does two things. It converts v2 records, if there are any.
Then it moves the documents from the root into `.horsemen/`. README and
CHANGELOG stay in the root. Migrate before other record work.
A migration preview is not permission to apply.

## Discover and preview

1. Start in the master folder. On request, run `horsemen init --workspace .`
   for setup or `horsemen` to refresh.
   Confirm workspace ID, name, GitHub owner and vision. Keep permanent lowercase
   slugs and assigned colors. Membership depends on workspace ID and owner,
   not owner alone. Leave each new `.horsemen/product.json` unstaged in its
   child. Keep `.horsemen/workspace.json` and `.horsemen/rollup.md` local.
   Preserve existing shared records and all unmanaged text in AGENTS.md.
   Never initialize or commit in the master, create a GitHub repo, move a
   child or initialize every child's records during discovery.
2. Stop on an owner mismatch, changed origin, duplicate, missing checkout
   or ambiguous root. Ask before reconciling with `horsemen add PATH`.
   Never silently retarget, remove or recolor a product.
3. Run `horsemen migrate [PATH]` for a preview. At master, `--all` previews
   indexed children individually. Review the source commit, destination
   files, link rewrites and gaps. Skip dirty targets and conflicting
   destinations. Leave unresolved work in preview.

## What the move changes

- Relative links into, out of and between the documents follow the move, in
  every tracked Markdown file. So do links to the repo's own default branch.
  Commit-pinned and foreign URLs stay.
- Old `USAGE.md` and `TASTE.md` pointers go away. Their readers now link to
  the document itself.
- AGENTS.md gets a short managed block that names the folder.
- Code that opens `VISION.md` or another document by path does not change.
  Search for it and update it in the same commit.
- An uncommitted record, a second copy in `.horsemen/`, or an ignored
  `.horsemen/` stops the move with a finding.

## Preserve the evidence

Use the [templates](templates.md) and [writing standard](standard.md).
Review proposed wording with the person responsible for the fact.

- Keep VISION verbatim until the owner supplies or approves new language.
  Flag missing sections for them. Drop word budgets.
- Rename USAGE to FEATURES. Verify every shipped task against actual entry
  points. Keep examples, screenshots, Try it links and anchors where possible.
- Expand ANATOMY using the [coverage guide](anatomy.md) and operator input.
  Move references to off-Git originals into [BINARY](binary.md). Extract
  stable IDs, deduplicate by store, locator and selector, and link both ways.
  Start unverified. Preserve Git assets and canvases. Never upload or delete
  originals during migration.
- Group Shipped by date, newest first. Keep every outcome, proof and Try it
  target. Keep older release history in CHANGELOG. Write `Not recorded` for
  missing historical facts. Bring Next action, Shipping, Next and blockers
  into today's handoff. Preserve Backlog and its discussions in a linked
  issue list or migration appendix.
- Adapt README, CHANGELOG and optional DECISIONS headings without losing
  content. Create missing records from evidence. Fold TASTE into
  [DESIGN](design.md), retaining tokens, reasons, sources and open questions.

## Apply and verify

Rewrite record, agent-instruction and design links. Compare the old and
proposed evidence targets. Retire USAGE and TASTE only after all references
resolve.

Validate the proposed tree. Only when requested, run
`horsemen migrate PATH --apply` atomically per ready repo. Run
`horsemen check PATH`. Review and commit each child's migration separately.
Repeat the preview and expect zero diff. Run `horsemen` in master to refresh
the roll-up. To roll back, revert that child's migration commit.
