import json
import threading
import unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from horsemen_core.gui import ScanState, make_server

class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.server=make_server(0,ScanState(None),Path(__file__).resolve().parents[1]/'web')
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start();self.base='http://127.0.0.1:'+str(self.server.server_port)
    def tearDown(self): self.server.shutdown();self.server.server_close();self.thread.join()
    def test_host_origin_and_session_boundaries(self):
        for headers in [{},{'X-Horsemen-Session':'bad'},{'X-Horsemen-Session':self.server.session,'Origin':'https://evil.example'},{'X-Horsemen-Session':self.server.session,'Host':'evil.example'}]:
            with self.assertRaises(HTTPError) as err:urlopen(Request(self.base+'/api/status',headers=headers))
            self.assertEqual(err.exception.code,403);err.exception.close()
        r=urlopen(Request(self.base+'/api/status',headers={'X-Horsemen-Session':self.server.session}));self.assertEqual(json.load(r)['phase'],'idle');self.assertEqual(r.headers['Cache-Control'],'no-store')
    def test_no_arbitrary_files(self):
        with self.assertRaises(HTTPError) as e:urlopen(self.base+'/../BRAIN.md')
        self.assertEqual(e.exception.code,404);e.exception.close()
    def test_page_files_are_served(self):
        import re
        page=urlopen(self.base+'/').read().decode()
        paths=set(re.findall(r'(?:src|href)="(/[^"#]+)',page))
        self.assertIn('/markdown.js',paths);self.assertIn('/viewer.js',paths)
        for path in paths:self.assertEqual(urlopen(self.base+path).status,200,path)
    def test_many_page_files_load_at_once(self):
        # A browser opens several connections for the page files. A refused one leaves the page without a script.
        from concurrent.futures import ThreadPoolExecutor
        def get(path):
            with urlopen(self.base+path,timeout=10) as r:r.read();return r.status
        with ThreadPoolExecutor(32) as pool:results=list(pool.map(get,['/','/viewer.js','/catalog.css','/catalog.js']*40))
        self.assertEqual(set(results),{200})
    def test_bundled_assets_only(self):
        r=urlopen(self.base+'/assets/fonts/outfit.woff2');self.assertEqual(r.headers['Content-Type'],'font/woff2');self.assertTrue(r.read(4)==b'wOF2')
        # Wallpapers for sign-in, loading and workspace headers ship with the local viewer too.
        for name in ['ridge-wide','ridge-tall','banner-wide','banner-tall']:
            r=urlopen(self.base+f'/assets/wall/{name}.webp');self.assertEqual(r.headers['Content-Type'],'image/webp',name);self.assertEqual(r.read(12)[8:],b'WEBP',name)
        for path in ['/assets/%2e%2e/app.js','/assets/%2e%2e/%2e%2e/BRAIN.md','/assets/fonts/missing.woff2','/assets/fonts/','/assets/fonts/outfit.woff2/..','/assets//etc/passwd','/assets/..%2f..%2fBRAIN.md']:
            with self.assertRaises(HTTPError) as e:urlopen(self.base+path)
            self.assertEqual(e.exception.code,404,path);e.exception.close()

if __name__=='__main__':unittest.main()
