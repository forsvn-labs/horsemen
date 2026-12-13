"""Dev-only JSON lines bridge. Reuse one interpreter, never a fixture directory."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import traceback

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from horsemen_core import anatomy_scan, binary, workspace


def master_case(root, case):
    # Compare the same checkouts before and after the owner adds Git.
    ignore = root / ".gitignore"
    ignore.write_bytes(case["owner"].encode())
    for child in case["children"]:
        subprocess.run(["git", "init", "-q", root / child], check=True)

    def snapshot():
        result = workspace.init_workspace(root, "farm", "Farm", "example")
        files = {str(p.relative_to(root)): p.read_bytes().decode() for p in root.rglob("*")
                 if p.is_file() and ".git" not in p.parts and p != ignore}
        return dict(files=files, ignore=ignore.read_bytes().decode(), findings=result["findings"], url=result["url"])

    plain = snapshot()
    subprocess.run(["git", "init", "-q", root], check=True)
    versioned = snapshot()
    changes = workspace.init_workspace(root)["changes"]
    exposed = workspace._git(root, "ls-files", "--cached", "--others", "--exclude-standard", "--", *case["children"])
    return [plain, versioned, changes, exposed]


def probe(case):
    if "url" in case:
        url = case["url"]
        return [binary.external_target(url), binary.open_url(url), binary.open_url(f"[Demo]({url})")]
    if "workspace" in case:
        used, colors = set(), []
        for i in range(case["count"]):
            color = workspace._color(case["workspace"], f"p{i}", used)
            used.add(color)
            colors.append(color)
        return colors
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        if "children" in case:
            return master_case(root, case)
        for path, text in case["files"].items():
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")
        return [anatomy_scan.scan(root), anatomy_scan.check_anatomy(root)]


if __name__ == "__main__":
    for line in sys.stdin:
        try:
            print(json.dumps(probe(json.loads(line))), flush=True)
        except Exception:
            print(json.dumps({"error": traceback.format_exc()}), flush=True)
