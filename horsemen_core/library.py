"""Every document of a workspace in one tree, for people, agents and the local website. Reads only."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

from . import binary, records_v3, workspace
from .gui import ASSET_NAME, IMAGE_TYPES, _image_matches
from .layout import DOCUMENTS, FOLDER, PUBLIC, base, place

RECORDS = tuple(name[:-3] for name in (*DOCUMENTS, *PUBLIC))
SHARED = ("VISION", "ANATOMY", "BINARY")
IMAGE_DIRS = ("assets", "docs/screenshots", "public", "app/public", "web/assets")
MAX_RECORD = 512 * 1024
MAX_IMAGE = 8 * 1024 * 1024
IMAGES_PER_PRODUCT = 12
SHOTS = ".horsemen/shots"
WALL = re.compile(r"sign in|log in|login|access denied|cloudflare access|just a moment|403|404|not found", re.I)


def find_root(start):
    """The nearest workspace above a path, else its Git checkout, else the path itself."""
    start = Path(start).resolve()
    for folder in (start, *start.parents):
        if (folder / workspace.INDEX).is_file():
            return folder
    for folder in (start, *start.parents):
        if (folder / ".git").exists() or (folder / workspace.PRODUCT).is_file():
            return folder
    return start


def _git(path, *args):
    try:
        return subprocess.run(["git", "-C", str(path), *args], check=False, capture_output=True, text=True,
                              timeout=10).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def _inside(root, relative):
    """The resolved file for a master-relative path, or None if it leaves the master or is a link."""
    if not relative or relative.startswith("/") or "\\" in relative:
        return None
    path = root / relative
    try:
        if any(part in ("", ".", "..") for part in relative.split("/")) or path.is_symlink():
            return None
        resolved = path.resolve(strict=True)
    except OSError:
        return None
    return resolved if resolved.is_file() and resolved.is_relative_to(root) else None


def image(root, relative):
    """Bytes and type of an allowed image, or None."""
    path = _inside(root, relative)
    kind = IMAGE_TYPES.get(path.suffix.lower()) if path else None
    if not kind or path.stat().st_size > MAX_IMAGE:
        return None
    data = path.read_bytes()
    return (data, kind) if _image_matches(kind, data) else None


def _read(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_RECORD:
        return None
    return path.read_text(encoding="utf-8", errors="replace")


def _images(root, child):
    found = []
    for folder in IMAGE_DIRS:
        base_ = child / folder
        if base_.is_symlink() or not base_.is_dir():
            continue
        for path in sorted(base_.rglob("*")):
            relative = path.relative_to(root).as_posix()
            if "node_modules" not in path.parts and image(root, relative):
                found.append(relative)
                if len(found) == IMAGES_PER_PRODUCT:
                    return found
    return found


def _relevant(shot, product, ids, workspace_id):
    """Keep a screenshot only if it shows this product's own site and is not a sign-in wall."""
    if WALL.search(str(shot.get("title", ""))):
        return False
    host = urlsplit(str(shot.get("url", ""))).hostname or ""
    first = host.split(".")[0]
    tokens = {t for t in re.split(r"[^a-z0-9]+", f"{product['id']} {product['name']}".lower()) if len(t) >= 3}
    if first in ids and first != product["id"] and first not in tokens:
        return False
    if any(t in host for t in tokens):
        return True
    return bool(workspace_id) and workspace_id in host and first in (workspace_id, "www")


def _shots(root, products, workspace_id):
    try:
        manifest = json.loads((root / SHOTS / "manifest.json").read_text())
    except (OSError, ValueError):
        manifest = {}
    ids = {p["id"] for p in products}
    for product in products:
        seen, kept = set(), []
        entries = manifest.get(product["id"]) if isinstance(manifest, dict) else None
        for shot in entries if isinstance(entries, list) else []:
            if not isinstance(shot, dict) or not str(shot.get("file", "")).startswith(SHOTS + "/"):
                continue
            found = image(root, shot["file"])
            digest = found and hashlib.sha1(found[0]).hexdigest()
            if digest and digest not in seen and _relevant(shot, product, ids, workspace_id):
                seen.add(digest)
                kept.append({k: str(shot.get(k, "")) for k in ("url", "kind", "title", "file")})
        product["shots"] = kept


def _remote(child):
    url = _git(child, "remote", "get-url", "origin")
    return re.sub(r"^(https?://)[^/@]*@", r"\1", url)


def _entries(root):
    """The index and its children. Without an index: this one project, or the checkouts in this folder."""
    try:
        index = json.loads((root / workspace.INDEX).read_text(encoding="utf-8"))
        return index, [str(c.get("path", "")) for c in index.get("children", []) if isinstance(c, dict)]
    except FileNotFoundError:
        pass
    except (AttributeError, ValueError):
        raise ValueError("Cannot read .horsemen/workspace.json. Run horsemen check.") from None
    alone = (root / ".git").exists() or (root / workspace.PRODUCT).is_file()
    paths = [] if alone else [c["path"] for c in workspace.discover(root)["children"]]
    return dict(id=_slug(root.name), name=root.name), paths or ["."]


def _slug(name):
    return re.sub("[^a-z0-9]+", "-", name.lower()).strip("-") or "project"


def _records(folder, names=RECORDS):
    """Text and folder-relative path of each document that exists."""
    paths = {name: place(folder, name + ".md") for name in names}
    if (folder / FOLDER).is_symlink():  # It can lead out of the project.
        paths = {name: path for name, path in paths.items() if not path.startswith(FOLDER + "/")}
    texts = {name: text for name, path in paths.items() if (text := _read(folder / path)) is not None}
    return texts, {name: paths[name] for name in texts}


def load(root):
    """Read the documents only. Commands and the MCP server use this."""
    return build(root, media=False)[0]


def build(root, media=True):
    """Return the workspace data and the set of image paths the website may serve."""
    root = Path(root).resolve()
    index, paths = _entries(root)
    products = []
    for path in paths:
        child = root if path == "." else root / path
        if path != "." and (not all(ASSET_NAME.fullmatch(part) for part in path.split("/")) or child.is_symlink()
                            or not child.is_dir() or not child.resolve().is_relative_to(root)):
            continue
        try:
            meta = json.loads((child / workspace.PRODUCT).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            meta = {}
        if not isinstance(meta, dict) or (not meta and (root / workspace.INDEX).is_file()):
            continue
        slug = str(meta.get("id") or _slug(child.name))
        records, places = _records(child)
        product = {
            "id": slug, "name": str(meta.get("name") or child.name),
            "color": str(meta.get("color") or workspace._color(str(index.get("id", "")), slug, set())),
            "path": path, "records": records, "paths": places,
        }
        if media:
            product.update(images=_images(root, child), lastCommit=_git(child, "log", "-1", "--format=%cI|%s"),
                           remote=_remote(child))
        products.append(product)
    shared, places = _records(root, SHARED) if paths != ["."] else ({}, {})
    data = {
        "workspace": {"id": index.get("id", ""), "name": index.get("name", root.name), "owner": index.get("owner", ""),
                      "vision": shared.get("VISION", ""), "records": shared, "paths": places},
        "products": products,
        "imageRoot": "/press/files/",
    }
    if not media:
        return data, set()
    _shots(root, products, str(index.get("id", "")).lower())
    files = {f for p in products for f in p["images"]} | {s["file"] for p in products for s in p["shots"]}
    return data, files


# ---------- one tree ----------

def _shelves(data):
    """The workspace's own documents first, then each project."""
    if data["workspace"]["records"]:
        yield {**data["workspace"], "path": "."}
    yield from data["products"]


def _path(shelf, name):
    return shelf["paths"][name] if shelf["path"] == "." else f"{shelf['path']}/{shelf['paths'][name]}"


def _latest(text):
    """The newest diary day: its date, next step and blocker."""
    days = [(title, body) for _, title, body in records_v3.sections(records_v3.visible(text).splitlines())
            if records_v3.valid_date(title)]
    if not days:
        return {}
    day, body = max(days, key=lambda item: item[0])
    fields = records_v3._fields(body)
    return {"day": day, **{key: " ".join(fields.get(name, "").split())
                           for key, name in (("next", "Next"), ("blocked", "Blocked"))}}


def tree(data):
    """Workspace and projects with their documents and newest handoff."""
    result = []
    for shelf in _shelves(data):
        result.append({"id": shelf["id"], "name": shelf["name"], "path": shelf["path"],
                       **_latest(shelf["records"].get("PROGRESS", "")),
                       "documents": [{"document": n.lower(), "path": _path(shelf, n)} for n in RECORDS if n in shelf["records"]]})
    return result


def _shelf(data, name):
    shelves = list(_shelves(data))
    wanted = str(name).strip().casefold()
    for key in ("path", "id", "name"):  # Two projects never share a path. An ID can repeat the workspace's.
        for shelf in shelves:
            if shelf[key].casefold() == wanted:
                return shelf
    raise LookupError(f"No project named {name!r}. Choose one of: " + ", ".join(s["id"] for s in shelves))


def locate(data, target, here="."):
    """(project, document) for `pear/progress` or any path that `tree` lists. `here` answers for a bare document.

    A match is named by its path, which no other project has."""
    for shelf in _shelves(data):
        for name in shelf["paths"]:
            if _path(shelf, name) == str(target):
                return shelf["path"], name
    parts = [part for part in str(target).split("/") if part and part != ".horsemen"]
    if len(parts) > 1:
        return "/".join(parts[:-1]), parts[-1]
    inside = [s for s in _shelves(data) if s["path"] == "." or f"{here}/".startswith(s["path"] + "/")]
    if not inside:
        raise LookupError("Name a project too, such as " + next(s["id"] for s in _shelves(data)) + "/vision.")
    return max(inside, key=lambda s: 0 if s["path"] == "." else len(s["path"]))["path"], parts[-1] if parts else ""


def _outline(text):
    """[(level, title, first line, end line)] outside code and comments."""
    lines = records_v3.visible(text).splitlines()
    heads = [(len(m[1]), m[2], n) for n, line in enumerate(lines) if (m := records_v3.HEADING.match(line))]
    return [(level, title, start, next((s for lv, _, s in heads[i + 1:] if lv <= level), len(lines)))
            for i, (level, title, start) in enumerate(heads)]


def read(data, project, document, section=None):
    """One document, or one section of it, exactly as written."""
    shelf = _shelf(data, project)
    stem = base(str(document).strip()).removesuffix(".md").upper()
    if stem not in shelf["records"] or str(document).startswith(("..", "/")):
        raise LookupError(f"No document {document!r} in {shelf['id']}. Choose one of: "
                          + ", ".join(n.lower() for n in RECORDS if n in shelf["records"]))
    text = shelf["records"][stem]
    result = {"project": shelf["id"], "document": stem.lower(), "path": _path(shelf, stem)}
    if section:
        wanted = records_v3.anchor(str(section).lstrip("#"))
        parts = _outline(text)
        found = next((p for p in parts if records_v3.anchor(p[1]) == wanted), None)
        if not found:
            raise LookupError(f"No section {section!r} in {result['path']}. Choose one of: "
                              + ", ".join(records_v3.anchor(p[1]) for p in parts))
        _, title, start, end = found
        result.update(section=title, line=start + 1)
        text = "\n".join(text.splitlines()[start:end]).rstrip() + "\n"
    return {**result, "text": text}


def search(data, query, project=None, document=None, limit=20):
    """Sections that hold every word, best first. A word in a heading counts most."""
    words = str(query).casefold().split()
    if not words:
        raise ValueError("Give at least one word to find.")
    shelves = [_shelf(data, project)] if project else list(_shelves(data))
    stem = base(str(document)).removesuffix(".md").upper() if document else None
    hits = []
    for order, shelf in enumerate(shelves):
        for name in RECORDS:
            text = shelf["records"].get(name)
            if text is None or (stem and name != stem):
                continue
            lines, heads = text.splitlines(), _outline(text)
            starts = [(title, start) for _, title, start, _ in heads] or [(name.title(), 0)]
            for i, (title, start) in enumerate(starts):
                end = starts[i + 1][1] if i + 1 < len(starts) else len(lines)
                body = "\n".join(lines[start:end])
                low, head = body.casefold(), title.casefold()
                if not all(word in low for word in words):
                    continue
                at = next((n for n in range(start, end) if any(w in lines[n].casefold() for w in words)
                           and not lines[n].startswith("#")), start)
                score = sum(5 * (w in head) + min(low.count(w), 5) for w in words)
                hits.append((-score, order, RECORDS.index(name), start, {
                    "project": shelf["id"], "document": name.lower(), "section": title,
                    "path": _path(shelf, name), "line": at + 1, "text": " ".join(lines[at].split())[:240]}))
    return [hit[-1] for hit in sorted(hits, key=lambda h: h[:-1])[:max(1, limit)]]


def vault(data, project=None):
    """Originals that live outside Git: where each one is, who holds access and how to fetch it."""
    result = []
    for shelf in [_shelf(data, project)] if project else _shelves(data):
        for entry in binary._inventory(records_v3.visible(shelf["records"].get("BINARY", "")))[0]:
            row = {k: v for k, v in entry.items() if k not in ("line", "lines", "duplicates")}
            try:
                row["fetch"] = binary.fetch_plan(entry)
            except (KeyError, TypeError, ValueError):
                row["fetch"] = None
            row["open"] = binary.open_url(entry.get("open", "")) or ""
            result.append({"project": shelf["id"], "path": _path(shelf, "BINARY"), "line": entry["line"], **row})
    return result
