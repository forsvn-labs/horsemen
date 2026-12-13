import { cpSync, existsSync, mkdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { assert, choice, expect, host, test } from '@anomaly/tear/mbt';
import { cli, digest, fixture, git, read, write } from './cli-fixture';

const identity = ['--owner', 'farm', '--id', 'farm', '--name', 'Farm', '--vision', 'We grow fruit.'];
const members = ['apple', 'p3302', 'p3385']; // Deliberate 24-bit color collision.
const children = [...members, 'wrong-owner', 'wrong-id', 'wrong-origin'];
const membership = '.horsemen/product.json';
const owner = '# Keep\r\n*.tmp\r\n';
const block = '# horsemen:children:start\n' + [...children].sort().map(c => `/${c}/\n`).join('') +
  '# horsemen:children:end\n';
const setup = async (seed: bigint) => {
  const versioned = seed % 2n === 1n;
  const dir = fixture(), root = `${dir}/master`, reference = `${dir}/serial`;
  write(`${dir}/instructions`, 'Owner text\r\n');
  mkdirSync(`${dir}/empty`);
  git(`${dir}/empty`, 'init', '-q');
  function build(base: string, order: string[]) {
    mkdirSync(base);
    symlinkSync('../instructions', `${base}/AGENTS.md`);
    for (const name of order) {
      const path = `${base}/${name}`;
      cpSync(`${dir}/empty`, path, {recursive: true});
      if (name === 'wrong-origin') git(path, 'remote', 'add', 'origin', 'https://github.com/other/pear.git');
      if (!name.startsWith('p')) write(`${path}/${membership}`, JSON.stringify({
        version: 3, id: name, name, color: '#bb3344',
        workspace: {name: 'Farm', owner: name === 'wrong-owner' ? 'foreign' : 'farm', id: name === 'wrong-id' ? 'west' : 'farm'},
      }));
      write(`${path}/PROGRESS.md`, `## 2025-01-01\n**Shipped:** ${name} shipped\n**Blocked:** ${name === 'p3385' ? 'Rain' : 'None'}\n`);
    }
  }
  const order = [...children];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Number(seed % BigInt(i + 1));
    seed /= BigInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  build(root, order);
  build(reference, children);
  if (versioned) git(root, 'init', '-q');
  write(`${root}/.gitignore`, owner);
  const initial = digest(root);
  await cli(reference, identity, 1);
  return {dir, root, initial, versioned, expected: digest(reference, true),
    repos: children.map(c => digest(`${root}/${c}/.git`))};
};

type Action = {op: 'preview' | 'refresh' | 'init'};
const master = host({
  open: ctx => setup(ctx.seed),
  async act({root, versioned}, {op}: Action) {
    const init = versioned ? ['init', '--workspace', '.', ...identity] : identity;
    const args = op === 'preview' ? [...init, '--dry-run'] : op === 'init' ? init : [];
    const output = await cli(root, args, 1); // Three deliberately excluded checkouts.
    return ['OWNER_MISMATCH', 'WORKSPACE_MISMATCH', 'AGENTS_LINKED'].every(code => output.includes(code));
  },
  observe({root, dir, repos, initial, expected, versioned}) {
    const index = `${root}/.horsemen/workspace.json`;
    const ready = existsSync(index);
    return {
      ready, sameMode: existsSync(`${root}/.git`) === versioned,
      ignore: read(`${root}/.gitignore`) === owner + (versioned && ready ? block : ''),
      isolated: !versioned || (!git(root, 'ls-files') && (!ready ||
        !git(root, 'ls-files', '--others', '--exclude-standard', '--', ...children))),
      untouched: children.every((c, i) => repos[i] === digest(`${root}/${c}/.git`)),
      linked: readlinkSync(`${root}/AGENTS.md`) === '../instructions' && read(`${dir}/instructions`) === 'Owner text\r\n',
      exact: ready ? digest(root, true, true) === expected : digest(root) === initial,
      ids: ready ? JSON.parse(read(index)).children.map(c => c.id) : [],
      colors: ready ? members.map(c => JSON.parse(read(`${root}/${c}/${membership}`)).color) : [],
      rollup: ready ? read(`${root}/.horsemen/rollup.md`) : '',
    };
  },
  close: ({dir}) => rmSync(dir, {recursive: true, force: true}),
});

export default test<Action, {round: number}, {master: typeof master}>({
  id: 'workspace', hosts: {master}, concurrency: 2, maxSteps: 5,
  state: () => ({round: 0}),
  choices({state}) {
    if (!state.round) return [choice({op: 'preview'})];
    if (state.round === 1) return [choice({op: 'init'}), choice({op: 'init'})];
    if (state.round === 2) return [choice({op: 'refresh'}), choice({op: 'refresh'})];
    return [choice({op: 'refresh'}), choice({op: 'preview'}), choice({op: 'init'})];
  },
  act(w, a) {
    // Even a one-action draw must exercise the cold-start and warm-refresh races.
    if (w.step === 2 || w.step === 3) {
      if (w.state.round === w.step) return;
      w.hosts.master.send(a);
    }
    w.state.round = w.step;
    w.hosts.master.send(a);
  },
  reply(_, sent, ok) { assert(ok, 'reports-exclusions', sent.action.op); },
  check({snapshots: {master: s}, state}) {
    assert(s.sameMode && s.untouched && s.linked, 'master-and-owner-instructions');
    assert(s.ignore && s.isolated, 'deterministic-ignores-and-no-tracked-children');
    expect(s.ready, 'preview-never-writes').toEqual(state.round >= 2);
    assert(s.exact, 'byte-identical-to-serial-with-no-temp-files');
    if (!s.ready) return;
    expect(s.ids, 'matching-members-only').toEqual(members);
    assert(new Set(s.colors).size === members.length, 'unique-colors');
    assert(!s.rollup.includes('wrong-') && s.rollup.indexOf('p3385 shipped') < s.rollup.indexOf('apple shipped')
      && members.every(id => s.rollup.includes(`${id} shipped`)), 'only-verified-rows-blocked-first');
  },
});
