"""The Press: data builder and loopback server. Fictional Farm fixtures only."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
import unittest.mock
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from horsemen_core import press

SOURCE = Path(__file__).resolve().parents[1]
PNG = b'\x89PNG\r\n\x1a\n' + b'\0' * 64


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data) if isinstance(data, bytes) else path.write_text(data)


def farm(root):
    """A master with two indexed children, one unindexed folder and one escaping entry."""
    children = [{'id': 'pear', 'path': 'pear'}, {'id': 'hive', 'path': 'hive'},
                {'id': 'gone', 'path': 'gone'}, {'id': 'evil', 'path': '../outside'}]
    write(root / '.horsemen/workspace.json', json.dumps(
        {'version': 3, 'id': 'farm', 'name': 'Farm', 'owner': 'example', 'children': children}))
    write(root / 'VISION.md', '# Farm\n\nWe grow fruit.\n')
    for pid, name in (('pear', 'Pear'), ('hive', 'Hive')):
        write(root / pid / '.horsemen/product.json', json.dumps(
            {'version': 3, 'id': pid, 'name': name, 'color': '#287547'}))
        write(root / pid / 'PROGRESS.md', f'## 2026-12-02\n\n**Shipped:** {name} ships.\n')
    write(root / 'pear/assets/logo.png', PNG)
    write(root / 'pear/assets/fake.png', b'not a png')
    write(root / 'pear/assets/node_modules/dep.png', PNG)
    write(root / 'stray/.horsemen/product.json', json.dumps({'id': 'stray'}))
    write(root.parent / 'secret.png', PNG)
    os.symlink(root.parent / 'secret.png', root / 'pear/assets/link.png')
    subprocess.run(['git', 'init', '-q', root / 'pear'], check=True)
    subprocess.run(['git', '-C', root / 'pear', 'remote', 'add', 'origin',
                    'https://user:token@github.com/example/pear.git'], check=True)
    shots = root / '.horsemen/shots'
    write(shots / 'pear/home.png', PNG)
    write(shots / 'pear/copy.png', PNG)
    write(shots / 'pear/wall.png', PNG + b'w')
    write(shots / 'pear/other.png', PNG + b'o')
    write(shots / 'manifest.json', json.dumps({'pear': [
        {'url': 'https://pear.example.org/', 'kind': 'desktop', 'title': 'Pear', 'file': '.horsemen/shots/pear/home.png'},
        {'url': 'https://pear.example.org/a', 'kind': 'desktop', 'title': 'Pear', 'file': '.horsemen/shots/pear/copy.png'},
        {'url': 'https://pear.example.org/in', 'kind': 'desktop', 'title': 'Sign in', 'file': '.horsemen/shots/pear/wall.png'},
        {'url': 'https://hive.example.org/', 'kind': 'desktop', 'title': 'Hive', 'file': '.horsemen/shots/pear/other.png'},
        {'url': 'https://pear.example.org/x', 'kind': 'desktop', 'title': 'Pear', 'file': '../secret.png'},
    ]}))


class Build(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / 'farm'
        farm(self.root)
        self.data, self.files = press.build(self.root)

    def test_reads_only_indexed_children_inside_the_master(self):
        self.assertEqual([p['id'] for p in self.data['products']], ['pear', 'hive'])
        self.assertEqual(self.data['workspace']['name'], 'Farm')
        self.assertIn('We grow fruit.', self.data['workspace']['vision'])
        self.assertIn('Pear ships.', self.data['products'][0]['records']['PROGRESS'])

    def test_remote_drops_credentials(self):
        self.assertEqual(self.data['products'][0]['remote'], 'https://github.com/example/pear.git')
        self.assertNotIn('token', json.dumps(self.data))

    def test_images_skip_links_dependencies_and_wrong_bytes(self):
        self.assertEqual(self.data['products'][0]['images'], ['pear/assets/logo.png'])

    def test_shots_drop_walls_duplicates_other_products_and_escapes(self):
        shots = self.data['products'][0]['shots']
        self.assertEqual([s['file'] for s in shots], ['.horsemen/shots/pear/home.png'])
        self.assertEqual(self.files, {'pear/assets/logo.png', '.horsemen/shots/pear/home.png'})

    def test_script_cannot_close_its_tag(self):
        write(self.root / 'hive/VISION.md', '</script><script>alert(1)</script>')
        script = press.script(press.build(self.root)[0]).decode()
        self.assertNotIn('</script>', script)
        self.assertTrue(script.startswith('window.HORSEMEN_DATA = '))

    def test_one_project_needs_no_master(self):
        data, files = press.build(self.root / 'pear')
        self.assertEqual([(p['id'], p['path']) for p in data['products']], [('pear', '.')])
        self.assertEqual(files, {'assets/logo.png'})


class Serve(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / 'farm'
        farm(self.root)
        self.server = press.make_server(0, self.root, SOURCE / 'web')
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.base = f'http://127.0.0.1:{self.server.server_port}'

    def get(self, path, status=200, **headers):
        headers.setdefault('Sec-Fetch-Site', 'same-origin')
        try:
            with urlopen(Request(self.base + path, headers=headers)) as r:
                self.assertEqual(r.status, status, path)
                return r.headers, r.read()
        except HTTPError as error:
            error.close()
            self.assertEqual(error.code, status, path)
            return error.headers, b''

    def test_root_opens_the_library(self):
        with urlopen(self.base + '/') as r:
            self.assertTrue(r.url.endswith('/library/'), r.url)

    def test_every_page_and_its_files_load(self):
        import re
        from urllib.parse import urljoin
        for medium in ('home', 'gazette', 'manifesto', 'diary', 'blueprint', 'magazine', 'promo'):
            headers, page = self.get(f'/press/{medium}/')
            self.assertEqual(headers['Content-Type'], 'text/html; charset=utf-8')
            for ref in re.findall(r'(?:src|href)="([^"#?]+\.(?:js|css|webp))"', page.decode()):
                if not ref.startswith('http'):
                    self.get(urljoin(f'/press/{medium}/', ref))

    def test_fonts_come_from_the_bundle(self):
        _, body = self.get('/assets/fonts/outfit.woff2')
        self.assertEqual(body[:4], b'wOF2')

    def test_private_data_needs_this_origin(self):
        headers, body = self.get('/press/data/workspace.js')
        self.assertIn(b'Pear ships.', body)
        self.assertEqual(headers['Cross-Origin-Resource-Policy'], 'same-origin')
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.get('/press/data/workspace.js', 403, **{'Sec-Fetch-Site': 'cross-site'})
        self.get('/press/data/workspace.js', 403, **{'Sec-Fetch-Site': ''})
        self.get('/press/data/workspace.js', 403, Host='evil.example')
        self.get('/press/data/workspace.js', 403, Origin='https://evil.example')

    def test_files_are_allowlisted_images(self):
        self.get('/press/data/workspace.js')
        headers, body = self.get('/press/files/pear/assets/logo.png')
        self.assertEqual((headers['Content-Type'], body), ('image/png', PNG))
        self.assertEqual(self.get('/press/files/.horsemen/shots/pear/home.png')[1], PNG)
        for path in ('pear/assets/fake.png', 'pear/assets/link.png', 'pear/PROGRESS.md',
                     '.horsemen/workspace.json', '../secret.png', '%2e%2e/secret.png',
                     'pear/assets/node_modules/dep.png', '.horsemen/shots/pear/wall.png'):
            self.get('/press/files/' + path, 404)
        self.get('/press/files/pear/assets/logo.png', 403, **{'Sec-Fetch-Site': 'cross-site'})

    def test_no_arbitrary_files(self):
        for path in ('/press/../horsemen_core/cli.py', '/press/%2e%2e/index.html', '/press/home/missing.js',
                     '/press/sample/', '/press/promo/capture.sh', '/press/README.md', '/pyproject.toml'):
            self.get(path, 404)


class Capture(unittest.TestCase):
    def test_links_put_the_home_page_first_and_skip_tools(self):
        from horsemen_core.press_shots import links
        records = {'README': 'See https://pear.farm.test/sell and https://pear.farm.test/sell.',
                   'FEATURES': 'Try https://pear.farm.test/list, https://github.com/example/pear, '
                               'https://pear.farm.test/api/x, https://pear.farm.test/logo.png and https://docs.example.org/',
                   'VISION': 'https://vision.farm.test/ is not a source.'}
        self.assertEqual(links(records), ['https://pear.farm.test/', 'https://pear.farm.test/sell',
                                          'https://pear.farm.test/list'])
        self.assertEqual(links({}), [])

    def test_capture_needs_agent_browser(self):
        from horsemen_core import press_shots
        with (tempfile.TemporaryDirectory() as tmp, unittest.mock.patch('shutil.which', return_value=None),
              self.assertRaisesRegex(ValueError, 'agent-browser')):
            press_shots.capture(Path(tmp))


class Demo(unittest.TestCase):
    def test_demo_needs_no_master_and_serves_no_data(self):
        server = press.make_server(0, None, SOURCE / 'web')
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        base = f'http://127.0.0.1:{server.server_port}'
        # An empty script, not a 404: the page then loads the sample without a console error.
        with urlopen(Request(base + '/press/data/workspace.js', headers={'Sec-Fetch-Site': 'same-origin'})) as r:
            self.assertNotIn(b'HORSEMEN_DATA', r.read())
        with urlopen(base + '/press/sample/workspace.js') as r:
            self.assertIn(b'HORSEMEN_DATA', r.read())

    def test_cli_refuses_a_plain_folder_without_demo(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([sys.executable, '-B', str(SOURCE / 'horsemen_core'), 'press', tmp],
                                    check=False, capture_output=True, text=True, timeout=20)
            self.assertEqual(result.returncode, 2)
            self.assertIn('--demo', result.stderr)


if __name__ == '__main__':
    unittest.main()
