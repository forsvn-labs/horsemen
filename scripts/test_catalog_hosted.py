"""Run the real Worker locally against an in-memory GitHub App installation."""
import argparse
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
from pathlib import Path
import secrets
import signal
import subprocess
import tempfile
import threading
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from test_catalog_e2e import ROOT, browser, check, fixture


class Installation(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, value, status=200):
        data = json.dumps(value).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path == '/graphql':
            return self.graphql()
        assert self.path == '/login/oauth/access_token'
        self.reply(dict(access_token='fictional', expires_in=3600))

    def graphql(self):
        """The Worker's first-visit discovery read. A repository GitHub refuses comes back as null."""
        assert self.headers.get('Authorization') == 'Bearer fictional'
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        paths = re.findall(r'f(\d+):file\(path:"([^"]+)"\)', body['query'])
        data = {}
        self.server.batches.append([])
        for i in range(len(body['variables']) // 2):
            name = body['variables'][f'n{i}']
            self.server.batches[-1].append(name)
            self.server.scanned.append(name)
            files = self.server.files[name]
            if name in self.server.fail_once:
                data[f'r{i}'] = None
                continue
            commit = dict(oid='a'*40)
            for j, path in paths:
                blob = files.get(path)
                commit[f'f{j}'] = None if blob is None else dict(mode=0o100644, type='blob', oid=hashlib.sha1(blob).hexdigest(),
                    object=dict(byteSize=len(blob), **(dict(text=blob.decode(), isBinary=False, isTruncated=False) if j == '0' else {})))
            data[f'r{i}'] = dict(defaultBranchRef=dict(name='main', target=commit))
        self.reply(dict(data=data))

    def do_GET(self):
        url = urlsplit(self.path)
        path, q = url.path, parse_qs(url.query)
        if path == '/login/oauth/authorize':
            self.send_response(302)
            self.send_header('Location', q['redirect_uri'][0] + '?code=test&state=' + q['state'][0])
            self.end_headers()
            return
        if self.headers.get('Authorization') != 'Bearer fictional':
            return self.reply({}, 404)
        if path == '/user':
            return self.reply(dict(login='seller'))
        if path == '/user/installations':
            return self.reply(dict(installations=[dict(id=7, account=dict(login='orchard'))]))
        if path == '/user/installations/7/repositories':
            self.server.listings += 1
            return self.reply(dict(repositories=[
                dict(id=i, full_name=f'orchard/{name}', default_branch='main', private=True,
                     pushed_at=self.server.pushed.get(name, '2026-12-01T00:00:00Z'))
                for i, name in enumerate(self.server.files, 1)]))
        _, _, owner, name, resource = path.split('/', 4)
        assert owner == 'orchard'
        files = self.server.files[name]
        if resource == 'commits/main':
            self.server.commits.append(name)
            self.server.scanned.append(name)
            if name in self.server.fail_once:
                self.server.fail_once.remove(name)
                return self.reply({},429)
            return self.reply(dict(sha='a'*40, commit=dict(tree=dict(sha='b'*40))))
        if resource == 'git/trees/' + 'b'*40:
            return self.reply(dict(tree=[dict(path=p, type='blob', mode='100644', size=len(data),
                                              sha=hashlib.sha1(data).hexdigest()) for p, data in files.items()]))
        for p, data in files.items():
            sha = hashlib.sha1(data).hexdigest()
            if resource == 'git/blobs/' + sha or resource == 'contents/' + p:
                if resource.startswith('contents/'):
                    assert q['ref'] == ['a'*40]
                self.server.reads.append((name,p))
                return self.reply(dict(sha=sha, type='file', size=len(data), encoding='base64',
                                       content=base64.b64encode(data).decode()))
        self.reply({}, 404)


def exercise(url, server, output):
    browser('open', url)
    browser('set','viewport','1440','960')
    browser('screenshot',str(output / 'signin-1440.png'))
    browser('click', 'a[href="/auth/login"]')
    check("document.querySelectorAll('.workspace-row').length === 2")
    # A first visit reads every repository in one batch: no per-repository reads.
    assert server.reads == [] and server.commits == [] and len(server.batches) == 1, (server.reads, server.commits, server.batches)
    browser('screenshot',str(output / 'workspaces-1440.png'))
    # A new push makes discovery read that repository again; GitHub then refuses once.
    server.pushed['peach'] = '2026-12-02T00:00:00Z'
    server.fail_once.add('peach')
    browser('click', 'a[href="/orchard/~east"]')
    check("document.querySelectorAll('.product-row').length === 1 && document.querySelector('[data-rescan]')")
    # The notice names the repository, so a person knows which one to correct.
    assert browser('get','text','.error-row [role=status]').startswith('orchard/peach: GitHub denied access'), browser('get','text','.error-row')
    assert 'horsemen migrate' not in browser('get','text','#catalog')
    reads = server.reads.count(('pear','PROGRESS.md'))
    browser('click','[data-rescan]')
    check("document.querySelectorAll('.product-row').length === 2")
    assert reads == server.reads.count(('pear','PROGRESS.md')) == 1
    assert not any(name == 'peach' and p.endswith('.md') for name,p in server.reads)
    assert 'Plum' not in browser('get','text','#catalog')
    assert not any(name == 'plum' and p != '.horsemen/product.json' for name,p in server.reads)
    browser('click', 'a[href="/orchard/pear"]')
    check("document.querySelector('.record-grid')")
    browser('click', 'nav [data-record=features]')
    check("document.querySelector('.preview button')")
    assert not any(p.endswith('.svg') for _,p in server.reads)
    assert '/blob/' + 'a'*40 + '/FEATURES.md' in browser('get','attr','.title a','href')
    browser('click', '.preview button')
    check("document.querySelector('.preview img')")
    browser('open',url + '/orchard/~west')
    check("document.querySelectorAll('.product-row').length === 1")
    assert 'Plum' in browser('get','text','#catalog') and 'Pear' not in browser('get','text','#catalog')
    reload_without_reads(url, server)
    print('Hosted discovery, isolation, pinned evidence, explicit image access and saved discovery passed')


def reload_without_reads(url, server):
    """A reload shows the saved discovery and reads only repositories with a new push."""
    def reload():
        listings, scanned = server.listings, len(server.scanned)
        browser('open', url + '/')
        check("document.querySelectorAll('.workspace-row').length === 2")
        for _ in range(100):
            if server.listings > listings:
                break
            time.sleep(.05)
        time.sleep(.5)
        return server.scanned[scanned:]
    assert reload() == []
    server.pushed['pear'] = '2026-12-03T00:00:00Z'
    assert reload() == ['pear']
    assert reload() == []


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--port', type=int, default=8797)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp, ThreadingHTTPServer(('127.0.0.1',0), Installation) as server:
        root = Path(temp)
        fixture(root, 'Pear','east','#f4442b')
        fixture(root, 'Peach','east','#1948ce',old=True)
        fixture(root, 'Plum','west','#ffcb19')
        server.files = {repo.name:{p.relative_to(repo).as_posix():p.read_bytes() for p in repo.rglob('*')
                                  if p.is_file() and '.git' not in p.parts} for repo in root.iterdir()}
        server.reads = []
        server.fail_once = set()
        server.pushed = {}
        server.commits = []
        server.scanned = []
        server.batches = []
        server.listings = 0
        threading.Thread(target=server.serve_forever, daemon=True).start()
        github = f'http://127.0.0.1:{server.server_port}'
        origin = f'http://localhost:{args.port}'
        command = ['node_modules/.bin/wrangler', 'dev', '--local', '--port', str(args.port), '--ip', '127.0.0.1',
                   '--local-upstream', f'localhost:{args.port}', '--show-interactive-dev-session=false',
                   '--persist-to', str(root/'state')]
        for k,v in dict(GITHUB_API=github,GITHUB_WEB=github,GITHUB_CLIENT_ID='Iv1.fictional',
                        GITHUB_CLIENT_SECRET='fictional',GITHUB_APP_SLUG='horsemen-test',
                        SESSION_KEY=base64.b64encode(secrets.token_bytes(32)).decode()).items():
            command.extend(['--var',f'{k}:{v}'])
        dev = subprocess.Popen(command,cwd=ROOT/'worker',start_new_session=True,stdout=subprocess.DEVNULL)
        try:
            for _ in range(100):
                if dev.poll() is not None:
                    raise RuntimeError('Wrangler exited')
                try:
                    with urlopen(origin+'/healthz',timeout=2) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(.2)
            else:
                raise RuntimeError('Worker did not start')
            exercise(origin,server,args.output)
        finally:
            if dev.poll() is None:
                os.killpg(dev.pid,signal.SIGTERM)
                dev.wait(timeout=10)
            server.shutdown()
            browser('close')
