import { existsSync, mkdirSync, readdirSync, readlinkSync, rmSync } from 'node:fs';
import { assert, choice, expect, g, generated, host, test } from '@anomaly/tear/mbt';
import { cli, digest, fixture, git, read, write } from './cli-fixture';

type Source = {op: 'legacy', count: number, guide: string, evidence: string, crlf: boolean};
type Action = Source | {op: 'preview' | 'apply' | 'dirty' | 'conflict' | 'repeat'};

function legacy(root: string, a: Source) {
  const vision = '# Vision\n\nWe serve café owners.  \n'.replaceAll('\n', a.crlf ? '\r\n' : '\n');
  const history = Array.from({length: a.count}, (_, i) => ({
    date: `2024-12-0${1 + (i % 3)}`, text: `Outcome ${i}.`,
    proof: `https://example.invalid/${i}${a.evidence}`,
  }));
  const guide = a.guide === 'reference' ? '[Read][task]\n\n[task]: ../USAGE.md#export\n'
    : `[Read](../${a.guide === 'encoded' ? '%55SAGE.md' : 'USAGE.md'}#export)\n`;
  const path = `${root}/docs/guide.${a.guide === 'markdown' ? 'markdown' : 'md'}`;
  write(path, guide);
  write(`${root}/VISION.md`, vision);
  write(`${root}/ANATOMY.md`, '# Anatomy\n## Sources\n[Photo](https://drive.google.com/file/d/pear/view)\n');
  write(`${root}/USAGE.md`, '# Usage\n## Start\nLog in.\n## Export\n1. Export pears.\n');
  write(`${root}/PROGRESS.md`, '# Progress\n## Shipped\n' + history.map(h =>
    `- ${h.date}: ${h.text} [Proof](${h.proof}) · [Try it](USAGE.md#export)\n`).join(''));
  git(root, 'init', '-q');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'Legacy');
  return {vision, history, path, guide};
}

const child = host({
  open(ctx) {
    const dir = fixture(), root = `${dir}/pear`;
    if (ctx.seed % 2n) git(dir, 'init', '-q');
    const master = existsSync(`${dir}/.git`) ? digest(`${dir}/.git`) : null;
    mkdirSync(root);
    return {dir, root, master, input: null as ReturnType<typeof legacy> | null};
  },
  async act(app, a: Action) {
    const {dir, root} = app;
    if (a.op === 'legacy') {
      app.input = legacy(root, a);
      return null;
    }
    const blocked = a.op === 'dirty' || a.op === 'conflict';
    const target = `${root}/${a.op === 'dirty' ? 'PROGRESS' : 'FEATURES'}.md`;
    if (blocked) write(target, 'Keep this edit.\n');
    const before = digest(dir);
    const result = JSON.parse(await cli(dir, ['migrate', 'pear', '--json', ...(a.op === 'preview' ? [] : ['--apply'])],
      blocked ? 1 : 0));
    const same = before === digest(dir);
    if (a.op === 'dirty') git(root, 'restore', 'PROGRESS.md');
    if (a.op === 'conflict') rmSync(target);
    return {same, applied: result.products[0].applied, codes: result.findings.map(f => f.code)};
  },
  observe({dir, root, master, input}) {
    // Migration moves each document into the folder and leaves no pointer: links go straight to the new place.
    const file = (name: string) => [`${root}/.horsemen/${name}.md`, `${root}/${name}.md`].filter(existsSync).map(read)[0] ?? '';
    return {
      unchanged: master === (existsSync(`${dir}/.git`) ? digest(`${dir}/.git`) : null),
      preserved: !input || (file('VISION') === input.vision && read(input.path) === (existsSync(`${root}/.horsemen/VISION.md`)
        ? input.guide.replace(/(%55SAGE|USAGE)\.md/, '.horsemen/FEATURES.md') : input.guide)),
      // The root keeps only public files, agent instructions and the one link for design tools.
      moved: ['VISION', 'ANATOMY', 'PROGRESS', 'FEATURES', 'BINARY', 'DESIGN'].every(name =>
        existsSync(`${root}/.horsemen/${name}.md`)) && readlinkSync(`${root}/DESIGN.md`) === '.horsemen/DESIGN.md' &&
        String(readdirSync(root).filter(n => n.endsWith('.md')).sort()) === 'AGENTS.md,CHANGELOG.md,DESIGN.md,README.md',
      pointer: !existsSync(`${root}/USAGE.md`) && file('FEATURES').includes('### Export\n'),
      asset: file('BINARY').includes('https://drive.google.com/file/d/pear/view'),
      history: input?.history.every(({date, text, proof}) => {
        const section = file('PROGRESS').split(`## ${date}\n`)[1]?.split('\n## ')[0];
        return section?.includes(text) && section.includes(`[Proof](${proof})`) && section.includes('FEATURES.md#export');
      }) ?? false,
    };
  },
  close: ({dir}) => rmSync(dir, {recursive: true, force: true}),
});

export default test<Action, {done: string[]}, {child: typeof child}>({
  id: 'migration', maxSteps: 6, hosts: {child}, state: () => ({done: []}),
  choices({state: {done}}) {
    if (!done.length) return [generated('legacy', g.object({
      op: 'legacy', count: g.int(1, 7), crlf: g.bool(),
      guide: g.element(['inline', 'reference', 'markdown', 'encoded']),
      evidence: g.element(['', '?file=USAGE.md', '?file=TASTE.md', '#PROGRESS.md']),
    }))];
    const pending = (['preview', 'dirty', 'conflict'] as const).filter(op => !done.includes(op));
    if (pending.length) return pending.map(op => choice({op}));
    return [choice({op: done.includes('apply') ? 'repeat' : 'apply'})];
  },
  act(w, a) { w.state.done.push(a.op); w.hosts.child.send(a); },
  reply(_, sent, reply) {
    const {op} = sent.action;
    if (op === 'legacy') return;
    const {same, applied, codes} = reply as {same: boolean, applied: boolean, codes: string[]};
    expect(applied, `${op}-publication`).toEqual(op === 'apply');
    expect(same, `${op}-bytes`).toEqual(op !== 'apply');
    if (op === 'dirty' || op === 'conflict') assert(codes.includes(`MIGRATE_${op.toUpperCase()}`), `${op}-blocked`);
  },
  check({state, snapshots: {child: s}}) {
    assert(s.unchanged && s.preserved, 'master-and-vision-unchanged-and-guide-follows');
    if (!state.done.includes('apply')) return;
    assert(s.moved, 'one-folder-holds-every-document');
    assert(s.pointer, 'incoming-guide-resolves');
    assert(s.history, 'dated-history-and-proof-survive');
    assert(s.asset, 'original-asset-survives');
  },
});
