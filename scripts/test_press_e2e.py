"""Open every Press page in a browser: the fictional Farm demo and a disposable fictional master.

Run: python3 -B scripts/test_press_e2e.py --output DIR   (needs agent-browser)
"""
import argparse
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import threading
import zlib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from horsemen_core.press import make_server

MEDIA = ('gazette', 'manifesto', 'diary', 'blueprint', 'magazine')
# Installed before every page script: uncaught errors, rejected promises and failed resource loads.
TRAP = ("window.__errors=[];addEventListener('error',e=>__errors.push(String(e.message||(e.target&&(e.target.src||e.target.href))"
        "||'resource')),true);addEventListener('unhandledrejection',e=>__errors.push(String(e.reason)));")


def png(width=8, height=8, rgb=(40, 117, 71)):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    rows = b''.join(b'\0' + bytes(rgb) * width for _ in range(height))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


def master(root):
    (root / '.horsemen').mkdir(parents=True)
    (root / '.horsemen/workspace.json').write_text(json.dumps({
        'version': 3, 'id': 'east', 'name': 'East', 'owner': 'orchard',
        'children': [{'id': 'pear', 'path': 'pear'}]}))
    (root / 'VISION.md').write_text('# East\n\n## Our mission\n\nWe connect farms to market sellers.\n')
    repo = root / 'pear'
    (repo / '.horsemen').mkdir(parents=True)
    (repo / 'assets').mkdir()
    (repo / 'assets/stall.png').write_bytes(png())
    (repo / '.horsemen/product.json').write_text(json.dumps({'version': 3, 'id': 'pear', 'name': 'Pear', 'color': '#287547'}))
    (repo / 'PROGRESS.md').write_text('# Progress\n\n## 2026-12-02\n\n**Shipped:** Sellers share a price board before the market opens.\n\n'
                                      '**For people:** One link replaces six phone calls.\n\n**Next:** Ask stall owners to check prices.\n\n'
                                      '**Blocked:** Waiting for the winter price list.\n\n**Proof:** [Try it](FEATURES.md#share-a-board)\n')
    (repo / 'FEATURES.md').write_text('# Features\n\n## Features\n\n### Share a board\n\n1. Open the board.\n2. Select **Share**.\n\n**Result:** Sellers see prices.\n')
    (repo / 'VISION.md').write_text('# Vision\n\n## Who we serve\n\nMarket sellers.\n\n## Our mission\n\nFair prices at dawn.\n')
    (repo / 'ANATOMY.md').write_text('# Anatomy\n\n## Stack\n\n| ID | Version | Job | Source |\n| --- | --- | --- | --- |\n| `runtime:node` | 22 | Board | [App](app.js) |\n')
    subprocess.run(['git', 'init', '-q', str(repo)], check=True)
    subprocess.run(['git', '-C', str(repo), 'remote', 'add', 'origin', 'https://github.com/orchard/pear.git'], check=True)


def browser(*args):
    if args[0] == 'click':
        browser('scrollintoview', args[1])
    return subprocess.check_output(['agent-browser', '--session', f'press-{os.getpid()}', *args],
                                   text=True, timeout=55).strip()


def check(condition):
    browser('wait', '--fn', condition)


def truthy(expression, label):
    result = browser('eval', expression)
    assert result == 'true', f'{label}: {result}'


def page(url, name, width, output):
    browser('open', url)
    ready = "document.fonts.status === 'loaded' && document.body.innerText.length > 200"
    check(ready if name == 'promo' else 'window.Press && ' + ready)
    browser('wait', '400')
    truthy('document.documentElement.scrollWidth <= innerWidth', f'{name} {width}px overflow')
    errors = json.loads(browser('eval', 'window.__errors || []'))
    assert errors == [], f'{name} {width}px: {errors}'
    browser('screenshot', str(output / f'{name}-{width}.png'))


def demo(base, width, output):
    browser('set', 'viewport', str(width), '900' if width == 1440 else '844')
    page(f'{base}/press/home/?demo', 'home', width, output)
    page(f'{base}/press/gazette/?demo', 'morning', width, output)
    for medium in MEDIA:
        page(f'{base}/press/{medium}/?demo&p=pear', medium, width, output)
    page(f'{base}/press/promo/', 'promo', width, output)
    if width != 1440:
        return
    browser('open', f'{base}/press/gazette/?demo&p=pear')
    check('document.querySelector("[data-read]")')
    browser('eval', 'localStorage.clear()')
    browser('open', f'{base}/press/gazette/?demo&p=pear')
    check('document.querySelector("[data-read]")')
    browser('click', '[data-read]')
    check('document.querySelector("[data-read]").getAttribute("aria-pressed") === "true"')
    truthy('Press.isRead(document.querySelector("[data-read]").dataset.read)', 'read mark saved')
    truthy('document.querySelector("[data-read]").closest("article").classList.contains("read")', 'crossed out')
    browser('click', '.press-next')
    check("location.pathname !== '/press/gazette/' || location.hash !== ''")
    truthy('new URLSearchParams(location.search).has("demo")', 'next unread keeps demo')
    browser('open', f'{base}/press/diary/?demo&p=pear')
    check('document.querySelector(".press-closet")')
    browser('press', '/')
    check('!document.querySelector(".press-pop").hidden')


def private(base, output):
    browser('set', 'viewport', '1440', '900')
    page(f'{base}/press/home/', 'master-home', 1440, output)
    truthy('!Press.demo && Press.DATA.workspace.name === "East"', 'workspace data')
    truthy('Press.DATA.products[0].images[0] === "pear/assets/stall.png"', 'image listed')
    truthy('fetch(Press.image(Press.DATA.products[0].images[0])).then(r => r.ok && r.headers.get("content-type") === "image/png")',
           'image served')
    truthy('fetch("/press/files/pear/PROGRESS.md").then(r => r.status === 404)', 'records are not files')
    for medium in MEDIA:
        page(f'{base}/press/{medium}/?p=pear', f'master-{medium}', 1440, output)


def serve(root):
    server = make_server(0, root, ROOT / 'web')
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    out = parser.parse_args().output
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        master(Path(temp))
        servers = [serve(None), serve(Path(temp))]
        (Path(temp) / 'trap.js').write_text(TRAP)
        browser('open', '--init-script', str(Path(temp) / 'trap.js'))
        try:
            for width in (1440, 390):
                demo(f'http://127.0.0.1:{servers[0].server_port}', width, out)
                print(f'demo {width}px passed', flush=True)
            private(f'http://127.0.0.1:{servers[1].server_port}', out)
            print('master passed')
        finally:
            for server in servers:
                server.shutdown()
                server.server_close()
            browser('close')
