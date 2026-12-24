"""Exercise the local catalogue with disposable, fictional Git checkouts."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from datetime import date, timedelta

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from horsemen_core.gui import ScanState, make_server
from horsemen_core.session_reader import WorkspaceReader


def fixture(root, name, workspace, color, old=False):
    repo = root / name.lower()
    (repo / '.horsemen').mkdir(parents=True)
    subprocess.run(['git', 'init', '-q', str(repo)], check=True)
    subprocess.run(['git', '-C', str(repo), 'remote', 'add', 'origin',
                    f'https://github.com/orchard/{repo.name}.git'], check=True)
    (repo / '.horsemen/product.json').write_text(json.dumps({
        'version': 3, 'name': name, 'id': repo.name, 'color': color,
        'workspace': {'id': workspace, 'name': workspace.title(), 'owner': 'orchard'}}))
    (repo / 'VISION.md').write_text('# Vision\n## Our mission\nWe help market sellers compare prices before the first customers arrive.')
    (repo / 'ANATOMY.md').write_text('''# Anatomy
## How it connects
```mermaid
flowchart LR
  Seller -->|set price| Board
  Board -->|publish| Market
```
## Stack
- **Browser:** Shows a live price board.
## Accounts
- **market:** Produce team
''')
    if old:
        (repo / 'USAGE.md').write_text('# Usage\n## Print a label\nSelect Print.')
        (repo / 'PROGRESS.md').write_text('Next action: Compare prices.\n## Shipping\n- Labels.\n## Shipped\n- 2026-01-10: Printed the first price labels.')
        return
    (repo / 'PROGRESS.md').write_text(f'''# Progress
## {date.today()}
**Shipped:** Sellers can share a board before the market opens.
**For people:** A single link replaces six phone calls.
**Next:** Ask the stall owners to check the prices.
**Blocked:** Waiting for the winter price list.
**Proof:** [Release](CHANGELOG.md) · [Try it](FEATURES.md#share-a-board)

### Open work
- Print the winter labels.
- Ask for a second stall.

## {date.today() - timedelta(days=1)}
**Shipped:**

- Updated prices now appear in the morning digest.
- Internal: the **price import** runs each hour and
  keeps the [old prices](README.md).

**For people:** Shops can check prices from home.
**Next:** Publish the board.
**Blocked:** None
**Proof:** [Release](CHANGELOG.md)
''')
    (repo / 'FEATURES.md').write_text('''# Playbook
## Start
Sign in with your seller account.
## Features
### Share a board
1. Open the morning price board.
2. Select Share and copy the link.

**Result:** Anyone on your team can see today’s prices.

**Example:** ![Morning board](docs/screenshots/share.svg)

**Tip:** Pin the link in your team chat.

**Limits:** Only sellers can change prices.
''')
    (repo / 'docs/screenshots').mkdir(parents=True)
    (repo / 'docs/screenshots/share.svg').write_text('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 190">
<rect width="440" height="190" fill="#F7F5EB"/><g font-family="sans-serif" font-size="19">
<text x="24" y="44" font-weight="bold">Morning board</text><path d="M24 60H416" stroke="black"/>
<text x="24" y="105">Conference pears</text><text x="340" y="105">$2.25</text>
<rect x="24" y="128" width="94" height="42"/><text x="46" y="155" fill="white">Share</text></g></svg>''')
    (repo / 'DESIGN.md').write_text('# Design\n## Surface map\n[Board](BINARY.md#market)')
    (repo / 'CHANGELOG.md').write_text('# Releases\n## Unreleased\nMorning board.')
    (repo / 'README.md').write_text('# Market\nOpen the board.')
    assets = ['# Binary\n## Assets']
    for index, title in enumerate(['Market prices', 'Seller interviews', 'Board layout']):
        store, locator = ('drive', {'fileId': f'fruit{index}'}) if index < 2 else ('doop', {'canvasId': 'market'})
        assets.append(f'''### {['market','research','board'][index]}
- **Title:** {title}
- **Store:** {store}
- **Locator:** `{json.dumps(locator)}`
- **Kind:** {['sheet','doc','canvas'][index]}
- **Owner:** Produce team
- **Account:** market
- **Access:** team
- **Purpose:** Set morning prices.
- **Used by:** [Share a board](FEATURES.md#share-a-board)
- **Verified:** {date.today() - timedelta(days=45 * index)}
- **Revision:** `7`
''' + ('- **Pinned:** `7`' if index == 2 else ''))
    (repo / 'BINARY.md').write_text('\n'.join(assets))


def browser(*args):
    # A person scrolls to a control before they click it; agent-browser 0.41 refuses clicks outside the viewport.
    if args[0] == 'click':
        browser('scrollintoview', args[1])
    return subprocess.check_output(['agent-browser', '--session', f'catalog-{os.getpid()}', *args],
                                   text=True, timeout=55).strip()


def check(condition):
    browser('wait', '--fn', condition)


def exercise(url, width, output):
    def capture(page):
        check("document.fonts.status === 'loaded'")
        assert browser('eval', 'document.documentElement.scrollWidth <= innerWidth') == 'true', page
        browser('screenshot', '--full', str(output / f'{page}-{width}.png'))

    browser('set', 'viewport', str(width), '960' if width == 1440 else '844')
    browser('open', url)
    check("document.querySelector('[data-workspace]')")
    capture('home')
    browser('click', '[data-workspace]')
    check("document.querySelector('[data-filter=all]')")
    browser('click', '[data-filter=all]')
    check("document.querySelectorAll('.product-row').length === 2")
    assert 'Plum' not in browser('get', 'text', '#catalog')
    assert 'We connect farms' in browser('get', 'text', '#catalog')
    capture('workspace')
    browser('click', '.shared [data-record=vision]')
    check("document.querySelector('.vision') && document.body.innerText.includes('We connect farms')")
    browser('click', '.trail [data-workspace]')
    check("document.querySelector('[data-filter=blocked]')")
    browser('click', '[data-filter=blocked]')
    check("document.querySelectorAll('.product-row').length === 1")
    browser('click', '.product-row')
    check("document.querySelector('.record-grid')")
    capture('product')
    browser('click', 'nav [data-record=progress]')
    check("document.querySelector('.day')")
    check("document.querySelector('.day .prose h3').textContent === 'Open work' && document.querySelectorAll('.day:first-of-type .prose li').length === 2")
    # A day with several outcomes shows them as a list, not as one long heading.
    outcomes = json.loads(json.loads(browser('eval', "JSON.stringify([...document.querySelectorAll('.day:nth-of-type(2) .outcomes li')].map(x => x.textContent))")))
    assert outcomes == ['Updated prices now appear in the morning digest.', 'Internal: the price import runs each hour and keeps the old prices.'], outcomes
    assert browser('get', 'text', '.day:first-of-type h2') == 'Sellers can share a board before the market opens.'
    check("!document.body.innerText.includes('###')")
    capture('diary')
    browser('click', '.day a[href*="share-a-board"]')
    check("location.hash === '#share-a-board' && document.querySelector('.task img')")
    capture('features')
    browser('click', 'nav [data-record=anatomy]')
    check("document.querySelector('.diagram svg')")
    capture('anatomy')
    browser('click', 'nav [data-record=binary]')
    check("document.querySelectorAll('.asset').length === 3")
    capture('binary')
    browser('click', '[data-stale]')
    check("document.querySelectorAll('.asset').length === 1 && document.querySelector('.asset').innerText.includes('Stale')")
    browser('click', '[data-copy]')
    check("document.querySelector('[data-copy]').innerText.includes('Copied')")
    browser('click', '.trail [data-workspace]')
    check("document.querySelectorAll('.product-row').length === 1")
    browser('open', url + '/orchard/peach?record=usage')
    check("document.body.innerText.includes('horsemen migrate')")
    assert 'Print a label' not in browser('get', 'text', '#catalog')
    capture('legacy')
    browser('open', url + '/orchard/pear?record=structure')
    check("document.querySelector('.record-grid')")
    assert not json.loads(browser('eval', "!!document.querySelector('script[src*=\"canvas\"], .diagram')"))
    browser('open', url + '/orchard/~west')
    check("document.body.innerText.includes('unavailable')")
    assert 'Pear' not in browser('get', 'text', '#catalog')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    out = parser.parse_args().output
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        fixture(root, 'Pear', 'east', '#f4442b')
        fixture(root, 'Peach', 'east', '#1948ce', old=True)
        fixture(root, 'Plum', 'west', '#ffcb19')
        (root / '.horsemen').mkdir()
        (root / '.horsemen/workspace.json').write_text(json.dumps({
            'version':3, 'id':'east', 'name':'East', 'owner':'orchard', 'timezone':'UTC',
            'children':[{'id':slug, 'path':slug, 'github':f'orchard/{slug}'} for slug in ('pear','peach')]}))
        (root / 'VISION.md').write_text('# Vision\n## Our mission\nWe connect farms to market sellers.')
        server = make_server(0, ScanState(WorkspaceReader(root)), ROOT / 'web')
        server.state.scan_sync()
        legacy = next(p for p in server.state.snapshot()['projects'] if p['name'] == 'Peach')
        assert 'Print a label' not in json.dumps(server.state.load_project(legacy['id']))
        assert not (root / '.horsemen/rollup.md').exists()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for width in [1440, 390]:
                exercise(f'http://127.0.0.1:{server.server_port}', width, out)
                print(f'{width}px passed')
        finally:
            server.shutdown()
            server.server_close()
            browser('close')
