# Writing standard

A returning operator should be able to find a fact by name and follow it to
the source. Keep one home for each fact. Use the [templates](templates.md)
for headings and the skill's word budgets for the front pages.

## Vision

Name the user, the outcome they should experience, and the principles that
settle trade-offs. Test a draft with a plausible feature the owner might
accept, reject or accept under a condition. Record the owner's reason as a
rule that applies to the next proposal. Keep examples only when they clarify
the boundary. [Kun Chen's demonstration](https://www.youtube.com/watch?v=X3bhjQbxnMg&t=676s)
and [FirstMate's vision](https://github.com/kunchenguid/firstmate/blob/main/VISION.md).

## Usage

Walk the menus, commands, APIs and other supported entry points. For every
shipped capability, give its name, the shortest action, the result and any
limit that affects use. Group related actions by the user's job. For a visual
workflow, link a labeled screenshot, clip or live example beside the step.
Several features can share a view. For a command or API, a working example
serves the same purpose.

## Progress

- Shipping holds work underway and blockers. Next holds commitments in order.
  Backlog holds discussed ideas and their source. An open choice names who
  can settle it. Move an item when its status changes.
- For every shipped change, write the date, observable outcome and proof.
  Include fixes and operational changes. Group commits that deliver one outcome.
  Use a merged PR for a repository change and a release or live check for a
  deployment. Link the visual proof for a visible change when available.
- Beside the proof for each user-facing change, add **Try it**. Link to the
  working feature or the exact Usage heading with steps or a command. Follow
  the link before shipping. Internal changes need only proof.
- Keep the newest ten entries in Shipped. Move older entries, including their links,
  to the linked CHANGELOG.md or release history. Preserve the full sequence.

## Anatomy

- Map code areas to responsibilities. Account for each directly used tool,
  service, API, open-source project and imported script across build, test,
  deploy and runtime. Check manifests, locks, vendored licenses, scripts,
  workflows and service config. Link the lockfile for transitive packages.
- Give each ingredient its job, major version where relevant and source.
  For each integration, name the caller, service and purpose. For credentials,
  give the variable or vault item name and where an authorized operator sets
  it. Keep secret values and private account details out of public records.
- Draw the main path in Mermaid when three or more parts connect. Label
  arrows with calls, data or events. Link a subsystem diagram if the overview
  would exceed about 15 nodes. Reserve fenced blocks for diagrams and commands.
- Under Sources, link the originals for discussions, research, designs and
  brand materials. Say what each holds and how an authorized reader gets
  access. Link a decision to its discussion and the feature, code, PR or
  brand asset it governed. Keep production rules and evidence-backed preferences in [DESIGN.md](design.md).

## When the index fills up

Keep feature and tool names discoverable. Move long instructions, inventories
or evidence into a linked guide by area. Give each link a specific label so a
reader can find one item without opening every guide. Preserve named entries
and their evidence when trimming prose. Remove stale instructions and empty
headings. Skip session logs, repeated summaries and maintenance timestamps.
