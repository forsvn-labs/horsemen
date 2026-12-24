"""Move a project's documents from its root into `.horsemen/`, and keep every link to them working."""
import posixpath
import re
from collections import Counter
from pathlib import Path
from urllib.parse import quote, unquote

from .git_read import git_read as git
from .layout import DOCUMENTS, FOLDER, LINKS, in_root, linked, place
from .migrate_v3 import publish
from .records_v3 import POINTER, check_product, finding
from .v3util import git_top

NAMES = "|".join(name[:-3] for name in DOCUMENTS)
NAME_END = r"(?![\w/%~+-]|\.\w)"  # `VISION.md.bak` is another file. A full stop can follow a name.
POINTERS = {"USAGE.md": "FEATURES.md", "TASTE.md": "DESIGN.md"}
TARGETS = re.compile(r"""\]\(\s*<?([^\s<>)]+)|^ {0,3}\[[^\]\n]+\]:[ \t]*<?([^\s<>]+)|\b(?:src|href)=["']([^"'\s]+)""", re.M)
MENTION = re.compile(rf"(?<![\w/.\-\[(])(?:\./)?((?:{NAMES})\.md){NAME_END}")
GUIDES = ("AGENTS.md", "CLAUDE.md")
START, END = "<!-- horsemen:docs:start -->", "<!-- horsemen:docs:end -->"
GUIDANCE = f"""{START}
This project's documents live in `.horsemen/`: VISION (why), PROGRESS (newest day, next, blocked),
FEATURES (tasks), ANATOMY (tools, map, diagrams, run steps), BINARY (originals outside Git) and DESIGN.
Read `.horsemen/PROGRESS.md` first. Update changed facts there. Do not create copies in the root.
{END}"""
MAX_FILE = 1024 * 1024


def _blank(match):
    return re.sub(r"[^\n]", " ", match[0])


def _mask(text, inline=True):
    """Blank comments and code without moving any other character."""
    text = re.sub(r"<!--.*?-->", _blank, text, flags=re.S)
    text = re.sub(r"^ {0,3}(`{3,}|~{3,})[^\n]*\n.*?^ {0,3}\1[ \t]*\r?$", _blank, text, flags=re.S | re.M)
    return re.sub(r"`[^`\n]*`", _blank, text) if inline else text


def _splice(text, edits):
    for start, end, value in sorted(edits, reverse=True):
        text = text[:start] + value + text[end:]
    return text


def relink(text, old, new, destination):
    """Rewrite local links for a file that moves from `old` to `new`. Paths are root-relative."""
    edits = []
    for match in TARGETS.finditer(_mask(text)):
        group = match.lastindex
        target = match[group]
        path, mark, rest = re.fullmatch(r"([^?#]*)([?#]?)(.*)", target, re.S).groups()
        if not path or re.match(r"[a-z][a-z0-9+.-]*:|//", path, re.I) or "\\" in path:
            continue
        clean = unquote(path)
        was = posixpath.normpath(clean.lstrip("/") if clean.startswith("/") else posixpath.join(posixpath.dirname(old), clean))
        goal = destination(was)
        now = posixpath.normpath(posixpath.join(posixpath.dirname(new), clean))
        if goal == (was if clean.startswith("/") else now):
            continue
        value = posixpath.relpath(goal, posixpath.dirname(new) or ".") + ("/" if clean.endswith("/") else "")
        if "%" in path:
            value = quote(value, safe="/@:+,=~")
        edits.append((match.start(group), match.end(group), value + mark + rest))
    return _splice(text, edits)


def _mentions(text):
    """Agent guides name files in prose. Point those names at the folder."""
    return _splice(text, [(m.start(), m.end(), f"{FOLDER}/{m[1]}") for m in MENTION.finditer(_mask(text, inline=False))])


def guide(text):
    """Tell agents where the documents are, unless the guide already does."""
    if FOLDER + "/" in text:
        return text
    return text.rstrip("\n") + ("\n\n" if text.strip() else "") + GUIDANCE + "\n"


def _read(root, name):
    file = root / name
    if file.is_symlink() or not file.is_file() or file.stat().st_size > MAX_FILE:
        return None
    try:
        return file.read_bytes().decode("utf-8")
    except UnicodeDecodeError:
        return None


def _broken(findings):
    # Line numbers and paths change in a move. The number of broken links must not.
    return Counter(f["code"] for f in findings if f["code"] in ("LINK_BROKEN", "ANCHOR_MISSING"))


def _openers(root):
    """Lines of code or settings that may open a record by its old path. Prose that only names one is not listed."""
    quoted = rf"[\"'`]([^\"'`]*[.}}~]/)?({NAMES})\.md(#[^\"'`]*)?[\"'`]|/(main|master|HEAD)/({NAMES})\.md"
    bare = rf"(^|[^A-Za-z0-9_/-])({NAMES})\.md"  # A shell or a workflow needs no quotes.
    documents = [f":(exclude,icase)*.{kind}" for kind in ("md", "mdx", "markdown", "canvas")]
    found = {}
    for pattern, places in ((quoted, [".", *documents]), (bare, ["*.sh", "*.yml", "*.yaml", "*Makefile", "*Dockerfile"])):
        rows = git(root, "grep", "-nIzE", "--untracked", pattern, "--", *places, ok_codes=(0, 1)) or ""
        for row in rows.splitlines():
            name, line, _ = row.split("\0", 2)
            if line not in found.setdefault(name, []):
                found[name].append(line)
    return {name: sorted(lines, key=int) for name, lines in sorted(found.items())}


def in_git(root, files, homes, committed=True):
    """Findings for documents that Git would lose: an ignored new home, or work that is not committed."""
    found = []
    ignored = git(root, "check-ignore", "--no-index", "--", *homes, ok_codes=(0, 1))
    if ignored is None:
        raise OSError("Cannot check ignore rules")
    for name in ignored.splitlines():
        found.append(finding(root, name, 1, "MIGRATE_IGNORED", "Git ignores this path.", "Remove the ignore rule for .horsemen/."))
    status = git(root, "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all", "--ignored", "--", *files)
    if status is None:
        raise OSError("Cannot determine the status of moved files")
    for row in status.split("\0"):
        reported = row.startswith("!!") and row[3:] in homes
        if row and not reported and (committed or not row.startswith("??")):
            found.append(finding(root, row[3:], 1, "MIGRATE_DIRTY", "Uncommitted change in a file that the move edits.",
                                 "Commit or save the change and preview again."))
    return found


def move(path, apply=False, shared=False, planned=None):
    """Preview or apply the move. Any finding blocks it; gaps need a person.

    `planned` holds the new text of files that a conversion changes first. Both changes are one write."""
    root, planned = Path(path).resolve(), planned or {}
    report = dict(repo=root.name, source_commit=None, targets=[], rewrites=[], gaps=[], findings=[], applied=False)

    def block(name, code, message, fix):
        report["findings"].append(finding(root, name, 1, code, message, fix))

    def text_of(name):
        return planned[name] if name in planned else _read(root, name)

    names = [n for n in DOCUMENTS if planned.get(n) is not None or n not in planned
             and ((root / n).exists() or (root / n).is_symlink()) and not linked(root, n)]
    versioned = git_top(root) == root
    if versioned:
        report["source_commit"] = (git(root, "rev-parse", "--verify", "-q", "HEAD", ok_codes=(0, 1)) or "").strip() or None
    elif not shared:
        block(".", "MIGRATE_CONFLICT", "Expected a Git checkout root.", "Select an indexed Git child.")
        return report
    if not names:
        return report
    moved = {name: f"{FOLDER}/{name}" for name in names}
    if (root / FOLDER).is_symlink():
        block(FOLDER, "MIGRATE_CONFLICT", "The folder is a link.", "Use a real .horsemen folder.")
        return report
    for name in names:
        if (root / name).is_symlink() or not (name in planned or (root / name).is_file()):
            block(name, "MIGRATE_CONFLICT", "Not a regular file.", "Resolve the path before the move.")
        elif (root / moved[name]).exists():
            block(name, "MIGRATE_CONFLICT", f"{moved[name]} already exists.", "Merge both copies and delete the root one.")
        elif text_of(name) is None:
            block(name, "MIGRATE_CONFLICT", "Not readable UTF-8 text.", "Check the encoding and size.")
    if report["findings"]:
        return report

    listed = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--",
                 ":(icase)*.md", ":(icase)*.mdx", ":(icase)*.markdown", "*.canvas") if versioned else ""
    if listed is None:
        raise OSError("Cannot list Markdown files")
    guides = [n for n in ("AGENTS.md",) if not (root / n).exists() and not (root / n).is_symlink()] if not shared else []
    pages = sorted({*filter(None, listed.split("\0")), *names, *(p.name for p in root.glob("*.md")), *planned})
    original = {name: text for name in pages if (text := _read(root, name)) is not None}
    texts = {name: text for name in pages if (text := text_of(name)) is not None}
    for name in pages:
        if not (root / name).is_symlink() and (root / name).is_file() and (root / name).stat().st_size > MAX_FILE:
            report["gaps"].append(f"{name}: too large to read. Check its links to moved records.")
    pointers = {old: moved.get(new, f"{FOLDER}/{new}") for old, new in POINTERS.items()
                if texts.get(old, "").startswith(POINTER)}

    def destination(target):
        if target in moved or target in pointers:
            return moved.get(target) or pointers[target]
        folder, _, name = target.rpartition("/")
        if shared and name in DOCUMENTS and (root / folder / ".git").exists() and not (root / target).exists():
            return f"{folder}/{place(root / folder, name)}"
        return target

    repo = re.search(r"github\.com[/:]([\w.-]+/[\w.-]+?)(?:\.git)?/?$",
                     (git(root, "remote", "get-url", "origin", ok_codes=(0, 2)) or "").strip()) if versioned else None
    default = (git(root, "symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD", ok_codes=(0, 1)) or "").strip() if repo else ""
    branch = "|".join(["main", "master", "HEAD", *filter(None, [re.escape(default.removeprefix("origin/"))])])
    own = repo and re.compile(rf"(https://(?:github\.com/{re.escape(repo[1])}/(?:blob|raw|edit)|raw\.githubusercontent\.com/{re.escape(repo[1])})"
                              rf"/(?:refs/heads/)?(?:{branch})/)((?:{NAMES})\.md){NAME_END}", re.I)
    files = dict(planned)
    for name, text in texts.items():
        if name in pointers:
            files[name] = None
            if name not in planned:
                report["rewrites"].append(f"{name}: remove the old pointer")
            continue
        new = moved.get(name, name)
        if name.endswith(".canvas") and f"/{FOLDER}/" in name:
            result = text  # The canvas of a project inside this one. Its paths start there.
        elif name.endswith(".canvas"):
            result = re.sub(rf'("file"\s*:\s*")((?:{NAMES})\.md")', lambda m: m[1] + FOLDER + "/" + m[2] if m[2][:-1] in moved else m[0], text)
        else:
            result = relink(text, name, new, destination)
            if own:
                result = own.sub(lambda m: m[1] + FOLDER + "/" + m[2] if m[2] in moved else m[0], result)
            if name in GUIDES:
                result = _mentions(result)
                if name == "AGENTS.md" and not shared:
                    result = guide(result)
        if new != name:
            files[name], files[new] = None, result
            report["rewrites"].append(f"{name} → {new}")
        elif result != text:
            files[name] = result
            report["rewrites"].append(f"{name}: links follow")
    for name in guides:
        files[name] = GUIDANCE + "\n"
        report["rewrites"].append(f"{name}: point agents at {FOLDER}/")
    links = {name: target for name, target in LINKS.items() if name in moved}
    report["rewrites"] += [f"{name}: a link to {target} for design tools" for name, target in links.items()]
    # A record that only exists between the two changes is never written.
    files = {name: text for name, text in files.items() if text is not None or name in original or name in links}
    report["targets"] = sorted(files)

    if versioned:
        report["findings"] += in_git(root, files, moved.values(), report["source_commit"])
        for place_, lines in _openers(root).items():
            report["gaps"].append(f"{place_}:{','.join(lines)}: may open a moved record. Check the path.")
    before = _broken(check_product(root, proposed=planned, shared=shared))
    after = _broken(check_product(root, proposed=files, shared=shared))
    if after - before:
        for item in check_product(root, proposed=files, shared=shared):
            if item["code"] in after - before:
                report["findings"].append(dict(item, code="MIGRATE_LINK"))
    report["findings"].sort(key=lambda f: (f["path"], f["line"], f["code"]))
    if apply and not report["findings"]:
        publish(root, files, original, links)
        report["applied"] = True
    return report


__all__ = ["move", "relink", "guide", "in_root", "GUIDANCE"]
