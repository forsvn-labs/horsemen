/* Run: node --test tests/test_press.cjs  (fictional fixtures only; this repository is public) */
const test = require('node:test'), assert = require('node:assert');
const store = {}, listeners = {};
Object.assign(globalThis, {
  addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, matchMedia: () => ({ matches: false }),
  window: globalThis, location: { search: '?p=pear' },
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
  document: { dispatchEvent() {}, addEventListener() {} }, CustomEvent: class {},
  HORSEMEN_DATA: { workspace: { name: 'Farm', owner: 'example', vision: '' }, imageRoot: '', products: [{
    id: 'pear', name: 'Pear', color: '#287547', images: [], records: {
      PROGRESS: '# Progress\n\n## 2026-12-02\n\n**Shipped:** Growers list pears in one tap. More text.\n\n**For people:** Faster.\n\n**Next:** Photos.\n\n**Blocked:** None\n\n**Proof:** [PR #2](https://example.com)\n\n## 2026-12-01\n\n**Shipped:**\n- One\n- Two\n\n**Next:** Not recorded\n\n**Blocked:** Payment account\n\n```\n## 2000-01-01 inside a fence\n```\n\n## 2026-11-30\n\n**Shipped:** Not recorded\n',
      FEATURES: '# Features\n\n## Features\n\n### List a pear\n\n1. Open the app.\n2. Tap **Sell**.\n\n**Result:** It is listed.\n\n**Tip:** Add a photo.\n',
      CHANGELOG: '# Changelog\n\n## [1.0.0] - 2026-12-02\n\n### Added\n\n- Listing\n- Search\n',
      DECISIONS: '# Decisions\n\n## 2026-12-01 — Sell only pears\n\n- **Status:** decided\n- **By:** the owner\n',
      VISION: '# Vision\n\n## Who we serve\n\nGrowers.\n\n## Our mission\n\nSell locally.\n',
    }, shots: [
      { url: 'https://pear.example.org/', kind: 'desktop', title: 'Pear', file: 'pear/shots/home.png' },
      { url: 'https://pear.example.org/sell', kind: 'desktop', title: 'Sell', file: 'pear/shots/sell.png' },
      { url: 'https://pear.example.org/', kind: 'phone', title: 'Pear', file: 'pear/shots/home-phone.png' } ] },
    { id: 'hive', name: 'Hive', color: '#c08a1e', images: [], shots: [], records: {
      PROGRESS: '## 2026-12-03\n\n**Shipped:** Frost alerts.\n\n**Next:** None\n\n**Blocked:** None\n',
      FEATURES: '### Watch the hive\n\n1. Open it.\n' } }] },
});
require('../web/press/shared/press.js');
const P = globalThis.Press, pear = P.product('pear');

test('diary parses dated days newest first and ignores fenced headings', () => {
  const d = P.diary(pear);
  assert.deepStrictEqual(d.map(x => x.date), ['2026-12-02', '2026-12-01', '2026-11-30']);
  assert.match(d[0].shipped, /^Growers list pears/);
  assert.match(d[1].blocked, /^Payment account/);
  assert.deepStrictEqual(P.bullets(d[1].shipped), ['One', 'Two']);
});
test('empty recognises placeholders', () => {
  for (const t of ['None', 'Not recorded', '', 'none.']) assert.ok(P.empty(t), t);
  assert.ok(!P.empty('Payment account'));
  assert.ok(P.empty('Nothing shipped to the site today. The owner approved the vision.'));
  assert.ok(!P.empty('Shipped nothing new, but fixed a bug'));
});
test('features, changelog, decisions and vision parse', () => {
  const f = P.features(pear)[0];
  assert.strictEqual(f.title, 'List a pear');
  assert.deepStrictEqual(f.steps, ['Open the app.', 'Tap **Sell**.']);
  assert.strictEqual(f.tip, 'Add a photo.');
  assert.deepStrictEqual(P.changelog(pear)[0].groups[0].items, ['Listing', 'Search']);
  assert.deepStrictEqual(P.decisions(pear)[0], { date: '2026-12-01', title: 'Sell only pears', fields: { status: 'decided', by: 'the owner' } });
  assert.deepStrictEqual(P.vision(pear).parts.map(p => p.title), ['Who we serve', 'Our mission']);
});
test('gazette items skip days with nothing shipped; read state persists and counts', () => {
  assert.deepStrictEqual(P.items(pear, 'gazette'), ['pear:gazette:2026-12-02', 'pear:gazette:2026-12-01']);
  assert.strictEqual(P.unread(pear, 'gazette'), 2);
  P.toggleRead('pear:gazette:2026-12-02');
  assert.strictEqual(P.unread(pear, 'gazette'), 1);
  assert.ok(JSON.parse(store['horsemen.read.v1'])['pear:gazette:2026-12-02']);
  P.markAll(P.items(pear, 'gazette'));
  assert.strictEqual(P.unread(pear, 'gazette'), 0);
  P.markAll(P.items(pear, 'gazette'), false);
  assert.strictEqual(P.unread(pear, 'gazette'), 2);
});
test('item ids are stable slugs', () => {
  assert.strictEqual(P.itemId('pear', 'magazine', 'List a pear!'), 'pear:magazine:list-a-pear');
});

test('shotFor picks the most specific linked page, else the home page; phone shots stay separate', () => {
  assert.strictEqual(P.shotFor(pear, 'Try it: https://pear.example.org/sell?x=1').file, undefined);
  assert.strictEqual(P.shotFor(pear, 'Try it: https://pear.example.org/sell?x=1').src, 'pear/shots/sell.png');
  assert.strictEqual(P.shotFor(pear, 'no link').src, 'pear/shots/home.png');
  assert.strictEqual(P.shotFor(pear, '', 'phone').src, 'pear/shots/home-phone.png');
  assert.strictEqual(P.shotFor(P.product('hive'), 'x'), null);
  assert.strictEqual(P.shots(pear).length, 2);
});
test('queue starts with the current product and medium, then other media, then other products by recency', () => {
  const q = P.queue('magazine');
  assert.strictEqual(q[0], 'pear:magazine:list-a-pear');
  assert.ok(q.indexOf('pear:gazette:2026-12-02') < q.indexOf('hive:gazette:2026-12-03'));
  assert.ok(q.includes('hive:magazine:watch-the-hive'));
  P.setRead('pear:magazine:list-a-pear', true, true);
  assert.ok(!P.queue('magazine').includes('pear:magazine:list-a-pear'));
  P.setRead('pear:magazine:list-a-pear', false, true);
});
test('byRecent sorts products by their newest diary day', () => {
  assert.deepStrictEqual(P.byRecent().map(p => p.id), ['hive', 'pear']);
});

test('page transition type follows the shelf order and closet changes', () => {
  const u = (m, q = '') => 'http://h/press/' + m + '/' + q;
  assert.strictEqual(P.vtType(u('gazette', '?p=pear'), u('diary', '?p=pear')), 'forward');
  assert.strictEqual(P.vtType(u('magazine', '?p=pear'), u('manifesto', '?p=pear')), 'back');
  assert.strictEqual(P.vtType(u('home'), u('gazette', '?p=pear')), 'enter');
  assert.strictEqual(P.vtType(u('diary', '?p=pear'), u('home')), 'leave');
  assert.strictEqual(P.vtType(u('diary', '?p=pear'), u('diary', '?p=hive')), 'enter');
  assert.strictEqual(P.vtType(u('diary', '?p=pear'), u('diary')), 'leave');
  assert.strictEqual(P.vtType(u('diary', '?p=pear'), u('diary', '?p=pear#x')), null);
  assert.strictEqual(P.vtType(u('diary'), 'http://h/elsewhere/'), null);
});

test('record links resolve on GitHub only', () => {
  assert.equal(Press.recordURL({ remote: 'https://github.com/example/pear.git' }, 'PROGRESS.md'), 'https://github.com/example/pear/blob/HEAD/PROGRESS.md');
  assert.equal(Press.recordURL({ remote: 'git@github.com:example/pear.git' }, ''), 'https://github.com/example/pear/blob/HEAD/');
  assert.equal(Press.recordURL({ remote: 'https://gitlab.example/pear.git' }, 'VISION.md'), undefined);
  assert.equal(Press.recordURL(null, 'VISION.md'), undefined);
});

test('a transition the browser skips never leaves an unhandled rejection', async () => {
  const unhandled = [];
  const record = reason => unhandled.push(reason);
  process.on('unhandledRejection', record);
  const skipped = () => ({ types: new Set(), skipTransition() {}, finished: Promise.resolve(),
    updateCallbackDone: Promise.resolve(), ready: Promise.reject(new Error('AbortError: Transition was skipped')) });
  globalThis.navigation = { activation: { from: { url: 'http://h/press/gazette/' } } };
  location.href = 'http://h/press/home/?p=pear';
  for (const type of ['pagereveal', 'pageswap']) {
    for (const fn of listeners[type] || []) fn({ viewTransition: skipped(), activation: { entry: { url: 'http://h/press/diary/?p=pear' } } });
  }
  await new Promise(resolve => setTimeout(resolve, 20));
  process.off('unhandledRejection', record);
  delete globalThis.navigation; delete location.href;
  assert.ok((listeners.pagereveal || []).length && (listeners.pageswap || []).length, 'listeners registered');
  assert.deepEqual(unhandled.map(String), []);
});
