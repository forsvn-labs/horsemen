#!/usr/bin/env python3
"""Capture real screenshots of each product's live pages for the Press media.

Usage: python3 concept/v4/scripts/capture-shots.py   (after build-data.py; then run build-data.py again)
Reads data/workspace.js, finds public https links in each product's records (home pages, Try it
links, feature links), checks they answer 200, and screenshots them with agent-browser at 1440x900
(plus a 390x844 phone shot of each home page). Writes data/shots/<product>/*.png and
data/shots/manifest.json. Output is private and git-ignored.
"""
import hashlib, json, pathlib, re, subprocess, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SKIP_HOST = re.compile(r"github|githubusercontent|google|figma|vercel\.com|npmjs|shields\.io|anthropic|openai|apple\.com|railway\.com|"
                       r"stripe\.com|example\.|youtube|youtu\.be|tauri\.app|cloudflare\.com|convex\.dev|localhost|127\.0\.0\.1|workers\.dev")
SKIP_PATH = re.compile(r"\.(md|json|txt|sh|xml|svg|png|jpe?g|ico|webp|zip|dmg)$|/healthz|/internal/|/admin|/api/|/mcp$", re.I)
URL = re.compile(r"https://[a-z0-9.-]+\.[a-z]{2,}(?:/[^\s)>\"'`\]]*)?", re.I)
PER_PRODUCT = 8

def ab(*args, timeout=40):
    return subprocess.run(["agent-browser", "--session", "press-shots", *args], capture_output=True, text=True, timeout=timeout)

def alive(url):
    try:
        req = urllib.request.Request(url, method="GET", headers={"User-Agent": "horsemen-press-concept"})
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status == 200 and "text/html" in r.headers.get("content-type", "")
    except Exception:
        return False

def main():
    raw = (DATA / "workspace.js").read_text()
    data = json.loads(raw[raw.index("{"): raw.rstrip().rstrip(";").rindex("}") + 1])
    manifest = {}
    for p in data["products"]:
        text = "\n".join(p["records"].get(k, "") for k in ["README", "FEATURES", "PROGRESS", "CHANGELOG", "ANATOMY"])
        counts = {}
        for u in URL.findall(text):
            u = u.rstrip(".,;:!?")
            host = re.sub(r"^https://", "", u).split("/")[0]
            if SKIP_HOST.search(host) or SKIP_PATH.search(u.split("?")[0]):
                continue
            counts[u] = counts.get(u, 0) + 1
        if not counts:
            continue
        hosts = {}
        for u in counts:
            h = re.sub(r"^https://", "", u).split("/")[0]
            hosts[h] = hosts.get(h, 0) + counts[u]
        main_host = max(hosts, key=hosts.get)
        home = f"https://{main_host}/"
        ordered = [home] + sorted((u for u in counts if u.rstrip("/") != home.rstrip("/")), key=lambda u: -counts[u])
        out_dir = DATA / "shots" / p["id"]; out_dir.mkdir(parents=True, exist_ok=True)
        shots = []
        for u in ordered:
            if len(shots) >= PER_PRODUCT:
                break
            if not alive(u):
                print("  skip (not 200 html)", u); continue
            name = hashlib.sha1(u.encode()).hexdigest()[:10]
            for kind, (w, h) in (("desktop", (1440, 900)), ("phone", (390, 844))):
                if kind == "phone" and u != home:
                    continue
                file = out_dir / f"{name}-{kind}.png"
                ab("set", "viewport", str(w), str(h)); ab("open", u, timeout=60); ab("wait", "2500")
                title = ab("get", "title").stdout.strip()
                r = ab("screenshot", str(file))
                if file.exists() and file.stat().st_size > 8000:
                    shots.append({"url": u, "kind": kind, "title": title, "file": str(file.relative_to(ROOT.parent.parent.parent))})
                    print("  ok", kind, u)
                else:
                    print("  fail", u, r.stderr[:120])
        if shots:
            manifest[p["id"]] = shots
        print(p["id"], len(shots), "shots")
    ab("close")
    (DATA / "shots" / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print("manifest:", sum(len(v) for v in manifest.values()), "shots for", len(manifest), "products")

main()
