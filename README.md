# Horsemen

Horsemen helps people and agents decide which product needs attention.
Run it in the folder that holds your Git checkouts. The roll-up shows
blockers first, then the latest outcome, next action and proof for each
product. A repo with no records still gets a row.

**v3 preview.** Use this branch for the CLI, skill and local viewer.
The hosted site changes only after a separate deployment.

## Quick start

Install from a v3 checkout with Python 3.10+ and Git. Use a virtual
environment outside the folder you want to index.

```sh
python3 -m venv ~/.venvs/horsemen
~/.venvs/horsemen/bin/python -m pip install /path/to/horsemen
export PATH="$HOME/.venvs/horsemen/bin:$PATH"
cd /path/to/master
horsemen init --workspace . --dry-run
horsemen init --workspace .
horsemen serve
```

Enter a permanent workspace ID, display name, GitHub owner and one line
of vision. Review the preview before running the second command. Open
<http://127.0.0.1:8787> to read the working files.

Run `horsemen press` to read the same records as a newspaper, manifesto,
diary, blueprint and magazine, and cross out what you have read. Try it
without a workspace: `horsemen press --demo`. [Read the Press](.horsemen/FEATURES.md#read-the-press)

The master can be a plain folder or [its own Git repository](.horsemen/FEATURES.md#start-a-workspace).
In a Git master, Horsemen adds child paths to `.gitignore`. Run `horsemen`
to refresh and `horsemen check` before committing. Horsemen creates shared records,
agent instructions, an index and a roll-up. It leaves a membership file
unstaged in each eligible child. Review and commit each child separately.
For v2 records, [preview migration](.horsemen/FEATURES.md#migrate-a-product) first.

To give your agent the same workflow, copy the [skill folder](horsemen/)
into its skills directory. The skill runs no hooks.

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
