'use strict';
/* Catch-up: what changed since a starting point (the anchor), from raw inputs that the readers return
   (horsemen_core.gui GitHubReader.changes and web/hosted-reader.js Reader.changes). Pure rules, shared by the
   local and hosted viewers; tests/test_catchup.cjs checks them. Nothing here reads the network or the page.

   Signal rules (docs/product/catch-up.md): a change surfaces only when it
   1. changes a VISION line (first, flagged as a direction change),
   2. adds or changes a DECISIONS line,
   3. ships something (a new PROGRESS Shipped line),
   4. changes the Next action, or adds a blocker or an Open item,
   5. changes USAGE, or ANATOMY Sources.
   Everything else folds into one line of other commits and merged pull requests that PROGRESS does not name. */
(function (root) {
  const KEYS = ['vision', 'progress', 'usage', 'structure', 'decisions'];
  const NAMES = { vision: 'VISION', progress: 'PROGRESS', usage: 'USAGE', structure: 'ANATOMY', decisions: 'DECISIONS' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const LIST_LIMIT = 50, SEP = ' · ';
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, SHA40 = /^[0-9a-f]{40}$/, SHORT_SHA = /^[0-9a-f]{7,40}$/;
  const CHOICES = { '24h': ['24 hours', 1], '7d': ['7 days', 7], '30d': ['30 days', 30] };

  const plural = (n, word, many = word + 's') => n + ' ' + (n === 1 ? word : many);
  function shortDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m && +m[2] >= 1 && +m[2] <= 12 ? MONTHS[+m[2] - 1] + ' ' + +m[3] : '';
  }
  const isoSeconds = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const short = sha => String(sha || '').slice(0, 7);

  /* ---------------------------------------------------------------- the anchor */
  /* The starting point of a choice: Last visit (the commit and time of Mark caught up), 24 hours, 7 days,
     30 days, or a commit. With no visit marked, Last visit shows 7 days and says so. */
  function anchor(choice, { visit = null, commit = '', now = Date.now() } = {}) {
    if (choice === 'visit' && visit) return { choice, since: visit.at, sha: visit.sha, label: 'Last visit · ' + shortDate(visit.at), note: null };
    if (choice === 'commit') {
      const sha = String(commit || '').trim().toLowerCase();
      if (SHORT_SHA.test(sha)) return { choice, since: null, sha, label: 'Commit ' + short(sha), note: null };
    }
    const picked = Object.hasOwn(CHOICES, choice) ? choice : '7d', [label, days] = CHOICES[picked];
    return { choice: picked, since: isoSeconds(now - days * 86400000), sha: null, label,
      note: choice === 'visit' ? 'No visit marked yet. Showing 7 days.' : null };
  }

  /* Per-project reading state in browser storage: the visit (moved only by Mark caught up), the choice, and a commit.
     Junk is ignored. When storage is disabled the tab keeps the state in memory. */
  const storageKey = project => 'horsemen-catchup:' + JSON.stringify([project.repo || project.id || '', project.root || '']);
  function clean(value) {
    const out = { visit: null, choice: 'visit', commit: '' };
    if (!value || typeof value !== 'object') return out;
    const v = value.visit;
    if (v && typeof v === 'object' && ISO.test(v.at) && SHA40.test(v.sha)) out.visit = { at: v.at, sha: v.sha };
    if (value.choice === 'visit' || value.choice === 'commit' || Object.hasOwn(CHOICES, value.choice)) out.choice = value.choice;
    if (typeof value.commit === 'string' && SHORT_SHA.test(value.commit)) out.commit = value.commit;
    return out;
  }
  function store(storage) {
    const memory = new Map();
    let persistent = false;
    try { const probe = 'horsemen-catchup-probe'; storage.setItem(probe, '1'); storage.removeItem?.(probe); persistent = true; } catch { persistent = false; }
    return {
      persistent,
      read(key) {
        if (persistent) { try { const raw = storage.getItem(key); if (raw !== null) return clean(JSON.parse(raw)); } catch { /* fall back to memory */ } }
        return clean(memory.get(key));
      },
      write(key, value) {
        const safe = clean(value); memory.set(key, safe);
        if (persistent) { try { storage.setItem(key, JSON.stringify(safe)); } catch { /* the tab keeps it */ } }
        return safe;
      },
    };
  }

  /* ---------------------------------------------------------------- who did it */
  const AGENT = /\b(claude|codex|gpt|openai|copilot|cursor|devin|gemini|aider|jules|agent)\b|\[bot\]$/i;
  const AGENT_EMAIL = /noreply@anthropic\.com|@openai\.com|\[bot\]@users\.noreply\.github\.com|copilot@users\.noreply\.github\.com/i;
  /* People and agents of a commit: the author, Co-Authored-By trailers, and Agent trailers. A trailer is a line of its own
     in the last paragraph of the message. */
  function actors(commit) {
    const people = [], agents = [], add = (list, name) => { if (name && !people.concat(agents).includes(name)) list.push(name); };
    const author = String(commit?.author_name || commit?.author_login || '').trim();
    if (author) add(AGENT.test(author) || /\[bot\]$/.test(commit?.author_login || '') ? agents : people, author);
    const paragraphs = String(commit?.message || '').replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
    const last = paragraphs.length > 1 ? paragraphs[paragraphs.length - 1] : '';
    for (const line of last.split('\n')) {
      const co = /^co-authored-by:\s*(.+?)\s*(?:<([^>]*)>)?\s*$/i.exec(line);
      if (co) { add(AGENT.test(co[1]) || AGENT_EMAIL.test(co[2] || '') ? agents : people, co[1].trim()); continue; }
      const agent = /^agent:\s*(.+?)\s*$/i.exec(line);
      if (agent) add(agents, agent[1]);
    }
    return { people, agents };
  }
  function byLine(commit) {
    if (!commit) return '';
    const { people, agents } = actors(commit);
    if (!people.length) return agents.join(', ');
    return people.join(', ') + (agents.length ? ' with ' + agents.join(', ') : '');
  }

  /* ---------------------------------------------------------------- record text */
  /* Lines by section: [{section, text}] with headings, blank lines, and fenced code removed. */
  function lines(text) {
    const out = []; let section = '', fenced = false;
    for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^ {0,3}(```|~~~)/.test(raw)) { fenced = !fenced; continue; }
      if (fenced) continue;
      const heading = /^##\s+(.+?)\s*#*\s*$/.exec(raw);
      if (heading) { section = heading[1].trim(); continue; }
      if (/^#\s/.test(raw)) continue;
      const line = raw.trim();
      if (line) out.push({ section, text: line });
    }
    return out;
  }
  /* Removed and added lines in each section, as a multiset difference. A section with one removed and one added
     line reads as one changed line. */
  function diff(before, after) {
    const count = list => { const m = new Map(); for (const l of list) { const k = l.section + '\0' + l.text; m.set(k, (m.get(k) || 0) + 1); } return m; };
    const a = lines(before), b = lines(after), ca = count(a), cb = count(b);
    const take = (list, other) => list.filter(l => { const k = l.section + '\0' + l.text, n = other.get(k) || 0; if (n > 0) { other.set(k, n - 1); return false; } return true; });
    const removed = take(a, cb), added = take(b, ca), out = [];
    const sections = [...new Set([...removed, ...added].map(l => l.section))];
    for (const section of sections) {
      const r = removed.filter(l => l.section === section), d = added.filter(l => l.section === section);
      if (r.length === 1 && d.length === 1) out.push({ section, before: r[0].text, after: d[0].text });
      else { for (const l of r) out.push({ section, before: l.text, after: null }); for (const l of d) out.push({ section, before: null, after: l.text }); }
    }
    return out;
  }
  const strip = text => String(text || '').replace(/^[-*+]\s+/, '').replace(/^\*\*(.+?)\*\*/, '$1');
  const plainText = text => strip(text).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

  function safeLink(href, base) {
    try { const url = new URL(href, base || undefined); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
  }
  function linksOf(text, base) {
    const out = [], seen = new Set();
    const push = (label, href) => { const safe = safeLink(href, base); if (safe && !seen.has(safe)) { seen.add(safe); out.push({ label, href: safe }); } };
    const body = String(text || '');
    for (const m of body.matchAll(/\[([^\]\n]+)\]\(\s*<?([^\s)>]+)>?\s*\)/g)) push(m[1], m[2]);
    for (const m of body.replace(/\[[^\]\n]*\]\([^)]*\)/g, '').matchAll(/https?:\/\/[^\s)>\]]+/g)) push(m[0].replace(/^https?:\/\//, '').slice(0, 48), m[0]);
    return out;
  }

  /* The Next action line at the top of PROGRESS, with the lines that continue its paragraph. */
  function nextAction(text) {
    const top = String(text || '').replace(/\r\n?/g, '\n').split(/^##\s/m)[0];
    const m = /^\**Next action:?\**:?[ \t]*(.*(?:\n(?![ \t]*\n)(?![-*+#]).*)*)/im.exec(top);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  }

  /* ---------------------------------------------------------------- DECISIONS.md */
  /* Top-level bullets with their indented lines, outside fenced code. Same reading as records.decision_entries. */
  function entries(text) {
    const out = []; let entry = null, fenced = false;
    for (const line of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^ {0,3}(```|~~~)/.test(line)) { fenced = !fenced; if (entry !== null) out.push(entry); entry = null; continue; }
      if (fenced) continue;
      if (line.startsWith('- ')) { if (entry !== null) out.push(entry); entry = line.slice(2); }
      else if (entry !== null && /^[ \t]+\S/.test(line)) entry += ' ' + line.trim();
      else if (entry !== null) { out.push(entry); entry = null; }
    }
    if (entry !== null) out.push(entry);
    return out;
  }
  const RECORD_WORDS = [['vision', /\bVISION\b/], ['usage', /\bUSAGE\b/], ['progress', /\bPROGRESS\b/], ['structure', /\bANATOMY\b/]];
  function decision(entry, base) {
    const fields = entry.split(SEP).map(f => f.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fields[0])) return null;
    const open = fields[1] === 'Open', at = open ? 2 : 1, text = fields[at] || '';
    if (!text || /^(Why|By|Discussion):/.test(text)) return null;
    const rest = fields.slice(at + 1), field = name => (rest.find(f => f.startsWith(name + ':')) || '').slice(name.length + 1).trim();
    const why = field('Why'), by = field('By'), discussion = rest.find(f => f.startsWith('Discussion:')) || '';
    const links = linksOf(discussion, base);
    if ((!open && !why) || !by || !/\]\(|https?:\/\//.test(discussion)) return null;
    const governs = RECORD_WORDS.find(([, word]) => word.test(entry));
    return { date: fields[0], open, decision: text, why, by, links, record: governs ? governs[0] : null, key: fields[0] + '\0' + text, text: entry };
  }
  const parseDecisions = (text, base) => entries(text).map(e => decision(e, base)).filter(Boolean);
  const malformedDecisions = text => entries(text).filter(e => !decision(e, '')).length;

  /* ---------------------------------------------------------------- the briefing */
  function build({ repo, base, now = {}, changes }) {
    const c = changes || {}, a = c.anchor || {}, head = c.head || '';
    const commits = c.commits?.items || [], bySha = new Map(commits.map(x => [x.sha, x]));
    const notes = [], sinceLabel = shortDate(a.date);
    let blocked = null;
    if (a.status === 'unknown-commit' && !a.date) blocked = `Commit ${short(a.requested?.sha)} is not in ${repo}. Choose another starting point.`;
    else if (a.status === 'unknown-commit') notes.push(`Your last visit's commit ${short(a.requested?.sha)} is not in ${repo} now; showing changes since ${sinceLabel}.`);
    else if (a.status === 'not-on-branch') notes.push(`Commit ${short(a.sha)} is no longer on the default branch (history was rewritten). Showing changes since ${sinceLabel}.`);
    else if (a.status === 'before-history') notes.push('The range starts before the first commit, so it covers the whole history.');

    const diffLink = (key, path) => ({ label: NAMES[key] + ' diff', path,
      href: a.sha ? `https://github.com/${repo}/compare/${a.sha}...${head}` : `https://github.com/${repo}/commits/${head}/${path.split('/').map(encodeURIComponent).join('/')}` });
    const records = {}, evidence = new Set();
    for (const key of KEYS) {
      const r = c.records?.[key];
      if (!r) continue;
      const after = Object.hasOwn(now, key) ? now[key] : null, out = { stamp: null, items: [], error: null, changed: false };
      records[key] = out;
      if (r.error) { out.error = 'Not compared: ' + r.error; continue; }
      if (!r.changed || blocked) continue;
      out.changed = true;
      const touching = (r.commits || []).map(s => bySha.get(s)).filter(Boolean).sort((x, y) => String(y.date).localeCompare(String(x.date)));
      const latest = touching[0], date = latest ? latest.date.slice(0, 10) : (a.date || '').slice(0, 10) || null;
      const links = [diffLink(key, r.path)];
      if (latest) links.push({ label: 'commit ' + short(latest.sha), href: latest.url });
      const item = (kind, fields) => ({ kind, section: null, before: null, after: null, text: null, date, by: byLine(latest), links, ...fields });
      const items = [];
      let fresh = 0;
      if (r.before === null || r.before === undefined || after === null) {
        const name = r.path.split('/').pop();
        items.push(item('created', { text: after === null ? name + ' was removed.' : name + ' was added.' }));
      } else if (key === 'vision') {
        for (const d of diff(r.before, after)) items.push(item('direction', { section: d.section || null, before: d.before && plainText(d.before), after: d.after && plainText(d.after) }));
      } else if (key === 'progress') {
        const changes = diff(r.before, after);
        for (const d of changes) if (d.after && /^shipped$/i.test(d.section) && /^[-*+]\s/.test(d.after) && !(d.before && plainText(d.before) === plainText(d.after))) {
          const m = /^[-*+]\s+(\d{4}-\d{2}-\d{2}):?\s*(.*)$/.exec(d.after);
          items.push(item('ship', { text: plainText(String(m ? m[2] : d.after).replace(/\s*!?\[[^\]]*\]\(https?:[^)]*\)/g, '')), date: m ? m[1] : date, links: [...linksOf(d.after, base), ...links] }));
        }
        const next = nextAction;
        if (next(r.before).trim() !== next(after).trim() && next(after)) items.push(item('next', { text: plainText(next(after)) }));
        for (const d of changes) if (d.after && !/^shipped$/i.test(d.section) && /\bblock(?:ed|er|ers|s)?\b/i.test(d.after)) items.push(item('blocker', { text: plainText(d.after) }));
        for (const d of changes) if (d.after && /^(?:[-*+]\s+)?\**Open\b/.test(d.after)) items.push(item('open', { text: plainText(d.after) }));
      } else if (key === 'usage') {
        for (const d of diff(r.before, after)) items.push(item('usage', { section: d.section || null, before: d.before && plainText(d.before), after: d.after && plainText(d.after) }));
      } else if (key === 'structure') {
        for (const d of diff(r.before, after)) if (/^sources\b/i.test(d.section)) items.push(item('sources', { section: d.section, before: d.before && plainText(d.before), after: d.after && plainText(d.after) }));
      } else if (key === 'decisions') {
        const old = new Map(parseDecisions(r.before, base).map(d => [d.key, d.text]));
        fresh = parseDecisions(after, base).filter(d => old.get(d.key) !== d.text).length;
        if (fresh) items.push(item('decisions', { text: plural(fresh, 'decision') + ' added or changed.' }));
      }
      out.items = items;
      if (items.length) for (const t of touching) evidence.add(t.sha);
      const label = key === 'vision' && items.length ? 'Direction changed'
        : key === 'progress' && items.some(i => i.kind === 'ship') ? 'Shipped'
        : key === 'progress' && items.some(i => i.kind === 'next') ? 'Next action changed'
        : key === 'structure' && items.some(i => i.kind === 'sources') ? 'Sources changed'
        : key === 'decisions' && fresh ? plural(fresh, 'decision')
        : 'Updated';
      const shipDate = items.find(i => i.kind === 'ship')?.date;
      out.stamp = { label, date: label === 'Shipped' && shipDate ? shipDate : date, signal: items.length > 0 };
    }

    /* Decisions added or changed since the anchor, newest first. */
    const decisionsNow = parseDecisions(now.decisions, base), r = c.records?.decisions;
    const before = r && !r.error && r.before ? new Map(parseDecisions(r.before, base).map(d => [d.key, d.text])) : new Map();
    const ledger = blocked || !r || r.error || !r.changed ? [] : decisionsNow.filter(d => before.get(d.key) !== d.text)
      .map(d => ({ ...d, status: before.has(d.key) ? 'changed' : 'added' }));

    /* Waiting on you: the current state, whatever the range. */
    const waiting = [], waitingNotes = [];
    for (const d of decisionsNow.filter(d => d.open)) waiting.push({ kind: 'decision', title: d.decision, date: d.date, by: d.by, record: d.record, links: d.links });
    const viewer = String(c.viewer || '').toLowerCase();
    if (c.open?.error) waitingNotes.push('Review requests not checked: ' + c.open.error);
    else if (!viewer) waitingNotes.push('Review requests need GitHub sign-in.');
    else for (const pr of c.open?.items || []) if ((pr.reviewers || []).some(login => String(login).toLowerCase() === viewer))
      waiting.push({ kind: 'review', title: `PR #${pr.number} “${pr.title}” asks for your review.`, by: pr.author, record: 'progress', links: [{ label: 'PR #' + pr.number, href: pr.url }] });
    const next = nextAction(now.progress);
    if (next) waiting.push({ kind: 'next', title: plainText(next), record: 'progress', links: [] });

    /* The folded line: commits that are not evidence of a surfaced change, and merged PRs that PROGRESS does not name. */
    const other = blocked ? [] : commits.filter(x => !evidence.has(x.sha)).sort((x, y) => String(y.date).localeCompare(String(x.date)));
    const people = new Set(), agents = new Set();
    for (const x of other) { const who = actors(x); who.people.forEach(p => people.add(p)); who.agents.forEach(g => agents.add(g)); }
    const progressText = String(now.progress || '');
    const named = n => new RegExp(`/pull/${n}(?!\\d)|#${n}(?!\\d)`).test(progressText);
    const merged = blocked ? [] : (c.merged?.items || []).filter(pr => !named(pr.number));
    const parts = [], sources = [];
    if (c.commits?.error) { parts.push('Commits not available: ' + c.commits.error); sources.push({ name: 'Commits', error: c.commits.error }); }
    else if (!other.length) parts.push('No other commits');
    else {
      const who = [agents.size ? plural(agents.size, 'agent') : '', people.size ? plural(people.size, 'person', 'people') : ''].filter(Boolean).join(' and ');
      parts.push(other.length + (c.commits?.truncated ? '+' : '') + ' other ' + (other.length === 1 && !c.commits?.truncated ? 'commit' : 'commits') + (who ? ' by ' + who : ''));
    }
    const prError = c.merged?.error || c.open?.error;
    if (c.merged?.error) parts.push('Merged PRs not checked: ' + c.merged.error);
    else if (merged.length) parts.push(merged.length + (c.merged?.truncated ? '+' : '') + ' merged ' + (merged.length === 1 ? 'PR' : 'PRs') + ' not yet in PROGRESS');
    else if (c.merged?.truncated) parts.push('older merged PRs not checked');
    if (prError) sources.push({ name: 'Pull requests', error: prError });
    const list = other.slice(0, LIST_LIMIT).map(x => ({ sha: x.sha, date: String(x.date || '').slice(0, 10), title: String(x.message || '').split('\n')[0], by: byLine(x), url: x.url }));

    const empty = !blocked && Object.values(records).every(x => !x.changed) && !commits.length && !merged.length;
    return {
      blocked, notes, empty, direction: !!records.vision?.items.length,
      records, decisions: ledger, malformed: malformedDecisions(now.decisions),
      waiting, waitingNotes, sources,
      folded: { commits: other.length, truncated: !!c.commits?.truncated, agents: agents.size, people: people.size, text: parts.join(SEP), list, more: Math.max(0, other.length - LIST_LIMIT), merged },
    };
  }

  const api = { nextAction, KEYS, NAMES, LIST_LIMIT, anchor, store, storageKey, actors, byLine, lines, diff, parseDecisions, malformedDecisions, linksOf, build, shortDate, plural };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HorsemenCatchup = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
