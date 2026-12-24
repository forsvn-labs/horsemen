"""Open every Library page in every theme, at desktop and phone width.

Run: python3 -B scripts/test_library_e2e.py --output DIR [--root WORKSPACE]   (needs agent-browser)
Without --root it reads the fictional Farm sample. Each page must draw one h1 without script
errors, sideways scrolling, dead inside links or low text contrast.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from horsemen_core.press import make_server

THEMES = re.findall(r"id: '(\w+)'", (ROOT / 'web/library/themes.js').read_text())
WIDTHS = {1440: 900, 390: 844}
WALK = r'''(async () => {
  const L = Library, bad = [], errors = []; let pages = 0;
  addEventListener('error', e => errors.push(String(e.message)), true); addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  document.startViewTransition = undefined;
  if (!!L.demo !== DEMO) return JSON.stringify({ pages: 0, bad: [], errors: ['the page shows ' + (L.demo ? 'the sample' : 'a workspace') + ', not what was asked for'] });
  const rgb = c => { const m = c.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0]; return c.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const light = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const over = (a, b) => a.slice(0, 3).map((v, i) => v * a[3] + b[i] * (1 - a[3])).concat(1);
  const ground = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3]) stack.push(c); if (c[3] === 1) break; } return stack.reverse().reduce((b, a) => over(a, b), [255, 255, 255, 1]); };
  const contrast = where => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = new Set();
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement; if (!walk.currentNode.data.trim() || seen.has(el) || el.closest('svg,script,noscript,dialog,.sr,.skip,.art,.specimen,#say,[aria-hidden=true]')) continue; seen.add(el);
      const s = getComputedStyle(el); if (s.visibility === 'hidden' || !el.getClientRects().length) continue;
      const bg = ground(el), fg = over(rgb(s.color), bg), a = light(fg), b = light(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), size = parseFloat(s.fontSize), big = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
      if (ratio < (big ? 3 : 4.5)) bad.push(where + ' contrast ' + ratio.toFixed(2) + ' ' + el.tagName + '.' + el.className + ' "' + walk.currentNode.data.trim().slice(0, 30) + '"');
      if (size < 11.5) bad.push(where + ' text ' + size + 'px ' + el.tagName + '.' + el.className);
    }
  };
  const sideways = route => { if (document.documentElement.scrollWidth > innerWidth) { const wide = [...document.querySelectorAll('#stage *')].find(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.table-wrap,.diagram-canvas,pre,svg,.contents ol,.tabs')); bad.push(route + ' scrolls sideways: ' + wide?.tagName + '.' + wide?.className); } };
  const drawn = async key => { for (let i = 0; i < 200; i++) { if (document.body.dataset.at === key) return true; await new Promise(r => setTimeout(r, 10)); } return false; };
  const routes = ['#/', ...L.all.flatMap(p => [...(p.workspace ? [] : [L.href(p)]), ...p.docs.map(d => L.href(p, d))])].slice(0, LIMIT);
  for (const route of routes) {
    location.hash = route; if (!await drawn(location.hash || '#/')) { bad.push(route + ' did not draw'); continue; }
    pages++; const h1 = document.querySelectorAll('#stage h1');
    if (h1.length !== 1 || !h1[0].textContent.trim()) bad.push(route + ' has ' + h1.length + ' h1');
    sideways(route);
    for (const a of document.querySelectorAll('#stage a[href^="#/"]')) { const [id, key] = a.getAttribute('href').slice(2).split('/').map(decodeURIComponent), p = id ? L.find(id) : L.workspace; if (!p || (key && !p.docs.some(d => d.key === key))) bad.push(route + ' dead link ' + a.getAttribute('href')); }
    if (document.querySelector('#stage a[href*="library.invalid"]')) bad.push(route + ' has an unresolved link');
    // Any prose can hold inline code. The sample has little, so put some in every kind of text.
    for (const e of document.querySelectorAll('#stage :is(.prose p,.prose li,.lede,dd,.job,.held)')) e.append(Object.assign(document.createElement('code'), { textContent: 'code' }));
    // Real documents hold long file names, quotations and very long pages. The sample has none of them.
    for (const e of document.querySelectorAll('#stage .prose:not([data-none] *)')) e.insertAdjacentHTML('beforeend', '<ul><li class="entry"><strong><a href="#/">scripts/check_the_long_external_name.py</a></strong><span>checks every internationalized project.</span></li></ul><blockquote><p>A <strong>quotation</strong>.</p></blockquote>');
    document.querySelector('#stage .body')?.insertAdjacentHTML('beforeend', '<div style="height:20000px"></div>');
    sideways(route);
    contrast(route);
  }
  const dress = document.documentElement.dataset.theme; if ((await fetch('themes/' + dress + '.js')).ok && !L.hooks[dress]) bad.push('/ the theme script did not run');
  const kinds = new Map(); for (const b of bad) { const [at, ...what] = b.split(' '), k = what.join(' '); kinds.set(k, [...(kinds.get(k) || []), at]); }
  return JSON.stringify({ pages, bad: [...kinds].slice(0, 30).map(([k, at]) => k + '  on ' + at.length + ', first ' + at[0]), errors });
})()'''


def walk(base, width, themes, output, limit, demo):
    """One browser for each width reads every theme, because starting a browser costs more than a walk."""
    session = f'library-{os.getpid()}-{width}'

    def browser(*args, timeout=90):
        return subprocess.check_output(['agent-browser', '--session', session, *args], text=True, timeout=timeout,
                                       stderr=subprocess.DEVNULL).strip()

    def read(theme):
        browser('open', f'{base}/library/?theme={theme}{demo}')
        browser('eval', 'window.walk = null; void ' + WALK.replace('LIMIT', str(limit)).replace('DEMO', 'true' if demo else 'false') + '.then(r => window.walk = r, e => window.walk = JSON.stringify({ pages: 0, bad: [], errors: [String(e)] }))')
        # One long eval would hit the browser tool's own time limit on a busy computer.
        for _ in range(180):
            if (answer := json.loads(browser('eval', 'window.walk'))):
                browser('eval', "location.hash='#/'")
                browser('screenshot', str(output / f'{theme}-{width}.png'))
                return json.loads(answer)
            time.sleep(.5)
        return {'pages': 0, 'bad': ['the walk did not finish'], 'errors': []}
    failed = total = 0
    try:
        for attempt in range(3):  # A busy computer can refuse the first start.
            try:
                browser('set', 'viewport', str(width), str(WIDTHS[width]))
                break
            except subprocess.SubprocessError:
                if attempt == 2:
                    raise
                time.sleep(5)
        browser('open', f'{base}/library/?{demo}')  # An old first visit makes every newest day show its "New" badge.
        browser('eval', "localStorage.setItem('horsemen.library.v1', JSON.stringify({ since: '2000-01-01' }))")
        for theme in themes:
            try:
                result = read(theme)
            except (subprocess.SubprocessError, ValueError) as error:
                result = {'pages': 0, 'bad': [f'the browser stopped: {type(error).__name__}'], 'errors': []}
            problems = result['errors'] + result['bad']
            total += result['pages']
            failed += bool(problems) or not result['pages']
            print(f"{'FAIL' if problems else 'ok  '} {theme} {width}: {result['pages']} pages" + ''.join(f'\n     {p}' for p in problems), flush=True)
    finally:
        subprocess.run(['agent-browser', '--session', session, 'close'], capture_output=True, timeout=90)
    return failed, total


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--root', type=Path)
    parser.add_argument('--limit', type=int, default=60, help='Pages for each theme and width')
    parser.add_argument('--theme', action='append', choices=THEMES)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    server = make_server(0, args.root, ROOT / 'web')
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base, demo, themes = f'http://127.0.0.1:{server.server_port}', '' if args.root else '&demo', args.theme or THEMES
    try:
        with ThreadPoolExecutor(len(WIDTHS)) as pool:
            results = list(pool.map(lambda width: walk(base, width, themes, args.output, args.limit, demo), WIDTHS))
    finally:
        server.shutdown()
        server.server_close()
    failed, total = (sum(column) for column in zip(*results))
    print(f'{total} pages in {len(themes)} themes and {len(WIDTHS)} widths. {failed} runs failed.')
    return 1 if failed else 0


if __name__ == '__main__':
    raise SystemExit(main())
