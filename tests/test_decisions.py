"""DECISIONS.md, the optional fifth record: checked by records.check and check.sh with the same rules.

Failure modes covered:
- a project without DECISIONS.md gets a finding, or one with it fails a healthy check
- a DECISIONS.md over 600 words passes, or the two checkers count it differently
- a malformed decision line passes: no date, no decision, no Why (unless Open), no By, a Discussion with no link
- a decision wrapped onto indented lines is read as several lines, or as a bad line
- an example line inside a fenced code block is checked
- the two checkers flag different lines
- a decision dated in the future passes the CLI check
- links in DECISIONS.md are not checked
"""
import re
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

GOOD = """# Decisions

Newest first. One line for each decision.

- 2026-11-12 · Open · Free tier: one notebook or three? · By: Ada (owner) ·
  Discussion: [thread](https://example.invalid/t/7)
- 2026-11-10 · Sync notes over local Wi-Fi only · Why: testers work offline ·
  By: Ada (owner) · Discussion: [RFC](https://example.invalid/rfc/2), [PR #4](https://example.invalid/pr/4)
- 2026-11-02 · Export Markdown, not PDF · Why: notes move to other tools · By: Codex (agent), approved by Ada ·
  Discussion: https://example.invalid/pr/3

```markdown
- YYYY-MM-DD · <decision> · Why: <reason>
```
"""


@unittest.skipUnless(shutil.which('sh'), 'needs a POSIX shell')
class DecisionsChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / 'project'
        self.root.mkdir()
        write(self.root, {**RECORDS, **SUPPORTING})

    def put(self, text):
        (self.root / 'DECISIONS.md').write_text(text)

    def python(self):
        return records.check(self.root)

    def shell(self):
        return subprocess.run(['sh', str(CHECK_SH), str(self.root)], capture_output=True, text=True)

    def bad_lines(self):
        """Line numbers each checker flags as malformed decisions."""
        py = sorted(int(re.match(r'Line (\d+):', e['message']).group(1))
                    for e in self.python()['errors'] if e['code'] == 'decision-format')
        sh = sorted(int(n) for n in re.findall(r'^format   DECISIONS\.md line (\d+):', self.shell().stdout, re.M))
        return py, sh

    def test_no_decisions_file_no_finding(self):
        report = self.python()
        self.assertEqual(report['errors'], [])
        self.assertNotIn('DECISIONS.md', report['info']['words'])
        self.assertNotIn('DECISIONS', self.shell().stdout)

    def test_good_file_passes_both(self):
        self.put(GOOD)
        report = self.python()
        self.assertEqual(report['errors'], [], report['errors'])
        out = self.shell()
        self.assertEqual(out.returncode, 0, out.stdout)
        words = report['info']['words']['DECISIONS.md']
        self.assertIn(f'ok       DECISIONS.md: {words}/600 words', out.stdout)

    def test_budget_is_600_in_both(self):
        for count, ok in ((600, True), (601, False)):
            self.put('w ' * count + '\n')
            report = self.python()
            self.assertEqual(report['info']['words']['DECISIONS.md'], count)
            self.assertEqual(('DECISIONS.md', 'over-budget') in [(e['file'], e['code']) for e in report['errors']], not ok)
            out = self.shell()
            self.assertEqual(out.returncode == 0, ok, out.stdout)
            self.assertIn(f'DECISIONS.md: {count}', out.stdout)

    def test_malformed_lines_match_in_both_checkers(self):
        self.put('\n'.join([
            '# Decisions',                                                            # 1
            '- No date · Why: x · By: y · Discussion: https://example.invalid/1',      # 2 no date
            '- 2026-11-01 · Why: x · By: y · Discussion: https://example.invalid/1',   # 3 no decision
            '- 2026-11-01 · Pick A · By: y · Discussion: https://example.invalid/1',   # 4 no Why
            '- 2026-11-01 · Open · Pick B · By: y · Discussion: https://example.invalid/1',  # 5 Open needs no Why
            '- 2026-11-01 · Pick C · Why: x · Discussion: https://example.invalid/1',  # 6 no By
            '- 2026-11-01 · Pick D · Why: x · By: y · Discussion: in a meeting',       # 7 no link
            '- 2026-11-01 · Pick E · Why: x · By: y',                                  # 8 no Discussion
            '- 2026-11-01 · Pick F · Why: x ·',                                        # 9 wraps
            '  By: y · Discussion: [PR](https://example.invalid/2)',                   # 10
            '',
        ]))
        py, sh = self.bad_lines()
        self.assertEqual(py, [2, 3, 4, 6, 7, 8])
        self.assertEqual(sh, py)
        self.assertEqual(self.shell().returncode, 1)
        messages = {e['message'] for e in self.python()['errors'] if e['code'] == 'decision-format'}
        self.assertIn('Line 7: needs a Discussion link.', messages)
        self.assertIn('Line 4: needs Why.', messages)
        self.assertIn('format   DECISIONS.md line 7: needs a Discussion link', self.shell().stdout)

    def test_fenced_examples_are_not_checked(self):
        self.put('# Decisions\n\n```\n- not a decision\n```\n')
        self.assertEqual(self.bad_lines(), ([], []))

    def test_future_decision_date_is_an_error_in_the_cli(self):
        self.put('- 2026-11-21 · Pick A · Why: x · By: y · Discussion: https://example.invalid/1\n')
        with unittest.mock.patch.dict('os.environ', HORSEMEN_TODAY='2026-11-20'):
            codes = [e['code'] for e in self.python()['errors']]
        self.assertIn('decision-future', codes)

    def test_links_are_checked(self):
        self.put('- 2026-11-01 · Pick A · Why: x · By: y · Discussion: [RFC](docs/gone.md)\n')
        self.assertIn(('DECISIONS.md', 'broken-link'), [(e['file'], e['code']) for e in self.python()['errors']])

    def test_decisions_is_a_record_file_for_commit_counts(self):
        self.assertIn('DECISIONS.md', records.RECORD_FILES)


if __name__ == '__main__':
    unittest.main()
