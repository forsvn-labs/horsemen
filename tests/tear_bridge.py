"""Dev-only JSON lines bridge. Reuse one interpreter, never a fixture directory."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import traceback

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from horsemen_core import anatomy_scan, binary, workspace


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
