"""Shared clock and read-only Git helpers for workspace records."""
import os
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DATE = r"\d{4}-\d{2}-\d{2}"
LEGACY = ["BRAIN.md", "STRUCTURE.md", "TECHSTACK.md", "STATUS.md"]


def today():
    return os.environ.get("HORSEMEN_TODAY") or date.today().isoformat()


def latest_date():
    """A later date is in the future in every workspace."""
    latest = datetime.now(timezone.utc) + timedelta(hours=14)
    return os.environ.get("HORSEMEN_TODAY") or latest.date().isoformat()


def git(root, *args, ok_codes=(0,)):
    try:
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        proc = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True,
                              timeout=10, env=dict(env, GIT_OPTIONAL_LOCKS="0"),
                              errors="replace")
    except (OSError, subprocess.SubprocessError):
        return None
    return proc.stdout if proc.returncode in ok_codes else None


def git_top(start):
    out = git(start, "rev-parse", "--show-toplevel")
    return Path(out.strip()).resolve() if out and out.strip() else None
