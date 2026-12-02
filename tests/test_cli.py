"""Subprocess tests: source CLI, or HORSEMEN_CLI executable from a built wheel.

Failure modes covered:
- a record command reads the wrong file, writes a file, or reports another record's findings
- removed v1 commands (brain, plan, init, update, upgrade, export-patch, hook, hooks) still run or write
- check exits 0 with errors, or 1 with only warnings; legacy files fail the check instead of being reported
- inspect writes, queries remote services, runs configured Git helpers, or shows more than the top of PROGRESS
- an invalid or file target, an unknown flag, or a folder without records gives the wrong exit code
- a subfolder or a folder without Git does not resolve to its project
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TESTS = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS))
from fixture_project import ROOT, Env, healthy_project  # noqa: E402

sys.path.insert(0, str(ROOT))
from horsemen_core import __version__  # noqa: E402


def snapshot(root):
    return {str(p.relative_to(root)): (p.read_bytes(), p.stat().st_mtime_ns) for p in root.rglob('*')
            if p.is_file() and '.git' not in p.relative_to(root).parts}


class CLI(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.env = Env(self.tmp.name)
        self.root = healthy_project(self.env, Path(self.tmp.name) / 'project with spaces')

    def run_cli(self, *args, cwd=None):
        installed = os.environ.get('HORSEMEN_CLI')
        cmd = [installed] if installed else [sys.executable, '-B', '-m', 'horsemen_core']
        env = dict(self.env.env, PYTHONPATH=str(ROOT), PYTHONDONTWRITEBYTECODE='1')
        if installed:
            env.pop('PYTHONPATH', None)
        return subprocess.run(cmd + list(args), cwd=cwd or self.root, env=env, text=True, capture_output=True, timeout=60)

    def json(self, *args, code=0, **kwargs):
        p = self.run_cli(*args, '--json', **kwargs)
        self.assertEqual(p.returncode, code, p.stdout + p.stderr)
        return json.loads(p.stdout)

    def test_record_commands_read_one_record_and_write_nothing(self):
        before = snapshot(self.root)
        (self.root / 'VISION.md').write_text((self.root / 'VISION.md').read_text() + '[gone](missing.md)\n')
        before = snapshot(self.root)
        for command, name in (('vision', 'VISION.md'), ('usage', 'USAGE.md'), ('progress', 'PROGRESS.md'), ('anatomy', 'ANATOMY.md')):
            d = self.json(command, code=1 if name == 'VISION.md' else 0)
            self.assertEqual(d['document'], name)
            self.assertEqual(d['content'], (self.root / name).read_text())
            self.assertTrue(all(x['file'] == name for x in d['report']['errors'] + d['report']['warnings']))
        self.assertEqual(before, snapshot(self.root))

    def test_record_command_reports_a_missing_record(self):
        (self.root / 'USAGE.md').unlink()
        d = self.json('usage', code=1)
        self.assertIsNone(d['content'])
        self.assertEqual([e['code'] for e in d['report']['errors']], ['missing-record'])

    def test_removed_v1_commands_fail_and_write_nothing(self):
        before = snapshot(self.root)
        for args in (('brain',), ('plan', 'init'), ('init', '--plan'), ('update', '--plan'), ('upgrade', '--plan'),
                     ('export-patch', '--plan-file', 'x'), ('hook', 'stop'), ('hooks', 'install'), ('status',), ('structure',),
                     ('progress', 'update', '--changes', 'x.json', '--exclusive')):
            p = self.run_cli(*args)
            self.assertEqual(p.returncode, 2, args)
        self.assertEqual(before, snapshot(self.root))

    def test_check_passes_a_healthy_project(self):
        d = self.json('check', str(self.root))
        self.assertEqual(d['schema_version'], 2)
        self.assertEqual(d['report']['errors'], [])
        self.assertEqual(d['report']['records'], ['VISION.md', 'USAGE.md', 'PROGRESS.md', 'ANATOMY.md'])
        self.assertEqual(d['report']['info']['words']['VISION.md'], len((self.root / 'VISION.md').read_text().split()))

    def test_legacy_files_are_warnings(self):
        (self.root / 'BRAIN.md').write_text('# Brain\n')
        (self.root / 'STATUS.md').write_text('# Status\n')
        d = self.json('check')
        self.assertEqual(sorted(d['report']['info']['legacy']), ['BRAIN.md', 'STATUS.md'])
        self.assertEqual({w['code'] for w in d['report']['warnings']}, {'legacy-file'})
        text = self.run_cli('check').stdout
        self.assertIn('migrate', text)

    def test_failed_check_exit(self):
        (self.root / 'ANATOMY.md').unlink()
        d = self.json('check', code=1)
        self.assertEqual([e['code'] for e in d['report']['errors']], ['missing-record'])

    def test_no_records(self):
        with tempfile.TemporaryDirectory() as folder:
            d = self.json('check', folder, code=1)
            self.assertEqual(d['report']['records'], [])

    def test_inspect_is_read_only_and_local(self):
        before = snapshot(self.root)
        d = self.json('inspect')
        self.assertEqual(d['remote']['status'], 'not_checked')
        self.assertNotIn('providers', d)
        self.assertTrue(d['git']['available'])
        self.assertEqual(d['git']['branch'], 'main')
        self.assertIn('Next action: ask two testers', d['snapshot'])
        self.assertIn('## Shipping', d['snapshot'])
        self.assertNotIn('## Shipped', d['snapshot'])
        self.assertEqual(before, snapshot(self.root))

    def test_inspect_does_not_run_git_helpers(self):
        marker = Path(self.tmp.name) / 'helper-ran'
        helper = Path(self.tmp.name) / 'helper.sh'
        helper.write_text('#!/bin/sh\nprintf ran >> "' + str(marker) + '"\ncat\n')
        helper.chmod(0o755)
        (self.root / '.gitattributes').write_text('*.md filter=spy\n')
        self.env.git(self.root, 'config', 'filter.spy.clean', str(helper))
        self.env.git(self.root, 'config', 'filter.spy.process', '')
        self.env.git(self.root, 'config', 'core.fsmonitor', str(helper))
        with (self.root / 'PROGRESS.md').open('a') as f:
            f.write('\nChanged bytes\n')
        self.json('inspect')
        self.assertFalse(marker.exists(), 'Read-only inspection executed a configured helper')

    def test_detached_head_is_explicit(self):
        self.env.git(self.root, 'checkout', '--detach', '-q')
        d = self.json('inspect')
        self.assertIsNone(d['git']['branch'])
        self.assertTrue(d['git']['head'])

    def test_dirty_state_is_local(self):
        (self.root / 'untracked.txt').write_text('test')
        self.assertIn('untracked.txt', self.json('inspect')['git']['status_porcelain'])

    def test_subdirectory_resolves_project(self):
        d = self.json('inspect', str(self.root / 'src'))
        self.assertEqual(Path(d['report']['root']), self.root.resolve())

    def test_non_git_project(self):
        root = healthy_project(self.env, Path(self.tmp.name) / 'non-git-project', git=False)
        d = self.json('inspect', cwd=root)
        self.assertFalse(d['git']['available'])

    def test_invalid_and_file_targets(self):
        p = self.run_cli('check', str(self.root / 'missing'), '--json')
        self.assertEqual(p.returncode, 2)
        self.assertEqual(json.loads(p.stdout)['status'], 'error')
        self.assertEqual(self.run_cli('inspect', str(self.root / 'README.md'), '--json').returncode, 2)
        self.assertEqual(self.run_cli('check', '--typo').returncode, 2)

    def test_version(self):
        p = self.run_cli('--version')
        self.assertEqual(p.returncode, 0)
        self.assertEqual(p.stdout.strip(), __version__)

    def test_help(self):
        for args in (('--help',), ('help',)):
            p = self.run_cli(*args)
            self.assertEqual(p.returncode, 0, p.stderr)
            for word in ('check', 'inspect', 'usage', 'show', 'canvas', 'mcp'):
                self.assertIn(word, p.stdout)
            for word in ('brain', 'plan', 'hook'):
                self.assertNotIn(word, p.stdout)


if __name__ == '__main__':
    unittest.main()
