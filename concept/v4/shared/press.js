/* Horsemen Press: shared data access, record parsers, read state and chrome for the v4 concept.
   Load order on every page: ../shared/markdown.js, ../data/workspace.js, ../shared/press.js. */
(function (root) {
  const DATA = root.HORSEMEN_DATA || { workspace: { name: 'No data', owner: '', vision: '' }, products: [], imageRoot: '' };
  const MD = root.HorsemenMarkdown;

  const MEDIA = [
    { id: 'gazette',   name: 'The Gazette',   reads: 'What changed',        records: ['PROGRESS', 'CHANGELOG'] },
    { id: 'manifesto', name: 'The Manifesto', reads: 'Why it exists',       records: ['VISION', 'DECISIONS'] },
    { id: 'diary',     name: 'The Diary',     reads: 'What is going on',    records: ['PROGRESS'] },
    { id: 'blueprint', name: 'The Blueprint', reads: 'How it is built',     records: ['ANATOMY', 'BINARY'] },
    { id: 'magazine',  name: 'The Magazine',  reads: 'What it can do',      records: ['FEATURES', 'DESIGN'] },
  ];

  /* ---------- routing ---------- */
  const params = new URLSearchParams(location.search);
  const productId = params.get('p');               // null = whole workspace
  const product = id => DATA.products.find(p => p.id === id) || null;
  const current = () => (productId ? product(productId) : null);
  const href = (medium, id) => '../' + medium + '/' + (id ? '?p=' + encodeURIComponent(id) : '');
  const image = path => DATA.imageRoot + path;     // product.images[] entries are master-relative

  /* ---------- markdown helpers ---------- */
  const render = (md, base) => (MD ? MD.render(md || '', base) : '<pre>' + (md || '') + '</pre>');
  const inline = (md, base) => (MD ? MD.inline(md || '', base) : md || '');
  const plain = md => String(md || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

  /* Split Markdown into sections at one heading level. Returns [{title, body}] ; text before the first heading has title ''. */
  function sections(md, level) {
    const mark = '#'.repeat(level) + ' ';
    const out = [{ title: '', body: [] }];
    let fence = false;
    for (const line of String(md || '').split('\n')) {
      if (line.startsWith('```')) fence = !fence;
      if (!fence && line.startsWith(mark)) out.push({ title: line.slice(mark.length).trim(), body: [] });
      else out.at(-1).body.push(line);
    }
    return out.map(s => ({ title: s.title, body: s.body.join('\n').trim() })).filter(s => s.title || s.body);
  }

  /* Split a body into **Label:** fields. Returns {label: text} with lowercase keys. */
  function fields(body) {
    const out = {}; let key = '_';
    for (const line of String(body || '').split('\n')) {
      const m = line.match(/^\*\*([^*]+?):\*\*\s*(.*)$/);
      if (m) { key = m[1].trim().toLowerCase(); out[key] = m[2]; }
      else out[key] = (out[key] ? out[key] + '\n' : '') + line;
    }
    for (const k in out) out[k] = out[k].trim();
    return out;
  }
  const empty = t => !t || /^(none|not recorded|n\/a|-)\.?$/i.test(plain(t));
  const bullets = t => String(t || '').split('\n').filter(l => /^\s*[-*]\s+/.test(l)).map(l => l.replace(/^\s*[-*]\s+/, '').trim());

  /* PROGRESS.md -> [{date, shipped, people, next, blocked, proof}] newest first */
  function diary(p) {
    return sections(p?.records?.PROGRESS, 2).filter(s => /^\d{4}-\d{2}-\d{2}/.test(s.title)).map(s => {
      const f = fields(s.body);
      return { date: s.title.slice(0, 10), title: s.title, shipped: f.shipped || '', people: f['for people'] || '', next: f.next || '',
               blocked: f.blocked || '', proof: f.proof || '', extra: f._ || '', raw: s.body };
    });
  }
  /* CHANGELOG.md -> [{title, date, groups:[{title, items[]}]}] */
  function changelog(p) {
    return sections(p?.records?.CHANGELOG, 2).filter(s => s.title).map(s => ({
      title: s.title, date: (s.title.match(/\d{4}-\d{2}-\d{2}/) || [''])[0],
      groups: sections(s.body, 3).map(g => ({ title: g.title || 'Changes', items: bullets(g.body) })).filter(g => g.items.length),
    }));
  }
  /* FEATURES.md -> [{title, steps[], result, example, tip, limits, body}] */
  function features(p) {
    return sections(p?.records?.FEATURES, 3).filter(s => s.title).map(s => {
      const f = fields(s.body);
      const steps = String(f._ || '').split('\n').filter(l => /^\s*\d+\.\s+/.test(l)).map(l => l.replace(/^\s*\d+\.\s+/, ''));
      return { title: s.title, steps, result: f.result || '', example: f.example || '', tip: f.tip || '', limits: f.limits || '', body: s.body };
    });
  }
  /* VISION.md -> {title, parts:[{title, body}]} */
  function vision(p) { const s = sections(p?.records?.VISION, 2); return { parts: s.filter(x => x.title) }; }
  /* DECISIONS.md -> [{date, title, fields}] */
  function decisions(p) {
    return sections(p?.records?.DECISIONS, 2).filter(s => /^\d{4}/.test(s.title)).map(s => {
      const m = s.title.match(/^(\d{4}-\d{2}-\d{2})\s*[—-]\s*(.*)$/) || [null, '', s.title];
      const f = {}; for (const l of bullets(s.body)) { const k = l.match(/^\*\*([^*]+?):\*\*\s*(.*)$/); if (k) f[k[1].toLowerCase()] = k[2]; }
      return { date: m[1], title: m[2], fields: f };
    });
  }

  /* ---------- read state ("crossed out") ---------- */
  const KEY = 'horsemen.read.v1';
  let read = {}; try { read = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { read = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read)); } catch {} document.dispatchEvent(new CustomEvent('press:read')); };
  /* Item id convention: `${productId}:${medium}:${slug}` e.g. nook:gazette:2026-12-14 */
  const itemId = (pid, medium, key) => pid + ':' + medium + ':' + slug(key);
  const isRead = id => !!read[id];
  const setRead = (id, on = true) => { if (on) read[id] = Date.now(); else delete read[id]; save(); };
  const toggleRead = id => setRead(id, !isRead(id));
  const markAll = (ids, on = true) => { for (const id of ids) on ? (read[id] = Date.now()) : delete read[id]; save(); };

  /* Items a reader can cross out per product and medium. Used for unread badges everywhere. */
  function items(p, medium) {
    if (!p) return [];
    if (medium === 'gazette') return diary(p).filter(d => !empty(d.shipped)).map(d => itemId(p.id, 'gazette', d.date));
    if (medium === 'diary') return diary(p).map(d => itemId(p.id, 'diary', d.date));
    if (medium === 'magazine') return features(p).map(f => itemId(p.id, 'magazine', f.title));
    if (medium === 'manifesto') return [itemId(p.id, 'manifesto', 'vision')].concat(decisions(p).map(d => itemId(p.id, 'manifesto', d.date + d.title)));
    if (medium === 'blueprint') return [itemId(p.id, 'blueprint', 'anatomy')];
    return [];
  }
  const unread = (p, medium) => items(p, medium).filter(id => !isRead(id)).length;

  /* ---------- chrome: the keyring bar ---------- */
  function mountChrome(medium) {
    const p = current(); const ws = DATA.workspace;
    const bar = document.createElement('nav'); bar.className = 'press-bar'; bar.setAttribute('aria-label', 'Horsemen');
    const tabs = MEDIA.map(m => {
      const n = p ? unread(p, m.id) : DATA.products.reduce((a, x) => a + unread(x, m.id), 0);
      return '<a href="' + href(m.id, p?.id) + '"' + (m.id === medium ? ' aria-current="page"' : '') + ' title="' + m.reads + '">' + m.name.replace('The ', '') +
             (n ? ' <span class="press-count">' + n + '</span>' : '') + '</a>';
    }).join('');
    bar.innerHTML = '<a class="press-key" href="../home/">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="8" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12.5 12H22M18 12v4M21 12v3" stroke="currentColor" stroke-width="2" fill="none"/></svg>' +
      '<span>' + (ws.owner || ws.name) + '</span></a>' +
      (p ? '<span class="press-sep">/</span><a class="press-closet" href="../home/?open=' + p.id + '"><i style="background:' + p.color + '"></i>' + p.name + '</a>' : '<span class="press-sep">/</span><span class="press-closet">All closets</span>') +
      '<span class="press-tabs">' + tabs + '</span>';
    document.body.prepend(bar);
    document.addEventListener('press:read', () => { bar.remove(); mountChrome(medium); }, { once: true });
  }

  root.Press = { DATA, MEDIA, productId, product, current, href, image, render, inline, plain, slug, sections, fields, empty, bullets,
                 diary, changelog, features, vision, decisions, itemId, isRead, setRead, toggleRead, markAll, items, unread, mountChrome };
})(globalThis);
