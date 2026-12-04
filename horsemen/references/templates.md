# Templates

Copy the needed template. Replace each `<...>`. Delete any section that has
nothing true to say. The optional DESIGN.md and TASTE.md templates are in
[design records](design.md). DECISIONS.md is optional too.

## VISION.md

```markdown
# Vision

<One sentence: what this becomes, for whom.>

## Problem

<The pain, who has it, and why current options fail. 2-4 sentences.>

## Who it is for

- <Primary user and the job they hire it for>

## Principles

- <A belief that decides trade-offs>

## Never

- <What this will not become>
```

## USAGE.md

```markdown
# Usage

<One sentence: what a person can do with this.>

## Start

<The shortest path to first value: install, sign in, or open the URL.>

## Features

### <Feature>

<What it does for the user. How to use it: steps, a command, or a URL. Limits.>
```

## PROGRESS.md

```markdown
# Progress

Next action: <the one thing to do next, and who does it>

## Shipping

- <Item in progress>: <state>. Blocked by <who or what>, if blocked.

## Next

- <Committed item, in priority order>

## Backlog

- <Idea not yet committed>

## Shipped

- YYYY-MM-DD: <What people can now do>. [PR](<link>)
```

## ANATOMY.md

````markdown
# Anatomy

<One sentence: the system's shape, for example "a Next.js app on Vercel
with a Postgres database".>

## Stack

- <Layer>: <tool and major version, for example "React 19, Vite 6">. <Why
  this choice, if not obvious. Give an exact version only when it is pinned
  on purpose, and say why.>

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

- <Drive folder key or URL, tracker, dashboard>: <what it holds>. Access: <account>.

## Gotchas

- <A trap that costs time, and how to avoid it>
````

## DECISIONS.md

One line for each decision that a future reader would otherwise ask about.
Newest first. Budget 600 words; move the oldest lines to Git history.

```markdown
# Decisions

- YYYY-MM-DD · <decision> · Why: <one reason> · By: <who decided> ·
  Discussion: [<PR, RFC, thread, or canvas>](<link>)
- YYYY-MM-DD · Open · <question that waits on someone> · By: <who asks> ·
  Discussion: [<thread>](<link>)
```

- `Open` marks a decision that waits on someone; it needs no Why yet.
- Name the record that a decision governs (VISION, USAGE, PROGRESS, or
  ANATOMY) in the line, so the viewer can tag it.
- When a decision is replaced, link the old line to the new one and move it
  to the end.
- `horsemen check` reports a line without a date, a decision, Why, By, or a
  Discussion link.
