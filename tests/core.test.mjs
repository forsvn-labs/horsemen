import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';

const budget = {seed: 7704, maxRuns: 100};
const py = spawn(process.env.PYTHON || 'python3', ['-B', fileURLToPath(new URL('tear_bridge.py', import.meta.url))],
  {stdio: ['pipe', 'pipe', 'inherit']});
const replies = createInterface({input: py.stdout})[Symbol.asyncIterator]();
after(() => py.stdin.end());
async function probe(data) {
  py.stdin.write(JSON.stringify(data) + '\n');
  const reply = JSON.parse((await replies.next()).value);
  assert.ok(!reply.error, reply.error);
  return reply;
}

const name = gen.string({charset: 'alphanumeric', minLength: 1, maxLength: 8}).map(s => 'x' + s.toLowerCase());
propTest('Git and plain masters refresh identically except for child ignores', {...budget, maxRuns: 12, slowCaseMs: 5000},
  property(gen.uniqueArray(name, {minLength: 1, maxLength: 4}), gen.constantFrom('', '\n', '\r\n'), name,
    async (names, ending, note) => {
      const children = names.map((n, i) => i % 2 ? `group one/${n}` : n);
      const owner = `# ${note}\r\n*.tmp${ending}`;
      const [{ignore, ...plain}, {ignore: managed, ...git}, changes, exposed] = await probe({children, owner});
      // Only a Git master needs rules for the local files beside its shared documents.
      const {'.horsemen/.gitignore': local, ...files} = git.files;
      assert.match(local, /^\/workspace\.json\n\/rollup\.md\n/m);
      assert.deepEqual({...git, files}, plain);
      assert.deepEqual(changes, []);
      assert.deepEqual(git.findings, []);
      assert.equal(exposed, '');
      assert.equal(ignore, owner);
      assert.equal(managed, owner + (ending ? '' : '\n') + '# horsemen:children:start\n' +
        children.sort().map(c => `/${c}/\n`).join('') + '# horsemen:children:end\n');
    // tpbt1_VFBCVAEA6C2uYM4cWokJAAEAAAEAAD4AAAIAAAIAAAMAAAEAAD4AAAIACgAABQEABQIABAEBAwIBAgAFAQMFAQAGAwEGAwIGAu02xck
    }).example([['xa'], '', 'xa']));

propTest('only HTTPS asset links resolve or open', budget,
  property(gen.constantFrom('javascript:', 'file:', '', 'data:', 'ftp:', 'http:', 'https:', 'HTTPS:'), name,
    async (scheme, id) => {
      const url = `${scheme}//doop.design/c/${id}`;
      const [target, open, markdown] = await probe({url});
      const allowed = scheme.toLowerCase() === 'https:';
      assert.deepEqual(target, allowed ? ['doop', id, null] : null);
      assert.equal(open, allowed ? url : null);
      assert.equal(markdown, open);
    // tpbt1_VFBCVAEA6C2uYM4cWokEAAgAAAEAAD4AAAIABQAAAQMAAQABAwEBAwIBAomuKbU
    }).example(['javascript:', 'xa']));

propTest('local paths and malformed URLs never open', budget,
  property(gen.constantFrom('/', './', '../', 'C:\\', 'javascript:', 'file:///', 'https://[', 'https://\\',
    'https://example.invalid:bad/', 'https://user@example.invalid/'), name, async (prefix, id) => {
    assert.deepEqual(await probe({url: prefix + id}), [null, null, null]);
  // tpbt1_VFBCVAEADS_2xxPMwGsEBwoAAAEAAD4AAAIABQAAAQMAAQABAwEBAwIBAt0QgzE
  }).example(['https://\\', 'xa']).example(['https://example.invalid:bad/', 'xa']));

propTest('each uncovered tool has a finding on its declaration line', budget,
  property(name, gen.int({min: 0, max: 9}),
    gen.constantFrom('dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'),
    async (id, pad, group) => {
      const prefix = '\n'.repeat(pad);
      const [scan, findings] = await probe({files: {
        'app/package.json': `${prefix}{\n"${group}": {\n"@farm/${id}": "1",\n"alias": "npm:lib-${id}@2"\n}}`,
        'pyproject.toml': `${prefix}[project]\ndependencies = [\n"${id}extra",\n"${id}"\n]\n`,
        'Cargo.toml': `${prefix}[dependencies]\n${id} = "1"\n`,
        'go.mod': `${prefix}module farm\nrequire farm/${id} v1.0.0\n`,
      }});
      const missing = findings.filter(f => f.code === 'TOOL_MISSING')
        .map(f => [f.message.split(' ')[0], f.path, f.line]);
      for (const [tool, path, line] of [
        [`npm:@farm/${id}`, 'app/package.json', 3], [`npm:lib-${id}`, 'app/package.json', 4],
        [`pypi:${id}extra`, 'pyproject.toml', 3], [`pypi:${id}`, 'pyproject.toml', 4],
        [`cargo:${id}`, 'Cargo.toml', 2], [`go:farm/${id}`, 'go.mod', 2],
      ]) assert.deepEqual(missing.find(([key]) => key === tool), [tool, path, pad + line]);
      for (const [key, sources] of Object.entries(scan))
        assert.ok(sources.some(s => missing.some(([k, path, line]) =>
          key === k && path === s.path && line === s.line)), key);
    // tpbt1_VFBCVAEA6C2uYM4cWokFAAEAAD4AAAIAAAoAAAQABgAAAwEAAwIAAgADAQAEAQMEAZ7lgV4
    }).example(['xa', 0, 'dependencies']));

propTest('malformed manifests return findings without crashing', budget,
  property(gen.oneOf(gen.string({charset: 'unicode', maxLength: 128}),
    gen.stringOf(gen.constantFrom('a', '"', '\\', '[', ']', '{', '}', ':', '=', '\n', '#', ' '), {maxLength: 96}),
    gen.constantFrom('[]', 'null', '{}', '1', '{"dependencies":[[]]}', '['.repeat(1100))),
  async text => {
    const files = Object.fromEntries(['package.json', 'bun.lock', 'pyproject.toml', 'go.mod', 'Cargo.toml',
      '.github/workflows/job.yml', 'wrangler.jsonc', 'Dockerfile', 'pnpm-lock.yaml', '.mcp.json'].map(p => [p, text]));
    files['nested/package.json'] = `{"scripts":{"test":${text}}}`;
    files['nested/Cargo.toml'] = `[dependencies]\na = ${text}`;
    files['nested/.mcp.json'] = `{"mcpServers":{"farm":{"command":${text}}}}`;
    const [, findings] = await probe({files});
    assert.ok(findings.some(f => f.code === 'MANIFEST_UNPARSED'));
    for (const f of findings) assert.ok(Object.hasOwn(files, f.path) && f.line >= 1);
  }));

propTest('workspace colors are stable and distinct through 4096 products', {...budget, maxRuns: 8},
  property(name, async workspace => {
    const query = {workspace, count: 4096};
    const colors = await probe(query);
    assert.equal(new Set(colors).size, query.count);
    assert.deepEqual(await probe(query), colors);
    assert.equal(colors[0], '#' + createHash('sha256').update(`${workspace}:p0`).digest('hex').slice(0, 6));
    if (workspace === 'farm') {
      // p3302 and p3385 both hash to #4f721a on the first attempt.
      assert.equal(colors[3302], '#4f721a');
      assert.notEqual(colors[3385], '#4f721a');
    }
  }).example(['farm']));
