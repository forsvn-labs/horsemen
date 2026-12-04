'use strict';
/* Catch-up rules (web/catchup.js): pure functions shared by the local and hosted viewers.
   All data is fictional. Failure modes covered:
   - an empty range reads as "nothing changed", not as an error or a blank rail
   - an anchor older than the history, or a record missing at the anchor, lists every line as a change
   - a force-pushed or unknown commit anchor is hidden from the reader
   - a malformed DECISIONS line breaks the ledger or shows as a decision
   - unavailable pull request data reads as "none"
   - a rate limit on commits reads as "no commits"
   - browser storage that is disabled or holds junk breaks the page, or loses Mark caught up in the tab
   - a very large range lists every commit, or says an exact count it does not know
   - Co-Authored-By and Agent trailers count agents as people, or people as agents
   - a non-signal record change surfaces on the rail
   - VISION changes are not first, or not flagged as a direction change
   - a decision tag, a review request, or the Next action is missing from Waiting on you */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/catchup.js');

const HEAD = 'f'.repeat(40), BASE = 'b'.repeat(40);
const sha = n => String(n).padStart(40, '0');
const commit = (n, date, message, name = 'Ada Park', login = 'ada') => ({ sha: sha(n), date, message, author_name: name, author_login: login, url: 'https://github.com/example/alpha/commit/' + sha(n) });

const BEFORE = {
  vision: '# Vision\n\nA quiet notes app.\n\n## Who it is for\n\nAny reader.\n',
  progress: '# Progress\n\nNext action: invite testers (Ada).\n\n## Shipping\n\n- Sync: in review.\n\n## Shipped\n\n- 2026-11-01: Export. [PR #3](https://github.com/example/alpha/pull/3)\n',
  usage: '# Usage\n\n## Features\n\n- Export notes.\n',
  structure: '# Anatomy\n\n## Map\n\n- `src/`: app.\n\n## Sources\n\n- Figma file: screens.\n',
  decisions: '# Decisions\n\n- 2026-11-02 · Export Markdown, not PDF · Why: notes move · By: Ada · Discussion: https://example.invalid/pr/3\n',
};
const NOW = {
  vision: '# Vision\n\nA quiet notes app.\n\n## Who it is for\n\nSmall teams of 3-12 people.\n',
  progress: '# Progress\n\nNext action: Ada approves the December release.\n\n## Shipping\n\n- Sync: blocked by the sync server.\n\n## Shipped\n\n- 2026-12-04: Sync over Wi-Fi. [PR #9](https://github.com/example/alpha/pull/9)\n- 2026-11-01: Export. [PR #3](https://github.com/example/alpha/pull/3)\n',
  usage: '# Usage\n\n## Features\n\n- Export notes.\n- Share a notebook by link.\n',
  structure: '# Anatomy\n\n## Map\n\n- `src/`: app.\n- `api/`: routes.\n\n## Sources\n\n- Doop canvas: screens.\n',
  decisions: '# Decisions\n\n- 2026-12-02 · Open · Free tier: one notebook or three? · By: Codex (agent) ·\n  Discussion: [thread](https://example.invalid/t/7)\n'
    + '- 2026-12-01 · Charge per team, not per seat · Why: teams share one login · By: Ada · Discussion: [PR #8](https://github.com/example/alpha/pull/8) · Governs PROGRESS\n'
    + '- not a decision line\n'
    + '- 2026-11-02 · Export Markdown, not PDF · Why: notes move · By: Ada · Discussion: https://example.invalid/pr/3\n',
};
const PATHS = { vision: 'VISION.md', progress: 'PROGRESS.md', usage: 'USAGE.md', structure: 'ANATOMY.md', decisions: 'DECISIONS.md' };

function changes(over = {}) {
  const records = {};
  for (const key of Object.keys(PATHS)) records[key] = { path: PATHS[key], before: BEFORE[key], changed: BEFORE[key] !== NOW[key], commits: [], error: null };
  records.vision.commits = [sha(2)]; records.progress.commits = [sha(3)]; records.usage.commits = [sha(4)];
  records.structure.commits = [sha(5)]; records.decisions.commits = [sha(6)];
  return {
    anchor: { sha: BASE, date: '2026-11-26T09:00:00Z', status: 'ok' }, head: HEAD,
    commits: { items: [
      commit(2, '2026-11-28T10:00:00Z', 'Narrow the audience'),
      commit(3, '2026-12-04T10:00:00Z', 'Ship sync\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'),
      commit(4, '2026-12-01T10:00:00Z', 'Share by link', 'Mira Chen', 'mira'),
      commit(5, '2026-11-29T10:00:00Z', 'Move screens to Doop\n\nAgent: Codex gpt-5.5'),
      commit(6, '2026-12-02T10:00:00Z', 'Record pricing'),
      commit(7, '2026-12-03T10:00:00Z', 'Fix a typo\n\nCo-authored-by: Mira Chen <mira@example.invalid>', 'Ada Park', 'ada'),
      commit(8, '2026-12-03T11:00:00Z', 'Refactor\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>', 'renovate[bot]', 'renovate[bot]'),
    ], truncated: false, error: null },
    records,
    merged: { items: [
      { number: 9, title: 'Sync over Wi-Fi', url: 'https://github.com/example/alpha/pull/9', merged_at: '2026-12-04T09:00:00Z', author: 'ada' },
      { number: 10, title: 'Refactor', url: 'https://github.com/example/alpha/pull/10', merged_at: '2026-12-03T11:00:00Z', author: 'mira' },
    ], truncated: false, error: null },
    open: { items: [
      { number: 11, title: 'Notebook invite links', url: 'https://github.com/example/alpha/pull/11', author: 'mira', reviewers: ['Ada'] },
      { number: 12, title: 'Unrelated', url: 'https://github.com/example/alpha/pull/12', author: 'mira', reviewers: ['someone'] },
    ], error: null },
    viewer: 'ada',
    ...over,
  };
}
const input = (over = {}, now = NOW) => ({ repo: 'example/alpha', base: `https://github.com/example/alpha/blob/${HEAD}/`, now, changes: changes(over) });

test('trailers: agents and people are told apart', () => {
  assert.deepEqual(C.actors(commit(1, 'd', 'x\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')), { people: ['Ada Park'], agents: ['Claude Opus 5.5'] });
  assert.deepEqual(C.actors(commit(1, 'd', 'x\n\nAgent: Codex gpt-5.5')), { people: ['Ada Park'], agents: ['Codex gpt-5.5'] });
  assert.deepEqual(C.actors(commit(1, 'd', 'x\n\nCo-authored-by: Mira Chen <mira@example.invalid>')), { people: ['Ada Park', 'Mira Chen'], agents: [] });
  assert.deepEqual(C.actors(commit(1, 'd', 'x', 'dependabot[bot]', 'dependabot[bot]')), { people: [], agents: ['dependabot[bot]'] });
  assert.deepEqual(C.actors(commit(1, 'd', 'x\n\nCo-Authored-By: Copilot <123+Copilot@users.noreply.github.com>')).agents, ['Copilot']);
  // A trailer in the middle of the body is not a trailer only when it is not on its own line.
  assert.deepEqual(C.actors(commit(1, 'd', 'Mentions Co-Authored-By: Claude in the subject')).agents, []);
  assert.equal(C.byLine(commit(1, 'd', 'x\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')), 'Ada Park with Claude Opus 5.5');
});

test('decisions: lines, Open, links, governed record, and malformed lines', () => {
  const list = C.parseDecisions(NOW.decisions, 'https://github.com/example/alpha/blob/x/');
  assert.equal(list.length, 3, 'a malformed line is not a decision');
  assert.deepEqual(list.map(d => [d.date, d.open, d.decision]), [['2026-12-02', true, 'Free tier: one notebook or three?'], ['2026-12-01', false, 'Charge per team, not per seat'], ['2026-11-02', false, 'Export Markdown, not PDF']]);
  assert.equal(list[1].why, 'teams share one login'); assert.equal(list[1].by, 'Ada');
  assert.deepEqual(list[1].links, [{ label: 'PR #8', href: 'https://github.com/example/alpha/pull/8' }]);
  assert.equal(list[1].record, 'progress'); assert.equal(list[2].record, null);
  assert.deepEqual(list[0].links, [{ label: 'thread', href: 'https://example.invalid/t/7' }]);
  assert.equal(C.malformedDecisions(NOW.decisions), 1);
  assert.deepEqual(C.parseDecisions('- 2026-01-01 · A · Why: b · By: c · Discussion: [rfc](docs/rfc.md)', 'https://github.com/o/r/blob/s/').at(0).links, [{ label: 'rfc', href: 'https://github.com/o/r/blob/s/docs/rfc.md' }]);
  assert.deepEqual(C.parseDecisions('- 2026-01-01 · A · Why: b · By: c · Discussion: [x](javascript:alert(1))', 'https://github.com/o/r/blob/s/').at(0).links, [], 'script links are dropped');
  assert.deepEqual(C.parseDecisions(null, ''), []);
});

test('signal rules surface five kinds of change; everything else folds', () => {
  const b = C.build(input());
  assert.equal(b.direction, true, 'VISION changed');
  assert.deepEqual(Object.keys(b.records), ['vision', 'progress', 'usage', 'structure', 'decisions']);
  const v = b.records.vision;
  assert.equal(v.stamp.label, 'Direction changed'); assert.equal(v.stamp.date, '2026-11-28');
  assert.deepEqual(v.items.map(i => [i.kind, i.section, i.before, i.after]), [['direction', 'Who it is for', 'Any reader.', 'Small teams of 3-12 people.']]);
  assert.equal(v.items[0].by, 'Ada Park'); assert.equal(v.items[0].links[0].label, 'VISION diff');
  assert.equal(v.items[0].links[0].href, `https://github.com/example/alpha/compare/${BASE}...${HEAD}`);
  assert.equal(v.items[0].links[0].path, 'VISION.md');
  assert.equal(v.items[0].links[1].href, 'https://github.com/example/alpha/commit/' + sha(2));

  const p = b.records.progress;
  assert.equal(p.stamp.label, 'Shipped');
  assert.deepEqual(p.items.map(i => i.kind), ['ship', 'next', 'blocker']);
  assert.equal(p.items[0].text, 'Sync over Wi-Fi.'); assert.equal(p.items[0].date, '2026-12-04');
  assert.ok(p.items[0].links.some(l => l.label === 'PR #9'));
  assert.equal(p.items[1].text, 'Ada approves the December release.');
  assert.equal(p.items[2].text, 'Sync: blocked by the sync server.');
  assert.equal(p.items[0].by, 'Ada Park with Claude Opus 5.5');

  assert.equal(b.records.usage.stamp.label, 'Updated');
  assert.deepEqual(b.records.usage.items.map(i => i.after), ['Share a notebook by link.']);
  assert.equal(b.records.structure.stamp.label, 'Sources changed');
  assert.deepEqual(b.records.structure.items.map(i => [i.before, i.after]), [['Figma file: screens.', 'Doop canvas: screens.']], 'the Map change folds');
  assert.equal(b.records.structure.items[0].by, 'Ada Park with Codex gpt-5.5');
  assert.equal(b.records.decisions.stamp.label, '2 decisions');

  assert.deepEqual(b.decisions.map(d => [d.decision, d.status, d.record]), [['Free tier: one notebook or three?', 'added', null], ['Charge per team, not per seat', 'added', 'progress']]);
  assert.equal(b.malformed, 1);

  assert.deepEqual(b.waiting.map(w => w.kind), ['decision', 'review', 'next']);
  assert.equal(b.waiting[0].title, 'Free tier: one notebook or three?');
  assert.equal(b.waiting[1].title, 'PR #11 “Notebook invite links” asks for your review.');
  assert.equal(b.waiting[1].links[0].href, 'https://github.com/example/alpha/pull/11');
  assert.equal(b.waiting[2].title, 'Ada approves the December release.'); assert.equal(b.waiting[2].record, 'progress');

  // Folded: commits 7 and 8 touched no surfaced record. PR #10 is merged and PROGRESS does not name it.
  assert.equal(b.folded.commits, 2); assert.equal(b.folded.agents, 2); assert.equal(b.folded.people, 2);
  assert.deepEqual(b.folded.list.map(c => c.sha), [sha(8), sha(7)], 'newest first');
  assert.deepEqual(b.folded.merged.map(pr => pr.number), [10]);
  assert.equal(b.folded.text, '2 other commits by 2 agents and 2 people · 1 merged PR not yet in PROGRESS');
  assert.deepEqual(b.notes, []);
});

test('an empty range says nothing changed', () => {
  const records = {};
  for (const key of Object.keys(PATHS)) records[key] = { path: PATHS[key], before: NOW[key], changed: false, commits: [], error: null };
  const b = C.build(input({ commits: { items: [], truncated: false, error: null }, records, merged: { items: [], truncated: false, error: null } }));
  assert.equal(b.direction, false); assert.equal(b.empty, true);
  for (const r of Object.values(b.records)) { assert.equal(r.items.length, 0); assert.equal(r.stamp, null); }
  assert.equal(b.folded.text, 'No other commits');
  assert.deepEqual(b.decisions, []);
  assert.deepEqual(b.waiting.map(w => w.kind), ['decision', 'review', 'next'], 'Waiting on you is the current state, not only new items');
});

test('a record missing at the anchor, or an anchor older than the history, is one "created" change', () => {
  const b = C.build(input({ anchor: { sha: null, date: '2020-01-01T00:00:00Z', status: 'before-history' } }));
  const records = changes().records; records.vision.before = null; records.vision.changed = true;
  const c = C.build(input({ records }));
  assert.deepEqual(c.records.vision.items.map(i => i.kind), ['created']);
  assert.equal(c.records.vision.items[0].text, 'VISION.md was added.');
  assert.equal(c.records.vision.stamp.label, 'Direction changed');
  assert.equal(b.notes[0], 'The range starts before the first commit, so it covers the whole history.');
  assert.equal(b.records.vision.items[0].links[0].href, `https://github.com/example/alpha/commits/${HEAD}/VISION.md`, 'with no base commit the evidence is the file history');
  // A record that is gone now is one change too.
  const gone = changes().records; gone.usage.changed = true;
  const d = C.build(input({ records: gone }, { ...NOW, usage: null }));
  assert.deepEqual(d.records.usage.items.map(i => i.text), ['USAGE.md was removed.']);
});

test('commit anchors: unknown, rewritten history, and the head itself', () => {
  const unknown = C.build(input({ anchor: { sha: null, date: null, status: 'unknown-commit', requested: { sha: 'abc1234' } }, commits: { items: [], truncated: false, error: null } }));
  assert.equal(unknown.blocked, 'Commit abc1234 is not in example/alpha. Choose another starting point.');
  const rewritten = C.build(input({ anchor: { sha: BASE, date: '2026-11-26T09:00:00Z', status: 'not-on-branch' } }));
  assert.match(rewritten.notes[0], /no longer on the default branch/);
  assert.equal(rewritten.blocked, null);
  const fallback = C.build(input({ anchor: { sha: null, date: '2026-11-26T09:00:00Z', status: 'unknown-commit', requested: { sha: BASE, since: '2026-11-26T09:00:00Z' } } }));
  assert.equal(fallback.blocked, null);
  assert.match(fallback.notes[0], /not in example\/alpha now; showing changes since Nov 26/);
});

test('unavailable sources say so instead of implying none', () => {
  const limit = 'GitHub denied access or reached a rate limit. Check access, then retry.';
  const b = C.build(input({
    commits: { items: [], truncated: false, error: limit },
    merged: { items: [], truncated: false, error: 'Pull requests are not available in the public view.' },
    open: { items: [], error: 'Pull requests are not available in the public view.' }, viewer: null,
  }));
  assert.equal(b.folded.text, 'Commits not available: ' + limit + ' · Merged PRs not checked: Pull requests are not available in the public view.');
  assert.deepEqual(b.sources.map(s => s.name), ['Commits', 'Pull requests']);
  assert.ok(!b.waiting.some(w => w.kind === 'review'));
  assert.deepEqual(b.waitingNotes, ['Review requests not checked: Pull requests are not available in the public view.']);
  // A record that could not be read at the anchor says so on its card.
  const records = changes().records; records.usage.error = limit; records.usage.before = null;
  const c = C.build(input({ records }));
  assert.equal(c.records.usage.error, 'Not compared: ' + limit);
  assert.deepEqual(c.records.usage.items, []);
});

test('a large range folds with a lower bound and lists a capped number of commits', () => {
  const items = Array.from({ length: 300 }, (_, i) => commit(1000 + i, '2026-12-01T00:00:00Z', 'Work ' + i, i % 2 ? 'Mira Chen' : 'Ada Park', i % 2 ? 'mira' : 'ada'));
  const b = C.build(input({ commits: { items, truncated: true, error: null }, merged: { items: [], truncated: true, error: null } }));
  assert.equal(b.folded.text, '300+ other commits by 2 people · older merged PRs not checked');
  assert.equal(b.folded.list.length, C.LIST_LIMIT);
  assert.equal(b.folded.more, 300 - C.LIST_LIMIT);
});

test('anchors: choices, defaults, and labels', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  assert.deepEqual(C.anchor('visit', { visit: null, now }), { choice: '7d', since: '2026-11-28T12:00:00Z', sha: null, label: '7 days', note: 'No visit marked yet. Showing 7 days.' });
  assert.deepEqual(C.anchor('visit', { visit: { at: '2026-11-26T09:00:00Z', sha: BASE }, now }), { choice: 'visit', since: '2026-11-26T09:00:00Z', sha: BASE, label: 'Last visit · Nov 26', note: null });
  assert.equal(C.anchor('24h', { now }).since, '2026-12-04T12:00:00Z');
  assert.equal(C.anchor('30d', { now }).since, '2026-11-05T12:00:00Z');
  assert.deepEqual(C.anchor('commit', { commit: 'ABC1234', now }), { choice: 'commit', since: null, sha: 'abc1234', label: 'Commit abc1234', note: null });
  assert.equal(C.anchor('commit', { commit: 'not a sha', now }).choice, '7d', 'a bad commit falls back to 7 days');
  assert.equal(C.anchor('junk', { now }).choice, '7d');
});

test('storage: per project, survives junk, and works when disabled', () => {
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const one = C.store(storage), key = C.storageKey({ repo: 'example/alpha', root: '' });
  assert.deepEqual(one.read(key), { visit: null, choice: 'visit', commit: '' });
  one.write(key, { visit: { at: '2026-12-05T12:00:00Z', sha: HEAD }, choice: 'visit', commit: '' });
  assert.equal(C.store(storage).read(key).visit.sha, HEAD, 'another page reads it back');
  assert.notEqual(C.storageKey({ repo: 'example/alpha', root: 'apps/web' }), key, 'each project root has its own anchor');
  box.set(key, '{"visit":{"at":"yesterday","sha":"x"},"choice":"<script>"}');
  assert.deepEqual(C.store(storage).read(key), { visit: null, choice: 'visit', commit: '' }, 'junk is ignored');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const memory = C.store(broken);
  assert.equal(memory.persistent, false);
  memory.write(key, { visit: { at: '2026-12-05T12:00:00Z', sha: HEAD }, choice: 'visit', commit: '' });
  assert.equal(memory.read(key).visit.sha, HEAD, 'the tab keeps Mark caught up without storage');
  assert.equal(C.store(null).persistent, false);
});

test('the Next action keeps the lines of its paragraph', () => {
  assert.equal(C.nextAction('# Progress\n\nNext action: build the home from\n[the proposal](docs/p.md).\n\n## Shipping\n- x'), 'build the home from [the proposal](docs/p.md).');
  assert.equal(C.nextAction('**Next action:** ship it.\n- not part of it'), 'ship it.');
  assert.equal(C.nextAction('## Next\nNext action: too late'), '');
  assert.equal(C.nextAction(null), '');
});

test('date labels and plural text', () => {
  assert.equal(C.shortDate('2026-11-26T09:00:00Z'), 'Nov 26');
  assert.equal(C.shortDate('bad'), '');
  assert.equal(C.plural(1, 'agent'), '1 agent'); assert.equal(C.plural(2, 'person', 'people'), '2 people');
});
