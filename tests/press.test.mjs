/* Property and model tests for the Press library. Fictional Farm data only. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';

const budget = { seed: 7705, maxRuns: 150 };
const source = new Script(readFileSync(new URL('../web/press/shared/press.js', import.meta.url), 'utf8'));

/* A fresh Press over a shared store. The toast keeps its latest Undo so the model can press it. */
function press(store, progress = '') {
  const toast = { undo: null };
  const element = () => ({
    classList: { add() {}, remove() {} }, setAttribute() {}, set innerHTML(_) {},
    firstChild: {}, querySelector: () => ({ set onclick(fn) { toast.undo = fn; } }),
  });
  const context = {
    location: { search: '?demo', href: 'http://h/press/home/?demo', hash: '' },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { body: { append() {} }, createElement: element, dispatchEvent() {}, addEventListener() {} },
    CustomEvent: class {}, URL, URLSearchParams, setTimeout: () => 0, clearTimeout() {},
    HORSEMEN_DATA: { workspace: { name: 'Farm', owner: 'example' }, imageRoot: '', products: [
      { id: 'pear', name: 'Pear', color: '#287547', images: [], shots: [], records: { PROGRESS: progress } }] },
  };
  source.runInNewContext(context);
  return { P: context.Press, toast };
}

const title = gen.oneOf(
  gen.string({ charset: 'unicode', maxLength: 40 }),
  gen.constantFrom('Đặt hàng nhanh', '注文する', 'Список', '!!!', '  ', 'Share a board', 'Share a board!'));

propTest('item ids are readable, stable and never empty for a nonblank title', budget,
  property(title, text => {
    const { P } = press({});
    const s = P.slug(text);
    assert.match(s, /^(?:[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*)?$/u);
    assert.equal(P.slug(s), s);
    if (/[^\s]/.test(text)) assert.ok(s.length > 0, `empty slug for ${JSON.stringify(text)}`);
  }).example(['注文する']));

propTest('different scripts never share an item id', budget,
  property(gen.constantFrom(['注文する', '支払う'], ['Đặt hàng', 'Hủy đơn'], ['Купить', 'Продать'], ['!!!', '???']), ([a, b]) => {
    const { P } = press({});
    assert.notEqual(P.itemId('pear', 'magazine', a), P.itemId('pear', 'magazine', b));
  }));

const day = gen.int({ min: 0, max: 2000 }).map(n => new Date(Date.UTC(2024, 0, 1 + n)).toISOString().slice(0, 10));
propTest('the diary reads newest day first whatever the file order', budget,
  property(gen.uniqueArray(day, { minLength: 1, maxLength: 8 }), dates => {
    const progress = '# Progress\n\n' + dates.map(d => `## ${d}\n\n**Shipped:** Work on ${d}.\n`).join('\n');
    const { P } = press({}, progress);
    const seen = Array.from(P.diary(P.product('pear')), d => d.date);
    assert.deepEqual(seen, [...dates].sort().reverse());
  }));

propTest('sections never throw and fenced headings stay in their body', budget,
  property(gen.stringOf(gen.constantFrom('## ', '### ', '```', 'text', '\n', '\r\n', '- ', '**Next:** ', ' '), { maxLength: 60 }), md => {
    const { P } = press({});
    const parts = P.sections(md, 2);
    let fence = false, headings = 0;
    for (const line of md.split('\n')) {
      if (line.startsWith('```')) fence = !fence;
      if (!fence && line.startsWith('## ')) headings++;
    }
    assert.ok(parts.filter(s => s.title).length <= headings);
  }));

/* Model: a set of read ids, plus the snapshot the latest Undo restores. */
const ids = ['pear:gazette:a', 'pear:gazette:b', 'pear:diary:2026-12-01', 'pear:magazine:share'];
const op = gen.oneOf(
  gen.record({ kind: gen.constantFrom('set'), id: gen.constantFrom(...ids), on: gen.bool() }),
  gen.record({ kind: gen.constantFrom('toggle'), id: gen.constantFrom(...ids) }),
  gen.record({ kind: gen.constantFrom('all'), pick: gen.uniqueArray(gen.constantFrom(...ids), { maxLength: 4 }), on: gen.bool() }),
  gen.record({ kind: gen.constantFrom('undo') }),
  gen.record({ kind: gen.constantFrom('reload') }));

propTest('read marks follow the model through undo and reloads', budget,
  property(gen.array(op, { maxLength: 30 }), ops => {
    const store = {};
    let { P, toast } = press(store);
    const model = new Set();
    let undo = null;
    const change = (list, on) => {
      if (!list.length) return;
      const before = list.map(id => [id, model.has(id)]);
      undo = () => { for (const [id, was] of before) was ? model.add(id) : model.delete(id); };
      for (const id of list) on ? model.add(id) : model.delete(id);
    };
    for (const step of ops) {
      if (step.kind === 'set') { P.setRead(step.id, step.on); change([step.id], step.on); }
      if (step.kind === 'toggle') { const on = !model.has(step.id); P.toggleRead(step.id); change([step.id], on); }
      if (step.kind === 'all') { P.markAll(step.pick, step.on); change(step.pick.filter(id => model.has(id) !== step.on), step.on); }
      if (step.kind === 'undo' && toast.undo) { toast.undo(); undo?.(); }
      if (step.kind === 'reload') { ({ P, toast } = press(store)); undo = null; }
      for (const id of ids) assert.equal(P.isRead(id), model.has(id), `${id} after ${JSON.stringify(step)}`);
    }
  }));

propTest('a damaged read store starts empty instead of breaking the page', budget,
  property(gen.oneOf(gen.string({ maxLength: 20 }), gen.constantFrom('null', '[]', '"x"', '{"a":', '1')), raw => {
    const { P } = press({ 'horsemen.read.v1': raw });
    assert.equal(P.isRead('pear:gazette:a'), false);
    P.setRead('pear:gazette:a', true, true);
    assert.equal(P.isRead('pear:gazette:a'), true);
  }));
