![Horsemen — four riders on horseback cross a stone bridge beneath a dramatic sky.](assets/cover.png)

# Horsemen

**Pick up a project without reconstructing it from old chats.**

Horsemen keeps four short Markdown records in your repository. A new person
or agent reads them in five minutes:

| Record | Answers | Words |
| --- | --- | --- |
| [VISION.md](VISION.md) | Who is it for, and which trade-offs guide it? | 300 |
| [USAGE.md](USAGE.md) | Which features have shipped, and how do I use each? | 800 |
| [PROGRESS.md](PROGRESS.md) | What changed, where is the proof, and what is still an idea? | 600 |
| [ANATOMY.md](ANATOMY.md) | Which tools and sources does it use, and how do they connect? | 800 |

Optional records answer two more questions. [Design](DESIGN.md) holds production rules and taste. [Decisions](DECISIONS.md) explains what was decided and why.

It works for software, business, research, and personal projects.

## Install the skill

The skill is instructions only: `SKILL.md` (about 2 KB), short
references, and a shell check. It adds no hooks and runs nothing on its own.

```sh
npx skills add forsvn-labs/horsemen --skill horsemen
```

Or copy the [`horsemen/`](horsemen/) folder into your agent's skills folder,
for example `~/.claude/skills/horsemen`. Then, in a new session:

```text
Use Horsemen to initialize this project.
```

For a project with v1 records (BRAIN, STRUCTURE, TECHSTACK, STATUS), ask your
agent to migrate them. See [the migration steps](horsemen/references/migrate.md).

## Optional tools

- **CLI**: `horsemen check`, record reads, canvas edits, and a local MCP
  server. Python 3.10+, no dependencies.
- **Viewer**: open your projects as canvases at <https://horsemen.forsvn.com>,
  or run it locally with `python3 scripts/serve_gui.py`.

[USAGE.md](USAGE.md) explains every feature and its limits.
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to develop and verify.
[CHANGELOG.md](CHANGELOG.md) lists shipped changes. [MIT license](LICENSE).
