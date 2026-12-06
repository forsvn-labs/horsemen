# Develop Horsemen

The repository builds two artifacts from one version in
`horsemen_core/__init__.py`: the skill ZIP (the `horsemen/` folder) and the
CLI wheel (the `horsemen_core/` package). [ANATOMY.md](ANATOMY.md) maps the code.

## Verify

Create an isolated build environment once:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'setuptools==78.1.1' wheel
```

Then run one command, with a new output directory outside the checkout each time:

```sh
.venv/bin/python -B scripts/verify.py --output /tmp/horsemen-verification-1
```

It needs Node.js 20 or later. It runs the Python and JavaScript unit tests,
the skill's `check.sh` on this repository, builds the skill ZIP and the
wheel, installs the wheel in a new virtual environment, and runs the CLI
tests against it. The output directory holds the logs, `verification.json`,
and both artifacts. CI runs the same command with `--jobs 2` on Linux and
macOS with Python 3.10 and 3.14.

Browser checks and real agent sessions are separate; see the Run section of
[ANATOMY.md](ANATOMY.md).

## Make a change

1. Read the top of [PROGRESS.md](PROGRESS.md) and the relevant source.
2. Add a test that states the changed behavior before you change the code.
3. Run verification. Update the records that the change affects.

Keep `horsemen/SKILL.md` under 2,500 bytes; the build fails above that. The
skill folder holds only Markdown, `check.sh`, and LICENSE. Its links must
resolve inside `horsemen/`. Never commit generated packages, installed
copies, credentials, private records, or test output.
