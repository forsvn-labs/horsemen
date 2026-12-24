"""Run Horsemen from a master folder containing independent Git repositories."""
import argparse
import json
from pathlib import Path
import sys

from . import __version__, anatomy_scan, binary, folder, layout, library, migrate_v3, records_v3, workspace
from .v3util import git_top


def _workspace_flags(parser, *, top=False):
    for field in ("id", "name", "owner", "timezone", "vision"):
        parser.add_argument("--" + field, help=f"First-run workspace {field}",
                            default=None if top else argparse.SUPPRESS)
    parser.add_argument("--dry-run", action="store_true", default=False if top else argparse.SUPPRESS)


def _parser():
    parser = argparse.ArgumentParser(prog="horsemen", description=__doc__)
    parser.add_argument("--version", action="version", version=__version__)
    _workspace_flags(parser, top=True)
    sub = parser.add_subparsers(dest="command")
    init = sub.add_parser("init", help="Set up the master or fill missing child records")
    scope = init.add_mutually_exclusive_group(required=True)
    for name in ("workspace", "product"):
        scope.add_argument("--" + name, metavar="PATH", nargs="?", const=".")
    _workspace_flags(init)
    add = sub.add_parser("add", help="Add or reconcile one child checkout")
    add.add_argument("child")
    add.add_argument("--id")
    add.add_argument("--color")
    add.add_argument("--dry-run", action="store_true", default=argparse.SUPPRESS)
    for name, help_text in (
        ("update", "Refresh a workspace or review evidence gaps in one child"),
        ("rollup", "Rebuild the handoff for indexed children"),
        ("check", "Check records and workspace coverage without writing"),
        ("migrate", "Preview the move into .horsemen/ (and any v2 conversion), or publish it with --apply"),
        ("serve", "Open the read-only local workspace server"),
        ("press", "Read the workspace as a newspaper, diary and magazine"),
        ("open", "Open every document in the browser, in the theme you choose"),
    ):
        cmd = sub.add_parser(name, help=help_text)
        cmd.add_argument("path", nargs="?", default=".")
        if name in ("check", "migrate"):
            cmd.add_argument("--all", action="store_true", help="Include indexed children")
            cmd.add_argument("--json", action="store_true")
        if name == "update":
            _workspace_flags(cmd)
            cmd.add_argument("--verify-assets", action="store_true", dest="online")
        elif name in ("serve", "press", "open"):
            cmd.add_argument("--port", type=int, default=8787 if name == "serve" else 8788,
                             choices=range(65536), metavar="PORT")
            if name == "open":
                cmd.add_argument("--no-browser", action="store_true", help="Print the address only")
            if name != "serve":
                cmd.add_argument("--demo", action="store_true", help="Show the fictional Farm workspace")
                cmd.add_argument("--capture", action="store_true",
                                 help="Screenshot each product's public pages with agent-browser first")
        elif name == "check":
            cmd.add_argument("--online", action="store_true")
        else:
            cmd.add_argument("--dry-run", action="store_true", default=argparse.SUPPRESS)
            if name == "migrate":
                cmd.add_argument("--apply", action="store_true")
    for name, help_text in (("ls", "List projects and their documents"), ("read", "Print a document or one section"),
                            ("find", "Find sections that contain every word"), ("vault", "List originals outside Git"),
                            ("mcp", "Serve the documents to agents over MCP (stdio)")):
        cmd = sub.add_parser(name, help=help_text)
        cmd.add_argument("--root", default=".", help="A path in the workspace. Default: here")
        if name in ("ls", "vault"):
            cmd.add_argument("project", nargs="?")
        elif name == "read":
            cmd.add_argument("target", metavar="[PROJECT/]DOCUMENT[#SECTION]", help="Any path that ls prints works too")
            cmd.add_argument("document", nargs="?", help=argparse.SUPPRESS)  # `read pear progress` works as well.
        elif name == "find":
            cmd.add_argument("words", nargs="+")
            cmd.add_argument("--project")
            cmd.add_argument("--document")
            cmd.add_argument("--limit", type=int, default=20)
        if name != "mcp":
            cmd.add_argument("--json", action="store_true")
    return parser


def _documents(args):
    """Commands for agents. They read; they never write."""
    start = Path(args.root).expanduser().resolve(strict=True)
    root = library.find_root(start)
    if args.command == "mcp":
        from .mcp import serve
        return serve(root)
    data = library.load(root)
    if args.command == "read":
        target, _, section = (args.document or args.target).partition("#")
        project, document = (args.target, target) if args.document else library.locate(
            data, target, start.relative_to(root).as_posix())
        found = library.read(data, project, document, section or None)
        print(json.dumps(found, ensure_ascii=False) if args.json else found["text"], end="\n" if args.json else "")
        return 0
    if args.command == "ls":
        found = library.tree(data)
        if args.project:
            chosen = library._shelf(data, args.project)["id"]
            found = [p for p in found if p["id"] == chosen]
    elif args.command == "find":
        found = library.search(data, " ".join(args.words), args.project, args.document, args.limit)
    else:
        found = library.vault(data, args.project)
    if args.json:
        print(json.dumps(found, ensure_ascii=False))
    elif not found:
        print("No match." if args.command == "find" else "No originals.")
    for item in () if args.json else found:
        if args.command == "ls":
            print(f"{item['id']}  {item.get('day', '')}".rstrip())
            print("".join(f"  {d['path']}\n" for d in item["documents"]), end="")
        elif args.command == "find":
            print(f"{item['path']}:{item['line']}  {item['section']}\n  {item['text']}")
        else:
            print(f"{item['project']}/{item['id']}  {item.get('kind', '')} in {item.get('store', '')}  {item['open']}\n  {item.get('purpose', '')}")
    return int(args.command == "find" and not found)


def _report(findings, as_json=False):
    findings.sort(key=lambda f: (f["repo"], f["path"], f["line"], f["code"]))
    if as_json:
        print(json.dumps(findings, ensure_ascii=False))
    else:
        for f in findings:
            print(f"{f['repo']}/{f['path']}:{f['line']} {f['severity']} {f['code']}: {f['message']}")
            print(f["fix"])
    return int(any(f["severity"] == "error" for f in findings))


def _changes(names, preview):
    if not names:
        print("No changes.")
    for name in names:
        print("Would change:" if preview else "Changed:", name)


def _refresh(root, args):
    if args.command == "add":
        result = workspace.add_product(root, args.child, args.id, args.color, args.dry_run)
    elif args.command == "rollup":
        result = workspace.rollup(root, args.dry_run)
    else:
        options = {k: getattr(args, k) for k in ("id", "name", "owner", "timezone", "vision")}
        if not (root / workspace.INDEX).exists():
            for field, label in (("id", "Workspace ID"), ("name", "Workspace name"),
                                 ("owner", "GitHub owner"), ("vision", "Workspace vision")):
                if field == "vision" and (root / "VISION.md").exists():
                    continue
                if options[field] is None:
                    try:
                        options[field] = input(label + ": ").strip()
                    except EOFError:
                        raise ValueError(f"Supply --{field} on the first run.") from None
                if not options[field].strip() or len(options[field].splitlines()) != 1:
                    raise ValueError(f"Supply one nonempty line for --{field}.")
        result = workspace.init_workspace(root, dry_run=args.dry_run, **options)
    _changes(result["changes"], args.dry_run)
    if result["url"]:
        print(result["url"])
    if args.dry_run and result["rollup"]:
        print(result["rollup"])
    return _report(result["findings"])


def _check(root, shared, online):
    findings = records_v3.check_product(root, shared=shared)
    if layout.in_root(root):
        findings.append(dict(records_v3.finding(root, ".", 1, "RECORDS_IN_ROOT", "Documents are still in the root.",
                                                "Run horsemen migrate to move them into .horsemen/."), severity="warning"))
    if any(f["code"] == "LEGACY_RECORDS" for f in findings):
        return findings
    if not shared:
        findings.extend(anatomy_scan.check_anatomy(root))
    findings.extend(binary.check_binary(root))
    if online:
        findings.extend(binary.verify_assets(root))
    return findings


def _batch(root, master, args):
    if args.all and not master:
        raise ValueError("Use --all in the master folder.")
    converting = args.command == "migrate"
    findings, reports = [], []
    targets = [root]
    if master:
        result = workspace.inspect_workspace(root)
        findings.extend(result["findings"])
        targets = [root / p for p in result.get("verified", [])] if args.all else []
        if converting:
            # Children first: the master's own links must reach their new places.
            targets.append(root)
        if not converting:
            findings.extend(_check(root, True, args.online))
    for target in targets:
        try:
            if converting:
                report = _convert(target, args.apply and not args.dry_run, shared=master and target == root)
                findings.extend(report["findings"])
                reports.append(report)
            else:
                findings.extend(_check(target, False, args.online))
        except (OSError, ValueError) as exc:
            if not master:
                raise
            findings.append(records_v3.finding(target, ".", 1, "CHILD_UNREADABLE", str(exc),
                                               "Check file access and encoding. Retry this child."))
    if converting and args.json:
        print(json.dumps({"products": reports, "findings": findings}, ensure_ascii=False))
        return int(any(f["severity"] == "error" for f in findings))
    for report in reports:
        print(f"{report['repo']} @ {report['source_commit'] or 'no commit'}")
        _changes(report["targets"], not report["applied"])
        for key in ("rewrites", "gaps"):
            for detail in report[key]:
                print(f"{key}: {detail}")
    return _report(findings, args.json)


def _assets():
    assets = Path(__file__).with_name("web")
    return assets if assets.is_dir() else assets.parent.parent / "web"


def _serve(root, port):
    from .gui import ScanState, make_server
    from .session_reader import WorkspaceReader

    if not (root / workspace.INDEX).is_file():
        raise ValueError("Run horsemen in the master folder first.")
    with make_server(port, ScanState(WorkspaceReader(root)), _assets()) as server:
        print(f"Horsemen local workspace: http://127.0.0.1:{server.server_port}", flush=True)
        _forever(server)
    return 0


def _open(root, port, demo, capture, browser):
    from .press import make_server

    if capture and not demo:
        from .press_shots import capture as shoot
        print(f"Captured {shoot(root)} screenshots.", flush=True)
    target = None if demo else root
    try:
        server = make_server(port, target, _assets())
    except OSError:
        server = make_server(0, target, _assets())  # The usual port is busy. Use any free one.
    with server:
        url = f"http://127.0.0.1:{server.server_port}/library/" + ("?demo" if demo else "")
        print(f"Horsemen Library: {url}", flush=True)
        if browser:
            import webbrowser
            webbrowser.open(url)
        _forever(server)
    return 0


def _press(root, port, demo, capture):
    from .press import make_server

    if not demo and not (root / workspace.INDEX).is_file():
        raise ValueError("Run horsemen press in the master folder, or add --demo.")
    if capture and not demo:
        from .press_shots import capture as shoot
        print(f"Captured {shoot(root)} screenshots.", flush=True)
    with make_server(port, None if demo else root, _assets()) as server:
        print(f"Horsemen Press: http://127.0.0.1:{server.server_port}/press/home/" + ("?demo" if demo else ""), flush=True)
        _forever(server)
    return 0


def _forever(server):
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


def _convert(target, apply, shared=False):
    """Convert v2 records if there are any, then move the documents into `.horsemen/`."""
    report = dict(repo=target.name, source_commit=None, targets=[], rewrites=[], gaps=[], findings=[], applied=False)
    before = {name for name in migrate_v3.NAMES if (target / name).is_file()}
    if not shared:
        report = migrate_v3.migrate(target, apply=False)
        if report["targets"] and not report["findings"]:
            # Two steps follow. Find what stops the second one before the first one writes.
            homes = [f"{layout.FOLDER}/{name}" for name in layout.DOCUMENTS]
            report["findings"] = folder.in_git(target, layout.DOCUMENTS, homes)
        if report["targets"] and not report["findings"] and apply:
            report = migrate_v3.migrate(target, apply=True)
        if report["findings"]:
            return report
        if report["targets"] and not apply:
            report["gaps"].insert(0, "--apply also moves the documents into .horsemen/.")
            return report
    moved = folder.move(target, apply=apply, dirty_ok=report["applied"], shared=shared)
    for key in ("targets", "rewrites", "gaps", "findings"):
        report[key] = report[key] + [item for item in moved[key] if item not in report[key]]
    report["source_commit"] = report["source_commit"] or moved["source_commit"]
    report["applied"] = report["applied"] or moved["applied"]
    if report["applied"]:  # Leave out files that only existed between the two steps.
        report["targets"] = [name for name in report["targets"] if name in before or name not in migrate_v3.NAMES
                             or (target / name).is_file()]
    return report


def _run(args):
    if args.command in ("ls", "read", "find", "vault", "mcp"):
        return _documents(args)
    path = (args.workspace or args.product) if args.command == "init" else getattr(args, "path", ".")
    root = Path(path).expanduser().resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Choose an existing directory.")
    top = git_top(root)
    # An unindexed Git root is a product unless setup explicitly selects it.
    setup = args.command == "init" and args.workspace and top == root
    master = (root / workspace.INDEX).exists() or setup or not (
        top or (root / ".git").exists() or (root / workspace.PRODUCT).exists())
    if args.command == "serve":
        return _serve(root, args.port)
    if args.command == "open":
        return _open(root if master else library.find_root(root), args.port, args.demo, args.capture, not args.no_browser)
    if args.command == "press":
        return _press(root, args.port, args.demo, args.capture)
    if args.command in ("check", "migrate"):
        return _batch(root, master, args)
    if args.command == "init" and args.product:
        if master or root != top:
            raise ValueError("Choose a child Git repository root.")
        if workspace.handoff(root)["state"] == "legacy":
            raise ValueError("Preview horsemen migrate before creating records.")
        _changes(records_v3.init_product(root, args.dry_run), args.dry_run)
        print("Ask the owner for the mission and evidence. Replace the template prompts.")
        return 0
    if master:
        status = _refresh(root, args)
        if args.command == "update" and args.online:
            return max(status, _report(binary.verify_assets(root)))
        return status
    if args.command == "update":
        return _report(_check(root, False, args.online))
    if args.command is None and (not top or root == top):
        info = workspace.handoff(root)
        for key, value in info.items():
            print(f"{key}: " + (" ".join(f"[{n}]({n})" for n in value) if key == "records" else value))
        return 0
    raise ValueError("Choose the master folder. In a new Git master, run horsemen init --workspace .")


def main(argv=None):
    args = _parser().parse_args(argv)
    try:
        return _run(args)
    except (LookupError, OSError, ValueError) as error:
        print(f"horsemen: {error}", file=sys.stderr)
        return 2
