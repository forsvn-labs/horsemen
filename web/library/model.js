/* The Library's data: projects, documents, links and search. No page code here, so tests can load it. */
(function (root) {
  const Press = root.Press, DATA = Press.DATA;
  const HOST = 'http://library.invalid/';
  const DOCS = [
    ['vision', 'Vision', 'Why it exists'], ['progress', 'Progress', 'What happened and what comes next'], ['features', 'Features', 'What it can do and how'],
    ['anatomy', 'Anatomy', 'Tools, map and connections'], ['binary', 'Vault', 'Originals stored outside Git'], ['design', 'Design', 'Colors, type and taste'],
    ['decisions', 'Decisions', 'What was decided and why'], ['readme', 'Readme', 'The front door'], ['changelog', 'Changelog', 'Releases'],
  ].map(([key, label, about]) => ({ key, label, about }));

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* The same anchor as GitHub and `horsemen read … --section`. */
  const slug = s => String(s).trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-');
  const plain = s => Press.plain(String(s ?? '').replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')), sections = Press.sections, none = Press.empty;
  function clip(text, max = 160) {
    const t = plain(text); if (t.length <= max) return t;
    const stop = t.slice(0, max + 1).match(/^.*[.!?](?=\s)/)?.[0];
    return stop && stop.length > max * .45 ? stop : t.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
  }
  const first = text => { const t = plain(text); return (t.match(/^.*?[.!?](?=\s|$)/) || [t])[0]; };
  /* A sentence short enough for a headline: cut at a clause before cutting at a word. */
  function headline(text) {
    const t = first(text).replace(/\.$/, ''), stop = t.length > 72 && t.slice(18).search(/[:;(]\s?| — | because | so that |, (?:and|so|which|but) /);
    const out = stop && stop > 0 && stop < 80 ? t.slice(0, 18 + stop).replace(/[\s,:;(—]+$/, '') : clip(t, 100);
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  /* Ordered [label, text] pairs. A repeated label keeps every entry. Text before the first label has the label ''. */
  function fields(body) {
    const out = [['', '']]; let fence = false;
    for (const line of String(body || '').split('\n')) {
      if (/^\s*```/.test(line)) fence = !fence;
      const m = !fence && line.match(/^(?:[-*]\s+)?\*\*([^*]{1,40}?):\*\*\s*(.*)$/);
      if (m) out.push([m[1].trim(), m[2]]); else out.at(-1)[1] += '\n' + line;
    }
    return out.map(([k, v]) => [k, v.trim()]).filter(([k, v]) => k || v);
  }
  const get = (list, name) => list.filter(([k]) => k.toLowerCase() === name).map(([, v]) => v).join('\n\n');
  /* Front matter of DESIGN.md: a map of maps. Only the shapes this record uses. */
  function front(text) {
    const m = String(text || '').match(/^---\n([\s\S]*?)\n---\n?/); if (!m) return { data: {}, body: text || '' };
    const data = {}, stack = [[-1, data]];
    for (const line of m[1].split('\n')) {
      const x = line.match(/^(\s*)([\w.$-]+|"[^"]+"):\s*(.*)$/); if (!x) continue;
      const depth = x[1].length, key = x[2].replace(/"/g, ''), value = x[3].trim();
      while (stack.at(-1)[0] >= depth) stack.pop();
      if (value) stack.at(-1)[1][key] = value.replace(/^(["'])(.*)\1$/, '$2');
      else { const map = {}; stack.at(-1)[1][key] = map; stack.push([depth, map]); }
    }
    return { data, body: text.slice(m[0].length) };
  }

  function outline(text) {
    const out = []; let fence = false;
    for (const line of String(text || '').replace(/<!--[^]*?-->/g, '').split('\n')) {
      if (/^\s*```/.test(line)) fence = !fence;
      const m = !fence && line.match(/^(#{2,3})\s+(.+?)\s*#*$/);
      if (m) out.push({ level: m[1].length, title: plain(m[2]), slug: slug(plain(m[2])) });
    }
    return out;
  }
  function lead(text) {  // The first real sentence of a document.
    for (const block of front(text).body.replace(/<!--[^]*?-->/g, '').replace(/```[^]*?```/g, '').split(/\n\s*\n/)) {
      const t = block.trim(); if (t && !/^(#|\||[-*] |\d+\. |>|<|\*\*|!\[|\[!)/.test(t)) return clip(t, 170);
    }
    return '';
  }

  /* The paragraph above the first section. The cover shows it, so the body does not repeat it. */
  function opening(text) {
    const top = front(text).body.replace(/<!--[^]*?-->/g, '').split(/^## /m)[0].replace(/^#\s+.*$/m, '').trim().split(/\n\s*\n/)[0]?.trim() || '';
    return top && top.length < 320 && !/^(#|\||[-*+] |\d+\. |>|<|```|!\[|\[!\[|\*\*[^*]+:\*\*)/.test(top) ? top : '';
  }

  function shelf(raw, workspace) {
    const records = raw.records || (raw.vision ? { VISION: raw.vision } : {}), places = raw.paths || {};
    const at = name => (raw.path && raw.path !== '.' ? raw.path + '/' : '') + (places[name] || '.horsemen/' + name + '.md');
    const p = { id: raw.id || 'workspace', name: raw.name || raw.id, color: raw.color || '#6b6b6b', path: raw.path || '.', workspace, records, raw,
                remote: raw.remote || '', shots: workspace ? [] : Press.shots(raw), phones: workspace ? [] : Press.shots(raw, 'phone'), images: raw.images || [] };
    p.docs = DOCS.filter(d => records[d.key.toUpperCase()]).map(d => {
      const name = d.key.toUpperCase(), text = records[name];
      return { ...d, name, text, path: at(name), base: HOST + at(name), outline: outline(text), words: plain(text).split(' ').length, lead: lead(text), opening: opening(text) };
    });
    const mission = sections(records.VISION, 2).find(s => /mission/i.test(s.title)) || sections(records.VISION, 2).find(s => s.title && s.body);
    p.mission = mission ? clip(mission.body.split(/\n\s*\n/)[0], 240) : lead(records.README);
    p.days = sections(records.PROGRESS, 2).filter(s => /^\d{4}-\d{2}-\d{2}/.test(s.title)).map(s => {
      const f = fields(s.body);
      const day = { date: s.title.slice(0, 10), title: s.title, fields: f, body: s.body, slug: slug(plain(s.title)) };
      for (const name of ['shipped', 'for people', 'next', 'blocked', 'proof']) { const v = get(f, name); day[name.replace('for people', 'people')] = none(v) ? '' : v; }
      day.item = Press.itemId(p.id, 'diary', day.date);
      day.headline = headline(day.shipped || day.people || day.next || f[0]?.[1] || 'No change recorded');
      return day;
    }).sort((a, b) => b.date.localeCompare(a.date));
    p.latest = p.days[0] || null;
    p.date = p.latest?.date || '';
    p.next = p.latest?.next || '';
    p.blocked = p.latest?.blocked || '';
    p.state = p.blocked ? 'blocked' : p.next ? 'next' : 'quiet';
    p.features = Press.features({ records });
    p.stack = [...String(records.ANATOMY || '').matchAll(/^\|\s*`([a-z][\w-]*):([^`]+)`\s*\|([^|]*)\|([^|]*)\|/gm)].map(m => ({ kind: m[1], name: m[2], version: plain(m[3]), job: plain(m[4]) }))
      .filter((t, i, all) => all.findIndex(o => o.kind === t.kind && o.name === t.name) === i);
    p.diagrams = [...String(records.ANATOMY || '').matchAll(/```mermaid\n([\s\S]*?)```/g)].map(m => m[1]);
    p.vault = sections(records.BINARY, 2).flatMap(s => sections(s.body, 3)).filter(s => /\*\*Store:\*\*/.test(s.body)).map(s => {
      const f = fields(s.body.replace(/^\s*[-*]\s+(?=\*\*)/gm, '')); const o = Object.fromEntries(f.map(([k, v]) => [k.toLowerCase(), v]));
      return { id: s.title, title: plain(o.title || s.title), fields: f, ...Object.fromEntries(['kind', 'store', 'purpose', 'open', 'access', 'verified'].map(k => [k, plain(o[k] || '')])) };
    });
    p.words = p.docs.reduce((n, d) => n + d.words, 0);
    return p;
  }

  // A child can have the workspace's name, as in farm/farm. Then the workspace gives way, so each has an address.
  const twin = DATA.products.some(p => p.id === DATA.workspace.id);
  const workspace = shelf({ ...DATA.workspace, path: '.', ...(twin && { id: '~' + DATA.workspace.id }) }, true);
  const projects = DATA.products.map(p => shelf(p, false));
  const recent = projects.slice().sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  const byName = projects.slice().sort((a, b) => a.name.localeCompare(b.name));
  const all = (workspace.docs.length ? [workspace] : []).concat(projects);
  const find = id => all.find(p => p.id === id) || null;
  const paths = new Map(all.flatMap(p => p.docs.map(d => [d.path, { p, d }])));

  const href = (p, doc, section) => '#/' + [p && p.id, doc && (doc.key || doc), section].filter(Boolean).map(encodeURIComponent).join('/');
  /* Where a link inside a document goes: another document here, a file on GitHub, or nowhere. */
  function resolve(url) {
    if (!url.startsWith(HOST)) return { url };
    const read = s => { try { return decodeURIComponent(s); } catch { return s; } };  // `100%.txt` is a name, not a code.
    const u = new URL(url), path = read(u.pathname).slice(1), hash = read(u.hash.slice(1));
    const hit = paths.get(path) || paths.get(path.replace(/(^|\/)([A-Z]+\.md)$/, '$1.horsemen/$2'));
    if (hit) return { url: href(hit.p, hit.d, hash), inside: true };
    const owner = projects.filter(p => p.path === '.' || path.startsWith(p.path + '/')).sort((a, b) => b.path.length - a.path.length)[0];
    const file = owner && (owner.path === '.' ? path : path.slice(owner.path.length + 1));
    const remote = owner && Press.recordURL({ remote: owner.remote }, file);
    return { url: remote ? remote + u.hash : null, path };
  }

  let index;
  function search(query, limit = 40) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
    index = index || all.flatMap((p, order) => p.docs.flatMap((d, i) => {
      const parts = [{ title: d.label, slug: '', body: '' }]; let fence = false;
      for (const line of d.text.split('\n')) {
        if (/^\s*```/.test(line)) fence = !fence;
        const m = !fence && line.match(/^#{1,4}\s+(.+)/);
        if (m) parts.push({ title: plain(m[1]), slug: slug(plain(m[1])), body: '' }); else parts.at(-1).body += line + '\n';
      }
      return parts.filter(s => s.body.trim() || s.slug).map(s => ({ p, d, ...s, rank: order * 10 + i, low: (p.name + ' ' + d.label + ' ' + s.title + ' ' + s.body).toLowerCase(), head: (p.name + ' ' + d.label + ' ' + s.title).toLowerCase() }));
    }));
    const hits = [];
    for (const s of index) {
      if (!words.every(w => s.low.includes(w))) continue;
      const line = s.body.split('\n').find(l => words.some(w => l.toLowerCase().includes(w))) || s.body.split('\n').find(l => l.trim()) || '';
      hits.push({ ...s, line: plain(line.replace(/^\s*[-*|]\s*/, '').replace(/\|/g, ' · ')).slice(0, 180), score: words.reduce((n, w) => n + 5 * s.head.includes(w) + Math.min(5, s.low.split(w).length - 1), 0) });
    }
    return hits.sort((a, b) => b.score - a.score || a.rank - b.rank).slice(0, limit);
  }

  /* A small seeded random source, so a project draws the same way every time. */
  function dice(seed) {
    let h = 1779033703; for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 3432918353) >>> 0;
    const next = () => { h = (h + 0x6D2B79F5) >>> 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    return Object.assign(next, { range: (a, b) => a + next() * (b - a), int: (a, b) => Math.floor(a + next() * (b - a + 1)), pick: list => list[Math.floor(next() * list.length)] });
  }
  const when = (iso, options = { weekday: 'long', month: 'long', day: 'numeric' }) => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('en-US', options); };
  /* Ink that stays readable on a color. */
  function onColor(hex) {
    const n = parseInt(String(hex).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255) > .19 ? '#111' : '#fff';
  }

  root.Library = { DOCS, workspace, projects, recent, byName, all, find, href, resolve, search, fields, front, sections, outline, esc, slug, plain, clip, first, none, dice, when, onColor,
                   demo: Press.demo, isRead: Press.isRead, setRead: Press.setRead };
})(globalThis);
