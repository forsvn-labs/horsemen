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
  // A stuck interpreter once held a macOS CI job for its full 15 minutes. Fail in 30 s instead.
  return JSON.parse(execFileSync('python3', ['-B', '-c', code], {
    input: JSON.stringify(cases), env: { ...process.env, PYTHONPATH: root }, timeout: 30000, killSignal: 'SIGKILL',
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

/* A fake GitHub with fictional repositories. Discovery reuses a saved repository result
   until GitHub reports a new push or default branch, so reloads make no per-repository calls. */
function fakeGitHub() {
  const calls = [];
  const product = (id, workspace) => Buffer.from(JSON.stringify({ version: 3, id, name: id.toUpperCase(), color: '#1948ce',
    workspace: { id: workspace, name: 'Example', owner: 'example' } }));
  const repos = {
    'example/alpha': { tree: 't1'.padEnd(40, '0'), files: { '.horsemen/product.json': product('alpha', 'one'), 'PROGRESS.md': Buffer.from('# Progress\n') } },
    'example/beta': { tree: 't2'.padEnd(40, '0'), files: { '.horsemen/product.json': product('beta', 'two') } },
    'example/plain': { tree: 't3'.padEnd(40, '0'), files: { 'README.md': Buffer.from('# Plain\n') } },
  };
  let fail = null;
  async function api(route) {
    calls.push(route);
    if (fail && route.includes(fail)) throw new R.ProviderError('GitHub is busy.', 502);
    const [, , owner, name, kind, ...rest] = route.split('?')[0].split('/');
    const repo = repos[`${owner}/${name}`];
    if (kind === 'commits') return { sha: repo.tree.replace(/^t/, 'c'), commit: { tree: { sha: repo.tree } } };
    if (kind === 'git') return { truncated: false, tree: Object.entries(repo.files).map(([path, data]) =>
      ({ path, type: 'blob', mode: '100644', size: data.length, sha: 'f'.repeat(40) })) };
    if (kind === 'contents') return contents(repo.files[rest.join('/')]);
    throw new Error('unexpected route ' + route);
  }
  const list = (overrides = {}) => Object.keys(repos).map((full_name, i) =>
    ({ id: i + 1, full_name, default_branch: 'main', pushed_at: '2026-12-01T00:00:00Z', private: true, ...overrides[full_name] }));
  /* The Worker's /gh/heads answer (worker/src/index.js headOf). */
  const batches = [], unanswered = new Set();
  async function heads(names) {
    batches.push(names);
    return { repos: Object.fromEntries(names.map(name => {
      const repo = repos[name];
      if (unanswered.has(name)) return [name, null];
      const files = Object.fromEntries(Object.entries(repo.files).map(([path, data]) => [path, { sha: 'f'.repeat(40), size: data.length, mode: '100644' }]));
      const product = repo.files['.horsemen/product.json'];
      return [name, { branch: 'main', revision: repo.tree.replace(/^t/, 'c'), files, product: product ? '\uFEFF' + product.toString() : null }];
    })) };
  }
  return { api, calls, list, heads, batches, unanswered, failOn: route => { fail = route; } };
}
async function discover(github, cache, { list = github.list(), workspace = '', heads = null } = {}) {
  const reader = new R.Reader(github.api, async () => list, 0, 'reader', cache);
  reader.workspace = workspace;
  reader.heads = heads;
  const state = new R.ScanState(reader, { concurrency: 3 });
  await state.scanSync();
  return state.snapshot();
}

test('discovery makes no repository calls when nothing was pushed', async () => {
  const github = fakeGitHub(), cache = new Map();
  const first = await discover(github, cache);
  assert.deepEqual(first.projects.map(p => p.repo).sort(), ['example/alpha', 'example/beta']);
  github.calls.length = 0;
  const second = await discover(github, cache);
  assert.deepEqual(github.calls, []);
  assert.deepEqual(second.projects, first.projects);
  assert.equal(second.phase, 'ready');
});

test('projects keep the order of the repository list, whichever answers first', async () => {
  const github = fakeGitHub(), api = github.api;
  github.api = async route => { if (route.includes('example/alpha')) await new Promise(r => setTimeout(r, 20)); return api(route); };
  assert.deepEqual((await discover(github, new Map())).projects.map(p => p.repo), ['example/alpha', 'example/beta']);
});

test('a new push or default branch scans that repository again', async () => {
  const github = fakeGitHub(), cache = new Map();
  await discover(github, cache);
  github.calls.length = 0;
  await discover(github, cache, { list: github.list({ 'example/alpha': { pushed_at: '2026-12-02T00:00:00Z' },
    'example/plain': { default_branch: 'trunk' } }) });
  assert.deepEqual([...new Set(github.calls.map(c => c.split('/').slice(2, 4).join('/')))].sort(), ['example/alpha', 'example/plain']);
  github.calls.length = 0;
  await discover(github, cache, { list: github.list({ 'example/alpha': { pushed_at: '2026-12-02T00:00:00Z' },
    'example/plain': { default_branch: 'trunk' } }) });
  assert.deepEqual(github.calls, []);
});

test('a saved result keeps products from every workspace', async () => {
  const github = fakeGitHub(), cache = new Map();
  const one = await discover(github, cache, { workspace: 'example/one' });
  assert.deepEqual(one.projects.map(p => p.repo), ['example/alpha']);
  github.calls.length = 0;
  const all = await discover(github, cache);
  assert.deepEqual(github.calls, []);
  assert.deepEqual(all.projects.map(p => p.repo).sort(), ['example/alpha', 'example/beta']);
  const two = await discover(github, cache, { workspace: 'example/two' });
  assert.deepEqual(two.projects.map(p => p.repo), ['example/beta']);
});

test('failed repositories are not saved and Retry reads GitHub again', async () => {
  const github = fakeGitHub(), cache = new Map();
  github.failOn('example/beta');
  const partial = await discover(github, cache);
  assert.equal(partial.phase, 'partial');
  assert.equal(cache.has('example/beta'), false);
  github.failOn(null);
  github.calls.length = 0;
  await discover(github, cache);
  assert.ok(github.calls.every(c => c.includes('example/beta')) && github.calls.length > 0);
  const reader = new R.Reader(github.api, null, 0, 'reader', cache);
  github.calls.length = 0;
  await reader.scanRepoDetailed(github.list()[0], { fresh: true });
  assert.ok(github.calls.length > 0);
});

test('saved results hold paths and revisions, never record text', async () => {
  const github = fakeGitHub(), cache = new Map();
  await discover(github, cache);
  const saved = JSON.stringify([...cache.values()]);
  assert.ok(!saved.includes('# Progress'));
  assert.ok(!/"content"/.test(saved));
});

test('a first discovery reads every repository in one request and matches the full read', async () => {
  const slow = fakeGitHub(), slowCache = new Map();
  const full = await discover(slow, slowCache);
  const github = fakeGitHub(), cache = new Map();
  const fast = await discover(github, cache, { heads: github.heads });
  assert.deepEqual(github.calls, []);
  assert.deepEqual(github.batches, [['example/alpha', 'example/beta', 'example/plain']]);
  assert.deepEqual(fast.projects, full.projects);
  assert.ok(cache.size); assert.deepEqual(cache, slowCache);  // Maps compare by key. Their order has no meaning.
  assert.equal(fast.phase, 'ready');
});

test('repositories the batch cannot answer use the full read', async () => {
  const github = fakeGitHub(), cache = new Map();
  github.unanswered.add('example/beta');
  const list = github.list({ 'example/plain': { default_branch: 'trunk' } });
  const result = await discover(github, cache, { heads: github.heads, list });
  assert.deepEqual([...new Set(github.calls.map(c => c.split('/').slice(2, 4).join('/')))].sort(), ['example/beta', 'example/plain']);
  assert.deepEqual(result.projects.map(p => p.repo).sort(), ['example/alpha', 'example/beta']);
  const broken = fakeGitHub();
  const fallback = await discover(broken, new Map(), { heads: async () => { throw new R.ProviderError('GitHub is busy.', 502); } });
  assert.deepEqual(fallback.projects.map(p => p.repo).sort(), ['example/alpha', 'example/beta']);
  assert.equal(fallback.phase, 'ready');
});

test('documents in .horsemen/ are read from there, whole or not at all', async () => {
  const github = fakeGitHub();
  const alpha = (await github.heads(['example/alpha'])).repos['example/alpha'], files = alpha.files;
  Object.assign(files, { '.horsemen/VISION.md': files['PROGRESS.md'], '.horsemen/PROGRESS.md': files['PROGRESS.md'],
    'ANATOMY.md': files['PROGRESS.md'], 'README.md': files['PROGRESS.md'] });
  const reader = new R.Reader(github.api, null, 0, 'reader', new Map());
  reader.heads = async () => ({ repos: { 'example/alpha': alpha } });
  reader.prefetch(github.list().slice(0, 1));
  const [project] = (await reader.scanRepoDetailed(github.list()[0])).projects;
  // The same rule as horsemen_core/layout.py: one document in the folder moves the whole set there.
  assert.deepEqual(Object.fromEntries(Object.entries(project.files).map(([k, f]) => [k, f.path])),
    { vision: '.horsemen/VISION.md', progress: '.horsemen/PROGRESS.md', readme: 'README.md' });
  const record = await reader.loadRecord({ ...project, files: { vision: { ...project.files.vision, size: 9 } } }, 'vision', 'VISION.md',
    { encoding: 'base64', content: Buffer.from('# V\n\n[Map](ANATOMY.md) [Start](../README.md)\n').toString('base64') });
  assert.equal(record.url, `https://github.com/example/alpha/blob/${project.revision}/.horsemen/VISION.md`);
  assert.deepEqual(record.connections.map(c => c.path), ['.horsemen/ANATOMY.md', 'README.md']);
});

test('batches skip saved repositories and hold at most 5 names; Retry reads GitHub directly', async () => {
  const batches = [];
  const reader = new R.Reader(null, null, 0, 'reader', new Map([['example/r1', { pushed_at: 'x', branch: 'main', result: { revision: null, projects: [] } }]]));
  reader.heads = async names => { batches.push(names); return { repos: {} }; };
  reader.prefetch(Array.from({ length: 13 }, (_, i) => ({ full_name: 'example/r' + i, default_branch: 'main', pushed_at: 'x' })));
  assert.deepEqual(batches.map(b => b.length), [5, 5, 2]);
  assert.ok(!batches.flat().includes('example/r1'));
  const github = fakeGitHub();
  const retry = new R.Reader(github.api, null, 0, 'reader', new Map());
  retry.heads = github.heads;
  retry.prefetch(github.list());
  await retry.scanRepoDetailed(github.list()[0], { fresh: true });
  assert.ok(github.calls.some(c => c.includes('example/alpha/commits')));
});

test('an unreadable product file from the batch reports the same error as the full read', async () => {
  for (const heads of [null, 'batch']) {
    const github = fakeGitHub();
    const bad = github.list()[1];
    const original = github.heads;
    const batch = async names => { const out = await original(names); out.repos['example/beta'].product = '{not json'; return out; };
    const api = github.api;
    github.api = async route => route.includes('example/beta/contents') ? { encoding: 'base64', content: Buffer.from('{not json').toString('base64') } : api(route);
    const result = await discover(github, new Map(), { heads: heads && batch });
    assert.deepEqual(result.issues, [{ repo: bad.full_name, message: 'Cannot read .horsemen/product.json.' }]);
  }
});

test('a copy that names another owner is left out without a notice; a damaged product file still gets one', async () => {
  const product = (owner, color = '#1948ce') => JSON.stringify({ version: 3, id: 'beta', name: 'Beta', color, workspace: { id: 'two', name: 'Example', owner } });
  const wrong = 'Check the product name, color and workspace owner.';
  for (const [text, message] of [[product('upstream'), null], [product('Example'), null], [product('upstream', 'red'), wrong],
    [product('not an owner'), wrong], [product('example', 'red'), wrong], ['{"version":2}', wrong], ['{}', wrong]]) {
    for (const batched of [false, true]) {
      const github = fakeGitHub(), { api, heads } = github;
      github.api = async route => route.includes('example/beta/contents') ? contents(Buffer.from(text)) : api(route);
      const batch = async names => { const out = await heads(names); out.repos['example/beta'].product = text; return out; };
      const cache = new Map(), result = await discover(github, cache, { heads: batched && batch });
      assert.deepEqual(result.issues, message ? [{ repo: 'example/beta', message }] : [], text);
      assert.deepEqual(result.projects.map(p => p.repo), text === product('Example') ? ['example/alpha', 'example/beta'] : ['example/alpha'], text);
      // The answer for a copy is saved like any other, so a reload does not read it again.
      assert.equal(cache.has('example/beta'), !message, text);
    }
  }
});

test('a GitHub error on the product file passes through; a bad encoding reads as unreadable', async () => {
  const github = fakeGitHub(), api = github.api;
  github.api = async route => { if (route.includes('example/beta/contents')) throw new R.ProviderError('GitHub denied access or reached a rate limit. Check access, then retry.', 403); return api(route); };
  const denied = await discover(github, new Map());
  assert.deepEqual(denied.issues, [{ repo: 'example/beta', message: 'GitHub denied access or reached a rate limit. Check access, then retry.' }]);
  github.api = async route => route.includes('example/beta/contents') ? { encoding: 'none', content: '' } : api(route);
  const odd = await discover(github, new Map());
  assert.deepEqual(odd.issues, [{ repo: 'example/beta', message: 'Cannot read .horsemen/product.json.' }]);
});
