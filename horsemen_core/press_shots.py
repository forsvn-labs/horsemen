"""Capture screenshots of each product's public pages for the Press, with agent-browser.

Links come from each child's records. Each must answer 200 with HTML. The first host
named most often is the home page; it also gets a phone shot. Files go to
`.horsemen/shots/<product>/` in the master, with `manifest.json`. They stay local.
"""
import hashlib
import json
import re
import shutil
import subprocess
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from .library import SHOTS, build

SKIP_HOST = re.compile(r"github|githubusercontent|google|figma|vercel\.com|npmjs|shields\.io|anthropic|openai|apple\.com|"
                       r"railway\.com|stripe\.com|example\.|youtube|youtu\.be|tauri\.app|cloudflare\.com|convex\.dev|"
                       r"localhost|127\.0\.0\.1|workers\.dev")
SKIP_PATH = re.compile(r"\.(md|json|txt|sh|xml|svg|png|jpe?g|ico|webp|zip|dmg)$|/healthz|/internal/|/admin|/api/|/mcp$", re.I)
URL = re.compile(r"https://[a-z0-9.-]+\.[a-z]{2,}(?:/[^\s)>\"'`\]]*)?", re.I)
SOURCES = ("README", "FEATURES", "PROGRESS", "CHANGELOG", "ANATOMY")
PER_PRODUCT = 8
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}


def links(records):
    """Public page links in the records, home page first, then by mention count."""
    counts = {}
    for url in URL.findall("\n".join(records.get(name, "") for name in SOURCES)):
        url = url.rstrip(".,;:!?")
        if not SKIP_HOST.search(urlsplit(url).hostname or "") and not SKIP_PATH.search(url.split("?")[0]):
            counts[url] = counts.get(url, 0) + 1
    if not counts:
        return []
    hosts = {}
    for url, n in counts.items():
        host = urlsplit(url).hostname
        hosts[host] = hosts.get(host, 0) + n
    home = f"https://{max(hosts, key=hosts.get)}/"
    rest = sorted((u for u in counts if u.rstrip("/") != home.rstrip("/")), key=lambda u: -counts[u])
    return [home, *rest]


def _alive(url):
    try:
        with urlopen(Request(url, headers={"User-Agent": "horsemen-press"}), timeout=10) as response:
            return response.status == 200 and "text/html" in response.headers.get("content-type", "")
    except (OSError, ValueError):
        return False


def capture(root, log=print):
    """Capture shots for every indexed child. Returns the number of shots."""
    if not shutil.which("agent-browser"):
        raise ValueError("Install agent-browser to capture screenshots: npm install -g agent-browser")
    data, _ = build(root)
    out = root / SHOTS

    def browser(*args, timeout=60):
        return subprocess.run(["agent-browser", "--session", "horsemen-press", *args], check=False,
                              capture_output=True, text=True, timeout=timeout)

    manifest = {}
    try:
        for product in data["products"]:
            shots, urls = [], links(product["records"])
            for url in urls:
                if len(shots) >= PER_PRODUCT:
                    break
                if not _alive(url):
                    continue
                name = hashlib.sha1(url.encode()).hexdigest()[:10]
                for kind in ("desktop", "phone") if url == urls[0] else ("desktop",):
                    file = out / product["id"] / f"{name}-{kind}.png"
                    file.parent.mkdir(parents=True, exist_ok=True)
                    browser("set", "viewport", *map(str, SIZES[kind]))
                    browser("open", url)
                    browser("wait", "2500")
                    title = browser("get", "title").stdout.strip()
                    browser("screenshot", str(file))
                    if file.is_file() and file.stat().st_size > 8000:
                        shots.append({"url": url, "kind": kind, "title": title,
                                      "file": file.relative_to(root).as_posix()})
            if shots:
                manifest[product["id"]] = shots
            log(f"{product['id']}: {len(shots)} screenshots")
    finally:
        browser("close", timeout=20)
    out.mkdir(parents=True, exist_ok=True)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    return sum(map(len, manifest.values()))
