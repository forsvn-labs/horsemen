# Horsemen

Horsemen keeps each project's key documents in one folder, `.horsemen/`, and
gives people and agents one place to read them all. Put your Git checkouts in
one master folder. The master gets the same folder, with every project inside.

```text
farm/                       the master
  .horsemen/
    VISION.md               why
    ANATOMY.md              structure, tools, diagrams
    BINARY.md               the vault: where originals outside Git live
    rollup.md               what is blocked, what shipped, what is next
    projects/
      pear/                 the same folder again, for each project
        VISION.md  PROGRESS.md  FEATURES.md  ANATOMY.md  BINARY.md  DESIGN.md
  pear/                     the checkout
```

Six documents, and no more, so you can catch up on a project in one sitting.

**v3 preview.** The hosted site changes only after a separate deployment.

## Quick start

Install from a checkout with Python 3.10+ and Git. Use a virtual environment
outside the folder you want to index.

```sh
python3 -m venv ~/.venvs/horsemen
~/.venvs/horsemen/bin/python -m pip install /path/to/horsemen
export PATH="$HOME/.venvs/horsemen/bin:$PATH"
cd /path/to/master
horsemen init --workspace . --dry-run
horsemen init --workspace .
```

Enter a permanent workspace ID, display name, GitHub owner and one line of
vision. Review the preview before you run the second command.

**Read.** `horsemen open` starts the Library, a local website for every
document. It needs no GitHub connection. Press `t` to switch between 12
themes: a gazette, a manifesto, a magazine, a diary, a blueprint, a transit
map, a cartridge game, teletext, an illuminated codex, a star atlas, a case
file and a field guide. Try it without a workspace: `horsemen open --demo`.
[Open the Library](.horsemen/FEATURES.md#open-the-library)

**Give it to your agent.** Register `horsemen mcp` as a stdio MCP server, or
let the agent run `horsemen ls`, `read`, `find` and `vault`.
[Read as an agent](.horsemen/FEATURES.md#read-as-an-agent)

**Move old documents.** If a project keeps VISION.md and the others in its
root, [preview the move](.horsemen/FEATURES.md#migrate-a-product). Links follow.

The master can be a plain folder or [its own Git repository](.horsemen/FEATURES.md#start-a-workspace).
Horsemen never runs `git init`, commits or creates a remote. Review and commit
each project separately. To give your agent the same workflow, copy the
[skill folder](horsemen/) into its skills directory. The skill runs no hooks.

## Explore

- [Vision](.horsemen/VISION.md) and [decisions](.horsemen/DECISIONS.md): who we serve and why we use this structure.
- [Features](.horsemen/FEATURES.md) and [progress](.horsemen/PROGRESS.md): tasks and the latest handoff.
- [Anatomy](.horsemen/ANATOMY.md), [binary](.horsemen/BINARY.md) and [design](.horsemen/DESIGN.md): tools, original files and viewer rules.
- [Changelog](CHANGELOG.md): what changed, including retired commands.

## Contributing

Start with [the development guide](CONTRIBUTING.md). Test changes with
fictional checkouts and run verification before opening a pull request.

## License

[MIT](LICENSE). Bundled fonts and libraries keep their own licenses.
