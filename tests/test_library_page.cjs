/* Run: node --test tests/test_library_page.cjs  (fictional fixtures only)
   Failure modes: a title that is also a name in JavaScript, a token without a font, an HTML example that loses
   its tags, a link that cannot be decoded, a link from the top of a project, a page that takes seconds to clean, a child
   with the name of its workspace, and a cover that hides text which the body then leaves out. */
const test = require('node:test'), assert = require('node:assert');
const long = 'Growers keep every pear on one list. ' + 'They sort the list by orchard and by week, and they share it with the shops that buy from them. '.repeat(2).trim();
Object.assign(globalThis, {
  window: globalThis, addEventListener() {}, matchMedia: () => ({ matches: false }), location: { search: '', hash: '' },
  localStorage: { getItem: () => null, setItem() {} }, document: { dispatchEvent() {}, addEventListener() {} }, CustomEvent: class {},
  HORSEMEN_DATA: { workspace: { id: 'farm', name: 'Farm', owner: 'example', records: { VISION: '# Vision\n\n## Our mission\n\nAll farms.\n' }, paths: {} }, imageRoot: '', products: [{ id: 'farm', name: 'Farm', color: '#287547', path: 'farm', images: [], shots: [], paths: {}, records: { VISION: '# Vision\n\n## Our mission\n\nOne farm.\n' } }, {
    id: 'constructor', name: 'Builder', color: '#287547', path: 'builder', images: [], shots: [], paths: {}, records: {
      ANATOMY: '# Anatomy\n\n' + long + '\n\n## Constructor\n\nBuilds it.\n\n## __proto__\n\nCopies it.\n\n## Map\n\n[notes](../notes/100%.txt)\n',
      DESIGN: '---\nname: Builder\ntypography:\n  body:\n    fontFamily: Georgia\n    fontSize: 17px\n  label:\n    fontSize: 12px\n    fontWeight: 600\n---\n# Design\n\n## Overview\n\nPlain.\n',
      README: '# Builder\n\n<p align="center">Hello</p>\n\n## Use\n\n```html\n<p>Hello</p>\n<img src="a.png">\n```\n',
    } }] },
});
globalThis.HorsemenMarkdown = require('../web/markdown.js');
for (const file of ['press/shared/press.js', 'library/model.js', 'library/blocks.js']) require('../web/' + file);
const L = globalThis.Library, p = L.find('constructor'), doc = key => p.docs.find(d => d.key === key), body = key => L.body(p, doc(key));

test('a section title is only a title', () => {
  const html = body('anatomy');
  assert.match(html, /Builds it\./); assert.match(html, /Copies it\./); assert.doesNotMatch(html, /\[object/);
});
test('the cover shows every word that the body leaves out', () => {
  assert.ok(doc('anatomy').opening.length > 170);
  assert.ok(!body('anatomy').includes('share it with the shops'));
  assert.ok(L.lede(p, doc('anatomy')).endsWith('buy from them.'));
});
test('type tokens without a font family stay', () => {
  const html = body('design');
  assert.match(html, /Georgia/); assert.match(html, /<b>label<\/b>/); assert.match(html, /600 · 12px/);
});
test('an HTML example keeps its tags; the page around it loses them', () => {
  const html = body('readme');
  assert.match(html, /&lt;p&gt;Hello&lt;\/p&gt;/); assert.match(html, /&lt;img src=/); assert.doesNotMatch(html, /align/);
});
test('a link that cannot be decoded still resolves to a file', () => {
  assert.strictEqual(L.resolve('http://library.invalid/builder/notes/100%.txt').path, 'builder/notes/100%.txt');
});
test('a link from the top means the top of its own project', () => {
  const link = (d, target) => L.resolve(L.inline('[x](' + target + ')', d).match(/href="([^"]+)"/)[1]);
  const image = (d, target) => L.resolve(L.inline('![x](' + target + ')', d).match(/data-image="([^"]+)"/)[1]).path;
  for (const key of ['anatomy', 'readme']) {
    assert.strictEqual(image(doc(key), '/assets/logo.png'), 'builder/assets/logo.png');
    assert.strictEqual(link(doc(key), '/notes/a.txt').path, 'builder/notes/a.txt');
    assert.strictEqual(link(doc(key), '/.horsemen/DESIGN.md').url, '#/constructor/design');
  }
  assert.strictEqual(image(doc('anatomy'), '../assets/logo.png'), 'builder/assets/logo.png');
  assert.strictEqual(image(L.workspace.docs[0], '/assets/logo.png'), 'assets/logo.png');
});
test('a README with a long run of backticks is quick, and an open example keeps its tags', () => {
  const run = text => { const d = { ...doc('readme'), text: '# Builder\n\n' + text }, from = performance.now(); return [L.body(p, d), performance.now() - from]; };
  assert.ok(run('`'.repeat(60000))[1] < 1000);
  assert.match(run('~~~html\n<p>Hello</p>\n')[0], /&lt;p&gt;Hello/);
  assert.match(run('````html\n```\n<p>Hello</p>\n````\n')[0], /&lt;p&gt;Hello/);
});
test('a child with the name of the workspace has its own address', () => {
  const [all, one] = [L.workspace, L.projects.find(x => x.path === 'farm')];
  assert.notStrictEqual(all.id, one.id);
  assert.strictEqual(L.find(all.id), all); assert.strictEqual(L.find(one.id), one);
});
