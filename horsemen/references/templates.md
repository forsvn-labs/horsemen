# Product templates

Use the first three blocks in the master's `.horsemen/`. In each child put README
and CHANGELOG in the root, and the others in `.horsemen/`. The links below are
for files side by side; `horsemen init` writes them for their real places.
Replace placeholders and example links with evidence. Follow the
[writing standard](standard.md). DECISIONS.md is optional in a child.

## VISION.md

````markdown
# Vision

## Who we serve

<Name the person and the moment that hurts. What do they have to live with today?>

## The future we want

<Describe a day in their life when we have succeeded. What can they do, and how does it feel?>

## Our mission

We <state the promise we will keep and why it matters to us>.

## What we choose

We choose <one value> over <a real competing value> because <the cost to the people we serve>.
````

## ANATOMY.md

````markdown
# Anatomy

<How the system turns a person's action into a useful result.>

## Stack

| ID | Version | Job | Source |
| --- | --- | --- | --- |
| `<type:name>` | <major, range or managed> | <what uses this and why> | [Manifest or setup](<source>) |

Lock inventories: [<workspace>](<lockfile>)

## Map

- [`<path>`](<path>) — <responsibility and entry point>.

## How it connects

```mermaid
flowchart LR
  person["<user>"] -->|"<action>"| app["<entry point>"]
  app -->|"<request>"| service["<service>"]
  service -->|"<result>"| person
```

```mermaid
flowchart LR
  source["<source>"] -->|"<input>"| tool["<supporting tool>"]
  tool -->|"<what it delivers>"| target["<product surface>"]
```

| Caller | Destination | Data or action | Account |
| --- | --- | --- | --- |
| <component> | `<service ID>` | <purpose and payload> | `<alias or none>` |

## Run

- Start: `<command>` → <first sign of success>.
- Verify: `<command>` → <expected result>.
- Ship: <release step and how to confirm delivery>.

## Accounts

| Alias | Service ID | Environment | Owner and role | Access route | Credential name |
| --- | --- | --- | --- | --- | --- |
| `<alias>` | `<type:name>` | <scope> | <team and role> | <where to request or select access> | `<name or none>` |

## Sources

- [<original>](BINARY.md#asset-id) — <what it governs>.
- [<upstream guide or decision>](<source>) — <when to consult it>.

## Detection notes

<!-- Optional. Remove this section if every detection maps directly. -->

| Source | Token | Mapped ID or non-tool | Reason |
| --- | --- | --- | --- |
| [<file>](<path>) | `<exact token>` | `<type:name or non-tool>` | <specific evidence> |
````

## BINARY.md

````markdown
# Binary

Use the named [account](ANATOMY.md#accounts) to open an original. Keep the
file and its permissions in the source store.

## Assets

<!-- Repeat for each asset. Replace asset-id with a permanent slug. Use None for an empty inventory. -->

### asset-id

- **Title:** <human-readable name>
- **Kind:** <doc, sheet, deck, folder, image, video, audio, canvas, archive or file>
- **Store:** <drive, figma, miro, dropbox, onedrive, pencil, excalidraw or doop>
- **Locator:** `{"fileId":"<Drive file ID>"}`
- **Owner:** <steward role>
- **Account:** <alias from ANATOMY>
- **Access:** <public, team, restricted or owner>
- **Purpose:** <when to use this original rather than another file>
- **Used by:** [<task or record>](FEATURES.md#feature-heading)
- **Verified:** never
- **Revision:** `unknown`

<!-- Optional list fields: Open (canonical link), Derived from (source entry link), Pinned (required revision). -->
````

## DESIGN.md

````markdown
---
name: "<product>"
description: "<what this surface helps people do>"
colors: {}
typography: {}
rounded: {}
spacing: {}
---

# <Product> design

<!-- Fill token maps from production. Keep token names aligned with CSS. -->

## Overview

<What a person should notice first and how the experience should feel.>

## Colors

- <Token, use and contrast rule.>

## Typography

- <Type role, token, fallback and font license link.>

## Layout

- <Reading order, spacing and behavior on narrow screens.>

## Components

- <Component, interaction, states and accessibility rule.>

## Do's and Don'ts

- Do <specific action a contributor can check>.
- Don't <tempting mistake and its effect>.

## Versions

| Version | Surface | Status | Frames | Notes |
| --- | --- | --- | --- | --- |
| <version> | <surface> | production | [<frame>](BINARY.md#asset-id) | <release or evidence> |

## Surface map

| Surface | Where in code | Canvas page |
| --- | --- | --- |
| <surface> | [`<path>`](<path>) | [<page>](BINARY.md#asset-id) |

## Taste and rationale

<!-- Optional. Keep a shipped rule's reason beside the rule. -->

- **Preference:** <choice> because <reason>. [Evidence](<source>)
- **Open question:** <choice still to make>. [Discussion](<source>)
````

## PROGRESS.md

````markdown
# Progress

<!-- One entry per active day, newest first. Merge updates for the same date. -->

## YYYY-MM-DD

**Shipped:** <What reached people today, in their words. Say if nothing shipped.>

**For people:** <Who can now do what more easily? What is still hard?>

**Next:** <Who will take the next step, and what will they do?>

**Blocked:** <What we need and who can help, or None.>

**Proof:** [<what this confirms>](<evidence>) · [Try it](FEATURES.md#feature-heading)

<!-- Repeat proof links per outcome. Omit Try it for internal work. -->
````

## FEATURES.md

````markdown
# <Product> playbook

## Start

<Who can use this, what they need and the shortest path to a first result.>

## Features

<!-- Repeat one task heading per shipped capability. -->

### <Verb and task>

<When to use this feature.>

1. <Where to start or which command to run.>
2. <What to choose, enter or confirm.>

**Result:** <What you should see and where to find it.>

**Example:** ![<what to look for>](docs/screenshots/feature-slug.webp)

<!-- For heavy media use [<what to look for>](BINARY.md#asset-id). For a CLI or API show a runnable example and output. -->

**Tip:** <A shortcut or a way to recover from a common mistake.>

**Limits:** <What this cannot do, or None.>
````

## README.md

````markdown
# <Product>

<What this product does, who it helps and the result they get.>

## Quick start

1. <Install or open the product.>
2. <Do the first useful task.>
3. <Check the result.>

## Explore

- [Use a feature](FEATURES.md) · [Read release notes](CHANGELOG.md)
- [Our mission](VISION.md) · [What happened today](PROGRESS.md)
- [How it works](ANATOMY.md) · [Design rules](DESIGN.md) · [Original files](BINARY.md)

## Contributing

<Where to report a problem and how to propose or verify a change.>

## License

<Actual license terms or a link to the license.>
````

## CHANGELOG.md

````markdown
# Changelog

## Unreleased

- <Change awaiting release, or None.>

## <Version or release name> — YYYY-MM-DD

<!-- Repeat releases newest first. Keep only applicable change groups. -->

### Added

- [<new capability>](FEATURES.md#feature-heading) — <who benefits>.

### Changed

- <What now works differently and any action people need to take.>

### Fixed

- <Problem people experienced and the corrected behavior.>

[Release evidence](<release-or-deployment-link>)
````

## DECISIONS.md

````markdown
# Decisions

<!-- Optional record. Repeat newest first. Keep superseded choices and link their replacements. -->

## YYYY-MM-DD — <choice or open question>

- **Status:** <open, decided or superseded>
- **By:** <person or role responsible for the choice>
- **Why:** <trade-off that settled the decision, or what would settle an open question>
- **Discussion:** [<source>](<link>)
- **Affects:** [<feature, rule or system>](<record-and-anchor>)
- **Superseded by:** [<replacement>](#replacement-heading)

<!-- Omit Superseded by unless a replacement exists. -->
````
