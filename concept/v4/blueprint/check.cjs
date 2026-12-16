const assert = require('node:assert/strict');
global.window = global;
const demo = process.argv.includes('--demo') || !require('node:fs').existsSync(__dirname+'/../data/workspace.js');
global.location = {search:demo?'?demo':''};
require(demo?'../sample/workspace.js':'../data/workspace.js');
require('../shared/press.js');
const {parse, stale, photos, continuation} = require('./app.js');
const plans = Press.DATA.products.map(p => parse(p.records));
for (const [i, plan] of plans.entries()) {
  const {ANATOMY, BINARY} = Press.DATA.products[i].records;
  assert.equal(plan.parts.length, (BINARY.match(/^- \*\*Store:/gm)||[]).length);
  assert.ok(plan.edges.filter(e=>e.view!=="access").length >= (ANATOMY.match(/-->|\.->/g)||[]).length);
  assert.ok(plan.edges.every(e => plan.nodes.has(e.from) && plan.nodes.has(e.to)));
}
const sample = parse({ANATOMY:'## Stack\n| ID | Job |\n|---|---|\n| tool:A | B |\n\n```mermaid\na[A] --> b & c\nb -. "optional" .-> a\n```'});
assert.deepEqual(sample.tools,['A']);
assert.equal(sample.edges.length,3);
assert.equal(sample.edges[2].dotted,true);
assert.equal(parse({}).parts.length,0);
const access = parse({ANATOMY:'## Accounts\n| Alias | Service ID |\n|---|---|\n| admin | service:host |'});
assert.equal(access.edges[0].view,'access');
assert.equal(access.nodes.get(access.edges[0].to).label,'host');
assert.equal(stale('2026-01-01','2026-01-31'),false);
assert.equal(stale('2026-01-01','2026-02-01'),true);
assert.equal(stale('None','2026-02-01'),false);

const page = {url:'https://example.org/', title:'A & B', file:'test.png'};
const product = {shots:['phone','desktop'].map(kind=>({...page,kind}))};
const html = photos(product);
assert.match(html,/PH-01[\s\S]+Desktop[\s\S]+PH-02[\s\S]+Phone/);
assert.equal(html.match(/loading="lazy"/g).length,2);
assert.equal(html.match(/href="https:\/\/example.org\/"/g).length,2);
assert.ok(html.includes('A &#38; B'));
assert.match(photos({records:{README:'```sh\necho "<hi>"\n```'}}),/Console log[\s\S]+&#60;hi&#62;/);
assert.match(photos({}),/No site photographs on file/);
for (const p of Press.DATA.products) {
  const footer = continuation(p);
  assert.ok(footer.includes(Press.href('magazine',p.id)));
  assert.ok(footer.includes(encodeURIComponent(Press.queue('blueprint')[0])));
}

const {plotTiming} = require('./app.js');
assert.deepEqual(plotTiming([]), []);
for (const lengths of [[100,300],Array(100).fill(800)]) {
  const steps = plotTiming(lengths);
  assert.equal(steps.length,lengths.length);
  assert.equal(steps[0].start,0);
  for (const [i,s] of steps.entries()) {
    if (i) assert.equal(s.start,steps[i-1].end);
    assert.ok(Math.abs((s.end-s.start)/lengths[i]-steps[0].end/lengths[0])<1e-8);
  }
  assert.ok(steps.at(-1).end>=500 && steps.at(-1).end<=1340);
}
console.log(plans.length,'plans checked, photo, navigation and plot timing tests passed');
