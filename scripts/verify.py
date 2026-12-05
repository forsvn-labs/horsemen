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
import threading
import time
import venv
from distribution import build_skill, version

ROOT = Path(__file__).resolve().parents[1]

# Slowest unittest modules first (longest-processing-time scheduling) so
# critical-path suites start immediately on small CI runners.
TEST_PRIORITY = (
    "test_canvas_read.py",
    "test_canvas_cli.py",
    "test_cli.py",
    "test_agent_sessions.py",
    "test_gui.py",
    "test_mcp_server.py",
    "test_gui_canvas.py",
    "test_distribution.py",
)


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


def discover_test_files(tests_dir):
    """Return every unittest file matching unittest discover's default pattern."""
    files = sorted(path.name for path in Path(tests_dir).glob("test*.py") if path.is_file())
    if not files:
        raise RuntimeError(f"No test files found in {tests_dir}")
    return files


def order_test_files(files):
    """Schedule known slowest test files first, then remaining files deterministically."""
    rank = {name: index for index, name in enumerate(TEST_PRIORITY)}
    return sorted(files, key=lambda name: (rank.get(name, len(rank)), name))


def run_unittest_files(tests_dir, runner, workers=1, on_complete=None):
    """Run every discovered test*.py file and surface all failures without hiding any.

    `runner(filename)` must return `(returncode, output, seconds)`.
    """
    discovered = discover_test_files(tests_dir)
    scheduled = order_test_files(discovered)
    worker_count = max(1, min(workers, len(scheduled)))
    results = {}
    errors = []

    if worker_count == 1:
        for filename in scheduled:
            results[filename] = runner(filename)
    else:
        with ThreadPoolExecutor(max_workers=worker_count) as pool:
            futures = {pool.submit(runner, filename): filename for filename in scheduled}
            for future, filename in futures.items():
                try:
                    results[filename] = future.result()
                except Exception as error:
                    errors.append(f"{filename}: {error}")

    if errors:
        raise RuntimeError("; ".join(errors))

    missing = sorted(set(discovered) - set(results))
    if missing:
        raise RuntimeError(f"Unittest files did not run: {', '.join(missing)}")

    ordered = [(name, *results[name]) for name in discovered]
    if on_complete is not None:
        on_complete(ordered)

    failed = [name for name, code, _, _ in ordered if code != 0]
    if failed:
        raise RuntimeError(f"distribution-tests failed ({', '.join(failed)}); see its log")
    return ordered


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path, help="New output directory outside checkout")
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=1,
                        help="Run source and package verification concurrently (default: 1)")
    parser.add_argument("--workers", type=int, default=None,
                        help="Parallel workers for Python unittest discovery (default: CPU count when --jobs > 1, else 1)")
    args = parser.parse_args()
    if args.workers is not None and args.workers < 1:
        parser.error("--workers must be >= 1")
    test_workers = args.workers if args.workers is not None else (max(2, os.cpu_count() or 2) if args.jobs > 1 else 1)

    output = args.output.resolve()
    if output.is_relative_to(ROOT):
        parser.error("Keep artifacts outside the checkout")
    output.mkdir(parents=True, exist_ok=False)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", GIT_OPTIONAL_LOCKS="0")
    env.pop("HORSEMEN_CLI", None)
    env.pop("PYTHONPATH", None)
    checks_lock = threading.Lock()
    receipt = {"version": version(ROOT), "python": platform.python_version(),
               "platform": platform.system(), "status": "running", "checks": []}

    def record_check(entry, checks=None):
        target = receipt["checks"] if checks is None else checks
        with checks_lock:
            target.append(entry)

    def run(label, command, cwd=ROOT, extra=None, checks=None):
        print(label, flush=True)
        started = time.monotonic()
        result = subprocess.run(command, cwd=cwd, env=dict(env, **(extra or {})),
                                text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        (output / f"{label}.log").write_text(result.stdout)
        record_check({"name": label, "command": command,
                      "exit_code": result.returncode,
                      "seconds": round(time.monotonic() - started, 2)}, checks)
        if result.returncode:
            print(result.stdout[-5000:], file=sys.stderr)
            raise RuntimeError(f"{label} failed; see its log")
        return result.stdout

    def source_checks(run, temp, checks, temp_env):
        # Hosted viewer: reader parity with Python, and the Worker's auth and proxy rules.
        if not shutil.which("node"):
            raise RuntimeError("hosted-tests need Node.js 20 or later")

        def run_distribution_tests():
            print("distribution-tests", flush=True)
            started = time.monotonic()
            run_env = dict(env, **temp_env)

            def run_one(filename):
                file_started = time.monotonic()
                command = [sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests", "-p", filename, "-v"]
                result = subprocess.run(command, cwd=ROOT, env=run_env,
                                        text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
                return result.returncode, result.stdout, round(time.monotonic() - file_started, 2)

            def finalize(ordered):
                log_parts = []
                failed_chunks = []
                for filename, code, stdout, seconds in ordered:
                    section = f"=== {filename} ({seconds:.2f}s, exit {code}) ===\n{stdout}"
                    if not section.endswith("\n"):
                        section += "\n"
                    log_parts.append(section)
                    if code != 0:
                        failed_chunks.append(section)
                (output / "distribution-tests.log").write_text("\n".join(log_parts))
                record_check({
                    "name": "distribution-tests",
                    "command": [sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests", "-v"],
                    "exit_code": 1 if failed_chunks else 0,
                    "seconds": round(time.monotonic() - started, 2),
                    "workers": min(test_workers, len(ordered)),
                    "files": len(ordered),
                }, checks)
                if failed_chunks:
                    print("\n".join(failed_chunks)[-5000:], file=sys.stderr)

            run_unittest_files(ROOT / "tests", run_one, workers=test_workers, on_complete=finalize)

        node_and_skill = (
            lambda: run("hosted-tests", ["node", "--test", "tests/test_hosted_reader.cjs", "worker/test/worker.test.js"]),
            # Canvas editing: the editor sign-in, the write route, the setup script, and the merge by element ID.
            lambda: run("canvas-edit-tests", ["node", "--test", "worker/test/editor.test.js", "worker/test/setup.test.js", "tests/test_canvas_edit.cjs"]),
            # Canvas files in the browser: the reader (with the shared cases of the Python reader), the drawing rules,
            # and the players and tables of slice 2b.
            lambda: run("canvas-file-tests", ["node", "--test", "tests/test_canvas_format.cjs", "tests/test_canvas_view.cjs",
                                              "tests/test_canvas_embeds.cjs", "tests/test_canvas_table.cjs"]),
            # Viewer rules: generated canvases, canvas interaction, previews, views, Markdown, themes, and media.
            lambda: run("viewer-rule-tests", ["node", "--test", "tests/test_canvas_sections.cjs", "tests/test_canvas_state.cjs",
                                              "tests/test_gui_previews.cjs", "tests/test_gui_views.cjs", "tests/test_catchup.cjs",
                                              "tests/test_gui_markdown.cjs", "tests/test_gui_themes.cjs", "tests/test_gui_media.cjs"]),
            # The skill's own checker on this repository's records.
            lambda: run("skill-check", ["sh", "horsemen/scripts/check.sh", "."]),
        )

        if args.jobs == 1 and test_workers == 1:
            run_distribution_tests()
            run_phases(node_and_skill, jobs=1)
        else:
            run_phases((
                run_distribution_tests,
                lambda: run_phases(node_and_skill, jobs=min(len(node_and_skill), max(2, test_workers))),
            ), jobs=2)

    def package_checks(run, temp, _checks, _temp_env):
        archive = build_skill(ROOT, output / "skill")
        # Build the wheel from a clean copy of the package. No build debris enters source.
        shutil.copytree(ROOT / "horsemen_core", temp / "source/horsemen_core",
                        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        for name in ("pyproject.toml", "README.md", "LICENSE"):
            shutil.copy2(ROOT / name, temp / "source" / name)
        wheels = output / "wheels"
        run("wheel-build", [sys.executable, "-m", "pip", "wheel", str(temp / "source"),
                            "--no-deps", "--no-build-isolation", "--wheel-dir", str(wheels)])
        wheel, = wheels.glob("*.whl")
        venv.EnvBuilder(with_pip=True).create(temp / "venv")
        python = temp / "venv/bin/python"
        cli = temp / "venv/bin/horsemen"
        run("wheel-install", [str(python), "-m", "pip", "install", "--no-index", "--no-deps", str(wheel)])
        run_phases((
            lambda: run("installed-cli", [sys.executable, "-B", str(ROOT / "tests/test_cli.py")],
                        cwd=temp, extra={"HORSEMEN_CLI": str(cli)}),
            # The wheel must hold the canvas format, the agent tools, and the MCP server.
            lambda: run("installed-canvas-cli", [sys.executable, "-B", str(ROOT / "tests/test_canvas_cli.py")],
                        cwd=temp, extra={"HORSEMEN_CLI": str(cli)}),
        ), args.jobs)
        installed_version = run("installed-version", [str(cli), "--version"], cwd=temp).strip()
        if installed_version != receipt["version"]:
            raise RuntimeError("CLI and skill versions differ")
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

            phase(phase_run, temp, checks, temp_env)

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
