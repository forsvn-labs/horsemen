/* Horsemen Press: shared data access, record parsers, read state and the keyring bar.
   Load order on every page: ../../markdown.js, ../shared/load-data.js, ../shared/press.js. */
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
  const demo = params.has('demo') || !!root.HORSEMEN_DEMO;
  const href = (medium, id) => { const q = []; if (id) q.push('p=' + encodeURIComponent(id)); if (params.has('demo')) q.push('demo'); return '../' + medium + '/' + (q.length ? '?' + q.join('&') : ''); };
  const home = open => { const q = []; if (open) q.push('open=' + encodeURIComponent(open)); if (params.has('demo')) q.push('demo'); return '../home/' + (q.length ? '?' + q.join('&') : ''); };
  const image = path => DATA.imageRoot + path;     // product.images[] entries are master-relative
  /* Relative links in a record resolve on GitHub, where the record is public or the reader has access. */
  const recordURL = (p, file) => {
    const repo = String(p?.remote || '').match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/);
    return repo ? `https://github.com/${repo[1]}/blob/HEAD/${p.paths?.[file.replace(/\.md$/, '')] || file}` : undefined;
  };

  /* ---------- markdown helpers ---------- */
  const render = (md, base) => (MD ? MD.render(md || '', base) : '<pre>' + (md || '') + '</pre>');
  const inline = (md, base) => (MD ? MD.inline(md || '', base) : md || '');
  const plain = md => String(md || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
  /* Readable ids in any script: accents drop, letters and digits stay. A title with neither gets a short hash. */
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
  const slug = s => {
    const words = String(s).toLowerCase().normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
    const out = Array.from(words.replace(/^-+/, '')).slice(0, 60).join('').replace(/-+$/, '');
    return out || (/\S/.test(String(s)) ? 'x' + hash(String(s)) : '');
  };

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
  /* Placeholders, and shipped lines that report nothing shipped ("Nothing shipped today."), are not news. */
  const empty = t => !t || /^(none|not recorded|n\/a|-)\.?$/i.test(plain(t)) || /^nothing (was |has been )?shipped\b/i.test(plain(t));
  const bullets = t => String(t || '').split('\n').filter(l => /^\s*[-*]\s+/.test(l)).map(l => l.replace(/^\s*[-*]\s+/, '').trim());

  /* PROGRESS.md -> [{date, shipped, people, next, blocked, proof}] newest first */
  function diary(p) {
    return sections(p?.records?.PROGRESS, 2).filter(s => /^\d{4}-\d{2}-\d{2}/.test(s.title)).map(s => {
      const f = fields(s.body);
      return { date: s.title.slice(0, 10), title: s.title, shipped: f.shipped || '', people: f['for people'] || '', next: f.next || '',
               blocked: f.blocked || '', proof: f.proof || '', extra: f._ || '', raw: s.body };
    }).sort((a, b) => (a.date < b.date) - (a.date > b.date));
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
  let read = {};
  try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); if (saved && typeof saved === 'object' && !Array.isArray(saved)) read = saved; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read)); } catch {} document.dispatchEvent(new CustomEvent('press:read')); };
  /* Item id convention: `${productId}:${medium}:${slug}` e.g. nook:gazette:2026-12-14 */
  const itemId = (pid, medium, key) => pid + ':' + medium + ':' + slug(key);
  const isRead = id => !!read[id];
  /* Every change can be undone from the toast. quiet: true skips the toast (use it for undo itself). */
  function change(ids, on, quiet) {
    const before = ids.map(id => [id, read[id]]);
    for (const id of ids) on ? (read[id] = read[id] || Date.now()) : delete read[id];
    save();
    if (!quiet && ids.length) toast((on ? 'Marked ' : 'Marked unread ') + (ids.length > 1 ? ids.length + ' items' : '1 item') + (on ? ' read' : ''), () => {
      for (const [id, t] of before) t ? (read[id] = t) : delete read[id];
      save();
    });
  }
  const setRead = (id, on = true, quiet = false) => change([id], on, quiet);
  const toggleRead = id => setRead(id, !isRead(id));
  const markAll = (ids, on = true) => change(ids.filter(id => isRead(id) !== on), on, false);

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
  const unreadAll = p => MEDIA.reduce((a, m) => a + unread(p, m.id), 0);
  const latest = p => (diary(p)[0] || {}).date || '';
  const byRecent = () => DATA.products.slice().sort((a, b) => latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name));

  /* ---------- screenshots ---------- */
  /* p.shots: [{url, kind: 'desktop'|'phone', title, file}] captured from live pages by scripts/capture-shots.py */
  const norm = u => String(u).replace(/[?#].*$/, '').replace(/\/$/, '');
  const asShot = s => s && { src: image(s.file), url: s.url, title: s.title, kind: s.kind };
  const shots = (p, kind = 'desktop') => (p?.shots || []).filter(s => s.kind === kind).map(asShot);
  /* The best screenshot for some Markdown text: a page the text links to, else the product's home page. */
  function shotFor(p, text, kind = 'desktop') {
    const list = (p?.shots || []).filter(s => s.kind === kind);
    const t = String(text || '');
    const hit = list.filter(s => norm(s.url) && t.includes(norm(s.url))).sort((a, b) => b.url.length - a.url.length)[0];
    return asShot(hit || list[0] || null);
  }

  /* The first shell code block in README or FEATURES: a quick start to show as a terminal when there is no web page. */
  function terminal(p) {
    for (const k of ['README', 'FEATURES']) {
      const m = String(p?.records?.[k] || '').match(/```(?:sh|bash|shell|zsh|console)?\n([\s\S]*?)```/);
      if (m && m[1].trim()) return m[1].trim().split('\n').slice(0, 8).join('\n');
    }
    return '';
  }

  /* ---------- reading order: "Next unread" ---------- */
  const pageOf = id => { const [pid, medium] = id.split(':'); return { pid, medium }; };
  function queue(medium) {
    const p = current(); const order = [];
    const media = MEDIA.map(m => m.id); const first = media.includes(medium) ? [medium].concat(media.filter(m => m !== medium)) : media;
    const products = p ? [p].concat(byRecent().filter(x => x.id !== p.id)) : byRecent();
    if (p) for (const m of first) order.push(...items(p, m));
    else for (const m of first) for (const x of products) order.push(...items(x, m));
    if (p) for (const x of products.slice(1)) for (const m of media) order.push(...items(x, m));
    return order.filter(id => !isRead(id));
  }
  function goNext(medium) {
    const here = decodeURIComponent(location.hash.slice(1));
    const q = queue(medium).filter(id => id !== here);
    if (!q.length) { toast('You are current. Nothing left to read.'); return; }
    const id = q[0], { pid, medium: m } = pageOf(id);
    const samePage = m === medium && (productId ? pid === productId : true);
    if (samePage) { history.replaceState(null, '', '#' + encodeURIComponent(id)); focusHash(); }
    else location.href = href(m, pid) + '#' + encodeURIComponent(id);
  }

  /* ---------- deep links: #<itemId> scrolls to the element with that id (or data-item) ---------- */
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function findItem(id) { return document.getElementById(id) || document.querySelector('[data-item="' + (root.CSS?.escape ? CSS.escape(id) : id) + '"]'); }
  function focusHash() {
    const id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    const go = el => { el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); setTimeout(() => highlight(el), reduced() ? 0 : 450); };
    const el = findItem(id); if (el) return go(el);
    const obs = new MutationObserver(() => { const e = findItem(id); if (e) { obs.disconnect(); go(e); } });
    obs.observe(document.body, { childList: true, subtree: true }); setTimeout(() => obs.disconnect(), 4000);
  }

  /* A highlighter stroke sweeps across the item a link landed on, then fades. */
  function highlight(el) {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const mark = document.createElement('div'); mark.className = 'press-marker'; mark.setAttribute('aria-hidden', 'true');
    Object.assign(mark.style, { left: (r.left + scrollX - 6) + 'px', top: (r.top + scrollY - 6) + 'px', width: (r.width + 12) + 'px', height: Math.min(r.height + 12, innerHeight * .9) + 'px' });
    document.body.append(mark); mark.addEventListener('animationend', () => mark.remove(), { once: true });
  }

  /* ---------- toast ---------- */
  let toastEl, toastTimer;
  function toast(msg, undo) {
    if (!document.body) return;
    toastEl = toastEl || Object.assign(document.createElement('div'), { className: 'press-toast', role: 'status' });
    toastEl.setAttribute('aria-live', 'polite'); document.body.append(toastEl);
    toastEl.innerHTML = '<span></span>' + (undo ? '<button type="button">Undo</button>' : '');
    toastEl.firstChild.textContent = msg;
    if (undo) toastEl.querySelector('button').onclick = () => { undo(); toastEl.classList.remove('on'); };
    toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 5000);
  }

  /* ---------- chrome: the keyring bar ---------- */
  const ICON = {
    home: '<circle cx="8" cy="12" r="4.5"/><path d="M12.5 12H22M18 12v4M21 12v3"/>',
    gazette: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 8h7M7 11h7M7 14h4"/>',
    manifesto: '<path d="M7 4h10v13l-5 3-5-3z"/><circle cx="12" cy="10" r="2.5"/>',
    diary: '<path d="M6 3h11a1 1 0 0 1 1 1v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M11 8h4"/>',
    blueprint: '<path d="M3 5h18v14H3zM3 9h18M9 9v10M13 13h5M13 16h3"/>',
    magazine: '<path d="M3 5c3 0 6 .5 9 2 3-1.5 6-2 9-2v14c-3 0-6 .5-9 2-3-1.5-6-2-9-2zM12 7v14"/>',
  };
  const icon = k => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mountChrome(medium) {
    const ws = DATA.workspace; const inMedium = MEDIA.some(m => m.id === medium);
    const bar = document.createElement('nav'); bar.className = 'press-bar'; bar.setAttribute('aria-label', 'Horsemen');
    document.body.prepend(bar); document.body.classList.add('press-has-bar');
    let open = false;

    let lastCounts = null, lastTotal = null;
    function draw() {
      const p = current();
      const total = queue(medium).length;
      const counts = MEDIA.map(m => p ? unread(p, m.id) : DATA.products.reduce((a, x) => a + unread(x, m.id), 0));
      const tabs = MEDIA.map((m, k) => {
        const n = counts[k], bump = lastCounts && lastCounts[k] !== n ? ' press-bump' : '';
        return '<a href="' + href(m.id, p?.id) + '"' + (m.id === medium ? ' aria-current="page"' : '') + ' title="' + m.name + ': ' + m.reads.toLowerCase() + '">' +
               icon(m.id) + '<span class="press-label">' + m.name.replace('The ', '') + '</span>' + (n ? '<span class="press-count' + bump + '" aria-label="' + n + ' unread">' + n + '</span>' : '') +
               (m.id === medium ? '<span class="press-ink" aria-hidden="true"></span>' : '') + '</a>';
      }).join('');
      const target = inMedium ? medium : 'gazette';
      const rows = '<a role="option" href="' + (inMedium ? href(medium) : home()) + '"' + (!p ? ' aria-selected="true"' : '') + '><i class="press-all"></i><span>All closets</span><b>' +
        DATA.products.reduce((a, x) => a + (inMedium ? unread(x, medium) : unreadAll(x)), 0) + '</b></a>' +
        byRecent().map(x => '<a role="option" data-name="' + esc(x.name.toLowerCase()) + '" href="' + (inMedium ? href(target, x.id) : home(x.id)) + '"' + (p && p.id === x.id ? ' aria-selected="true"' : '') + '>' +
          '<i style="background:' + esc(x.color) + '"></i><span>' + esc(x.name) + '</span><b>' + (inMedium ? unread(x, medium) : unreadAll(x)) + '</b></a>').join('');
      bar.innerHTML =
        '<a class="press-key" href="' + home() + '" title="All closets (h)">' + icon('home') + '<span class="press-label">' + esc(ws.owner || ws.name) + '</span></a>' +
        '<span class="press-sep" aria-hidden="true">/</span>' +
        '<div class="press-switch"><button type="button" class="press-closet" aria-haspopup="listbox" aria-expanded="' + open + '" title="Switch closet (/)">' +
          (p ? '<i style="background:' + esc(p.color) + '"></i>' + esc(p.name) : '<i class="press-all"></i>All closets') + '<svg class="press-caret" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>' +
          '<div class="press-pop"' + (open ? '' : ' hidden') + '><input type="search" placeholder="Find a closet" aria-label="Find a closet"><div class="press-list" role="listbox" aria-label="Closets">' + rows + '</div>' +
          '<p class="press-keys"><kbd>/</kbd> switch <kbd>[</kbd><kbd>]</kbd> prev/next <kbd>1</kbd>–<kbd>5</kbd> media <kbd>n</kbd> next unread</p></div></div>' +
        '<span class="press-tabs" role="list">' + tabs + '</span>' +
        '<button type="button" class="press-next' + (!total && lastTotal ? ' press-stamped' : '') + (!total ? ' is-current' : '') + '" title="Next unread (n)">' + (total ? '<span class="press-label">Next unread</span><span class="press-count' + (lastTotal !== null && lastTotal !== total ? ' press-bump' : '') + '">' + total + '</span><span aria-hidden="true">→</span>' : '<span>You are current ✓</span>') + '</button>';
      lastCounts = counts; lastTotal = total;
      const pop = bar.querySelector('.press-pop'), input = pop.querySelector('input');
      bar.querySelector('.press-closet').onclick = () => { open = !open; draw(); if (open) bar.querySelector('.press-pop input').focus(); };
      input.oninput = () => { const q = input.value.toLowerCase(); pop.querySelectorAll('[data-name]').forEach(a => a.hidden = !a.dataset.name.includes(q)); };
      pop.onkeydown = e => {
        const links = [...pop.querySelectorAll('a:not([hidden])')]; const i = links.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); (links[i + 1] || links[0]).focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); (links[i - 1] || links.at(-1)).focus(); }
        if (e.key === 'Enter' && document.activeElement === input && links[1]) { e.preventDefault(); location.href = (input.value ? links.find(a => a.dataset.name) : links[0]).href; }
        if (e.key === 'Escape') { open = false; draw(); bar.querySelector('.press-closet').focus(); }
      };
      bar.querySelector('.press-next').onclick = () => goNext(medium);
    }
    draw();
    document.addEventListener('press:read', draw);
    document.addEventListener('click', e => { if (open && !bar.querySelector('.press-switch').contains(e.target)) { open = false; draw(); } });
    document.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      const p = current(), list = byRecent(), i = p ? list.findIndex(x => x.id === p.id) : -1;
      if (e.key === 'n') goNext(medium);
      else if (e.key === '/') { e.preventDefault(); open = true; draw(); bar.querySelector('.press-pop input').focus(); }
      else if (e.key === 'h') location.href = home();
      else if ((e.key === ']' || e.key === '[') && inMedium) { const x = list[(i + (e.key === ']' ? 1 : -1) + list.length) % list.length]; location.href = href(medium, x.id); }
      else if (/^[1-5]$/.test(e.key)) location.href = href(MEDIA[+e.key - 1].id, p?.id);
      else if (e.key === '?') toast('Keys: n next unread · / switch closet · [ ] prev/next closet · 1–5 media · h home');
    });
    if (location.hash) focusHash();
    addEventListener('hashchange', focusHash);
  }

  /* ---------- page transitions (cross-document View Transitions; chrome.css opts in) ----------
     Moving right along the media tabs slides like the next object on a shelf; entering or leaving a
     closet (home <-> medium, or switching product) zooms. Unsupported browsers just navigate. */
  const ORDER = ['home'].concat(MEDIA.map(m => m.id));
  const where = url => { try { const u = new URL(url, location.href); const m = (u.pathname.match(/\/(home|gazette|manifesto|diary|blueprint|magazine)\//) || [])[1]; return { medium: m, p: u.searchParams.get('p') || u.searchParams.get('open') }; } catch { return {}; } };
  function vtType(fromURL, toURL) {
    const a = where(fromURL), b = where(toURL);
    if (!a.medium || !b.medium) return null;
    if (a.medium === b.medium && a.p === b.p) return null;
    if (a.medium === 'home' || b.medium === 'home' || a.p !== b.p) return (b.p && b.medium !== 'home') ? 'enter' : 'leave';
    return ORDER.indexOf(b.medium) > ORDER.indexOf(a.medium) ? 'forward' : 'back';
  }
  // The browser may skip any transition (hidden tab, slow page). A skip rejects its promises; that is not an error.
  const quiet = vt => { for (const k of ['ready', 'finished', 'updateCallbackDone']) vt[k]?.catch?.(() => {}); return vt; };
  if (typeof addEventListener === 'function') addEventListener('pagereveal', e => {
    if (!e.viewTransition) return;
    quiet(e.viewTransition);
    if (reduced()) { e.viewTransition.types?.add('calm'); return; }
    const from = root.navigation?.activation?.from?.url, t = from && vtType(from, location.href);
    if (t) e.viewTransition.types?.add(t); else e.viewTransition.skipTransition();
  });
  if (typeof addEventListener === 'function') addEventListener('pageswap', e => {
    if (!e.viewTransition) return;
    quiet(e.viewTransition);
    const to = e.activation?.entry?.url, t = to && vtType(location.href, to);
    if (reduced()) e.viewTransition.types?.add('calm'); else if (t) e.viewTransition.types?.add(t);
  });

  root.Press = { DATA, MEDIA, productId, product, current, href, home, image, recordURL, render, inline, plain, slug, sections, fields, empty, bullets,
                 diary, changelog, features, vision, decisions, itemId, isRead, setRead, toggleRead, markAll, items, unread, unreadAll,
                 byRecent, shots, shotFor, terminal, demo, queue, goNext, focusHash, highlight, toast, vtType, mountChrome };
})(globalThis);
