"""Verify source, built CLI, and packaged skill; leave a repeatable receipt."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import venv
import zipfile
from distribution import build_skill, version

ROOT = Path(__file__).resolve().parents[1]


def run_phases(phases, jobs):
    """Run every parallel phase and surface all errors before failing."""
    if jobs == 1:
        for phase in phases:
            phase()
        return
    errors = []
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        futures = [pool.submit(phase) for phase in phases]
        for future in futures:
            try:
                future.result()
            except Exception as error:
                errors.append(error)
    if len(errors) == 1:
        raise errors[0]
    if errors:
        raise RuntimeError("; ".join(str(error) for error in errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path, help="New output directory outside checkout")
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=1,
                        help="Run source and package verification concurrently (default: 1)")
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT):
        parser.error("Keep artifacts outside the checkout")
    output.mkdir(parents=True, exist_ok=False)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", GIT_OPTIONAL_LOCKS="0")
    env.pop("HORSEMEN_CLI", None)
    env.pop("PYTHONPATH", None)
    receipt = {"version": version(ROOT), "python": platform.python_version(),
               "platform": platform.system(), "status": "running", "checks": []}

    def run(label, command, cwd=ROOT, extra=None, checks=None):
        print(label, flush=True)
        started = time.monotonic()
        result = subprocess.run(command, cwd=cwd, env=dict(env, **(extra or {})),
                                text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        (output / f"{label}.log").write_text(result.stdout)
        if checks is None:
            checks = receipt["checks"]
        checks.append({"name": label, "command": command,
                       "exit_code": result.returncode,
                       "seconds": round(time.monotonic() - started, 2)})
        if result.returncode:
            print(result.stdout[-5000:], file=sys.stderr)
            raise RuntimeError(f"{label} failed; see its log")
        return result.stdout

    def source_checks(run, _temp):
        run("distribution-tests", [sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests", "-v"])
        # Hosted viewer: reader parity with Python, and the Worker's auth and proxy rules.
        if not shutil.which("node"): raise RuntimeError("hosted-tests need Node.js 20 or later")
        run("hosted-tests", ["node", "--test", "tests/test_hosted_reader.cjs", "worker/test/worker.test.js"])
        # Canvas editing: the editor sign-in, the write route, the setup script, and the merge by element ID.
        run("canvas-edit-tests", ["node", "--test", "worker/test/editor.test.js", "worker/test/setup.test.js", "tests/test_canvas_edit.cjs"])
        # Canvas files in the browser: the reader (with the shared cases of the Python reader), the drawing rules,
        # and the players and tables of slice 2b.
        run("canvas-file-tests", ["node", "--test", "tests/test_canvas_format.cjs", "tests/test_canvas_view.cjs",
                                  "tests/test_canvas_embeds.cjs", "tests/test_canvas_table.cjs"])
        # Viewer rules: generated canvases, canvas interaction, previews, views, Markdown, themes, and media.
        run("viewer-rule-tests", ["node", "--test", "tests/test_canvas_sections.cjs", "tests/test_canvas_state.cjs",
                                  "tests/test_gui_previews.cjs", "tests/test_gui_views.cjs", "tests/test_gui_markdown.cjs",
                                  "tests/test_gui_themes.cjs", "tests/test_gui_media.cjs"])
        for suite in ("test_cli", "test_canvas_cli", "test_documents", "test_progress_layout", "test_techstack", "test_commands",
                      "test_brain", "test_records", "test_drive_adapter"):
            run(suite, [sys.executable, "-B", f"horsemen/scripts/{suite}.py"])
        run("source-hooks", [sys.executable, "-B", "horsemen/scripts/e2e.py", "--output", str(output / "source-hooks.json")])


    def package_checks(run, temp):
        archive = build_skill(ROOT, output / "skill")
        # Build from the same clean copy distributed as the skill. No build debris enters source.
        with zipfile.ZipFile(archive) as package:
            package.extractall(temp / "source")
        for name in ("pyproject.toml", "README.md"):
            shutil.copy2(ROOT / name, temp / "source" / name)
        if (ROOT / "LICENSE").exists():
            shutil.copy2(ROOT / "LICENSE", temp / "source/LICENSE")
        wheels = output / "wheels"
        run("wheel-build", [sys.executable, "-m", "pip", "wheel", str(temp / "source"),
                            "--no-deps", "--no-build-isolation", "--wheel-dir", str(wheels)])
        wheel, = wheels.glob("*.whl")
        venv.EnvBuilder(with_pip=True).create(temp / "venv")
        python = temp / "venv/bin/python"
        cli = temp / "venv/bin/horsemen"
        run("wheel-install", [str(python), "-m", "pip", "install", "--no-index", "--no-deps", str(wheel)])
        run("installed-cli", [sys.executable, "-B", str(ROOT / "horsemen/scripts/test_cli.py")],
            cwd=temp, extra={"HORSEMEN_CLI": str(cli)})
        # The wheel must hold the canvas format, the agent tools, and the MCP server.
        run("installed-canvas-cli", [sys.executable, "-B", str(ROOT / "horsemen/scripts/test_canvas_cli.py")],
            cwd=temp, extra={"HORSEMEN_CLI": str(cli)})
        installed_version = run("installed-version", [str(cli), "--version"], cwd=temp).strip()
        if installed_version != receipt["version"]:
            raise RuntimeError("CLI and skill versions differ")
        run("packaged-hooks", [sys.executable, "-B", str(temp / "source/horsemen/scripts/e2e.py"),
                               "--output", str(output / "packaged-hooks.json")], cwd=temp)
        receipt["artifacts"] = [{"file": str(p.relative_to(output)), "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
                                for p in (archive, wheel)]

    def isolated(phase, checks):
        with tempfile.TemporaryDirectory(prefix="horsemen-verify-") as temporary:
            temp = Path(temporary)
            scratch = temp / "tmp"
            scratch.mkdir()
            temp_env = dict.fromkeys(("TMPDIR", "TMP", "TEMP"), str(scratch))

            def phase_run(label, command, cwd=ROOT, extra=None):
                return run(label, command, cwd, {**temp_env, **(extra or {})}, checks)

            phase(phase_run, temp)

    try:
        receipt["commit"] = run("revision", ["git", "rev-parse", "HEAD"]).strip()
        receipt["source_dirty"] = bool(run("source-status", ["git", "status", "--porcelain"]).strip())
        source_receipt, package_receipt = [], []
        try:
            run_phases((lambda: isolated(source_checks, source_receipt),
                        lambda: isolated(package_checks, package_receipt)),
                       args.jobs)
        finally:
            receipt["checks"].extend(source_receipt + package_receipt)
        receipt["status"] = "passed"
        return 0
    except Exception as error:
        receipt["status"] = "failed"
        receipt["error"] = str(error)
        print(str(error), file=sys.stderr)
        return 1
    finally:
        (output / "verification.json").write_text(json.dumps(receipt, indent=2) + "\n")
        print(f"{receipt['status']}: {output / 'verification.json'}", flush=True)


if __name__ == "__main__":
    raise SystemExit(main())
