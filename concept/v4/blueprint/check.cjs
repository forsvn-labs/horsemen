const assert = require('node:assert/strict');
global.window = global;
global.location = {search:''};
require('../data/workspace.js');
require('../shared/press.js');
const {parse, stale} = require('./app.js');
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
console.log(plans.length,'plans checked');
