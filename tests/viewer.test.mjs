import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';
import catalog from '../web/catalog.js';
import reader from '../web/hosted-reader.js';
import worker from '../worker/src/index.js';

const budget = { seed: 7703, maxRuns: 100 };
const slug = gen.array(gen.int({min: 0, max: 35}), {minLength: 1, maxLength: 5})
  .map(parts => parts.map(n => n.toString(36)).join('-'));
const product = (owner, id) => ({
  version: 3, id: 'pear', name: 'Pear', color: '#123abc', workspace: {owner, id, name: 'Farm'},
});

propTest('only the repository owner can declare workspace membership', budget,
  property(slug, slug, (suffix, id) => {
    const owner = 'farm-' + suffix;
    const repo = `${owner}/pear`;
    assert.equal(catalog.membership({repo, product: product(owner.toUpperCase(), id)}), `${owner}/${id}`);
    assert.equal(catalog.membership({repo, product: product('other-' + owner, id)}), null);
  }).example(['0', '0']));

const FIELDS = ['shipped', 'for people', 'next', 'blocked', 'proof'];
const diaryDay = (values, tail) => '# Progress\n\n## 2026-09-10\n\n' + FIELDS.map((name, i) =>
  `**${name[0].toUpperCase() + name.slice(1)}:** ${values[i]}`).join('\n\n') + '\n\n' + tail + '\n\n## 2026-09-09\n\n**Shipped:** Older\n';
const latestDay = text => catalog.summary({ progress: { content: text } }).days[0];

propTest('a section after the fields never changes a field, and stays whole', budget,
  property(gen.array(slug, {minLength: 5, maxLength: 5}), gen.int({min: 3, max: 6}), gen.array(slug, {minLength: 1, maxLength: 4}),
    (values, level, items) => {
      const tail = `${'#'.repeat(level)} Open work\n\n` + items.map(x => '- ' + x).join('\n') + '\n\n```sh\n# a comment\n```';
      const bare = latestDay(diaryDay(values, '')), day = latestDay(diaryDay(values, tail));
      assert.deepEqual(FIELDS.map(name => day[name]), values);
      assert.deepEqual(FIELDS.map(name => bare[name]), values);
      assert.equal(day.more, tail);
      assert.equal(bare.more, '');
    }));

propTest('a list in a field keeps one line for each item', budget,
  property(gen.array(slug, {minLength: 1, maxLength: 6}), gen.constantFrom(...FIELDS), gen.constantFrom('\n', '\n\n'), gen.constantFrom('-', '*'),
    (items, name, gap, marker) => {
      const list = items.map(x => `${marker} ${x} grew\n  - and sold`).join('\n');
      const values = FIELDS.map(field => field === name ? gap + list : 'One pear.');
      const day = latestDay(diaryDay(values, ''));
      assert.deepEqual(FIELDS.map(field => day[field]), FIELDS.map(field => field === name ? list : 'One pear.'));
    }));

propTest('an excerpt of a list reads as sentences, without list marks', budget,
  property(gen.array(slug, {minLength: 1, maxLength: 6}), gen.constantFrom('-', '*'), (items, marker) => {
    const excerpt = end => catalog.plain(items.map(x => `${marker} Grew [${x}](a.md)\n  - and \`sold\`${end}`).join('\n'));
    assert.equal(excerpt('.'), items.map(x => `Grew ${x} · and sold.`).join(' '));
    assert.equal(excerpt(''), items.map(x => `Grew ${x} · and sold`).join(' · '));
    assert.equal(catalog.plain(`A long line - ${items[0]}\nwraps * here`), `A long line - ${items[0]} wraps here`);
  }));

propTest('a comment in a code example does not end the fields', budget,
  property(slug, slug, (step, blocked) => {
    const day = latestDay(`## 2026-09-10\n\n**Next:** ${step}\n\n\`\`\`sh\n# not a heading\n\`\`\`\n\n**Blocked:** ${blocked}\n`);
    assert.deepEqual([day.next, day.blocked, day.more], [step, blocked, '']);
  }));

const hosted = new Script(readFileSync(new URL('../web/hosted-catalog.js', import.meta.url), 'utf8'));
const head = 'a'.repeat(40);
const env = {
  GITHUB_CLIENT_ID: 'fixture', GITHUB_CLIENT_SECRET: 'fixture', GITHUB_APP_SLUG: 'fixture',
  SESSION_KEY: Buffer.alloc(32).toString('base64'), GITHUB_API: 'https://api.example.invalid',
  ASSETS: { fetch: async () => new Response('unexpected asset') },
};
const call = path => worker.fetch(new Request('https://horsemen.invalid' + path), env);

propTest('workspace routes load only the requested owner and workspace', budget,
  property(slug, slug, gen.bool(), async (suffix, id, trailing) => {
    const owner = 'Farm-' + suffix;
    const pathname = `/${owner}/~${id}` + (trailing ? '/' : '');
    assert.ok((await (await call(pathname)).text()).includes('next=' + encodeURIComponent(pathname)));
    const window = {}, calls = [];
    const reply = data => Response.json(data);
    const repos = [`${owner}/pear`, `${owner}/apple`, `foreign-${owner}/pear`];
    const fetch = async path => {
      calls.push(path);
      if (path.startsWith('/gh/user/installations?')) return reply({installations: [
        {id: 1, account: {login: owner}}, {id: 2, account: {login: `foreign-${owner}`}},
      ]});
      if (path.startsWith('/gh/user/installations/1/')) return reply({repositories:
        repos.map((full_name, i) => ({id: i + 1, full_name, default_branch: 'main'}))});
      if (path.endsWith('/commits/main')) return reply({sha: head, commit: {tree: {sha: head}}});
      if (path.includes('/git/trees/')) return reply({tree:
        ['.horsemen/product.json', 'VISION.md', `private/${suffix}.txt`].map((path, i) =>
          ({path, mode: '100644', type: 'blob', size: 200, sha: String(i).repeat(40)}))});
      const manifest = path.endsWith('/contents/.horsemen/product.json?ref=' + head);
      const content = manifest ? JSON.stringify(product(owner, path.includes('/pear/') ? id : id + '-west')) : 'We grow pears.';
      return reply({encoding: 'base64', content: Buffer.from(content).toString('base64')});
    };
    hosted.runInNewContext({window, location: {pathname}, document: {querySelector: () => null}, HorsemenReader: reader, fetch});
    const api = window.HorsemenHostedCatalog;
    const {projects, issues} = await api.scan();
    assert.deepEqual(issues, []);
    assert.deepEqual(projects.map(p => p.repo), [repos[0]]);
    assert.equal((await api.load(projects[0])).vision.content, 'We grow pears.');
    assert.deepEqual(calls.filter(p => p.includes('/contents/') && !p.includes('/.horsemen/')),
      [`/gh/repos/${owner}/pear/contents/VISION.md?ref=${head}`]);
    assert.ok(!calls.some(p => /foreign-|installations\/2\/|private\/|\/git\/blobs\//.test(p)));
    const before = calls.length;
    await assert.rejects(api.image(projects[0], {id: `private/${suffix}.png`}), {status: 404});
    assert.equal(calls.length, before);
  }));

propTest('invalid workspace routes are rejected', budget,
  property(slug, gen.constantFrom('bad-', 'a--b', 'a_b'), async (id, owner) => {
    assert.equal((await call(`/${owner}/~${id}`)).status, 404);
    assert.equal(catalog.membership({repo: `${owner}/pear`, product: product(owner, id)}), null);
    for (const bad of [`${id}-`, `${id}/extra`, `${id}%2Fa`, `A${id}`])
      assert.equal((await call(`/farm/~${bad}`)).status, 404);
  // tpbt1_VFBCVAEALyH8KlE5Ca4EAAEAACQAAAIAAAMABQAAAwEAAwIAAgADAQMDAUS4lOI
  }).example(['0', 'bad-']));

propTest('the Worker rejects arbitrary file reads before contacting GitHub', budget,
  property(slug, gen.constantFrom('txt', 'js', 'md', 'json'), async (name, extension) => {
    const previous = globalThis.fetch, calls = [];
    globalThis.fetch = async url => { calls.push(url); return Response.json({private: false}); };
    try {
      const file = `private/docs/${name}.${extension}`;
      for (const path of [`/${file}`, `/pub/repos/farm/pear/contents/${file}?ref=${head}`,
                          `/pub/repos/farm/pear/git/blobs/${head}`, `/pub/repos/farm/pear/contents/${name}.png`])
        assert.equal((await call(path)).status, 404, path);
      assert.deepEqual(calls, []);
    } finally {
      globalThis.fetch = previous;
    }
  // tpbt1_VFBCVAEALyH8KlE5Ca4EAAEAACQAAAIAAAQABQAAAwEAAwIAAgADAQMDAWinmjM
  }).example(['0', 'txt']));

/* Wallpapers: ridge on sign-in and loading, banner on workspace headers. Each art-directed
   file stays small, and motion stops for people who ask for less. */
import { statSync } from 'node:fs';
import nodeTest from 'node:test';
nodeTest('wallpapers are art-directed, small and still for reduced motion', () => {
  const css = readFileSync(new URL('../web/catalog.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  const viewer = readFileSync(new URL('../web/viewer.js', import.meta.url), 'utf8');
  assert.match(html, /<main id="catalog"><section class="wall ridge loading">/);
  assert.match(viewer, /class="intro wall banner"/);
  for (const name of ['ridge', 'banner']) {
    for (const shape of ['wide', 'tall']) {
      const file = new URL(`../web/assets/wall/${name}-${shape}.webp`, import.meta.url);
      assert.ok(statSync(file).size < 300 * 1024, `${name}-${shape} is under 300 KiB`);
      assert.ok(css.includes(`/assets/wall/${name}-${shape}.webp`), `${name}-${shape} is used`);
    }
  }
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.wall::before\s*\{[^}]*animation:\s*none/);
});
