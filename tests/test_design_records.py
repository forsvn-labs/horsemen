"""Check merged design records and legacy taste files with the CLI and shell.

Cover lost evidence links, rejected partial migrations, and migration advice
shown to projects that have already merged their design records.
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
        (self.root / 'TASTE.md').unlink()
        (self.root / 'DESIGN.md').write_text(DESIGN + '\n## Taste and rationale\n\nPrefer a paper texture. [Review](VISION.md).\n')
        report = records.check(self.root)
        self.assertEqual(report['errors'], [])
        self.assertEqual(report['warnings'], [])
        self.assertEqual(self.shell().returncode, 0, self.shell().stdout)
        self.assertNotIn('TASTE.md', self.shell().stdout)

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

    def test_legacy_taste_gets_one_nonblocking_migration_hint(self):
        (self.root / 'TASTE.md').write_text('# Taste\n\nPrefer ink on paper.\n')
        report = records.check(self.root)
        self.assertEqual(report['errors'], [])
        self.assertEqual([w['code'] for w in report['warnings']], ['taste-migration'])
        self.assertIn('DESIGN.md', report['warnings'][0]['message'])
        shell = self.shell()
        self.assertEqual(shell.returncode, 0, shell.stdout)
        self.assertIn('DESIGN.md', shell.stdout)

    def test_merged_taste_evidence_links_are_checked(self):
        (self.root / 'TASTE.md').unlink()
        (self.root / 'DESIGN.md').write_text(DESIGN + '\n## Taste and rationale\n\n[Review](missing.md)\n')
        self.assertIn(('DESIGN.md', 'broken-link'), self.codes())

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
