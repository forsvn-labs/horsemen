import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../../web/catalog.js';
import R from '../../web/hosted-reader.js';

const manifest = (id, owner = 'orchard') => ({
  version: 3, id: 'pear', name: 'Pear', color: '#88c8f4', workspace: { id, name: id.toUpperCase(), owner },
});
const product = (id, owner) => ({ repo: 'Orchard/pear', product: manifest(id, owner) });

test('membership needs the actual owner AND workspace; root-only; no unsafe colors', () => {
  const groups = C.groups([product('east'), product('west'), product('east', 'foreign'),
    { ...product('east'), root: 'packages/app' }, { repo: 'orchard/old' }]);
  assert.deepEqual([...groups.keys()], ['orchard/east', 'orchard/west']);
  assert.equal(groups.get('orchard/east').length, 1);
  assert.equal(C.membership({ ...product('east'), product: { ...manifest('east'), color: 'url(https://example.invalid)' } }), null);
});

test('hosted discovery pages only through authorized installations for this owner', async () => {
  const calls = [];
  const repos = await R.installationRepos(async path => {
    calls.push(path);
    if (path.startsWith('/user/installations?')) return { installations: [{ id: 1, account: { login: 'Orchard' } }, { id: 2, account: { login: 'other' } }] };
    if (path.endsWith('page=1')) return { repositories: Array.from({length: 100}, (_, id) => ({ id, full_name: 'orchard/' + id })) };
    return { repositories: [{ id: 101, full_name: 'other/secret' }, { id: 102, full_name: 'orchard/pear' }] };
  }, 'orchard');
  assert.equal(calls.length, 3);
  assert.equal(repos.length, 101);
  assert.equal(repos.at(-1).full_name, 'orchard/pear');
});

test('a Git master is not a hosted product even if its workspace index is published', async () => {
  const reader = new R.Reader(async path => {
    if (path.endsWith('/commits/main')) return { sha: 'a'.repeat(40), commit: { tree: { sha: 'b'.repeat(40) } } };
    if (path.includes('/git/trees/')) return { tree: ['.horsemen/workspace.json', 'VISION.md', '.gitignore']
      .map(path => ({ path, mode: '100644', type: 'blob' })) };
    throw Error('Unexpected master file read');
  });
  reader.workspace = 'orchard/east';
  assert.deepEqual(await reader.scanRepo({full_name: 'orchard/east', default_branch: 'main'}), []);
});

test('pinned tree supplies product membership even for empty children; no foreign records read', async () => {
  const head = 'a'.repeat(40), calls = [];
  const reader = new R.Reader(async path => {
    calls.push(path);
    if (path.endsWith('/commits/main')) return { sha: head, commit: { tree: { sha: 'b'.repeat(40) } } };
    if (path.includes('/git/trees/')) return { tree: ['.horsemen/product.json', 'FEATURES.md', 'BINARY.md'].map((path, i) =>
      ({ path, mode: '100644', type: 'blob', size: 250, sha: String(i).repeat(40) })) };
    if (path.endsWith('/contents/.horsemen/product.json?ref=' + head)) return { encoding: 'base64', content: Buffer.from(JSON.stringify(manifest('east'))).toString('base64') };
    throw Error('Unexpected read');
  });
  const repo = { full_name: 'orchard/pear', id: 3, default_branch: 'main' };
  reader.workspace = 'orchard/west';
  assert.deepEqual(await reader.scanRepo(repo), []);
  reader.workspace = 'orchard/east';
  const [p] = await reader.scanRepo(repo);
  assert.equal(p.product.name, 'Pear');
  assert.equal(p.revision, head);
  assert.equal(p.files.features.path, 'FEATURES.md');
  assert.equal(p.files.binary.path, 'BINARY.md');
  assert.equal(calls.length, 6);
});

const diary = `# Progress
## 2026-02-04
**Shipped:** Earlier
**Blocked:** None
## 2026-02-07
**Shipped:** Export
the harvest.

**For people:** Faster counts.
**Next:** Print labels.
**Blocked:** Need approval.
**Proof:** [Release](https://example.invalid) · [Try it](FEATURES.md#export)
\`\`\`
## 2026-03-01
**Blocked:** None
\`\`\``;
const full = Object.fromEntries('vision anatomy progress binary features readme design changelog'.split(' ').map(key => [key, { content: key === 'progress' ? diary : '# Record' }]));
test('the newest real day drives the handoff, coverage and blocker; unknown stays unknown', () => {
  const row = C.summary(full);
  assert.equal(row.state, 'v3');
  assert.equal(row.coverage, 8);
  assert.equal(row.days.length, 2);
  assert.equal(row.latest.shipped, 'Export the harvest.');
  assert.equal(row.blocked, true);
  assert.equal(C.summary({progress:{content:diary.replace('Need approval.', 'None')}}).blocked, false);
  assert.equal(C.summary({progress:{content:diary.replace('Need approval.', 'Unknown')}}).blocked, null);
  assert.equal(C.summary({}).state, 'missing');
  assert.equal(C.summary({...full, progress:{content:'## Next'}}).state, 'incomplete');
  assert.equal(C.summary({...full, progress:{path:'PROGRESS.md',error:'Rate limited'}}).state, 'unavailable');
});
test('legacy records are migration input only, with no claims or inferred blockers', () => {
  const row = C.summary({vision:full.vision, anatomy:full.anatomy, usage:full.features, progress:{content:
    'Next action: Pick\napples.\n## Shipping\n- Sort fruit.\n## Shipped\n- 2026-01-02: Pack pears.\n- 2026-09-07: Sell juice.'}});
  assert.deepEqual([row.state,row.blocked,row.latest,row.days], ['legacy',null,{},[]]);
});
test('features retain the screenshot and code, not examples of headings', () => {
  const [task] = C.tasks('## Start\nGo\n## Features\n### Export a board\n1. Export\n**Example:** ![Board](docs/screenshots/export.webp)\n```\n### Fake\n```');
  assert.equal(task.id, 'export-a-board');
  assert.match(task.body, /export.webp/);
  assert.match(task.body, /### Fake/);
});
test('UTC freshness boundaries, unknown evidence and non-expiring pins', () => {
  const state = (verified, revision='7', pinned='') => C.freshness({ verified, revision, pinned }, '2026-03-31');
  assert.equal(state('2026-03-01'), 'Verified');
  assert.equal(state('2026-02-28'), 'Stale');
  assert.equal(state('2026-02-28','7','7'), 'Pinned');
  assert.equal(state('2026-02-28','8','7'), 'Stale');
  assert.equal(state('2026-03-30','unknown'), 'Unverified');
  for (const day of ['never','2026-02-29','2026-04-01']) assert.equal(state(day), 'Unverified');
});
test('assets parse only flat fields, preserve tab zero, and encode provider identifiers', () => {
  const [asset] = C.assets('## Assets\n### pears\n- **Store:** drive\n- **Kind:** sheet\n- **Title:** Pears\n- **Account:** fruit\n- **Locator:** `{"fileId":"u/v","sheetId":0}`\n## Notes\n### unrelated\n- **Store:** figma');
  assert.match(C.recipe(asset), /GET \/files\/u%2Fv/);
  assert.match(C.recipe(asset), /sheetId 0/);
  assert.match(C.recipe(asset), /fruit/);
  assert.equal(C.original({...asset,open:'javascript:alert(1)'}).startsWith('https://'), true);
});

test('a duplicate locator keeps backlinks and anchors; different selectors stay distinct', () => {
  const source = (id, locator) => `### ${id}
- **Store:** figma
- **Locator:** \`${locator}\`
- **Used by:** [Task](FEATURES.md#${id})`;
  const assets = C.assets(['## Assets',source('a','{"fileKey":"x","nodeId":"1"}'),
    source('b','{"nodeId":"1","fileKey":"x"}'),source('c','{"fileKey":"x","nodeId":"2"}')].join('\n'));
  assert.equal(assets.length,2);
  assert.deepEqual(assets[0].ids,['a','b']);
  assert.match(assets[0]['used by'],/#b/);
});

test('malformed selectors cannot produce verified entries or break the browser', () => {
  const [asset] = C.assets(`## Assets
### layout
- **Store:** figma
- **Account:** artist
- **Locator:** \`{"fileKey":"x","nodeId":{"toString":null}}\`
- **Verified:** 2026-03-01
- **Pinned:** 1
- **Revision:** 1`);
  assert.equal(asset.state,'Unverified');
  assert.equal(C.original(asset),'');
  assert.match(C.recipe(asset),/Check/);
});
