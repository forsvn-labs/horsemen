"""A fictional v2 project for CLI tests: four records, a README, a CHANGELOG, and optional Git."""
import atexit
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

TODAY = "2026-11-20"
ROOT = Path(__file__).resolve().parents[1]
_GIT_TEMPLATE = None

RECORDS = {
    "VISION.md": "# Vision\n\nTiny Notes lets a small team keep shared notes offline.\n\n## Never\n\n- An ad platform.\n",
    "USAGE.md": "# Usage\n\nWrite and sync notes.\n\n## Start\n\nOpen the app.\n\n## Features\n\n### Export\n\nExport notes as Markdown.\n",
    "PROGRESS.md": ("# Progress\n\nNext action: ask two testers about export (owner).\n\n## Shipping\n\n"
                    "- Sync: in review.\n\n## Next\n\n- Search.\n\n## Backlog\n\n- Tags.\n\n## Shipped\n\n"
                    "- 2026-11-01: People can export notes. [PR](https://example.invalid/pr/1)\n"),
    "ANATOMY.md": ("# Anatomy\n\nA static web app.\n\n## Map\n\n- `src/app/`: the interface.\n- `src/api/`: routes.\n\n"
                   "## Run\n\n- Test: `bun test`\n"),
}
SUPPORTING = {
    "README.md": "# Tiny Notes\n\nSee [USAGE](USAGE.md).\n",
    "CHANGELOG.md": "# Changelog\n\n## 2026-11-01\n\n- Export.\n",
    "src/app/main.js": "x\n",
    "src/api/routes.js": "x\n",
}


class Env:
    def __init__(self, base):
        self.base = Path(base).resolve()
        self.env = dict(os.environ, HORSEMEN_TODAY=TODAY,
                        GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@example.invalid",
                        GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@example.invalid",
                        GIT_CONFIG_GLOBAL="/dev/null", GIT_CONFIG_NOSYSTEM="1")

    def git(self, root, *args):
        subprocess.run(["git", *args], cwd=root, env=self.env, check=True, capture_output=True, text=True)


def write(root, files):
    for name, text in files.items():
        path = Path(root) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)


def _git_template(env):
    global _GIT_TEMPLATE
    if _GIT_TEMPLATE is None or not _GIT_TEMPLATE[1].exists():
        temp = tempfile.TemporaryDirectory(prefix="horsemen-fixture-")
        atexit.register(temp.cleanup)
        template = Path(temp.name) / "project"
        template.mkdir(parents=True)
        write(template, {**RECORDS, **SUPPORTING})
        env.git(template, "init", "-q", "-b", "main")
        env.git(template, "config", "maintenance.auto", "false")
        env.git(template, "config", "gc.auto", "0")
        env.git(template, "add", "-A")
        env.git(template, "commit", "-q", "-m", "init", "--date", "2026-10-01T00:00:00")
        _GIT_TEMPLATE = (temp, template)
    return _GIT_TEMPLATE[1]


def healthy_project(env, root, git=True):
    if git:
        shutil.copytree(_git_template(env), root)
        return root
    root.mkdir(parents=True)
    write(root, {**RECORDS, **SUPPORTING})
    return root
