"""Fictional records and Git helpers shared by the unittest modules."""
import os
import subprocess


PRODUCT = {
    "VISION.md": """# Vision
## Who we serve
We serve readers.
## The future we want
Everyone finds a book.
## Our mission
We help readers share lists.
## What we choose
We choose privacy over reach.
""",
    "ANATOMY.md": "# Anatomy\n## Stack\n## Map\n## How it connects\n## Run\n## Accounts\n## Sources\n",
    "BINARY.md": "# Binary\n## Assets\nNone\n",
    "README.md": """# Shelf
Share your reading list.
## Quick start
Open [Export](FEATURES.md#export-a-list).
## Explore
[Today](PROGRESS.md) · [Install](#quick-start)
## Contributing
Send a patch.
## License
MIT
""",
    "CHANGELOG.md": "# Changelog\n## Unreleased\nNone\n",
    "FEATURES.md": """# Shelf playbook
## Start
Sign in.
## Features
### Export a list
1. Select Export.
**Result:** A CSV downloads.
**Example:** ![Download link](docs/screenshots/export-a-list.webp)
**Tip:** Select a short list first.
**Limits:** None
### Print
1. Open a terminal.
**Example:**
```sh
shelf print
```
**Result:** The list appears in the terminal.
**Tip:** Pipe through less.
**Limits:** Text only.
""",
    "PROGRESS.md": """# Progress
## 2024-03-02
**Shipped:** Readers can export a list.
**For people:** They can share a CSV.
**Next:** Test with more readers.
**Blocked:** Waiting for paper.
**Proof:** [Release](https://example.org/v1) · [Try it](FEATURES.md#export-a-list)
## 2024-02-29
**Shipped:** Nothing shipped today.
**For people:** No change.
**Next:** Ship export.
**Blocked:** Waiting for paper.
**Proof:** None
""",
    "DESIGN.md": """---
name: Shelf
description: Manage lists
colors: {}
typography: {}
rounded: {}
spacing: {}
---
# Shelf design
## Overview
Text only.
## Colors
Follow terminal.
## Typography
Follow terminal.
## Layout
One book per line.
## Components
Book title.
## Do's and Don'ts
Do show author names.
## Versions
| Version | Surface | Status | Frames | Notes |
| --- | --- | --- | --- | --- |
| 1 | CLI | production | None | Initial |
## Surface map
| Surface | Where in code | Canvas page |
| --- | --- | --- |
| CLI | [Script](run.py) | None |
""",
    "DECISIONS.md": """# Decisions
## 2024-01-01 — Offer CSV
- **Status:** decided
- **By:** Owner
- **Why:** Portable
- **Discussion:** [Thread](https://example.org/thread)
- **Affects:** [Export](FEATURES.md#export-a-list)
""",
}

IDENTITY = {"GIT_AUTHOR_NAME": "Author", "GIT_AUTHOR_EMAIL": "a@example.com",
            "GIT_COMMITTER_NAME": "Author", "GIT_COMMITTER_EMAIL": "a@example.com"}


def git(root, *args):
    return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True,
                          env={**os.environ, **IDENTITY, "GIT_CONFIG_GLOBAL": os.devnull}).stdout


def seed(root, records, folder=False):
    """Write a clean product. With folder=True its documents live in `.horsemen/`."""
    from horsemen_core.layout import DOCUMENTS
    (root / "docs/screenshots").mkdir(parents=True, exist_ok=True)
    (root / "docs/screenshots/export-a-list.webp").write_bytes(b"RIFF")
    (root / "run.py").write_text("")
    for name, text in records.items():
        moved = folder and name in DOCUMENTS
        path = root / ".horsemen" / name if moved else root / name
        path.parent.mkdir(exist_ok=True)
        if moved:
            text = text.replace("](docs/", "](../docs/").replace("](run.py", "](../run.py")
        elif folder:
            for other in DOCUMENTS:
                text = text.replace(f"]({other}", f"](.horsemen/{other}")
        path.write_text(text)
