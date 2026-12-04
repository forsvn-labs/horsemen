"""The optional design records: DESIGN.md and TASTE.md, checked by records.check and check.sh.

Failure modes covered:
- a DESIGN.md front matter that does not parse passes; a missing one goes unreported
- a TASTE.md without one of its seven sections passes, in Python or in check.sh
- a TASTE.md far over its length goes unreported
- a project with design records but no design canvas (doop.design) in ANATOMY Sources goes
  unreported; a Doop link outside Sources counts as the source
- a project with no design records gets design warnings
- a broken link in TASTE.md is not checked
- a valid DESIGN.md, TASTE.md, and Doop source raise anything
"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fixture_project import RECORDS, ROOT, SUPPORTING, write  # noqa: E402

sys.path.insert(0, str(ROOT))
from horsemen_core import records  # noqa: E402

CHECK_SH = ROOT / 'horsemen/scripts/check.sh'

DESIGN = """---
version: alpha
name: Tiny Notes
colors:
  primary: "#1a1c1e"  # ink
  surface:
    base: '#fbf8f2'
typography:
  body:
    fontFamily: Public Sans
    fontSize: 16px
---

# Tiny Notes

## Overview

Calm and quiet.
"""

TASTE = """# Taste

## North star

Notes that feel like paper. Source: owner interview, 2026-11-02.

## References

- A paper notebook. Source: owner.

## Always

- One accent per screen. Source: [DESIGN.md](DESIGN.md).

## Never

- Gradients. Source: owner review, 2026-11-10.

## Voice

Short and plain.

## Decisions

- 2026-11-10: Ink on paper, no dark mode yet. Why: testers read at desks. Source: owner.

## Open questions

- Is the accent green or blue?
"""

SOURCES = ("\n## Sources\n\n- Doop canvas [Tiny Notes](https://doop.design/c/abc123): design originals. "
           "Access: the owner's Doop account.\n")


class DesignRecords(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / 'project'
        self.root.mkdir()
        write(self.root, {**RECORDS, **SUPPORTING, 'DESIGN.md': DESIGN, 'TASTE.md': TASTE})
        (self.root / 'ANATOMY.md').write_text(RECORDS['ANATOMY.md'] + SOURCES)

    def codes(self, kind='errors'):
        return [(item['file'], item['code']) for item in records.check(self.root)[kind]]

    def shell(self):
        return subprocess.run(['sh', str(CHECK_SH), str(self.root)], capture_output=True, text=True)

    def test_valid_design_records_pass(self):
        report = records.check(self.root)
        self.assertEqual(report['errors'], [])
        self.assertEqual(report['warnings'], [])
        self.assertEqual(self.shell().returncode, 0, self.shell().stdout)
        self.assertIn('ok       TASTE.md', self.shell().stdout)

    def test_front_matter_that_does_not_parse_is_an_error(self):
        (self.root / 'DESIGN.md').write_text(DESIGN.replace('  primary: "#1a1c1e"', '  primary: "#1a1c1e\n\tbad: [1'))
        errors = records.check(self.root)['errors']
        self.assertIn(('DESIGN.md', 'design-front-matter'), self.codes())
        self.assertIn('line', next(e['message'] for e in errors if e['code'] == 'design-front-matter'))

    def test_front_matter_that_is_not_a_map_is_an_error(self):
        (self.root / 'DESIGN.md').write_text('---\n- a\n- b\n---\n\n# Design\n')
        self.assertIn(('DESIGN.md', 'design-front-matter'), self.codes())

    def test_missing_front_matter_is_a_warning(self):
        (self.root / 'DESIGN.md').write_text('# Design\n\n## Overview\n\nCalm.\n')
        self.assertIn(('DESIGN.md', 'design-no-front-matter'), self.codes('warnings'))
        self.assertEqual(self.codes(), [])
        self.assertEqual(self.shell().returncode, 0)
        self.assertIn('warning  DESIGN.md: no YAML front matter', self.shell().stdout)

    def test_missing_taste_section_is_an_error_in_both_checkers(self):
        (self.root / 'TASTE.md').write_text(TASTE.replace('## Voice\n', '## Tone\n'))
        errors = records.check(self.root)['errors']
        self.assertEqual([(e['file'], e['code']) for e in errors], [('TASTE.md', 'taste-section-missing')])
        self.assertIn('Voice', errors[0]['message'])
        shell = self.shell()
        self.assertEqual(shell.returncode, 1)
        self.assertIn('missing  TASTE.md: ## Voice', shell.stdout)

    def test_open_questions_heading_may_name_the_owner(self):
        (self.root / 'TASTE.md').write_text(TASTE.replace('## Open questions', '## Open questions for Hung'))
        self.assertEqual(self.codes(), [])
        self.assertEqual(self.shell().returncode, 0)

    def test_long_taste_is_a_warning(self):
        (self.root / 'TASTE.md').write_text(TASTE + '\n'.join(f'- line {n}' for n in range(130)) + '\n')
        self.assertIn(('TASTE.md', 'taste-long'), self.codes('warnings'))
        self.assertEqual(self.codes(), [])

    def test_design_records_need_a_canvas_in_sources(self):
        (self.root / 'ANATOMY.md').write_text(RECORDS['ANATOMY.md'] + '\nSee https://doop.design/c/abc123 for designs.\n')
        self.assertIn(('ANATOMY.md', 'design-canvas-missing'), self.codes('warnings'))
        (self.root / 'ANATOMY.md').write_text(RECORDS['ANATOMY.md'] + SOURCES)
        self.assertNotIn(('ANATOMY.md', 'design-canvas-missing'), self.codes('warnings'))

    def test_taste_alone_also_needs_a_canvas(self):
        (self.root / 'DESIGN.md').unlink()
        (self.root / 'ANATOMY.md').write_text(RECORDS['ANATOMY.md'])
        self.assertIn(('ANATOMY.md', 'design-canvas-missing'), self.codes('warnings'))

    def test_no_design_records_no_design_findings(self):
        (self.root / 'DESIGN.md').unlink()
        (self.root / 'TASTE.md').unlink()
        (self.root / 'ANATOMY.md').write_text(RECORDS['ANATOMY.md'])
        report = records.check(self.root)
        self.assertEqual(report['errors'] + report['warnings'], [])
        self.assertNotIn('TASTE.md', self.shell().stdout)

    def test_links_in_taste_are_checked(self):
        (self.root / 'TASTE.md').write_text(TASTE + '\nSee [the board](docs/board.md).\n')
        self.assertIn(('TASTE.md', 'broken-link'), self.codes())


if __name__ == '__main__':
    unittest.main()
