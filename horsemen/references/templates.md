# Templates

Copy the needed template. Replace each `<...>`. Delete any section that has
nothing true to say. For optional DESIGN.md, see the [design template](design.md). DECISIONS.md is optional too.

## VISION.md

```markdown
# Vision

<Who uses this, what they can achieve and what that experience feels like.>

## Problem

<The pain, who has it, and why current options fail. 2-4 sentences.>

## Who it is for

- <Primary user and the job they hire it for>

## Principles

- <When two desirable outcomes conflict, which wins and why?>

## Never

- <A credible proposal the owner would decline, and why>
```

## USAGE.md

```markdown
# Usage

<One sentence: what a person can do with this.>

## Start

<The shortest path to first value: install, sign in, or open the URL.>

## Features

### <User task>

- **<Feature name>** — <action or command> → <observable result>. <Limit, if relevant>. [<Screenshot, clip or live example>](<link>)
```

## PROGRESS.md

```markdown
# Progress

Next action: <the one thing to do next, and who does it>

## Shipping

- <Item in progress>: <state>. Blocked by <who or what>, if blocked.

## Next

- <Committed item, in priority order>. [Plan](<link>)

## Backlog

- <Discussed idea awaiting a commitment>. [Discussion](<link>)

## Shipped

- YYYY-MM-DD: <Outcome and where it shipped>. [Proof](<link>) · [Try it](<feature URL or USAGE.md#heading>)

<Keep Try it for user-facing changes. Add a screenshot or clip when available.>

<When older entries move, link their changelog here.>
```

## ANATOMY.md

````markdown
# Anatomy

<One sentence: the system's shape, for example "a Next.js app on Vercel
with a Postgres database".>

## Stack

- <Tool, open-source script or service and major version> — <job>. [<Manifest, upstream or config>](<link>)

## Map

- `<path>/`: <what lives here>

## How it connects

```mermaid
flowchart LR
  ui["<Part><br/>src/<path>/"] -->|<call or event>| api["<Part><br/>server/<path>"]
  api --> db["<Store or service>"]
```

- <Only what the diagram cannot show: order, auth, money, retries.>

## Run

- Dev: `<command>`
- Test: `<command>`
- Ship: `<command or process>`

## Sources

- <Integration> — <caller and purpose>. Set <credential name> in <secret store>. [Setup](<link>)
- [<Discussion, design or brand original>](<link>) — <what it holds, who can open it and the code or decision it informs>.

## Gotchas

- <A trap that costs time, and how to avoid it>
````

## DECISIONS.md

One line for each decision that a future reader would otherwise ask about.
Newest first. Budget 600 words. When full, link a dated decision archive
that preserves the original evidence and any superseding decision.

```markdown
# Decisions

- YYYY-MM-DD · <decision> · Why: <one reason> · By: <who decided> ·
  Discussion: [<PR, RFC, thread, or canvas>](<link>)
- YYYY-MM-DD · Open · <question that waits on someone> · By: <who asks> ·
  Discussion: [<thread>](<link>)
```

- `Open` marks a decision that waits on someone; it needs no Why yet.
- Link the affected feature, code path, shipped PR or design alongside the discussion.
- Name the record that a decision governs (VISION, USAGE, PROGRESS, or
  ANATOMY) in the line, so the viewer can tag it.
- When a decision is replaced, link the old line to the new one and move it
  to the end.
- `horsemen check` reports a line without a date, a decision, Why, By, or a
  Discussion link.
