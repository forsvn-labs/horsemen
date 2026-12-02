"""Check the four records, read one record, inspect a project, or read and edit canvases."""
import argparse
import json
import sys
from pathlib import Path
from . import __version__, records
from .git_read import git_read

NAMES = {'vision': 'VISION.md', 'usage': 'USAGE.md', 'progress': 'PROGRESS.md', 'anatomy': 'ANATOMY.md'}


def report_for(path):
    root, top = records.find_root(path)
    root = root or path
    report = records.check(root, top)
    since = records.commits_since(root) if top else None
    report['info']['commits_since_progress'] = since[0] if since else None
    return root, top, report


def inspect_local(root, top):
    git = {'available': top is not None, 'scope': 'local checkout only'}
    if top:
        for key, args in (
            ('head', ('rev-parse', 'HEAD')),
            ('branch', ('symbolic-ref', '--quiet', '--short', 'HEAD')),
            ('status_porcelain', ('status', '--porcelain=v1', '--untracked-files=normal')),
            ('worktrees_porcelain', ('worktree', 'list', '--porcelain')),
        ):
            value = records.git(root, *args)
            git[key] = value.rstrip('\n') if value is not None else None
        git['limits'] = 'Null fields are unavailable or not applicable. Detached HEAD has no branch name. Other worktrees are listed, not inspected.'
    text = records.read(root / 'PROGRESS.md')
    return {'git': git, 'snapshot': records.progress_top(text).strip() if text else None,
            'remote': {'status': 'not_checked', 'detail': 'No remote refs, PRs, CI or deployments were queried.'}}


def read_record(root, command):
    name = NAMES[command]
    report = records.check(root)
    report['errors'] = [item for item in report['errors'] if item['file'] == name]
    report['warnings'] = [item for item in report['warnings'] if item['file'] == name]
    return {'schema_version': 2, 'command': command, 'document': name, 'content': records.read(root / name),
            'status': 'failed' if report['errors'] else 'ok', 'report': report}


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] == 'help':
        argv = ['--help', *argv[1:]]
    if argv and argv[0] in ('show', 'canvas', 'mcp'):
        # Agent tools: short plain-text reads, canvas edits, and the local MCP server.
        from . import agent_tools, mcp
        records.git = git_read  # This CLI process only.
        return {'show': agent_tools.cli_show, 'canvas': agent_tools.cli_canvas, 'mcp': mcp.cli}[argv[0]](argv[1:])
    parser = argparse.ArgumentParser(prog='horsemen', description='Check the four project records, read one, inspect a project, or read and edit canvases.')
    parser.add_argument('--version', action='version', version=__version__)
    sub = parser.add_subparsers(dest='command', required=True)
    for name, filename in NAMES.items():
        cmd = sub.add_parser(name, help=f'Read {filename} and its findings')
        cmd.add_argument('--path', default='.', help='Project directory (default: current project)')
        cmd.add_argument('--json', action='store_true')
    for name, help_text in (('check', 'Check the four records: presence, word budgets, links, paths, dates, canvases'),
                            ('inspect', 'Check, plus local Git state and the top of PROGRESS; no remote queries')):
        command = sub.add_parser(name, help=help_text)
        command.add_argument('path', nargs='?', default='.')
        command.add_argument('--json', action='store_true')
    sub.add_parser('show', help='Print the workspace index, a record section, or a canvas outline as short text')
    sub.add_parser('canvas', help='Change one canvas file in .horsemen/canvas; does not commit')
    sub.add_parser('mcp', help='Run the local MCP server, or register it: mcp install, mcp status')
    args = parser.parse_args(argv)
    records.git = git_read  # This CLI process only.
    try:
        path = Path(args.path).expanduser().resolve()
        if not path.is_dir():
            raise ValueError('Target must be an existing directory.')
        if args.command in NAMES:
            root = records.find_root(path)[0] or path
            result = read_record(root, args.command)
            if args.json:
                print(json.dumps(result, ensure_ascii=False))
            else:
                print(f"{result['document']}: {result['status']}")
                print(result['content'] or 'Document missing.')
                for level in ('errors', 'warnings'):
                    for item in result['report'][level]:
                        print(f"{level}: {item['message']}")
            return 1 if result['report']['errors'] else 0
        root, top, report = report_for(path)
        result = {'schema_version': 2, 'command': args.command,
                  'status': 'failed' if report['errors'] else 'ok', 'report': report}
        if args.command == 'inspect':
            result.update(inspect_local(root, top))
        if args.json:
            print(json.dumps(result, ensure_ascii=False))
        else:
            records.print_report(report)
            if args.command == 'inspect':
                print('\nLocal Git:', json.dumps(result['git'], ensure_ascii=False))
                print('\nTop of PROGRESS:\n' + (result['snapshot'] or 'Unavailable'))
                print('\nRemote services: not checked.')
        return 1 if report['errors'] else 0
    except (OSError, ValueError) as error:
        if getattr(args, 'json', False):
            print(json.dumps({'schema_version': 2, 'command': args.command, 'status': 'error', 'error': str(error)}))
        else:
            print(f'Cannot {args.command}: {error}', file=sys.stderr)
        return 2
