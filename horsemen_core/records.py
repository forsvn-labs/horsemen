"""Horsemen v2 records: find a project and check its four records.

The rules match horsemen/scripts/check.sh (presence, word budgets, legacy
files, at most 10 Shipped items, TASTE.md sections, DECISIONS.md budget and line
format) plus local checks the shell
script cannot make: broken links, missing paths in ANATOMY, future dates,
DESIGN.md front matter, the design canvas in ANATOMY Sources, and canvas files.
"""
import os
import re
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

BUDGETS = {"VISION.md": 300, "USAGE.md": 800, "PROGRESS.md": 600, "ANATOMY.md": 800}
RECORDS = list(BUDGETS)
LEGACY = ["BRAIN.md", "STRUCTURE.md", "TECHSTACK.md", "STATUS.md"]
SUPPORTING = ["README.md", "CHANGELOG.md", "DESIGN.md", "TASTE.md", "DECISIONS.md", "AGENTS.md", "CLAUDE.md"]
# Optional records with a word budget: checked only when present.
OPTIONAL_BUDGETS = {"DECISIONS.md": 600}
TASTE_SECTIONS = ["North star", "References", "Always", "Never", "Voice", "Decisions", "Open questions"]
TASTE_LINES = 120
DESIGN_CANVAS = re.compile(r"https://(?:www\.)?doop\.design/")
MARKERS = RECORDS + LEGACY
RECORD_FILES = set(MARKERS + SUPPORTING)
SHIPPED_LIMIT = 10
DATE = r"\d{4}-\d{2}-\d{2}"


def today():
    return os.environ.get("HORSEMEN_TODAY") or date.today().isoformat()


def utc_now():
    return datetime.now(timezone.utc)


def latest_date():
    """The latest date anywhere now (UTC+14). A date after it is in the future for every author."""
    return os.environ.get("HORSEMEN_TODAY") or (utc_now() + timedelta(hours=14)).date().isoformat()


def read(path):
    try:
        return Path(path).read_bytes().decode("utf-8", "replace")
    except OSError:
        return None


def plural(n, word):
    return f"{n} {word}" + ("" if n == 1 else "s")


def git(root, *args, ok_codes=(0,)):
    try:
        proc = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, timeout=10,
                              env=dict(os.environ, GIT_OPTIONAL_LOCKS="0"), errors="replace")
    except (OSError, subprocess.SubprocessError):
        return None
    return proc.stdout if proc.returncode in ok_codes else None


def git_top(start):
    out = git(start, "rev-parse", "--show-toplevel")
    return Path(out.strip()).resolve() if out and out.strip() else None


def find_root(start):
    """Nearest folder with a record or a legacy record, searching up to the Git top level or home."""
    start = Path(start).resolve()
    top = git_top(start)
    home = Path.home().resolve()
    current = start
    for _ in range(12):
        if any((current / name).is_file() for name in MARKERS):
            return current, top
        if (top and current == top) or current == home or current.parent == current:
            break
        current = current.parent
    return None, top


def strip_code(text):
    text = re.sub(r"(?ms)^(```|~~~).*?^\1[^\n]*$", "", text)
    return re.sub(r"`[^`\n]*`", "", text)


def sections(text):
    """Map lowercased H2 title to its body."""
    out, title, body = {}, None, []
    for line in text.splitlines():
        match = re.match(r"^##\s+(.*?)\s*$", line)
        if match:
            if title is not None:
                out[title] = "\n".join(body)
            title, body = match.group(1).lower(), []
        elif title is not None:
            body.append(line)
    if title is not None:
        out[title] = "\n".join(body)
    return out


FENCE = re.compile(r"^ {0,3}(```|~~~)")


def prose(text):
    """The text outside closed fenced code blocks. Diagrams do not count against a budget;
    an unclosed fence does not hide the rest of the file. check.sh uses the same rule."""
    lines, out, i = text.splitlines(), [], 0
    while i < len(lines):
        match = FENCE.match(lines[i])
        if match:
            end = next((j for j in range(i + 1, len(lines)) if lines[j].lstrip(" ").startswith(match.group(1))
                        and len(lines[j]) - len(lines[j].lstrip(" ")) <= 3), None)
            if end is not None:
                i = end + 1
                continue
        out.append(lines[i])
        i += 1
    return "\n".join(out)


def words(text):
    return len(prose(text).split())


def progress_top(text):
    """The next action and the Shipping section: everything before Next, Backlog, or Shipped."""
    match = re.search(r"(?m)^##\s+(?:Next|Backlog|Shipped)\b", text)
    return text[:match.start()] if match else text


def shipped_lines(text):
    """Top-level bullets under `## Shipped`, counted the way check.sh counts them."""
    found, inside = [], False
    for line in text.splitlines():
        if line.startswith("## Shipped"):
            inside = True
        elif line.startswith("## "):
            inside = False
        elif inside and line.startswith("- "):
            found.append(line)
    return found


def check_progress(text, add):
    shipped = shipped_lines(text)
    if len(shipped) > SHIPPED_LIMIT:
        add("error", "shipped-list-long", "PROGRESS.md",
            f"{len(shipped)} Shipped items. Keep {SHIPPED_LIMIT}; move older ones to CHANGELOG.md.")
    for line in shipped:
        when = re.match(rf"-\s+({DATE})\b", line)
        if when and when.group(1) > latest_date():
            add("error", "shipped-future", "PROGRESS.md", f"Shipped item dated {when.group(1)} is in the future.")
    if not re.search(r"(?m)^\**Next action:?\**:?\s*\S", progress_top(text)):
        add("warning", "next-action-missing", "PROGRESS.md", "No `Next action:` line at the top.")


def path_tokens(text):
    body = re.sub(r"(?ms)^(```|~~~).*?^\1[^\n]*$", "", text)
    for token in re.findall(r"`([^`\n]+)`", body):
        token = token.strip()
        if "/" in token and re.fullmatch(r"[A-Za-z0-9_.@\-/\[\]]+", token) and not token.startswith(("/", "~", "-")):
            yield token


def check_paths(root, name, text, add):
    for count, token in enumerate(path_tokens(text)):
        if count > 200:
            break
        looks_local = token.endswith("/") or re.search(r"\.[A-Za-z0-9]{1,8}$", token) or (root / token.split("/", 1)[0]).exists()
        if looks_local and not (root / token).exists():
            add("error", "missing-path", name, f"Path `{token}` does not exist.")


def check_links(root, name, text, add):
    for target in re.findall(r"\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)", strip_code(text)):
        if re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:", target) or target.startswith(("#", "<", "/")):
            continue
        clean = unquote(target.split("#", 1)[0])
        if clean and not (root / clean).exists():
            add("error", "broken-link", name, f"Link target `{clean}` does not exist.")


DECISION_SEP = " \u00b7 "


def decision_entries(text):
    """(line number, joined text) of each top-level bullet with its indented continuation lines.
    Fenced code blocks are skipped. check.sh reads entries the same way."""
    out, entry, start, fenced = [], None, 0, False
    for number, line in enumerate(text.splitlines(), 1):
        if FENCE.match(line):
            fenced = not fenced
            if entry is not None:
                out.append((start, entry))
                entry = None
            continue
        if fenced:
            continue
        if line.startswith("- "):
            if entry is not None:
                out.append((start, entry))
            entry, start = line[2:], number
        elif entry is not None and re.match(r"[ \t]+\S", line):
            entry += " " + line.strip()
        elif entry is not None:
            out.append((start, entry))
            entry = None
    if entry is not None:
        out.append((start, entry))
    return out


def decision_problems(entry):
    """What a decision line lacks, in a fixed order. Empty when the line is complete."""
    fields = [f.strip() for f in entry.split(DECISION_SEP)]
    missing = []
    if not re.fullmatch(DATE, fields[0]):
        missing.append("a date")
    at = 1
    is_open = len(fields) > 1 and fields[1] == "Open"
    if is_open:
        at = 2
    rest = fields[at + 1:]
    decision = fields[at] if len(fields) > at else ""
    if not decision or re.match(r"(Why|By|Discussion):", decision):
        missing.append("a decision")
        rest = fields[at:]
    if not is_open and not any(f.startswith("Why:") for f in rest):
        missing.append("Why")
    if not any(f.startswith("By:") for f in rest):
        missing.append("By")
    discussion = [f for f in rest if f.startswith("Discussion:")]
    if not any("](" in f or "http://" in f or "https://" in f for f in discussion):
        missing.append("a Discussion link")
    return missing


def check_decisions(text, add):
    for number, entry in decision_entries(text):
        missing = decision_problems(entry)
        if missing:
            add("error", "decision-format", "DECISIONS.md", f"Line {number}: needs {', '.join(missing)}.")
        when = re.match(DATE, entry)
        if when and when.group(0) > latest_date():
            add("error", "decision-future", "DECISIONS.md", f"Line {number}: dated {when.group(0)}, in the future.")


def check_design(texts, add):
    """DESIGN.md front matter parses; TASTE.md has its sections; ANATOMY Sources links the canvas."""
    from . import yaml_subset
    design, taste = texts.get("DESIGN.md"), texts.get("TASTE.md")
    if design is not None:
        match = re.match(r"^---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", design, re.S)
        if not match:
            add("warning", "design-no-front-matter", "DESIGN.md",
                "No YAML front matter. Put the production tokens between two `---` lines at the top.")
        else:
            try:
                data = yaml_subset.parse(match.group(1))
                if not isinstance(data, dict):
                    raise yaml_subset.YamlError("the front matter is not a map")
            except yaml_subset.YamlError as error:
                add("error", "design-front-matter", "DESIGN.md", f"Front matter does not parse: {error}.")
    if taste is not None:
        titles = list(sections(taste))
        for name in TASTE_SECTIONS:
            if not any(title == name.lower() or title.startswith(name.lower() + " ") for title in titles):
                add("error", "taste-section-missing", "TASTE.md", f"No `## {name}` section.")
        lines = len(taste.splitlines())
        if lines > TASTE_LINES:
            add("warning", "taste-long", "TASTE.md", f"{lines} lines (about {TASTE_LINES} at most). Cut taste that has no evidence.")
    if design is not None or taste is not None:
        anatomy = texts.get("ANATOMY.md")
        if anatomy is not None and not DESIGN_CANVAS.search(sections(anatomy).get("sources", "")):
            add("warning", "design-canvas-missing", "ANATOMY.md",
                "Design records exist, but Sources links no design canvas (doop.design). Design originals live there.")


def check(root, top=None):
    root = Path(root).resolve()
    report = {"root": str(root), "records": [], "errors": [], "warnings": [],
              "info": {"words": {}, "legacy": []}}

    def add(level, code, file, message):
        report["errors" if level == "error" else "warnings"].append({"code": code, "file": file, "message": message})

    texts = {name: read(root / name) for name in RECORDS + SUPPORTING}
    for name, budget in BUDGETS.items():
        text = texts[name]
        if text is None:
            add("error", "missing-record", name, f"{name} is missing.")
            continue
        report["records"].append(name)
        count = report["info"]["words"][name] = words(text)
        if count > budget:
            add("error", "over-budget", name, f"{count} words (budget {budget}). Cut the weakest lines first.")
    for name, budget in OPTIONAL_BUDGETS.items():
        if texts.get(name) is not None:
            count = report["info"]["words"][name] = words(texts[name])
            if count > budget:
                add("error", "over-budget", name, f"{count} words (budget {budget}). Cut the weakest lines first.")
    if texts.get("DECISIONS.md") is not None:
        check_decisions(texts["DECISIONS.md"], add)
    for name in LEGACY:
        if (root / name).is_file():
            report["info"]["legacy"].append(name)
            add("warning", "legacy-file", name, "Legacy record. Run horsemen migrate to fold it into the four records.")
    for name, text in texts.items():
        if text is not None:
            check_links(root, name, text, add)
    if texts["ANATOMY.md"] is not None:
        check_paths(root, "ANATOMY.md", texts["ANATOMY.md"], add)
    if texts["PROGRESS.md"] is not None:
        check_progress(texts["PROGRESS.md"], add)
    check_design(texts, add)
    changelog = texts["CHANGELOG.md"] or ""
    for heading in re.findall(r"(?m)^##\s+(.*)$", changelog):
        for found in re.findall(DATE, heading):
            if found > latest_date():
                add("error", "changelog-future-date", "CHANGELOG.md", f"Entry dated {found} is in the future.")
    from . import canvas
    for level, code, file, message in canvas.check_project(root):
        add(level, code, file, message)
    return report


def commits_since(root, name="PROGRESS.md"):
    """Work commits after the last commit that changed PROGRESS. Uncommitted PROGRESS edits count as current."""
    if (git(root, "status", "--porcelain", "--", name) or "").strip():
        return 0, today()
    last = git(root, "log", "-1", "--format=%H %cs", "--", name)
    if not last or not last.strip():
        return None
    sha, when = last.split()
    out = git(root, "log", "--no-merges", "--relative", "--name-only", "--format=@@%H", f"{sha}..HEAD", "--", ".")
    if out is None:
        return None
    count = 0
    for block in out.split("@@")[1:]:
        if any(f and f not in RECORD_FILES for f in block.split("\n")[1:]):
            count += 1
    return count, when


def print_report(report):
    print(f"Horsemen check: {report['root']}")
    for name, budget in {**BUDGETS, **OPTIONAL_BUDGETS}.items():
        if name in report["info"]["words"]:
            print(f"  {name:<12} {report['info']['words'][name]}/{budget} words")
    for kind in ("errors", "warnings"):
        if report[kind]:
            print(f"{kind.capitalize()} ({len(report[kind])})")
            for item in report[kind]:
                print(f"  {item['file']:<13} {item['message']}  [{item['code']}]")
    if report["info"].get("commits_since_progress") is not None:
        print(f"Commits since PROGRESS changed: {report['info']['commits_since_progress']}")
    print("Result: " + ("errors found" if report["errors"] else "no errors"))
