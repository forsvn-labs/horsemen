# Writing standard

Use the [templates](templates.md) for headings and fields. Keep workspace
direction, shared systems and originals in the master's VISION, ANATOMY and
BINARY. Each child documents its own use of shared accounts and assets.
Link by task or ID. No word quotas. Every document below lives in
`.horsemen/`, except README and CHANGELOG, which stay in the root.
Write `None` for a verified empty collection and `Unknown` for a gap. Report
missing required facts; ask for evidence instead of filling in a guess.

## Workspace handoff

On first setup ask for the workspace ID, name, GitHub owner and vision.
Run `horsemen init --workspace .` in a plain folder or existing Git repository.
In a Git master preserve owner rules outside the managed child block in
`.gitignore`. Run `horsemen check` and report any tracked or unignored child.
Use the CLI to discover children, assign colors and generate the index and
roll-up. Never move or stage children. Review each `.horsemen/product.json`
for a later commit in that child. Report owner mismatches, duplicate clones
and changed origins before adoption. Use `horsemen add PATH [--id ID]
[--color HEX]` for explicit reconciliation. Keep permanent IDs and unique
colors. A shared GitHub owner does not imply a shared workspace.

In master AGENTS.md the managed block tells agents to read the roll-up
and workspace vision first, enter the selected child, keep its records
current and run `horsemen` back in master. Preserve all other text.
Keep the local index and roll-up out of Git. Read blockers and next actions
from the newest diary day, never from commit activity. Report unknowns.
Refresh with `horsemen` rather than editing the roll-up by hand.

## VISION.md — the owner's manifesto

Ask the owner: Whose hard day stays with you? What would a better day feel
like? What promise would you keep even if it cost you business?

Use “we.” Let the reader feel that moment, see the future and hear what we
choose over a real alternative. Cut lines that could fit any company.
For example: “We want a night nurse to walk home knowing the next shift has
the whole story. We choose a slower handoff over a missed dose.” Use only
the owner's words or language they approve. Never infer a mission from code.

## PROGRESS.md — a letter to the teammate coming back

Use one `## YYYY-MM-DD` per active day, newest first, in workspace time.
Merge updates for the same day. Keep every previous day. Skip idle days
and session logs.

Start with what reached people. “You can close your notebook on the train
and finish the same page at home. Photos still have to wait for Wi-Fi.”
Skip jargon and implementation details. “Nothing shipped today” is fine.
Say who takes the next step. Carry every unresolved blocker forward with
the person who can help. Write `None` only when clear. Link ideas to their
issue list. The newest day is the handoff.

Link proof for each outcome. A merged PR proves a merge. A release or a
live check proves delivery. For every user-facing shipment, also link
**Try it** to the exact FEATURES task or live action. Follow the link.

## FEATURES.md — the playbook

Start with prerequisites and the shortest path to a useful result. Walk
menus, commands, APIs and settings. Give each shipped task one unique verb
heading, such as “Restore a deleted page.” Say when to use it. Number the
steps with exact labels. State where to see the result. Include a screenshot
or runnable example, a tip for getting unstuck and a concrete limit.
Show expected output for commands and APIs.

Use sanitized images at `docs/screenshots/<feature-slug>.webp` up to 250 KiB
each. Give them meaningful alt text. Link larger images, clips and editable
sources by descriptive name through BINARY. Fix incoming links on rename.
Point retired tasks to the release explaining the change.

## ANATOMY.md — the operator's map

Name the actual tool, job, source, account and handoff. “The nightly job
sends order IDs to the billing service as `billing-reader`.” Follow the
[coverage guide](anatomy.md). The reader must be able to run, verify and
trace the product without guessing which account to use.

## BINARY.md — the original file directory

Give the exact identity, use and last observed revision of each original
and independently used export. Distinguish “Edit the cover” from “Print
the approved cover.” Use the [fetch recipes](binary.md) before claiming
access. A share link alone cannot identify the version.

## DESIGN.md — rules a contributor can test

Say what ships, one rule per line. “Keep the page title visible while the
list scrolls.” Distinguish a rule from a preference and its evidence.
Use the [design guide](design.md) for tokens, surfaces and originals.

## README.md — the public welcome

Tell a newcomer what the product does, for whom and with what result.
Walk them through a first success. Keep ecosystem setup instructions,
link the other records and state how to contribute and which license applies.

## CHANGELOG.md — release notes

Keep Unreleased first. Then list dated releases newest first, with release
proof. Group user-visible changes under Added, Changed or Fixed as applicable.
Say who benefits, what they need to do and which task to open.

## DECISIONS.md — optional, for choices that govern the work

Date each choice or open question, newest first. Name its status, owner,
reason or deciding condition, discussion and affected work. Keep superseded
choices and link each to its replacement.
