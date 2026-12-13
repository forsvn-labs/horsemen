'use strict';
/* Compare hosted and local image, Markdown and link handling. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const R = require('../web/hosted-reader.js');

const root = path.resolve(__dirname, '..');
function python(cases) {
  const code = `
import json,sys
import base64,hashlib
from horsemen_core.gui import decode_image, ProviderError, sections
from horsemen_core.gui_links import connections
out=[]
for c in json.load(sys.stdin):
    if c['kind']=='links': out.append(connections(c['text'],c['source'],c['repo'],c['revision']))
    elif c['kind']=='sections': out.append(dict(sections(c['text'])))
    elif c['kind']=='image':
        try:
            kind,data=decode_image(c['blob'],c['path']);out.append({'type':kind,'size':len(data),'sha':hashlib.sha256(data).hexdigest()})
        except ProviderError as error: out.append({'error':str(error),'status':error.status})
print(json.dumps(out))`;
  return JSON.parse(execFileSync('python3', ['-B', '-c', code], {
    input: JSON.stringify(cases), env: { ...process.env, PYTHONPATH: root },
  }));
}

const linkText = [
  '# Record', '[A](docs/a.md) [B](https://example.com/x) ![img](img/p.png) [C](../outside.md)',
  '[D](/root.md#Sec%20One) [E](mailto:x@y.z) [F](//evil.example/x) [G](#anchor) [H](<spaced%20name.md> "title")',
  '`[code](x.md)` <!-- [hidden](h.md) -->', '```', '[fenced](f.md)', '```', '~~~~', '[tilde](t.md)', '~~~~',
  '[A again](docs/a.md) [Q](a%2Fb.md?x=1) [U](docs/%C3%BC.md) [BS](a%5Cb.md) [Up](sub/../c.md)',
  '[Upper](HTTP://Example.com/Path) [Js](javascript:alert(1)) [Dot](./) [Weird](docs/a%ZZ.md#f%E2%82%AC)',
  '[Paren](docs/(x).md) [Star](docs/a*b!.md) [Bad](%FF%FE.md) [Mark](notes/Guide.MARKDOWN) ![doc](docs/i.md)',
].join('\n');
const many = Array.from({ length: 205 }, (_, i) => `[L${i}](docs/n${i}.md)`).join(' ');
const sectionTexts = [
  'intro\n## One \nbody 1\n### Deeper\nmore\n##Not heading\n## Two\n\n## one\nreplaced\n',
  '# T\r\n## Win\r\nline\r\n\r\n## Next\r\nx', '', 'no headings', '## 2026-11-19\nshipped\n## Gates\n- g',
];

test('links and sections match the Python reader', async () => {
  const cases = [
    { kind: 'links', text: linkText, source: 'one/PROGRESS.md', repo: 'example/alpha', revision: 'a'.repeat(40) },
    { kind: 'links', text: linkText, source: 'PROGRESS.md', repo: 'example/alpha', revision: 'b'.repeat(40) },
    { kind: 'links', text: linkText.replace(/\n/g, '\r\n'), source: 'a/b/VISION.md', repo: 'o/r', revision: 'c'.repeat(40) },
    { kind: 'links', text: many, source: 'BRAIN.md', repo: 'o/r', revision: 'd'.repeat(40) },
    ...sectionTexts.map(text => ({ kind: 'sections', text })),
  ];
  const expected = python(cases);
  for (const [i, c] of cases.entries()) {
    const actual = c.kind === 'links' ? await R.connections(c.text, c.source, c.repo, c.revision)
      : R.sections(c.text);
    assert.deepEqual(actual, expected[i], `case ${i} (${c.kind})`);
  }
});

test('blob decoding enforces encoding, padding, UTF-8, BOM, and size', () => {
  const b64 = s => Buffer.from(s).toString('base64');
  assert.equal(R.decodeBlob({ encoding: 'base64', content: b64('\ufeff# Hi') }), '# Hi');
  assert.equal(R.decodeBlob({ encoding: 'base64', content: b64('# Hi\nthere').replace(/(.{4})/g, '$1\n') }), '# Hi\nthere');
  assert.throws(() => R.decodeBlob({ encoding: 'base64', content: '!invalid!' }), /decoded/);
  assert.throws(() => R.decodeBlob({ encoding: 'base64', content: 'YQ' }), /decoded/);
  assert.throws(() => R.decodeBlob({ encoding: 'base64', content: Buffer.from([0xff, 0xfe]).toString('base64') }), /decoded/);
  assert.throws(() => R.decodeBlob({ encoding: 'utf-8', content: 'x' }), /Unsupported record encoding/);
  assert.throws(() => R.decodeBlob({ encoding: 'base64', content: 'A'.repeat(R.MAX_FILE * 2 + 4) }), /size limit/);
  assert.throws(() => R.decodeBlob({ encoding: 'base64', content: b64('a'.repeat(R.MAX_FILE + 1)) }), /size limit/);
});
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24)]);
const SVG = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);
const contents = (data, extra = {}) => ({ type: 'file', sha: 'e'.repeat(40), size: data.length, encoding: 'base64', content: data.toString('base64'), ...extra });
const digest = bytes => require('node:crypto').createHash('sha256').update(bytes).digest('hex');

test('image decoding matches the Python reader', () => {
  const big = Buffer.concat([PNG, Buffer.alloc(R.MAX_IMAGE)]);
  const cases = [
    ['a.png', contents(PNG)], ['a.PNG', contents(PNG)], ['a.jpg', contents(JPG)], ['a.jpeg', contents(JPG)], ['a.svg', contents(SVG)],
    ['a.gif', contents(Buffer.from('GIF87a0000'))], ['a.webp', contents(Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1'))],
    ['a.svg', contents(Buffer.from('﻿<!-- c -->\n<svg/>'))], ['a.png', contents(Buffer.from('GIF89a'))], ['a.svg', contents(Buffer.from('<html></html>'))],
    ['a.png', contents(Buffer.alloc(0))], ['a.pdf', contents(Buffer.from('%PDF'))], ['a.png', contents(PNG, { size: R.MAX_IMAGE + 1 })],
    ['a.png', { type: 'file', size: R.MAX_IMAGE, encoding: 'none', content: '' }], ['a.png', { type: 'file', size: 10, encoding: 'base64', content: '!bad!' }],
    ['a.png', { type: 'file', size: 10, encoding: 'utf-8', content: 'x' }], ['a.png', { type: 'dir' }], ['a.png', []], ['a.png', contents(big)],
    ['a.png', { type: 'file', size: 4, encoding: 'base64', content: 'YQ' }],
  ];
  const expected = python(cases.map(([p, blob]) => ({ kind: 'image', path: p, blob })));
  for (const [i, [p, blob]] of cases.entries()) {
    let actual;
    try { const { type, bytes } = R.decodeImage(blob, p); actual = { type, size: bytes.length, sha: digest(bytes) }; }
    catch (error) { assert.ok(error instanceof R.ProviderError, `case ${i}`); actual = { error: error.message, status: error.status }; }
    assert.deepEqual(actual, expected[i], `case ${i} (${p})`);
  }
});

test('only a registered image at the pinned revision can load', async () => {
  const calls = [];
  const reader = new R.Reader(async route => { calls.push(route); return contents(PNG); }, null, 0, 'reader');
  const state = new R.ScanState(reader);
  state.data.account = 'reader';
  const revision = 'a'.repeat(40);
  state.replaceRepo({full_name:'example/pear'}, revision, [{id:'pear',repo:'example/pear',revision}]);
  await assert.rejects(state.loadImage('pear', 'demo.png'), {status:404});
  assert.deepEqual(calls, []);
  const connections = await R.connections('![Demo](demo.png)', 'FEATURES.md', 'example/pear', revision);
  state.registerLinks('pear', [{connections}]);
  assert.equal((await state.loadImage('pear', connections[0].id)).type, 'image/png');
  assert.deepEqual(calls, [`/repos/example/pear/contents/demo.png?ref=${revision}`]);
  state.clear();
  await assert.rejects(state.loadImage('pear', connections[0].id), {status:404});
});
