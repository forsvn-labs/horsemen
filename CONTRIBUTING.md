# Develop Horsemen

The repository builds two artifacts from one version in
`horsemen_core/__init__.py`: the skill ZIP (the `horsemen/` folder) and the
CLI wheel (the `horsemen_core/` package). [ANATOMY.md](.horsemen/ANATOMY.md) maps the code.

## Verify

Install Node.js 20+ and Bun 1.4.3. Set up the build and test dependencies once:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'setuptools==78.1.1' wheel
bun install --cwd tests --frozen-lockfile
```

Then run one command, with a new output directory outside the checkout each time:

```sh
.venv/bin/python -B scripts/verify.py --output /tmp/horsemen-verification-1
```

It runs the Python and JavaScript unit tests, the Tear suites,
the skill's `check.sh` on this repository, builds the skill ZIP and the
wheel, installs the wheel in a new virtual environment, and runs the CLI
tests against it. The output directory holds the logs, `verification.json`,
and both artifacts. CI runs the same command with `--jobs 2` on Linux and
macOS with Python 3.10 and 3.14.

Run the [browser checks](.horsemen/ANATOMY.md#run) separately, including `python3 -B scripts/test_press_e2e.py --output DIR` for the Press.

### Reproduce a Tear failure

Run from the checkout root. The CLI models use temporary Git children and
the real Python CLI. The seed fixes the actions, not OS process scheduling.

```sh
export PYTHON="$PWD/.venv/bin/python"
node --test tests/core.test.mjs tests/viewer.test.mjs tests/press.test.mjs
tests/node_modules/.bin/tear test tests/workspace.tear.ts tests/migration.tear.ts --seed 7705 --runs 4
```

For one property use `PBT_REPLAY=TOKEN node --test --test-name-pattern 'NAME$' tests/FILE.test.mjs`.
For one model replace `--seed 7705 --runs 4` with `--replay TOKEN` and specify
only the affected test file. Verification also replays [saved cases](tests/tear.pins.json).

## Make a change

1. Read the top of [PROGRESS.md](.horsemen/PROGRESS.md) and the relevant source.
2. Add a test that states the changed behavior before you change the code.
3. Run verification. Update the records that the change affects.

Keep `horsemen/SKILL.md` under 2,500 bytes; the build fails above that. The
skill folder holds only Markdown, `check.sh`, and LICENSE. Its links must
resolve inside `horsemen/`. Never commit generated packages, installed
copies, credentials, private records, or test output.
