"""Only links actually present in a loaded source authorize document reads."""
import unittest
from horsemen_core.gui_links import connections

class LinkTests(unittest.TestCase):
    def test_relative_links_deduplicate_and_exclude_code_and_unsafe_urls(self):
        links=connections('[Study](docs/study.md) [Again](docs/study.md)\n[x](javascript:alert(1))\n```md\n[Example](fake.md)\n```\n`[inline](fake2.md)`','USAGE.md','example/alpha','a'*40)
        self.assertEqual(len(links),1);self.assertEqual(links[0]['path'],'docs/study.md')
        self.assertEqual(links[0]['kind'],'document')
    def test_parent_paths_external_links_attachments_and_anchors(self):
        links=connections('[Parent](../VISION.md) [Outside](../../outside.md) [Drive](https://docs.google.com/document/d/example) ![Shot](proof.png) [Self](#heading)','project/USAGE.md','example/alpha','a'*40)
        self.assertEqual([l['kind'] for l in links],['document','external','attachment'])
        self.assertEqual(links[0]['path'],'VISION.md')
