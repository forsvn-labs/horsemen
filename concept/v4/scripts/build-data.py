#!/usr/bin/env python3
"""Build data/workspace.js from a Horsemen master folder.

Usage: python3 concept/v4/scripts/build-data.py /path/to/master
The output holds private records. It is git-ignored. Never commit it.
"""
import hashlib, json, re, sys, subprocess, pathlib

RECORDS = ["VISION", "PROGRESS", "CHANGELOG", "ANATOMY", "BINARY", "FEATURES", "DESIGN", "DECISIONS", "README"]
IMG = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}

def git(path, *args):
    try:
        return subprocess.run(["git", "-C", str(path), *args], capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""

WALL = re.compile(r"sign in|log in|login|access denied|cloudflare access|just a moment|403|404|not found", re.I)

def relevant(shot, product, all_ids, workspace):
    """Keep a screenshot only if it shows this product's own site and is not a sign-in wall."""
    if WALL.search(shot.get("title", "")):
        return False
    host = re.sub(r"^https?://", "", shot["url"]).split("/")[0].lower()
    first = host.split(".")[0]
    tokens = {t for t in re.split(r"[^a-z0-9]+", (product["id"] + " " + product["name"]).lower()) if len(t) >= 3}
    if first in all_ids and first != product["id"] and first not in tokens:
        return False  # another product's subdomain
    if any(t in host for t in tokens):
        return True
    ws = workspace.lower()
    return bool(ws) and ws in host and first not in all_ids and first in (ws, "www")

def main():
    master = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    out = pathlib.Path(__file__).resolve().parent.parent / "data" / "workspace.js"
    ws = json.loads((master / ".horsemen" / "workspace.json").read_text()) if (master / ".horsemen" / "workspace.json").exists() else {}
    products = []
    for child in sorted(p for p in master.iterdir() if p.is_dir()):
        meta = child / ".horsemen" / "product.json"
        if not meta.exists():
            continue
        m = json.loads(meta.read_text())
        records = {r: (child / f"{r}.md").read_text(errors="replace") for r in RECORDS if (child / f"{r}.md").exists()}
        images = []
        for folder in ["assets", "docs/screenshots", "public", "app/public", "web/assets"]:
            d = child / folder
            if d.is_dir():
                for f in sorted(d.rglob("*")):
                    if f.suffix.lower() in IMG and f.stat().st_size < 3_000_000 and "node_modules" not in f.parts:
                        images.append(str(f.relative_to(master)))
        products.append({
            "id": m.get("id", child.name), "name": m.get("name", child.name), "color": m.get("color", "#888888"),
            "path": child.name, "records": records, "images": images[:12],
            "lastCommit": git(child, "log", "-1", "--format=%cI|%s"),
            "remote": git(child, "remote", "get-url", "origin"),
        })
    manifest_file = out.parent / "shots" / "manifest.json"
    manifest = json.loads(manifest_file.read_text()) if manifest_file.exists() else {}
    all_ids = {prod["id"] for prod in products}
    for prod in products:
        seen, kept = set(), []
        for x in manifest.get(prod["id"], []):
            f = master / x["file"]
            digest = hashlib.sha1(f.read_bytes()).hexdigest() if f.exists() else None
            if digest and digest not in seen and relevant(x, prod, all_ids, ws.get("id", "")):
                seen.add(digest); kept.append(x)
        prod["shots"] = kept
    data = {
        "workspace": {"id": ws.get("id", master.name.lower()), "name": ws.get("name", master.name), "owner": ws.get("owner", ""),
                       "vision": (master / "VISION.md").read_text() if (master / "VISION.md").exists() else ""},
        "products": products,
        "imageRoot": "../../../../",  # concept/v4/<medium>/ -> master folder (when served from the master)
    }
    out.write_text("/* Generated. Private. Do not commit. */\nwindow.HORSEMEN_DATA = " + json.dumps(data, ensure_ascii=False) + ";\n")
    print(f"{out}: {len(products)} products")

main()
