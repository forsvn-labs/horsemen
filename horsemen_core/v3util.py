"""Shared clock and read-only Git helpers for workspace records."""
import os
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

LIMIT = 60  # Seconds for one Git command. A busy computer can need more than ten.

DATE = r"\d{4}-\d{2}-\d{2}"
LEGACY = ["BRAIN.md", "STRUCTURE.md", "TECHSTACK.md", "STATUS.md"]


def today():
    return os.environ.get("HORSEMEN_TODAY") or date.today().isoformat()


def latest_date():
    """A later date is in the future in every workspace."""
    latest = datetime.now(timezone.utc) + timedelta(hours=14)
    return os.environ.get("HORSEMEN_TODAY") or latest.date().isoformat()


def run_git(root, args, env=None, stdin=None, **options):
    """Run Git. A slow Git raises: its silence says nothing about the project."""
    base = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    try:
        return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, input=stdin, timeout=LIMIT,
                              env=dict(base, GIT_OPTIONAL_LOCKS="0", **(env or {})), **options)
    except subprocess.TimeoutExpired:
        raise TimeoutError(f"Git did not answer in {LIMIT} seconds: git {args[0]} in {root}. Try again.") from None


def git(root, *args, ok_codes=(0,)):
    try:
        proc = run_git(root, args, errors="replace")
    except TimeoutError:
        raise
    except OSError:
        return None
    return proc.stdout if proc.returncode in ok_codes else None


def git_top(start):
    out = git(start, "rev-parse", "--show-toplevel")
    return Path(out.strip()).resolve() if out and out.strip() else None
