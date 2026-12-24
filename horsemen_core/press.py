"""The local website: the Library, the Press, their data and allowlisted images, on loopback only."""
from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import threading
from urllib.parse import urlsplit

from .gui import ASSET_NAME, ASSET_TYPES, WorkspaceServer
from .library import build, image

PAGE_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
              ".js": "text/javascript; charset=utf-8", ".webp": "image/webp"}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")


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
            return self.send(403, b"This page is for the local Library only.")
        try:
            if path == "/":
                return self.send(302, extra={"Location": "/library/" + ("?demo" if self.server.root is None else "")})
            if path == "/press/data/workspace.js":
                return self.data()
            if path.startswith("/press/files/"):
                image = self.server.files_image(path[len("/press/files/"):])
                return self.send(200, *image) if image else self.send(404, b"Not found.")
            return self.static(path)
        except (BrokenPipeError, ConnectionResetError):
            return None
        except (OSError, ValueError):
            return self.send(500, b"The Library could not read the workspace. Retry.")

    def data(self):
        if self.server.root is None:
            return self.send(200, b"window.HORSEMEN_DEMO = true; /* The sample loads. */\n", PAGE_TYPES[".js"])
        data, files = build(self.server.root)
        with self.server.lock:
            self.server.files = files
        return self.send(200, script(data), PAGE_TYPES[".js"])

    def static(self, path):
        if path in ("/markdown.js", "/media.js"):
            base, parts, types = self.server.assets, [path[1:]], PAGE_TYPES
        elif path.startswith("/assets/"):
            base, parts, types = self.server.assets / "assets", path[len("/assets/"):].split("/"), ASSET_TYPES
        elif path == "/vendor/mermaid.min.js":
            base, parts, types = self.server.assets / "vendor", ["mermaid.min.js"], PAGE_TYPES
        elif path.startswith(("/press/", "/library/")):
            _, folder, *parts = path.split("/")
            if parts[-1] == "":
                parts[-1] = "index.html"
            base, types = self.server.assets / folder, PAGE_TYPES
        else:
            return self.send(404, b"Not found.")
        target = base.joinpath(*parts) if all(ASSET_NAME.fullmatch(p) for p in parts) else None
        kind = types.get(target.suffix) if target else None
        if not kind or target.is_symlink() or not target.is_file():
            return self.send(404, b"Not found.")
        return self.send(200, target.read_bytes(), kind)

    def do_POST(self):
        self.send(405, b"The Library is read-only.")


class PressServer(WorkspaceServer):
    def files_image(self, relative):
        with self.lock:
            allowed = relative in self.files
        return image(self.root, relative) if allowed else None


def make_server(port, root, assets):
    """A loopback Press server. `root` None serves the fictional sample only."""
    server = PressServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    server.root = Path(root).resolve() if root is not None else None
    server.assets = Path(assets)
    server.lock = threading.Lock()
    server.files = build(server.root)[1] if server.root is not None else set()
    return server
