#!/usr/bin/env python3
"""Build data/workspace.js from a Horsemen master folder.

Usage: python3 concept/v4/scripts/build-data.py /path/to/master
The output holds private records. It is git-ignored. Never commit it.
"""
import json, sys, subprocess, pathlib

RECORDS = ["VISION", "PROGRESS", "CHANGELOG", "ANATOMY", "BINARY", "FEATURES", "DESIGN", "DECISIONS", "README"]
IMG = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}

def git(path, *args):
    try:
        return subprocess.run(["git", "-C", str(path), *args], capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""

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
    data = {
        "workspace": {"id": ws.get("id", master.name.lower()), "name": ws.get("name", master.name), "owner": ws.get("owner", ""),
                       "vision": (master / "VISION.md").read_text() if (master / "VISION.md").exists() else ""},
        "products": products,
        "imageRoot": "../../../../",  # concept/v4/<medium>/ -> master folder (when served from the master)
    }
    out.write_text("/* Generated. Private. Do not commit. */\nwindow.HORSEMEN_DATA = " + json.dumps(data, ensure_ascii=False) + ";\n")
    print(f"{out}: {len(products)} products")

main()
