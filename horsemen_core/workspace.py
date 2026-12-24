"""Local, offline workspace discovery, membership and handoffs."""
import hashlib
import json
import os
import posixpath
import re
import shlex
import tempfile
import threading
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path, PureWindowsPath
from urllib.parse import quote, urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from . import records_v3
from .layout import FOLDER, base, place
from .v3util import run_git


SKIP = {
    ".git", ".horsemen", "node_modules", "bower_components", "vendor", "Pods",
    ".venv", "venv", "__pycache__", ".cache", ".tox", ".nox", ".mypy_cache",
    ".pytest_cache", ".ruff_cache", ".gradle", ".build", ".next", ".nuxt",
    ".turbo", ".yarn", ".pnpm-store", ".bun", ".npm", ".cargo", ".swiftpm",
    "target", "build", "dist", "out", "coverage", "DerivedData",
}
GIT_INTERNALS = {"HEAD", "objects", "refs"}
OWNER = r"[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*"
GITHUB = re.compile(rf"{OWNER}/(?!\.{{1,2}}$)[a-zA-Z0-9_.-]+")
V3 = tuple(records_v3.REQUIRED)
LEGACY = {"VISION.md", "ANATOMY.md", "PROGRESS.md", "USAGE.md"}
SHARED = ("VISION.md", "ANATOMY.md", "BINARY.md")
START = "<!-- horsemen:start -->"
END = "<!-- horsemen:end -->"
GUIDANCE = f"""{START}
Every project's documents live in one tree: `.horsemen/projects/<id>/`. Read `.horsemen/rollup.md`
first, then `.horsemen/VISION.md`. Enter the target child repo and read the newest day in its
`.horsemen/PROGRESS.md`. Keep that child's documents current. Search all of them with
`horsemen find WORDS`. Return to the master folder and run `horsemen` to refresh the roll-up.
{END}"""
UNKNOWN = "Unknown"
LINK = re.compile(r"\[([^\]\n]+)\]\(([^)\s]+)\)")
SLUG = r"[a-z0-9]+(?:-[a-z0-9]+)*"
COLOR = r"#[a-fA-F0-9]{6}"
INDEX = ".horsemen/workspace.json"
ROLLUP = ".horsemen/rollup.md"
PRODUCT = ".horsemen/product.json"
PROJECTS = ".horsemen/projects"
LOCAL = "# Local files that horsemen rebuilds\n/.gitignore\n/workspace.json\n/rollup.md\n/shots/\n/projects/\n"


def _finding(root, path, code, message, fix, severity="error"):
    return dict(repo=root.name, path=path, line=1, code=code, severity=severity,
                message=message, fix=fix)


def _ordered(findings):
    return sorted(findings, key=lambda f: (f["path"], f["line"], f["code"]))


def _relative(path):
    return (isinstance(path, str) and not PureWindowsPath(path).drive and "\\" not in path
            and not re.search(r"[\x00-\x1f\x7f\ud800-\udfff]", path)
            and all(part not in ("", ".", "..") for part in path.split("/")))


def _github(url):
    """Keep only the GitHub identity. Never return or log credentials."""
    scp = re.fullmatch(r"(?:[^/@]+@)?github\.com:(.+)", url, re.I)
    if scp:
        path = scp[1]
    else:
        remote = urlsplit(url)
        if remote.hostname != "github.com" or remote.scheme not in ("https", "http", "ssh", "git"):
            return None
        path = remote.path.removeprefix("/")
    path = re.sub(r"\.git$", "", path.rstrip("/"), flags=re.I)
    return path if GITHUB.fullmatch(path) else None


def _git(root, *args, ok=(0,), stdin=None):
    # A caller's GIT_DIR or GIT_WORK_TREE must not redirect a child probe.
    proc = run_git(root, args, dict(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull), stdin)
    if proc.returncode not in ok:
        raise ValueError("Git inspection failed")
    return proc.stdout


def _worktree(directory):
    top, common = _git(directory, "rev-parse", "--show-toplevel", "--git-common-dir").splitlines()
    if Path(top).resolve() != directory:
        raise ValueError("Choose the root of the Git worktree.")
    return (directory / common).resolve()


def _walk(root, directory, findings, checkouts):
    path = directory.relative_to(root).as_posix()
    try:
        entries = sorted(directory.iterdir())
        names = {entry.name for entry in entries}
        if GIT_INTERNALS <= names and ".git" not in names:
            return  # Bare repository or Git administrative directory.
        if directory != root and ".git" in names:
            marker = directory / ".git"
            if marker.is_symlink():
                return
            if not (_relative(path) and (marker.is_file() or marker.is_dir())):
                raise ValueError
            common = _worktree(directory)
            # Protect every checkout, even when its origin or membership prevents adoption.
            checkouts.append(path)
            config = _git(directory, "config", "--null", "--get-regexp",
                          r"^remote\..+\.url$", ok=(0, 1))
            remotes = [item.partition("\n") for item in config.split("\0") if item]
            origins = [value for key, _, value in remotes if key == "remote.origin.url"]
            github = _github(origins[0]) if len(origins) == 1 else None
            if remotes and not github:
                findings.append(_finding(root, path, "ORIGIN_AMBIGUOUS",
                                         "Cannot identify one GitHub origin.",
                                         "Check the origin URL before adding this checkout."))
                return
            yield common, path, github
            return
    except TimeoutError:
        raise  # A slow Git says nothing about this checkout.
    except OSError:
        if directory == root:
            raise
        findings.append(_finding(root, path, "UNREADABLE", "Cannot read directory.",
                                 "Check access and run discovery again."))
        return
    except ValueError:
        findings.append(_finding(root, path, "WORKTREE_INVALID", "Cannot verify the Git worktree root.",
                                 "Check the .git marker and worktree configuration."))
        return
    for entry in entries:
        if entry.name in SKIP or entry.is_symlink():
            continue
        if entry.is_dir():
            yield from _walk(root, entry, findings, checkouts)


def discover(master):
    """Return grouped children, all checkout paths to protect, and findings."""
    root = Path(master).resolve(strict=True)
    marker = root / ".git"
    if marker.is_symlink():
        raise ValueError("Use a worktree without a linked .git marker.")
    master_common = _worktree(root) if marker.exists() else None
    findings, checkouts = [], []
    groups = defaultdict(list)
    for common, path, github in _walk(root, root, findings, checkouts):
        if common != master_common:
            groups[common].append((path, github))

    children = []
    origins = defaultdict(list)
    for common, members in groups.items():
        # Prefer the main worktree even if a linked checkout sorts first.
        path, github = next((m for m in members if root / m[0] / ".git" == common), members[0])
        children.append(dict(path=path, github=github, worktrees=[p for p, _ in members if p != path]))
        if github:
            origins[github.casefold()].append(path)
    for paths in origins.values():
        if len(paths) > 1:
            for path in paths:
                findings.append(_finding(root, path, "DUPLICATE_REMOTE",
                                         "Separate clones share this origin.",
                                         "Choose one checkout for this product."))
    return dict(children=sorted(children, key=lambda child: child["path"]), findings=_ordered(findings),
                checkouts=checkouts)


def _day(text):
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        try:
            return date.fromisoformat(text).isoformat()
        except ValueError:
            pass
    return ""


def _value(text):
    text = " ".join(text.split())
    if not text or text.startswith("<") or text.lower().rstrip(".") in ("unknown", "not recorded"):
        return UNKNOWN
    return text


def _empty(state="missing", names=()):
    return dict(state=state, records=list(names), day=UNKNOWN, shipped=UNKNOWN,
                next="`horsemen migrate`" if state == "legacy" else UNKNOWN,
                blocked=UNKNOWN, proof=UNKNOWN)


def handoff(root):
    """Read current working records, never Git activity, for a product or workspace view."""
    root = Path(root)
    paths = [path for name in (*V3, "USAGE.md", "DECISIONS.md")
             if not (root / (path := place(root, name))).is_symlink() and (root / path).is_file()]
    names = {base(path) for path in paths}
    if LEGACY <= names and not set(V3) <= names:
        return _empty("legacy", paths)
    text = (root / place(root, "PROGRESS.md")).read_text(encoding="utf-8") if "PROGRESS.md" in names else ""
    sections = {title: "\n".join(body)
                for _, title, body in records_v3.sections(records_v3.visible(text).splitlines())}
    day = max(filter(None, map(_day, sections)), default="")
    fields = {}
    if day:
        parts = re.split(r"(?im)^(?:[-*] )?\*\*(Shipped|For people|Next|Blocked|Proof):\*\*",
                         sections[day])
        # A value ends at the next heading or label, such as `### Open work` or `**Details:**`.
        fields = {key.lower(): _value(re.split(r"(?m)^(?:#{1,6}[ \t]|\*\*[^:*\n]+:\*\*)", value)[0])
                  for key, value in zip(parts[1::2], parts[2::2])}
    if set(V3) <= names and len(fields) == 5:
        state = "v3"
    elif LEGACY <= names:
        return _empty("legacy", paths)
    else:
        state = "incomplete" if names else "missing"
    return dict(state=state, records=paths, day=day or UNKNOWN,
                **{key: fields.get(key, UNKNOWN) for key in ("shipped", "next", "blocked", "proof")})


def _safe(root, path):
    if not _relative(path):
        raise ValueError("Use a relative POSIX path inside the workspace.")
    for part in path.split("/"):
        root = root / part
        if root.is_symlink():
            raise ValueError("Remove the symlink or choose a real directory.")
    return root


def _read(root, path, *, errors="strict"):
    target = _safe(root, path)
    if target.exists() and not target.is_file():
        raise ValueError("Use a regular file.")
    try:
        return target.read_bytes().decode("utf-8", errors)
    except FileNotFoundError:
        return None


def _write(root, path, text):
    target = _safe(root, path)
    target.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(text.encode("utf-8", "surrogateescape" if path == ".gitignore" else "strict"))
            stream.close()
            if target.exists():
                temp.chmod(target.stat().st_mode & 0o777)
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)


def _json(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def _agents(text):
    if START not in text and END not in text:
        return text + ("\n\n" if text else "") + GUIDANCE + "\n"
    if text.count(START) != 1 or text.count(END) != 1 or text.index(START) > text.index(END):
        raise ValueError("Unpaired or duplicate Horsemen markers.")
    return text[:text.index(START)] + GUIDANCE + text[text.index(END) + len(END):]


def _child_ignores(text, paths):
    rules = ["/" + re.sub(r"([*?\[])", r"\\\1", path) + "/" for path in paths]
    block = "\n".join(["# horsemen:children:start", *rules, "# horsemen:children:end"])
    markers = list(re.finditer(r"(?m)^# horsemen:children:(start|end)(?=\r?$)", text))
    if not markers:
        return text + ("\n" if text and not text.endswith("\n") else "") + block + "\n"
    if [m[1] for m in markers] != ["start", "end"]:
        raise ValueError("Unpaired or duplicate child markers.")
    return text[:markers[0].start()] + block + text[markers[1].end():]


def _protect_children(root, paths, mode, writes, findings):
    if mode != "check":
        try:
            text = _read(root, ".gitignore", errors="surrogateescape") or ""
            updated = _child_ignores(text, paths)
            if updated != text:
                writes[".gitignore"] = updated
        except (OSError, ValueError):
            findings.append(_finding(root, ".gitignore", "GITIGNORE_INVALID", "Cannot update child rules.",
                                     "Use a regular file and one horsemen:children:start/end pair."))
        return
    if not paths:
        return
    # Ask Git about the actual rules, including negations and deeper .gitignore files.
    output = _git(root, "check-ignore", "--no-index", "-z", "--stdin", ok=(0, 1),
                  stdin="".join(f"./{path}\0" for path in paths))
    ignored = {p.removeprefix("./") for p in output.split("\0")}
    tracked = _git(root, "ls-files", "-z").split("\0")
    for path in paths:
        if any(p == path or p.startswith(path + "/") for p in tracked):
            target = shlex.quote(":(literal)" + path)
            findings.append(_finding(root, path, "CHILD_TRACKED", "The master tracks this checkout.",
                                     f"Review staged changes. Run git rm -r --cached -- {target} in the master."))
        if path not in ignored:
            findings.append(_finding(root, path, "CHILD_NOT_IGNORED", "The master does not ignore this checkout.",
                                     "Run horsemen in the master and remove any conflicting .gitignore rule."))


def _shared(root, mode, writes, findings, vision):
    for record in SHARED:
        name = place(root, record)
        try:
            if _read(root, name) is None:
                if mode == "init":
                    text = (records_v3.TEMPLATES / record).read_text(encoding="utf-8")
                    if record == "VISION.md" and vision:
                        text = re.sub(r"(?m)^We <state the promise .*$", lambda _: vision, text)
                    writes[name] = text
                elif mode == "check":
                    findings.append(_finding(root, name, "SHARED_MISSING", "Missing workspace record.",
                                             "Run horsemen and complete the shared template."))
        except (OSError, ValueError):
            findings.append(_finding(root, name, "SHARED_INVALID", "Cannot read workspace record.",
                                     "Use a regular UTF-8 file in the master folder."))
    if (root / ".git").exists():
        # The folder holds shared documents to commit and local files to rebuild. Ignore only the latter.
        if mode != "check" and _read(root, f"{FOLDER}/.gitignore") is None:
            writes[f"{FOLDER}/.gitignore"] = LOCAL
        if _git(root, "check-ignore", "--no-index", "--", place(root, "VISION.md"), ok=(0, 1)):
            findings.append(_finding(root, FOLDER, "RECORDS_IGNORED", "Git ignores the workspace documents.",
                                     "Remove the rule for .horsemen/ from .gitignore."))
    agents = root / "AGENTS.md"
    if agents.is_symlink():
        try:
            linked = agents.read_text(encoding="utf-8")
        except (OSError, ValueError):
            linked = ""
        if GUIDANCE not in linked.replace("\r\n", "\n"):
            findings.append(_finding(root, "AGENTS.md", "AGENTS_LINKED", "Linked instructions are owner-managed.",
                                     f"Paste this block into {agents.readlink()}:\n{GUIDANCE}", "warning"))
        return
    try:
        text = _read(root, "AGENTS.md") or ""
        updated = _agents(text)
    except (OSError, ValueError):
        findings.append(_finding(root, "AGENTS.md", "AGENTS_INVALID", "Cannot safely manage instructions.",
                                 "Check file access and the horsemen:start and horsemen:end pair."))
        return
    if text != updated:
        if mode == "check":
            findings.append(_finding(root, "AGENTS.md", "AGENTS_STALE", "Missing or old agent instructions.",
                                     "Run horsemen to update the managed block."))
        else:
            writes["AGENTS.md"] = updated


def _matches(pattern, text):
    return isinstance(text, str) and bool(re.fullmatch(pattern, text))


def _identity(data):
    return (isinstance(data, dict) and _matches(SLUG, data.get("id"))
            and _matches(r"[^\x00-\x1f\ud800-\udfff]+", data.get("name")) and data["name"].strip())


def _validate_index(root, index):
    if not (_identity(index) and index.get("version") == 3 and _matches(OWNER, index.get("owner"))
            and isinstance(index.get("children"), list) and isinstance(index.get("timezone"), str)):
        raise ValueError("Check workspace identity, version, timezone and children.")
    ZoneInfo(index["timezone"])
    for child in index["children"]:
        if not (isinstance(child, dict) and _matches(SLUG, child.get("id")) and "github" in child
                and (child["github"] is None or _matches(GITHUB, child["github"]))):
            raise ValueError("Check child IDs and GitHub owner/repo names.")
        _safe(root, child.get("path"))
    for key in ("path", "id", "github"):
        values = [c[key].casefold() for c in index["children"] if c[key]]
        if len(set(values)) != len(values):
            raise ValueError(f"Reconcile duplicate {key} entries.")
    external = index.get("external", [])
    if not (isinstance(external, list) and all(isinstance(path, str) for path in external)):
        raise ValueError("List external checkouts as relative paths.")
    for path in external:
        _safe(root, path)
    indexed = {c["path"].casefold() for c in index["children"]}
    if len({p.casefold() for p in external}) != len(external) or indexed & {p.casefold() for p in external}:
        raise ValueError("Keep each external checkout once and out of the children.")


def _color(workspace_id, slug, used):
    key = f"{workspace_id}:{slug}"
    attempt = 0
    while True:
        value = key if not attempt else f"{key}:{attempt}"
        color = "#" + hashlib.sha256(value.encode()).hexdigest()[:6]
        if color not in used:
            return color
        attempt += 1


def read_product(child_path):
    """Read membership, returning None if missing. Raise ValueError for unsafe or invalid data."""
    root = Path(child_path)
    if root.is_symlink():
        raise ValueError("Use a real checkout directory.")
    raw = _read(root, PRODUCT)
    if raw is None:
        return None
    data = json.loads(raw)
    if not (_identity(data) and data.get("version") == 3 and _matches(COLOR, data.get("color"))
            and _identity(data.get("workspace")) and _matches(OWNER, data["workspace"].get("owner"))):
        raise ValueError("Invalid product membership.")
    return data


def _members(root, index, scan, refresh, writes, add):
    """Retain every old entry; project only verified checkouts. Reserve saved colors first."""
    findings = scan["findings"]
    workspace = {key: index[key] for key in ("id", "name", "owner")}
    old = {c["path"]: c for c in index["children"]}
    paths = {c["path"] for c in scan["children"]}
    if add and add["path"] not in paths:
        raise ValueError("Choose a discovered child worktree root.")
    if add and add["path"].casefold() in {path.casefold() for path in index.get("external", [])}:
        raise ValueError(f'{add["path"]} is listed as external in {INDEX}. Remove it from that list first.')
    if add and add["path"] not in old:
        # Only an explicit add can follow a declared product ID to a new path.
        target = add["path"]
        try:
            product = read_product(_safe(root, target))
        except (OSError, ValueError):
            product = None  # Report invalid membership in the normal scan below.
        if product:
            for entry in index["children"]:
                if entry["id"] == product["id"] and entry["path"] not in paths:
                    del old[entry["path"]]
                    entry["path"] = target
                    old[target] = entry
                    break
    counts = Counter(path.casefold() for path in paths | old.keys())
    duplicates = {f["path"] for f in findings if f["code"] == "DUPLICATE_REMOTE"}
    candidates = {}
    colors = defaultdict(list)
    ids = defaultdict(set)
    origins = {}
    for path, entry in old.items():
        ids[entry["id"]].add(path)
        if entry["github"]:
            origins[entry["github"].casefold()] = path
        if path not in paths:
            findings.append(_finding(root, path, "CHECKOUT_MISSING", "Cannot verify indexed checkout.",
                                     "Restore this checkout or reconcile its path with horsemen add."))

    external = {path.casefold() for path in index.get("external", [])}
    for child in scan["children"]:
        path, github = child["path"], child["github"]
        if path.casefold() in external:
            continue  # The owner keeps this checkout here on purpose, outside the workspace.
        origin = (github or "").casefold()
        previous = old.get(path)
        selected = add and path == add["path"]
        if counts[path.casefold()] > 1:
            findings.append(_finding(root, path, "PATH_CONFLICT", "Paths differ only by case.",
                                     "Choose unique checkout paths."))
            continue
        if github and origin.split("/")[0] != index["owner"].casefold() and not (previous or selected):
            findings.append(_finding(root, path, "OWNER_MISMATCH", "Origin belongs to a different owner.",
                                     f"Run horsemen add {shlex.quote(path)} to include it, or list it in external."))
            continue
        if previous and not selected and (previous["github"] or "").casefold() != origin:
            findings.append(_finding(root, path, "ORIGIN_CHANGED", "Origin differs from the index.",
                                     "Verify the checkout, then reconcile it with horsemen add."))
            continue
        if path in duplicates and not (previous or selected):
            continue
        if origin in origins and origins[origin] != path:
            findings.append(_finding(root, path, "PATH_CHANGED", "Origin is indexed at a different path.",
                                     "Reconcile the checkout path with horsemen add."))
            continue
        if not previous and not refresh and not add:
            findings.append(_finding(root, path, "UNINDEXED", "Checkout is absent from the index.",
                                     "Run horsemen in the workspace to review and add it."))
        try:
            product = read_product(_safe(root, path))
        except (OSError, ValueError):
            findings.append(_finding(root, f"{path}/{PRODUCT}", "PRODUCT_INVALID",
                                     "Cannot read valid v3 membership.",
                                     "Check the regular JSON file, slug, name, workspace and color."))
            continue
        if product and product["workspace"] != workspace:
            findings.append(_finding(root, f"{path}/{PRODUCT}", "WORKSPACE_MISMATCH",
                                     "Membership names another workspace.",
                                     "Check the workspace ID, name and owner in both files."))
            continue
        if product:
            slug = product["id"]
        elif selected:
            slug = (previous or {}).get("id") or add["id"]
        elif add and not previous:
            continue
        elif previous or not refresh:
            findings.append(_finding(root, f"{path}/{PRODUCT}", "PRODUCT_MISSING", "No membership file.",
                                     "Restore the membership or explicitly add this checkout."))
            continue
        else:
            slug = None
        if not slug:
            slug = re.sub("[^a-z0-9]+", "-", Path(path).name.lower()).strip("-")
        if (not slug or (previous and previous["id"] != slug)
                or (selected and add["id"] and add["id"] != slug)):
            findings.append(_finding(root, path, "ID_CONFLICT", "Cannot verify permanent product ID.",
                                     "Check the product ID or add with an explicit slug."))
            continue
        ids[slug].add(path)
        color = add["color"] if selected and add["color"] else (product or {}).get("color")
        if color:
            colors[color.lower()].append(path)
        if previous or refresh or selected:
            candidates[path] = (slug, github, product, color)

    products = {}
    used = set(colors)
    for path, (slug, github, product, color) in candidates.items():
        if len(ids[slug]) > 1:
            findings.append(_finding(root, path, "ID_CONFLICT", f"Duplicate product ID: {slug}.",
                                     "Select a unique product slug."))
            continue
        if color and len(colors[color.lower()]) > 1:
            findings.append(_finding(root, path, "COLOR_CONFLICT", "Duplicate saved product color.",
                                     "Choose a unique #rrggbb replacement."))
            continue
        if not product:
            color = color or _color(index["id"], slug, used)
            used.add(color.lower())
            product = dict(version=3, id=slug, name=slug.replace("-", " ").title(),
                           workspace=workspace, color=color)
            writes[f"{path}/{PRODUCT}"] = _json(product)
        elif product["color"] != color:
            product = dict(product, color=color)
            writes[f"{path}/{PRODUCT}"] = _json(product)
        products[path] = product
        if path not in old:
            index["children"].append(dict(id=slug, path=path, github=github))
        elif add and path == add["path"]:
            old[path]["github"] = github
    return products


def _cell(text, home):
    def rebase(match):
        label, url = match.groups()
        if url.startswith(("https://", "http://")):
            return match[0]
        if url.startswith("#"):
            url = "PROGRESS.md" + url
        path, mark, rest = url.partition("#")
        if ":" in path.split("/")[0] or path.startswith("/") or "\\" in path:
            return label
        # A link may leave the documents folder, never the child.
        inside = posixpath.normpath(posixpath.join(home, path))
        if not inside.startswith("/".join(home.split("/")[:-1]) + "/"):
            return label
        return f"[{label}]({inside}{mark}{rest})"

    return LINK.sub(rebase, text).replace("|", r"\|").replace("<", "&lt;")


def _render(root, index, products, findings):
    rows = []
    totals = Counter()
    for entry in index["children"]:
        path = entry["path"]
        product = products.get(path)
        home = "../" + quote(path) + "/"
        info = None
        if product:
            try:
                info = handoff(root / path)
            except (OSError, ValueError):
                findings.append(_finding(root, path, "RECORD_UNREADABLE", "Cannot read handoff.",
                                         "Check access and UTF-8 encoding."))
        if not info:
            info = _empty()
        if product:
            name = product["name"].replace("[", r"\[").replace("]", r"\]")
            label = f"[{name}]({home}) `{product['color']}`"
        else:
            label = entry["id"] + " (unavailable)"
        links = " · ".join(f"[{base(name)[:-3]}]({home}{name})" for name in info["records"])
        blocked = info["blocked"].casefold().rstrip(".") not in ("none", "unknown")
        totals["blocked"] += blocked
        totals[info["state"]] += 1
        day = info["day"]
        rank = -int(day.replace("-", "")) if day != UNKNOWN else 0
        values = [info[key] for key in ("state", "day", "shipped", "next", "blocked", "proof")]
        cells = [label.replace("|", r"\|"), *(_cell(value, home + place(root / path, "PROGRESS.md").rpartition("/")[0]) for value in values), links or UNKNOWN]
        rows.append((not blocked, rank, entry["id"], "| " + " | ".join(cells) + " |"))
    summary = " · ".join(f"{key}: {totals[key]}" for key in ("v3", "legacy", "incomplete", "missing", "blocked"))
    lines = [f"# {index['name']}", "", summary, "",
             "| Product | State | Day | Shipped | Next | Blocked | Proof | Records |",
             "| --- | --- | --- | --- | --- | --- | --- | --- |"]
    return "\n".join(lines + [row[-1] for row in sorted(rows)]) + "\n"


def _project_links(root, index, products, findings):
    """One tree of every document: `.horsemen/projects/<id>` points at each child's own folder."""
    wanted = {f"{PROJECTS}/{c['id']}": "../../" + c["path"] + "/" + FOLDER for c in index["children"] if c["path"] in products}
    folder = root / PROJECTS
    if folder.is_symlink():
        findings.append(_finding(root, PROJECTS, "PROJECT_LINK", "The projects folder is a link.", "Delete the link and run horsemen."))
        return {}
    changes = {}
    for entry in sorted(folder.iterdir()) if folder.is_dir() else ():
        path = f"{PROJECTS}/{entry.name}"
        if not entry.is_symlink():
            findings.append(_finding(root, path, "PROJECT_LINK", "Expected a link to a project's documents.",
                                     "Move this file out of .horsemen/projects."))
            wanted.pop(path, None)
        elif path not in wanted:
            changes[path] = None
        elif os.readlink(entry) == wanted[path]:
            del wanted[path]
    return {**changes, **wanted}


def _link(root, path, target):
    entry = root / path
    if target is None:
        entry.unlink(missing_ok=True)
        return
    entry.parent.mkdir(exist_ok=True)
    # Create beside, then rename: a reader or a second run never sees a missing link.
    temp = entry.with_name(f".{entry.name}.{os.getpid()}.{threading.get_ident()}")
    temp.symlink_to(target)
    temp.replace(entry)


def _run(master, mode, dry_run, id=None, name=None, owner=None, timezone=None, add=None, vision=None):
    root = Path(master).resolve(strict=True)
    versioned = (root / ".git").exists()
    if not root.is_dir() or (not versioned and all((root / e).exists() for e in GIT_INTERNALS)):
        raise ValueError("Choose a master folder, not a bare repository.")
    if not (root / INDEX).exists() and (root / PRODUCT).exists():
        raise ValueError("Choose a master folder, not a workspace member.")
    try:
        raw = _read(root, INDEX)
        if raw is None and mode != "init":
            raise ValueError("Missing workspace index.")
        index = json.loads(raw) if raw is not None else dict(
            version=3, id=id, name=name, owner=owner, timezone=timezone or "Asia/Ho_Chi_Minh", children=[])
        _validate_index(root, index)
        if any(value is not None and value != index[key]
               for key, value in dict(id=id, name=name, owner=owner, timezone=timezone).items()):
            raise ValueError("Workspace identity does not match.")
    except (OSError, ValueError, ZoneInfoNotFoundError):
        if mode == "init" and not (root / INDEX).exists() and not all((id, name, owner)):
            raise ValueError("Supply a workspace ID, name and GitHub owner on the first run.") from None
        issue = _finding(root, INDEX, "INDEX_INVALID", "Cannot verify the workspace index.",
                         "Check the identity, timezone, unique IDs, relative paths and origins.")
        return dict(index=None, url=None, rollup=None, findings=[issue], changes=[])

    scan = discover(root)
    findings = scan["findings"]
    writes = {}
    url = f"https://horsemen.forsvn.com/{index['owner']}/~{index['id']}"
    if versioned:
        # A broken or missing child .git marker must not expose its files to git add.
        present = {c["path"] for c in index["children"] if (root / c["path"]).is_dir()}
        _protect_children(root, sorted(present.union(scan["checkouts"])), mode, writes, findings)
    _shared(root, mode, writes, findings, vision)
    products = _members(root, index, scan, mode == "init", writes, add)
    if add and add["path"] not in products:
        return dict(index=json.loads(raw), url=url, rollup=None, findings=_ordered(findings), changes=[])
    if mode in ("init", "add") and (raw is None or index != json.loads(raw)):
        index["children"].sort(key=lambda child: child["path"])
        writes[INDEX] = _json(index)
    markdown = _render(root, index, products, findings)
    try:
        previous = _read(root, ROLLUP)
    except (OSError, ValueError):
        findings.append(_finding(root, ROLLUP, "ROLLUP_INVALID", "Cannot read the local roll-up.",
                                 "Use a regular UTF-8 file in the workspace."))
    else:
        if previous != markdown:
            if mode == "check":
                findings.append(_finding(root, ROLLUP, "ROLLUP_MISSING" if previous is None else "ROLLUP_STALE",
                                         "Roll-up is missing or out of date.", "Run horsemen to regenerate it.",
                                         "warning" if previous is None else "error"))
            else:
                writes[ROLLUP] = markdown
    links = {} if mode == "check" else _project_links(root, index, products, findings)
    if not dry_run:
        for path, text in writes.items():
            _write(root, path, text)
        for path, target in links.items():
            _link(root, path, target)
    return dict(index=index, url=url, rollup=markdown, findings=_ordered(findings), changes=[*writes, *links],
                verified=list(products))


def init_workspace(master, id=None, name=None, owner=None, dry_run=False, timezone=None, vision=None):
    """Adopt unambiguous children and refresh local files. Supply identity on the first run."""
    return _run(master, "init", dry_run, id, name, owner, timezone, vision=vision)


def add_product(master, path, id=None, color=None, dry_run=False):
    """Add or reconcile one relative checkout. Existing product IDs are permanent."""
    path = os.fspath(path)
    if not _relative(path) or (id is not None and not _matches(SLUG, id)):
        raise ValueError("Use a relative checkout path and a lowercase ASCII slug.")
    if color is not None and not _matches(COLOR, color):
        raise ValueError("Use a #rrggbb color.")
    return _run(master, "add", dry_run, add=dict(path=path, id=id, color=color))


def rollup(master, dry_run=False):
    """Refresh the indexed handoffs and managed master instructions."""
    return _run(master, "rollup", dry_run)


def check_workspace(master):
    """Report invalid membership, coverage gaps and stale handoffs without writes."""
    return _run(master, "check", True)["findings"]


def inspect_workspace(master):
    """Return the check and its verified paths from one discovery pass."""
    return _run(master, "check", True)
