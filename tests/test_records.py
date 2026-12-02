"""The v2 record checker (horsemen_core.records) and its parity with horsemen/scripts/check.sh.

Failure modes covered:
- a missing record passes, or hides problems in the other three
- a record over its word budget passes; Python and check.sh count words differently
- a diagram or other fenced code block counts against the word budget, or the two counters disagree on it
- a legacy file (BRAIN, STRUCTURE, TECHSTACK, STATUS) fails the CLI check instead of being reported
- more than 10 Shipped items pass; bullets in other sections or nested bullets count as Shipped
- a Shipped date in the future passes
- a broken relative link or a missing ANATOMY path passes; web links and commands are flagged
- a PROGRESS without a next action goes unreported
- a project that has only legacy records is not found
"""
import shutil
import subprocess
import sys
import tempfile
import unittest
import unittest.mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fixture_project import RECORDS, ROOT, SUPPORTING, write  # noqa: E402

sys.path.insert(0, str(ROOT))
from horsemen_core import records  # noqa: E402

CHECK_SH = ROOT / 'horsemen/scripts/check.sh'


class Checker(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / 'project'
        self.root.mkdir()
        write(self.root, {**RECORDS, **SUPPORTING})

    def codes(self, kind='errors'):
        return [(item['file'], item['code']) for item in records.check(self.root)[kind]]

    def shell(self):
        return subprocess.run(['sh', str(CHECK_SH), str(self.root)], capture_output=True, text=True)

    def test_healthy_project_passes(self):
        report = records.check(self.root)
        self.assertEqual(report['errors'], [])
        self.assertEqual(report['warnings'], [])
        self.assertEqual(report['records'], records.RECORDS)

    def test_missing_record_is_an_error_and_the_rest_are_still_checked(self):
        (self.root / 'USAGE.md').unlink()
        (self.root / 'VISION.md').write_text('word ' * 301)
        self.assertEqual(self.codes()[:2], [('VISION.md', 'over-budget'), ('USAGE.md', 'missing-record')])

    def test_budget_boundary_matches_check_sh(self):
        for count, ok in ((600, True), (601, False)):
            (self.root / 'PROGRESS.md').write_text('Next action: x\n' + 'w ' * (count - 3) + '\n')
            report = records.check(self.root)
            self.assertEqual(report['info']['words']['PROGRESS.md'], count)
            self.assertEqual(('PROGRESS.md', 'over-budget') not in self.codes(), ok)
            self.assertEqual(self.shell().returncode == 0, ok)
            self.assertIn(f'PROGRESS.md: {count}', self.shell().stdout)

    def test_word_counts_match_check_sh(self):
        report = records.check(self.root)
        out = self.shell().stdout
        for name, count in report['info']['words'].items():
            self.assertIn(f'{name}: {count}/{records.BUDGETS[name]} words', out)

    def test_fenced_code_blocks_do_not_count_against_the_budget(self):
        diagram = '```mermaid\nflowchart LR\n' + 'a --> b\n' * 400 + '```\n'
        tilde = '~~~\n' + 'x ' * 50 + '\n~~~\n'
        (self.root / 'ANATOMY.md').write_text('# Anatomy\n\n' + 'w ' * 700 + '\n\n' + diagram + tilde + 'after fence\n')
        report = records.check(self.root)
        self.assertEqual(report['info']['words']['ANATOMY.md'], 704)
        self.assertNotIn(('ANATOMY.md', 'over-budget'), self.codes())
        self.assertIn('ANATOMY.md: 704/800 words', self.shell().stdout)

    def test_prose_outside_fences_still_counts(self):
        (self.root / 'ANATOMY.md').write_text('```\ncode\n```\n' + 'w ' * 801 + '\n')
        self.assertIn(('ANATOMY.md', 'over-budget'), self.codes())
        self.assertIn('ANATOMY.md: 801 words (budget 800)', self.shell().stdout)

    def test_an_unclosed_fence_counts_as_prose(self):
        (self.root / 'ANATOMY.md').write_text('```\n' + 'w ' * 801 + '\n')
        self.assertEqual(records.check(self.root)['info']['words']['ANATOMY.md'], 802)
        self.assertIn('ANATOMY.md: 802 words (budget 800)', self.shell().stdout)

    def test_legacy_files_are_reported_not_required(self):
        write(self.root, {name: '# Old\n' for name in records.LEGACY})
        report = records.check(self.root)
        self.assertEqual(report['errors'], [])
        self.assertEqual(sorted(report['info']['legacy']), sorted(records.LEGACY))
        self.assertEqual({code for _, code in self.codes('warnings')}, {'legacy-file'})

    def shipped(self, *lines, extra=''):
        (self.root / 'PROGRESS.md').write_text('# Progress\n\nNext action: x\n\n## Next\n\n- a\n- b\n\n## Shipped\n\n'
                                               + ''.join(line + '\n' for line in lines) + extra)

    def test_shipped_limit_counts_only_top_level_shipped_bullets(self):
        items = [f'- 2026-10-{day:02d}: thing. [PR](https://example.invalid)' for day in range(1, 11)]
        self.shipped(*items, '  - nested detail', extra='\n## Later\n\n- not shipped\n')
        self.assertNotIn(('PROGRESS.md', 'shipped-list-long'), self.codes())
        self.assertEqual(self.shell().returncode, 0)
        self.shipped(*items, '- 2026-10-11: one more.')
        self.assertIn(('PROGRESS.md', 'shipped-list-long'), self.codes())
        self.assertEqual(self.shell().returncode, 1)

    def test_future_shipped_date_is_an_error(self):
        self.shipped('- 2026-11-21: tomorrow.')
        with unittest.mock.patch.dict('os.environ', HORSEMEN_TODAY='2026-11-20'):
            self.assertIn(('PROGRESS.md', 'shipped-future'), self.codes())
            self.shipped('- 2026-11-20: today.')
            self.assertNotIn(('PROGRESS.md', 'shipped-future'), self.codes())

    def test_next_action_missing_is_a_warning(self):
        (self.root / 'PROGRESS.md').write_text('# Progress\n\n## Shipping\n\n- x\n\n## Next\n\nNext action: too late\n')
        self.assertIn(('PROGRESS.md', 'next-action-missing'), self.codes('warnings'))

    def test_links_and_paths(self):
        (self.root / 'USAGE.md').write_text('# Usage\n\n[Web](https://example.com) [Here](#start) [Gone](docs/gone.md)\n')
        (self.root / 'ANATOMY.md').write_text('# Anatomy\n\n- `src/app/`: ok\n- `src/old/`: gone\n- Test: `bun test --watch`\n'
                                              '- `docs/missing.md`: gone\n')
        self.assertEqual(self.codes(), [('USAGE.md', 'broken-link'), ('ANATOMY.md', 'missing-path'), ('ANATOMY.md', 'missing-path')])

    def test_legacy_only_project_is_found(self):
        for name in RECORDS:
            (self.root / name).unlink()
        (self.root / 'BRAIN.md').write_text('# Brain\n')
        (self.root / 'sub').mkdir()
        self.assertEqual(records.find_root(self.root / 'sub')[0], self.root)

    def test_progress_top_is_next_action_and_shipping(self):
        top = records.progress_top(RECORDS['PROGRESS.md'])
        self.assertIn('Next action:', top)
        self.assertIn('## Shipping', top)
        self.assertNotIn('## Next', top)


@unittest.skipUnless(shutil.which('sh'), 'needs a POSIX shell')
class CheckScriptOnThisRepository(unittest.TestCase):
    def test_this_repository_passes_both_checkers(self):
        shell = subprocess.run(['sh', str(CHECK_SH), str(ROOT)], capture_output=True, text=True)
        self.assertEqual(shell.returncode, 0, shell.stdout)
        self.assertEqual(records.check(ROOT)['errors'], [])


if __name__ == '__main__':
    unittest.main()
