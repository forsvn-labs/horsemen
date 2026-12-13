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
