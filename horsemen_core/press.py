"""The Press: read a master workspace as a newspaper, manifesto, diary, blueprint and magazine.

`build` reads the indexed children into one data object. `make_server` serves the Press
pages, that data and allowlisted images on loopback only.
"""
import hashlib
from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import re
import subprocess
import threading
from urllib.parse import urlsplit

from . import workspace
from .gui import ASSET_NAME, ASSET_TYPES, IMAGE_TYPES, WorkspaceServer, _image_matches

RECORDS = ("VISION", "PROGRESS", "CHANGELOG", "ANATOMY", "BINARY", "FEATURES", "DESIGN", "DECISIONS", "README")
IMAGE_DIRS = ("assets", "docs/screenshots", "public", "app/public", "web/assets")
MAX_RECORD = 512 * 1024
MAX_IMAGE = 8 * 1024 * 1024
IMAGES_PER_PRODUCT = 12
SHOTS = ".horsemen/shots"
WALL = re.compile(r"sign in|log in|login|access denied|cloudflare access|just a moment|403|404|not found", re.I)
PAGE_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
              ".js": "text/javascript; charset=utf-8", ".webp": "image/webp"}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")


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


def _image(root, relative):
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
    return path.read_text(errors="replace")


def _images(root, child):
    found = []
    for folder in IMAGE_DIRS:
        base = child / folder
        if base.is_symlink() or not base.is_dir():
            continue
        for path in sorted(base.rglob("*")):
            relative = path.relative_to(root).as_posix()
            if "node_modules" not in path.parts and _image(root, relative):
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
            image = _image(root, shot["file"])
            digest = image and hashlib.sha1(image[0]).hexdigest()
            if digest and digest not in seen and _relevant(shot, product, ids, workspace_id):
                seen.add(digest)
                kept.append({k: str(shot.get(k, "")) for k in ("url", "kind", "title", "file")})
        product["shots"] = kept


def _remote(child):
    url = _git(child, "remote", "get-url", "origin")
    return re.sub(r"^(https?://)[^/@]*@", r"\1", url)


def build(root):
    """Return the Press data for a master folder and the set of image paths it may serve."""
    root = Path(root).resolve()
    try:
        index = json.loads((root / workspace.INDEX).read_text())
    except (OSError, ValueError):
        raise ValueError("Run horsemen press in the master folder, or add --demo.") from None
    products = []
    for entry in index.get("children", []):
        path = str(entry.get("path", "")) if isinstance(entry, dict) else ""
        child = root / path
        if (not all(ASSET_NAME.fullmatch(part) for part in path.split("/")) or child.is_symlink()
                or not child.is_dir() or not child.resolve().is_relative_to(root)):
            continue
        try:
            meta = json.loads((child / workspace.PRODUCT).read_text())
        except (OSError, ValueError):
            continue
        records = {name: text for name in RECORDS if (text := _read(child / f"{name}.md")) is not None}
        products.append({
            "id": str(meta.get("id") or path), "name": str(meta.get("name") or path),
            "color": str(meta.get("color") or "#888888"), "path": path, "records": records,
            "images": _images(root, child), "lastCommit": _git(child, "log", "-1", "--format=%cI|%s"),
            "remote": _remote(child),
        })
    _shots(root, products, str(index.get("id", "")).lower())
    files = {f for p in products for f in p["images"]} | {s["file"] for p in products for s in p["shots"]}
    data = {
        "workspace": {"id": index.get("id", ""), "name": index.get("name", root.name), "owner": index.get("owner", ""),
                      "vision": _read(root / "VISION.md") or ""},
        "products": products,
        "imageRoot": "/press/files/",
    }
    return data, files


def script(data):
    """The data as a classic script. `<` is escaped so record text cannot end the script element."""
    text = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    return f"window.HORSEMEN_DATA = {text};\n".encode()


class Handler(BaseHTTPRequestHandler):
    server_version = "Horsemen"
    sys_version = ""

    def log_message(self, *args):
        pass

    def send(self, status, body=b"", kind="text/plain; charset=utf-8", extra=()):
        self.send_response(status)
        headers = {"Content-Type": kind, "Content-Length": str(len(body)), "Cache-Control": "no-store",
                   "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                   "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": CSP, **dict(extra)}
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def allowed(self, private):
        expected = f"127.0.0.1:{self.server.server_port}"
        origin = self.headers.get("Origin")
        if self.headers.get("Host") != expected or (origin and origin != "http://" + expected):
            return False
        # Private responses go only to this origin's own pages, never to a script or image tag on another site.
        return not private or self.headers.get("Sec-Fetch-Site") in ("same-origin", "none")

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlsplit(self.path).path
        private = path == "/press/data/workspace.js" or path.startswith("/press/files/")
        if not self.allowed(private):
            return self.send(403, b"This page is for the local Press only.")
        try:
            if path == "/":
                return self.send(302, extra={"Location": "/press/home/" + ("?demo" if self.server.root is None else "")})
            if path == "/press/data/workspace.js":
                return self.data()
            if path.startswith("/press/files/"):
                image = self.server.files_image(path[len("/press/files/"):])
                return self.send(200, *image) if image else self.send(404, b"Not found.")
            return self.static(path)
        except (BrokenPipeError, ConnectionResetError):
            return None
        except (OSError, ValueError):
            return self.send(500, b"The Press could not read the workspace. Retry.")

    def data(self):
        if self.server.root is None:
            return self.send(200, b"/* Demo: the sample loads. */\n", PAGE_TYPES[".js"])
        data, files = build(self.server.root)
        with self.server.lock:
            self.server.files = files
        return self.send(200, script(data), PAGE_TYPES[".js"])

    def static(self, path):
        if path == "/markdown.js":
            base, parts, types = self.server.assets, ["markdown.js"], PAGE_TYPES
        elif path.startswith("/assets/"):
            base, parts, types = self.server.assets / "assets", path[len("/assets/"):].split("/"), ASSET_TYPES
        elif path.startswith("/press/"):
            parts = path[len("/press/"):].split("/")
            if parts[-1] == "":
                parts[-1] = "index.html"
            base, types = self.server.assets / "press", PAGE_TYPES
        else:
            return self.send(404, b"Not found.")
        target = base.joinpath(*parts) if all(ASSET_NAME.fullmatch(p) for p in parts) else None
        kind = types.get(target.suffix) if target else None
        if not kind or target.is_symlink() or not target.is_file():
            return self.send(404, b"Not found.")
        return self.send(200, target.read_bytes(), kind)

    def do_POST(self):
        self.send(405, b"The Press is read-only.")


class PressServer(WorkspaceServer):
    def files_image(self, relative):
        with self.lock:
            allowed = relative in self.files
        return _image(self.root, relative) if allowed else None


def make_server(port, root, assets):
    """A loopback Press server. `root` None serves the fictional sample only."""
    server = PressServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    server.root = Path(root).resolve() if root is not None else None
    server.assets = Path(assets)
    server.lock = threading.Lock()
    server.files = build(server.root)[1] if server.root is not None else set()
    return server
