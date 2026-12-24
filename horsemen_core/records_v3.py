"""Offline checks for a product's v3 Markdown records."""
import re
from datetime import date
from pathlib import Path
from urllib.parse import unquote, urlsplit

from . import v3util, yaml_subset
from .layout import DOCUMENTS, LINKS, base, in_folder, in_root, place


TEMPLATES = Path(__file__).with_name("templates_v3")
POINTER = "<!-- horsemen: compatibility pointer -->"
REQUIRED = {
    "VISION.md": ("Who we serve", "The future we want", "Our mission", "What we choose"),
    "ANATOMY.md": ("Stack", "Map", "How it connects", "Run", "Accounts", "Sources"),
    "BINARY.md": ("Assets",),
    "DESIGN.md": ("Overview", "Colors", "Typography", "Layout", "Components",
                  "Do's and Don'ts", "Versions", "Surface map"),
    "FEATURES.md": ("Start", "Features"),
    "PROGRESS.md": (),
    "README.md": ("Quick start", "Explore", "Contributing", "License"),
    "CHANGELOG.md": ("Unreleased",),
}
LINK = re.compile(r"""(!?)\[([^\]\n]*)\]\(\s*<?([^\s)>]*?)>?(?:\s+["'][^\n]*?["'])?\s*\)""")
HEADING = re.compile(r"^(#{1,6})[ \t]+(.+?)\s*$")
FIELD = re.compile(r"^(?:[-*] )?\*\*([^:*]+):\*\*\s*(.*)$")
GAP = re.compile(r"^(?:[-*] )?(?:unknown|tbd|todo|tbc|pending|[?]+)\.?$", re.I)
PLACEHOLDER = re.compile(r"<(?:[^<>\n]+)>|YYYY-MM-DD")
FRONT = re.compile(r"\A---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", re.S)


def init_product(path, dry_run=False):
    """Return the sorted paths created (or planned); never replace a directory entry."""
    from .folder import GUIDANCE

    root = Path(path)
    if in_root(root):
        raise ValueError("Records are in the repository root. Run horsemen migrate first.")
    if (root / ".horsemen").is_symlink():
        raise ValueError("Use a real .horsemen folder.")
    texts = {}
    for name in REQUIRED:
        text = (TEMPLATES / name).read_text(encoding="utf-8")
        if name not in DOCUMENTS:
            text = re.sub(rf"\]\(({'|'.join(DOCUMENTS)})", r"](.horsemen/\1", text)
        else:
            text = text.replace("](docs/", "](../docs/")
        texts[place(root, name)] = text
    texts["AGENTS.md"] = GUIDANCE + "\n"
    missing = sorted(name for name in texts if not (root / name).exists() and not (root / name).is_symlink())
    if not dry_run:
        (root / ".horsemen").mkdir(exist_ok=True)
        for name in missing:
            with (root / name).open("x", encoding="utf-8") as out:
                out.write(texts[name])
    for name, target in LINKS.items():
        if (target in missing or (root / target).is_file()) and not (root / name).exists() and not (root / name).is_symlink():
            missing.append(name)
            if not dry_run:
                (root / name).symlink_to(target)
    return sorted(missing)


def finding(root, name, line, code, message, fix):
    return dict(repo=root.name, path=name, line=line, code=code, severity="error",
                message=message, fix=fix)


def visible(text):
    """Hide comments and fenced examples without changing line numbers."""
    text = re.sub(r"<!--.*?-->", lambda m: "\n" * m[0].count("\n"), text, flags=re.S)
    return re.sub(r"^ {0,3}(`{3,}|~{3,})[^\n]*\n.*?^ {0,3}\1[ \t]*\r?$",
                  lambda m: "\n" * m[0].count("\n"), text, flags=re.S | re.M)


def sections(lines, level=2):
    """Yield (heading line number, title, body lines) including repeated titles."""
    start = None
    for i, line in enumerate(lines):
        match = HEADING.match(line)
        if not match or len(match[1]) > level:
            continue
        if start is not None:
            yield start, title, lines[start:i]
        start = i + 1 if len(match[1]) == level else None
        title = match[2]
    if start is not None:
        yield start, title, lines[start:]


def anchor(title):
    title = LINK.sub(r"\2", title)
    return re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-")


def anchors(text):
    found = set()
    for line in visible(text).splitlines():
        match = HEADING.match(line)
        if match:
            base = value = anchor(match[2])
            number = 0
            while value in found:
                number += 1
                value = f"{base}-{number}"
            found.add(value)
        found.update(re.findall(r"""<a\s+(?:id|name)=["']([^'"]+)""", line, re.I))
    return found


def valid_date(value):
    try:
        return (bool(re.fullmatch(v3util.DATE, value)) and date.fromisoformat(value)
                <= date.fromisoformat(v3util.latest_date()))
    except ValueError:
        return False


def _fields(body):
    values = {}
    key = None
    for line in body:
        match = FIELD.match(line)
        if match:
            key = match[1]
            values[key] = match[2]
        elif key and line.strip():
            values[key] = (values[key] + "\n" + line).strip()
    return values


def _missing(values, required):
    return [key for key in required if not values.get(key) or GAP.fullmatch(values[key])]


def _links(root, path, lines, add, cache, proposed):
    name, home = base(path), root / Path(path).parent
    for number, line in enumerate(lines, 1):
        for image, label, target in LINK.findall(re.sub(r"`[^`\n]*`", "code", line)):
            if image and name == "FEATURES.md":
                if not label.strip():
                    add(number, "SCREENSHOT_ALT", "Image has no alt text.", "Describe what to look for.")
                if not re.fullmatch(r"(?:\.\./)?docs/screenshots/[a-z0-9]+(?:-[a-z0-9]+)*\.webp", target):
                    add(number, "SCREENSHOT_PATH", "Unexpected screenshot path.",
                        "Use docs/screenshots/<feature-slug>.webp or link an asset in BINARY.md.")
            try:
                url = urlsplit(target)
                if url.scheme or url.netloc:
                    continue
                dest = (home / (unquote(url.path) or name)).resolve()
                if not target or not dest.is_relative_to(root):
                    raise ValueError
                relative = dest.relative_to(root).as_posix()
                if relative in proposed:
                    if proposed[relative] is None:
                        raise ValueError
                elif not dest.exists():
                    raise ValueError
                if image and name == "FEATURES.md" and dest.stat().st_size > 250 * 1024:
                    add(number, "SCREENSHOT_SIZE", "Screenshot exceeds 250 KiB.",
                        "Compress it or link the original through BINARY.md.")
                if url.fragment and dest.suffix.lower() in (".md", ".markdown"):
                    if dest not in cache:
                        content = proposed.get(relative)
                        cache[dest] = anchors(content if content is not None else dest.read_text(encoding="utf-8"))
                    if unquote(url.fragment).lower() not in cache[dest]:
                        add(number, "ANCHOR_MISSING", f"No section for {target}.",
                            "Use the current heading slug.")
            except (ValueError, OSError, RuntimeError):
                add(number, "LINK_BROKEN", "Local link does not resolve inside the product.",
                    "Restore the target or correct its path.")


def _diary(days, add):
    if not days:
        add(1, "DIARY_DATE", "No active day.", "Add a ## YYYY-MM-DD entry.")
    previous = None
    seen = set()
    for line, day, body in days:
        if not valid_date(day):
            add(line, "DIARY_DATE", "Invalid or future diary day.", "Use ## YYYY-MM-DD.")
            continue
        if day in seen:
            add(line, "DIARY_DUPLICATE", f"Repeated day {day}.", "Merge same-day contributions.")
        elif previous and day > previous[0]:
            add(line, "DIARY_ORDER", "Diary is out of order.", "Put the newest day first.")
        seen.add(day)
        fields = _fields(body)
        missing = _missing(fields, ("Shipped", "For people", "Next", "Blocked", "Proof"))
        if missing:
            add(line, "DIARY_FIELD", f"Missing: {', '.join(missing)}.", "Complete the daily handoff.")
        blocked = fields.get("Blocked", "").strip().rstrip(".").lower()
        if (previous and blocked not in ("", "none", "unknown", "not recorded")
                and blocked not in previous[2].get("Blocked", "").lower()
                and not re.search(r"\b(resolved|cleared|unblocked|fixed|closed)\b",
                                  " ".join(previous[2].values()), re.I)):
            add(previous[1], "DIARY_BLOCKER", f"Blocker from {day} dropped.",
                "Carry it forward or record how it was resolved.")
        previous = day, line, fields
        shipped = fields.get("Shipped", "")
        if re.match(r"^(nothing shipped|nothing today|none\b|not recorded|no (?:changes|shipments))", shipped, re.I):
            continue
        outcomes = re.split(r"(?:^|\n)[-*] +", shipped)
        outcomes = [s for s in outcomes if s.strip()]
        proof = LINK.findall(re.sub(r"`[^`\n]*`", "", fields.get("Proof", "")))
        tries = [url for _, label, url in proof if label.lower() == "try it" and
                 re.match(r"(?:https?://\S+|[^# ]+\.md#.+)", url)]
        evidence = [url for _, label, url in proof if label.lower() != "try it" and url]
        if len(evidence) < len(outcomes):
            add(line, "DIARY_PROOF", "Shipment lacks proof.", "Link proof for each outcome under **Proof:**.")
        public = sum(not re.search(r"\b(?:internal|ci|build|tests?|dependencies|refactor|maintenance)\b",
                                   outcome, re.I) for outcome in outcomes)
        if len(tries) < public:
            add(line, "DIARY_TRY_IT", "User-facing shipment lacks Try it.",
                "Link [Try it](FEATURES.md#task) or a live action; label internal work.")


def _features(lines, raw, add):
    tasks = []
    for line, title, body in sections(lines):
        if title == "Features":
            tasks.extend((line + n, task, content) for n, task, content in sections(body, 3))
    if not tasks:
        add(1, "HEADING_MISSING", "No feature tasks.", "Add ### <task> under ## Features.")
    seen = set()
    for line, task, body in tasks:
        slug = anchor(task)
        if not slug or slug in seen:
            add(line, "FEATURE_DUPLICATE", "Task slug is empty or repeated.", "Give each task a unique heading.")
        seen.add(slug)
        fields = _fields(body)
        steps = [m[1] for s in body if (m := re.match(r"^\s*\d+[.)]\s+(\S.*)", s))]
        if not steps or any(GAP.fullmatch(step) for step in steps):
            add(line, "FEATURE_STEPS", "Missing steps.", "Number the steps to complete the task.")
        if _missing(fields, ["Result"]):
            add(line, "FEATURE_RESULT", "Missing expected result.", "Describe success under **Result:**.")
        if _missing(fields, ["Tip", "Limits"]):
            add(line, "FEATURE_FIELD", "Missing tip or limits.", "Supply **Tip:** and **Limits:**.")
        example = _fields(raw[line:line + len(body)]).get("Example", "") if "Example" in fields else ""
        if not re.search(r"!\[[^\]]*\]\(|\[[^\]]+\]\(BINARY\.md#[^)]+\)|`[^`\n]+`|```[^\n]*\n\s*\S", example):
            add(line, "FEATURE_EXAMPLE", "Missing example.", "Show a screenshot, asset link or runnable command.")


def _design(text, parts, add):
    try:
        match = FRONT.match(text)
        tokens = yaml_subset.parse(match[1]) if match else {}
        if (not isinstance(tokens, dict) or not all(isinstance(tokens.get(key), dict)
                for key in ("colors", "typography", "rounded", "spacing"))
                or not all(isinstance(tokens.get(key), str) and tokens[key].strip() and not GAP.fullmatch(tokens[key])
                           for key in ("name", "description"))):
            raise ValueError("expected name, description and four token maps")
    except (ValueError, TypeError, RecursionError) as error:
        add(1, "DESIGN_TOKENS", f"Invalid token YAML: {error}.", "Use the DESIGN.md front matter template.")
    surfaces, versions = set(), {}
    for line, title, body in parts:
        if title not in ("Versions", "Surface map"):
            continue
        rows = [s for s in body if s.startswith("|")]
        for row in rows[2:]:
            cells = [cell.strip() for cell in row.strip("|").split("|")]
            if title == "Surface map":
                surfaces.add(cells[0])
            elif len(cells) < 3 or cells[2] not in ("production", "candidate", "retired"):
                add(line, "DESIGN_SURFACE", "Invalid version row.", "Set surface and version status.")
            else:
                versions.setdefault(cells[1], []).append(cells[2])
    for surface in sorted(surfaces | set(versions)):
        if surface not in surfaces or versions.get(surface, []).count("production") != 1:
            add(1, "DESIGN_SURFACE", f"Incomplete production coverage for {surface}.",
                "Map the surface and mark exactly one version production.")


def _history(name, parts, add):
    decisions = name == "DECISIONS.md"
    if decisions and not parts:
        add(1, "DECISION_INVALID", "No dated choice.", "Use ## YYYY-MM-DD — choice.")
    prior = None
    for line, heading, body in parts:
        if not decisions and heading == "Unreleased":
            continue
        match = re.search(v3util.DATE, heading)
        day = match[0] if match else ""
        invalid = not valid_date(day) or (prior and prior < day)
        prior = day
        if decisions:
            fields = _fields(body)
            required = ["By", "Why", "Discussion", "Affects"]
            links = ["Discussion", "Affects"]
            if fields.get("Status") == "superseded":
                links.append("Superseded by")
            if (invalid or not re.fullmatch(v3util.DATE + r" — .+", heading)
                    or fields.get("Status") not in ("open", "decided", "superseded")
                    or _missing(fields, required) or any(not LINK.search(fields.get(k, "")) for k in links)):
                add(line, "DECISION_INVALID", "Incomplete or out-of-order choice.",
                    "Follow the dated DECISIONS.md template and link the discussion and affected work.")
        elif invalid or not LINK.search("\n".join(body)):
            add(line, "RELEASE_INVALID", "Invalid release date, order or evidence.",
                "List dated releases newest first with evidence links.")


def check_product(path, *, proposed=None, shared=False):
    """Validate records, optionally overlaying a migration plan without writing it."""
    root = Path(path).resolve()
    if not root.is_dir():
        raise NotADirectoryError(root)
    proposed = proposed or {}

    def content(path):
        """Text of a regular record, "" for a listed non-file, or None if it is absent."""
        if path in proposed:
            return proposed[path]
        file = root / path
        return None if file.is_symlink() or not file.is_file() else file.read_text(encoding="utf-8")

    findings, cache = [], {}
    for name in (() if shared else ("USAGE.md", "TASTE.md", *v3util.LEGACY, "PROGRESS.md")):
        path = place(root, name, proposed) if name == "PROGRESS.md" else name
        text = content(path)
        if text is None:
            continue
        if name == "PROGRESS.md" and not re.search(r"(?m)^## Shipped\s*$", visible(text)):
            continue
        if text.startswith(POINTER):
            continue
        return [finding(root, path, 1, "LEGACY_RECORDS", "This child has legacy records.",
                        "Run horsemen migrate from the master workspace.")]
    names = ("VISION.md", "ANATOMY.md", "BINARY.md") if shared else (*REQUIRED, "DECISIONS.md")
    if in_folder(root, proposed):
        for name in DOCUMENTS:
            text = content(name)
            if text is not None and not text.startswith(POINTER):
                findings.append(finding(root, name, 1, "RECORD_DUPLICATE", f"A second copy of .horsemen/{name}.",
                                        "Merge it into .horsemen/ and delete the root copy."))
    for name in names:
        path = place(root, name, proposed)

        def add(line, code, message, fix):
            findings.append(finding(root, path, line, code, message, fix))

        text = content(path)
        if text is None:
            gone = (proposed or {}).get(path, "") is None or not (root / path).exists()
            if name == "DECISIONS.md" and gone and not (root / path).is_symlink():
                continue
            add(1, "RECORD_MISSING", f"Missing regular file {name}.", "Run horsemen init --product.")
            continue
        lines = visible(text).splitlines()
        parts = list(sections(lines))
        headings = {title for _, title, _ in parts}
        if not any(s.startswith("# ") and s[2:].strip() for s in lines):
            add(1, "HEADING_MISSING", "Missing title.", "Add a # title.")
        for heading in REQUIRED.get(name, ()):
            if heading not in headings:
                add(1, "HEADING_MISSING", f"Missing ## {heading}.", f"Add ## {heading}.")
        if name in ("ANATOMY.md", "BINARY.md"):
            _links(root, path, lines, add, cache, proposed)
            continue
        for line, title, body in parts:
            if title in REQUIRED.get(name, ()) and not any(s.strip() for s in body):
                add(line, "PLACEHOLDER", f"Empty {title}.", "Supply evidence or None for an empty collection.")
        template = (TEMPLATES / name).read_text(encoding="utf-8")
        for line, value in enumerate(lines, 1):
            plain = FIELD.sub(r"\2", value.strip()).strip()
            if (name == "VISION.md" and plain.lower().rstrip(".") == "none") or GAP.fullmatch(plain) or any(
                    item == "YYYY-MM-DD" or item in template
                    for item in PLACEHOLDER.findall(value)):
                add(line, "PLACEHOLDER", "Unknown fact or template placeholder.", "Replace it with evidence.")
        _links(root, path, lines, add, cache, proposed)
        if name == "PROGRESS.md":
            _diary(parts, add)
        elif name == "FEATURES.md":
            _features(lines, text.splitlines(), add)
        elif name == "DESIGN.md":
            _design(text, parts, add)
        elif name in ("DECISIONS.md", "CHANGELOG.md"):
            _history(name, parts, add)
    return sorted(findings, key=lambda f: (f["path"], f["line"], f["code"]))
