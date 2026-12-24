"""Plan a v2 child conversion in memory; publish only after preflight."""
import json
import os
import re
import tempfile
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote
from zoneinfo import ZoneInfo

from . import binary
from .records_v3 import (FRONT, LINK, POINTER, REQUIRED, TEMPLATES, anchors,
                         check_product, finding, sections, valid_date, visible)
from .git_read import git_read as git
from .v3util import DATE, git_top, today


NAMES = (*REQUIRED, "USAGE.md", "TASTE.md", "DECISIONS.md", "AGENTS.md", "CLAUDE.md")
RENAMES = {"USAGE.md": "FEATURES.md", "TASTE.md": "DESIGN.md"}
UNKNOWN = "Unknown"
ABSENT = "Not recorded"


def _workspace_day(root):
    if not os.environ.get("HORSEMEN_TODAY"):
        for parent in root.parents:
            index = parent / ".horsemen/workspace.json"
            if index.is_file() and not index.is_symlink():
                zone = json.loads(index.read_text(encoding="utf-8")).get("timezone")
                if zone:
                    return datetime.now(ZoneInfo(zone)).date().isoformat()
                break
    return today()


def _parts(text, level=2):
    """Split by headings without treating code samples as headings or dropping the preamble."""
    raw = text.splitlines()
    parts = list(sections(visible(text).splitlines(), level))
    intro = "\n".join(raw[:parts[0][0] - 1] if parts else raw)
    return intro, [(title, "\n".join(raw[n:n + len(body)])) for n, title, body in parts]


def _complete(name, text):
    if not text:
        text = "# " + name[:-3].title()
    present = {title for _, title, _ in sections(visible(text).splitlines())}
    for title in REQUIRED[name]:
        if title in present:
            continue
        body = UNKNOWN
        if name == "README.md" and title == "Explore":
            body = "\n".join(f"- [{n[:-3].title()}]({n})" for n in REQUIRED if n != name)
        block = f"## {title}\n\n{body}\n"
        if title == "Unreleased" and present:
            text = re.sub(r"(?m)^## ", block + "\n## ", text, count=1)
        else:
            text = text.rstrip() + "\n\n" + block
    return text


def _features(usage):
    intro, parts = _parts(usage)
    result = [intro]
    has_features = any(title == "Features" for title, _ in parts)
    if not has_features:
        parts = [(k, v) for k, v in parts if k == "Start"] + [
            ("Features", "\n".join(f"### {k}\n{v}" for k, v in parts if k != "Start"))]
    for title, body in parts:
        result.append("## " + title)
        if title != "Features":
            result.append(body)
            continue
        preamble, tasks = _parts(body, 3)
        result.append(preamble)
        for task, content in tasks:
            result.extend(["### " + task, content])
            content_index = len(result) - 1
            if not re.search(r"(?m)^\s*\d+[.)] +\S", visible(content)):
                result.append("1. Unknown")
            for field in ("Result", "Example", "Tip", "Limits"):
                if f"**{field}:**" in content:
                    continue
                example = re.search(r"(?ms)^```[^\n]*\n.*?^```|!\[[^]]+\]\([^)]+\)", content)
                if field == "Example" and example:
                    result[content_index] = content[:example.start()] + "**Example:**\n" + content[example.start():]
                else:
                    result.append(f"**{field}:** Unknown")
    return _complete("FEATURES.md", "\n".join(result).rstrip() + "\n")


def _diary(text, day):
    intro, parts = _parts(text)
    pending = re.sub(r"^# Progress\s*", "", intro, count=1).strip()
    history, notes, blockers = defaultdict(list), [], []
    if pending:
        notes.append(pending)
    for title, body in parts:
        if title.lower() != "shipped":
            notes.append(f"### {title}\n\n{body.strip()}")
            if title.lower() in ("blocked", "blockers"):
                blockers.append(body.strip())
            continue
        for entry in re.split(r"(?m)(?=^[-*] )", body):
            entry = entry.strip()
            if not entry:
                continue
            match = re.match(rf"^[-*] +({DATE})\b[: —–-]*", entry)
            if not match or not valid_date(match[1]):
                notes.append("### Migration appendix\n\n" + entry)
                continue
            item, _, tail = entry[match.end():].partition("\n\n")
            if tail:
                notes.append(tail)
            history[match[1]].append(item)
    blockers.extend(re.findall(r"(?im)^(?:[-*] +)?\**(?:blocked|blocker):\**[ \t]*(.+)", "\n".join(notes)))
    history.setdefault(day, [])
    result = ["# Progress"]
    for when, items in sorted(history.items(), reverse=True):
        current = day == when
        proof, outcomes = [], []
        for item in items:
            links = [m[0] for m in LINK.finditer(item)]
            proof.append(" · ".join(links) or ABSENT)
            # Keep the original outcome and any in-sentence linked wording.
            outcome = item
            for link in reversed(links):
                if not outcome.endswith(link):
                    break
                outcome = outcome[:-len(link)].rstrip(" ·\n\t")
            outcomes.append(outcome or item)
        next_step = "\n\n".join(notes) if current else ABSENT
        blocked = "\n".join(blockers) if current else ABSENT
        shipped = "\n".join("- " + outcome for outcome in outcomes)
        if len(outcomes) == 1:
            shipped = outcomes[0]
        elif shipped:
            shipped = "\n" + shipped
        result.extend([f"## {when}", "**Shipped:**" + ("" if shipped.startswith("\n") else " ") + (shipped or ABSENT),
                       f"**For people:** {ABSENT}", f"**Next:** {next_step or UNKNOWN}",
                       f"**Blocked:** {blocked or UNKNOWN}", "**Proof:** " + (" · ".join(proof) or ABSENT)])
    return "\n\n".join(result) + "\n"


def _design(design, taste):
    if not FRONT.match(design):
        template = (TEMPLATES / "DESIGN.md").read_text(encoding="utf-8")
        header = re.sub("<[^>]+>", UNKNOWN, FRONT.match(template)[0])
        design = header + "\n" + (design or "# Design\n")
    design = _complete("DESIGN.md", design)
    if taste:
        if not re.search(r"(?m)^## Taste and rationale\s*$", design):
            design = design.rstrip() + "\n\n## Taste and rationale\n"
        # Nest the whole legacy record here, including its title and sources.
        lines = taste.splitlines(keepends=True)
        for i, line in enumerate(visible(taste).splitlines()):
            if re.match(r"^#{1,4} ", line):
                lines[i] = "##" + lines[i]
        taste = "".join(lines)
        design = re.sub(r"(?m)^## Taste and rationale[ \t]*$",
                        lambda m: m[0] + "\n\n" + taste.rstrip(), design, count=1)
    return design


def _decisions(text):
    """Adapt recognizable v2 bullets; retain free prose and extra fields."""
    def convert(match):
        parts = re.split(r"\s+·\s+", match[2])
        status = "open" if parts[0] == "Open" else "decided"
        if status == "open":
            parts.pop(0)
        if not parts or not any(value.startswith("By:") for value in parts[1:]):
            return match[0]
        result = [f"## {match[1]} — {parts[0]}\n", f"- **Status:** {status}"]
        seen = set()
        for part in parts[1:]:
            key, sep, value = part.partition(": ")
            if sep and key in ("Why", "By", "Discussion", "Affects", "Shipped"):
                key = "Affects" if key == "Shipped" else key
                seen.add(key)
                result.append(f"- **{key}:** {value}")
            else:
                result.append(part)
        for field in ("Why", "Discussion", "Affects"):
            if field not in seen:
                result.append(f"- **{field}:** {ABSENT}")
        return "\n".join(result) + "\n"

    return re.sub(rf"(?m)^- ({DATE}) · (.*(?:\n[ \t]+.+)*)", convert, text)


def _asset(url):
    target = binary.external_target(url)
    if not target:
        return None
    store, key, selector = target
    locator = {}
    kind = "file"
    if store == "drive":
        locator["fileId"] = key
        if selector is not None and selector.isdigit():
            locator["sheetId"] = int(selector)
        for prefix, label in (("/folders/", "folder"), ("/document/", "doc"),
                              ("/spreadsheets/", "sheet"), ("/presentation/", "deck")):
            if prefix in url:
                kind = label
    elif store == "onedrive" and key and selector:
        locator = {"driveId": selector, "itemId": key}
    elif store in ("doop", "figma", "miro"):
        kind = "canvas"
        main, sub = {"doop": ("canvasId", "frameId"), "figma": ("fileKey", "nodeId"),
                     "miro": ("boardId", "itemId")}[store]
        locator[main] = key
        if selector:
            locator[sub] = selector
    return store, kind, json.dumps(locator, separators=(",", ":"))


def _move_assets(files, report):
    entries = {}
    for name in ("ANATOMY.md", "DESIGN.md", "FEATURES.md"):
        def replace(match):
            label, url = match["label"], match["url"] or match["bare"]
            asset = _asset(url)
            if not asset:
                return match[0]
            store, kind, locator = asset
            if not binary.open_url(url) or "`" in locator:
                report["gaps"].append(f"{name}: replace unsafe {store} link with a durable ID.")
                return match[0]
            key = store, locator if locator != "{}" else url
            if key not in entries:
                base = re.sub("[^a-z0-9]+", "-", (label or store).lower()).strip("-") or store
                used = {entry["id"] for entry in entries.values()}
                slug, i = base, 1
                while slug in used:
                    i += 1
                    slug = f"{base}-{i}"
                entries[key] = dict(id=slug, title=label or slug, store=store, kind=kind,
                                    locator=locator, url=url, used=[], alternatives={})
            entry = entries[key]
            if entry["url"] != url:
                entry["alternatives"][url] = label or store
            if name not in entry["used"]:
                entry["used"].append(name)
            dest = "BINARY.md#" + entry["id"]
            report["rewrites"].append(f"{name}: {store} original → {dest}")
            return f"[{label or entry['title']}]({dest})"

        pattern = re.compile(r"!?\[(?P<label>[^]\n]*)\]\(<?(?P<url>https?://[^>\s)]+)>?\)"
                             r"|<?(?P<bare>https?://[^<>\s)`]+)>?")
        lines = files[name].splitlines(keepends=True)
        inside = name != "ANATOMY.md"
        for i, line in enumerate(visible(files[name]).splitlines()):
            if name == "ANATOMY.md" and line.startswith("## "):
                inside = line.strip() == "## Sources"
            if inside and "http" in line:
                lines[i] = pattern.sub(replace, lines[i])
        files[name] = "".join(lines)
    blocks = ["# Binary", "## Assets"]
    for entry in entries.values():
        used = " · ".join(f"[{name[:-3].title()}]({name})" for name in entry["used"])
        alternate = "".join(f" · [{label}]({url})" for url, label in entry["alternatives"].items())
        blocks.append(f"""### {entry['id']}

- **Title:** {entry['title']}{alternate}
- **Kind:** {entry['kind']}
- **Store:** {entry['store']}
- **Locator:** `{entry['locator']}`
- **Open:** {entry['url']}
- **Owner:** Unknown
- **Account:** Unknown
- **Access:** Unknown
- **Purpose:** Unknown
- **Used by:** {used}
- **Verified:** never
- **Revision:** `unknown`""")
        report["gaps"].append(f"BINARY.md#{entry['id']}: confirm locator, ownership, access and revision.")
    if not entries:
        blocks.append(UNKNOWN)
        report["gaps"].append("BINARY.md: confirm the inventory.")
    files["BINARY.md"] = "\n\n".join(blocks) + "\n"


def _references(root, files):
    """Find incoming links in guides we do not own, including the owner's VISION."""
    paths = git(root, "grep", "-Ilz", "--untracked", "-E", r"(USAGE|TASTE)\.md|%[[:xdigit:]]{2}",
                "--", ":(icase)*.md", ":(icase)*.markdown", ok_codes=(0, 1))
    if paths is None:
        raise OSError("Cannot check incoming links")
    inbound = defaultdict(set)
    for name in paths.split("\0"):
        if not name or (name in files and name != "VISION.md") or name in RENAMES:
            continue
        path = root / name
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            continue
        text = visible(path.read_text(encoding="utf-8", errors="replace"))
        targets = [target for _, _, target in LINK.findall(text)]
        targets.extend(re.findall(r"(?m)^ {0,3}\[[^]\n]+\]:\s*<?([^\s>]+)", text))
        for target in targets:
            filename, _, slug = target.partition("#")
            filename, slug = unquote(filename.partition("?")[0]), unquote(slug)
            if ":" in filename or "\0" in filename or filename.startswith("/"):
                continue
            for old in RENAMES:
                if filename.endswith(old) and (path.parent / filename).resolve() == root / old:
                    inbound[old].add(slug)
    return inbound


def _rewrite(root, files, original, report):
    shipped = [day for day in re.findall(rf"(?m)^[-*] +({DATE})\b", original.get("PROGRESS.md", ""))
               if valid_date(day)]
    latest = max(shipped, default=None)
    for name, content in files.items():
        if name == "VISION.md":
            continue

        def replace(match):
            if match[1] is None:  # Never rename text in an external proof URL.
                return match[0]
            old, fragment = match.groups()
            dest = RENAMES.get(old, old)
            if old == "PROGRESS.md":
                if not latest or not fragment or fragment.lower() != "#shipped":
                    return match[0]
                dest += "#" + latest
            elif fragment:
                dest += fragment
            elif old == "TASTE.md" and not name.endswith(".canvas"):
                dest += "#taste-and-rationale"
            report["rewrites"].append(f"{name}: {match[0]} → {dest}")
            return dest

        content = re.sub(r"""(?i:https?)://[^\s<>"'`)]+|"""
                         r"(?:(?<![\w/-])|(?<=\(\./))(USAGE\.md|TASTE\.md|PROGRESS\.md)\b(#[\w-]+)?",
                         replace, content)
        if name.endswith(".canvas") and latest:
            def subpath(match):
                if re.search(r'"file"\s*:\s*"PROGRESS.md"', match[0]):
                    return re.sub(r'("subpath"\s*:\s*")#Shipped"', rf'\1#{latest}"', match[0], flags=re.I)
                return match[0]

            updated = re.sub(r"\{[^{}]*\}", subpath, content)
            if updated != content:
                report["rewrites"].append(f"{name}: #Shipped → #{latest}")
            content = updated
        files[name] = content
    inbound = _references(root, files)
    for old, new in RENAMES.items():
        if old not in original:
            continue
        files[old] = None
        if old in inbound:
            links = [POINTER, f"# Moved to [{new}]({new})"]
            for slug in sorted(inbound[old] - {""}):
                links.append(f"## {slug}\n\n[Read this section]({new}#{slug})")
            files[old] = "\n\n".join(links) + "\n"
            report["rewrites"].append(f"{old}: keep a compatibility pointer to {new}")


def _convert(root, original, report):
    files = dict(original)
    usage = files.pop("USAGE.md")
    taste = files.pop("TASTE.md", "")
    files["FEATURES.md"] = _features(usage)
    files["PROGRESS.md"] = _diary(files.get("PROGRESS.md", ""), _workspace_day(root))
    files["DESIGN.md"] = _design(files.get("DESIGN.md", ""), taste)
    for name in ("README.md", "CHANGELOG.md", "ANATOMY.md"):
        files[name] = _complete(name, files.get(name, ""))
    if "DECISIONS.md" in files:
        files["DECISIONS.md"] = _decisions(files["DECISIONS.md"])
    if "VISION.md" not in files:
        files["VISION.md"] = (TEMPLATES / "VISION.md").read_text(encoding="utf-8")
    _move_assets(files, report)
    _rewrite(root, files, original, report)
    return files


def publish(root, changes, original, links={}):
    """Prepare all replacements first; restore originals in reverse order on write failure.

    A removed name in `links` leaves a link to its new place."""
    with tempfile.TemporaryDirectory(prefix=".horsemen-migration-", dir=root) as temp:
        stage = Path(temp)
        done = []
        for i, (name, text) in enumerate(changes.items()):
            if text is not None:
                out = stage / str(i)
                out.write_text(text, encoding="utf-8")
                if name in original:
                    out.chmod((root / name).stat().st_mode & 0o777)
            elif name in links:
                (stage / str(i)).symlink_to(links[name])
        try:
            for i, (name, text) in enumerate(changes.items()):
                target = root / name
                backup = stage / f"old-{i}"
                if name in original:
                    if target.is_symlink() or target.read_bytes() != original[name].encode():
                        raise OSError(f"{name} changed during migration")
                    os.link(target, backup)
                elif target.exists() or target.is_symlink():
                    raise FileExistsError(target)
                target.parent.mkdir(exist_ok=True)
                if text is None and name not in links:
                    target.unlink()
                else:
                    os.replace(stage / str(i), target)
                done.append((target, backup))
        except BaseException:
            for target, backup in reversed(done):
                if backup.exists():
                    os.replace(backup, target)
                else:
                    target.unlink()
            raise


def plan(path):
    """The report, the new text of each changed file and the old text of one child conversion. It writes nothing."""
    root = Path(path).resolve()
    existing = {p.name for p in root.iterdir()}
    report = dict(repo=root.name, source_commit=None, targets=[], rewrites=[], gaps=[],
                  findings=[], applied=False)

    def block(name, code, message, fix):
        report["findings"].append(finding(root, name, 1, code, message, fix))

    if git_top(root) != root or not (commit := git(root, "rev-parse", "--verify", "HEAD")):
        block(".", "MIGRATE_CONFLICT", "Expected a committed child repo.", "Select an indexed Git child.")
        return report, {}, {}
    report["source_commit"] = commit.strip()
    if "USAGE.md" not in existing:
        return report, {}, {}
    original = {}
    names = sorted(existing.intersection(NAMES))
    canvas = root / ".horsemen/canvas"
    if canvas.is_dir() and not canvas.is_symlink() and not canvas.parent.is_symlink():
        names += sorted(p.relative_to(root).as_posix() for p in canvas.glob("*.canvas"))
    for name in names:
        file = root / name
        if file.is_symlink() or not file.is_file():
            block(name, "MIGRATE_CONFLICT", "Not a regular file.", "Resolve the path before migration.")
        else:
            original[name] = file.read_bytes().decode("utf-8")
    if report["findings"] or original["USAGE.md"].startswith(POINTER):
        return report, {}, {}
    for name in ("FEATURES.md", "BINARY.md"):
        if name in original:
            block(name, "MIGRATE_CONFLICT", "Destination already exists.", "Reconcile both versions first.")
    if re.search(rf"(?m)^## {DATE}\s*$", visible(original.get("PROGRESS.md", ""))):
        block("PROGRESS.md", "MIGRATE_CONFLICT", "Diary already exists.", "Reconcile both versions first.")
    if report["findings"]:
        return report, {}, {}
    files = _convert(root, original, report)
    changes = {name: files[name] for name in sorted(files) if files[name] != original.get(name)}
    report["targets"] = list(changes)
    status = git(root, "status", "--porcelain=v1", "-z", "--no-renames", "--ignored",
                 "--untracked-files=all", "--", *changes, "TASTE.md")
    if status is None:
        raise OSError("Cannot determine migration target status")
    for row in status.split("\0"):
        if row:
            block(row[3:], "MIGRATE_DIRTY", "Uncommitted migration target.",
                  "Save or reconcile local changes and preview again.")
    for item in check_product(root, proposed=files):
        if item["code"] in ("LINK_BROKEN", "ANCHOR_MISSING"):
            report["findings"].append(dict(item, code="MIGRATE_LINK"))
        else:
            report["gaps"].append(f"{item['path']}:{item['line']}: {item['message']}")
    for name in ("AGENTS.md", "CLAUDE.md", "ANATOMY.md", "BINARY.md", *RENAMES):
        for _, _, url in LINK.findall(visible(files.get(name) or "")):
            target, _, slug = unquote(url).removeprefix("./").partition("#")
            if target in files and (files[target] is None or slug and slug.lower() not in anchors(files[target])):
                block(name, "MIGRATE_LINK", f"Unresolved link to {target}.", "Check the destination and heading.")
    report["findings"].sort(key=lambda f: (f["path"], f["line"], f["code"]))
    return report, changes, original


def migrate(path, apply=False):
    """Preview or apply one child conversion. Findings block the entire child; gaps need review."""
    root = Path(path).resolve()
    report, changes, original = plan(root)
    if apply and changes and not report["findings"]:
        publish(root, changes, original)
        report["applied"] = True
    return report
