/* The Library page: routes, tree, search, theme picker and keys. */
(function () {
  const L = window.Library, THEMES = window.LIBRARY_THEMES, MIX = window.LIBRARY_MIX, { esc, icon, href } = L;
  const $ = id => document.getElementById(id), stage = $('stage'), tree = $('tree'), bar = $('bar'), finder = $('find'), wardrobe = $('wardrobe');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => matchMedia('(max-width: 860px)').matches;
  const KEY = 'horsemen.library.v1';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const state = { theme: 'gazette', projects: {}, tree: true, since: new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10), ...saved, open: new Set(saved.open || []) };
  const only = map => Object.assign(Object.create(null), map);  // A project can have the ID `constructor`.
  state.projects = only(saved.projects);
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...state, open: [...state.open] })); } catch {} };
  const known = id => id === 'mix' || THEMES.some(t => t.id === id);
  const asked = new URLSearchParams(location.search).get('theme'); if (known(asked)) state.theme = asked, state.projects = only();
  if (!known(state.theme)) state.theme = 'gazette';

  /* ---------- where the reader is ---------- */
  function where() {
    const [id, key, ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(s => { try { return decodeURIComponent(s); } catch { return s; } });
    const p = id ? L.find(id) : null, d = p && key ? p.docs.find(x => x.key === key || x.label.toLowerCase() === key) : null;
    return { p, d, section: rest.join('/'), view: d ? 'document' : p && !p.workspace ? 'project' : 'home', lost: !!(id && !p) || !!(key && !d) };
  }
  const chosen = w => (w.p && state.projects[w.p.id]) || state.theme;
  const worn = w => { const t = chosen(w); return t === 'mix' ? MIX[w.view === 'document' ? w.d.key : w.view] : t; };

  /* ---------- themes: one stylesheet and an optional script, loaded when first worn ---------- */
  const hooks = {}, sheets = {}, scripts = {};
  L.wear = (id, own) => { hooks[id] = own; };
  function load(id) {
    sheets[id] = sheets[id] || new Promise(done => {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'themes/' + id + '.css'; link.disabled = false; link.media = 'not all';
      link.onload = link.onerror = () => done(link); document.head.append(link);
    });
    scripts[id] = scripts[id] || new Promise(done => { const s = document.createElement('script'); s.src = 'themes/' + id + '.js'; s.onload = s.onerror = () => done(); document.head.append(s); });
    return Promise.all([sheets[id], scripts[id]]);
  }
  /* A style that is still loading can outlive the page that asked for it. Then change nothing. */
  async function dress(id, wanted) {
    await load(id);
    const ready = await Promise.all(Object.entries(sheets).map(async ([key, sheet]) => [key, await sheet]));
    if (!wanted()) return false;
    for (const [key, sheet] of ready) sheet.media = key === id ? 'all' : 'not all';
    document.documentElement.dataset.theme = id;
    return true;
  }

  /* ---------- default pages: a theme can replace any of them ---------- */
  const states = { blocked: 'Blocked', next: 'Next', quiet: 'No next step recorded' };
  const docLinks = (p, cls = 'docs') => '<ul class="' + cls + '">' + p.docs.map(d => '<li><a href="' + href(p, d) + '">' + icon(d.key) + '<span><b>' + d.label + '</b><small>' + esc(d.lead || d.about) + '</small></span></a></li>').join('') + '</ul>';
  const standing = p => p.latest ? '<div class="standing" data-state="' + p.state + '">' + [['Shipped', p.latest.shipped], ['Next', p.next], ['Blocked', p.blocked]].filter(([, v]) => v)
    .map(([k, v]) => '<div data-field="' + k.toLowerCase() + '"><h3 data-label>' + k + '</h3><div class="prose">' + L.md(v, p.docs.find(d => d.key === 'progress')) + '</div></div>').join('') + '</div>' : '';
  const shot = (p, i = 0) => p.shots[i] ? '<img src="' + esc(p.shots[i].src) + '" alt="' + esc(p.name + ': ' + (p.shots[i].title || 'screenshot')) + '" loading="lazy">' : '';
  const pages = {
    home: () => '<header class="cover"><h1>' + esc(L.workspace.name) + '</h1><p class="lede">' + esc(L.workspace.mission) + '</p></header><ol class="projects">' + L.recent.map(p =>
      '<li class="project-card" data-state="' + p.state + '" style="--p:' + esc(p.color) + '"><h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2><p class="mission">' + esc(p.mission) + '</p>' +
      (p.latest ? '<p class="now"><b>' + states[p.state] + '</b> ' + esc(L.clip(p.blocked || p.next || p.latest.headline, 150)) + '</p><p class="when">' + L.when(p.date) + '</p>' : '') + docLinks(p, 'docs mini') + '</li>').join('') + '</ol>',
    project: ({ p }) => cover({ p }) + '<section class="part" data-part="now"><h2>' + (p.latest ? L.when(p.date) : 'Now') + '</h2>' + (standing(p) || '<p>No progress is recorded yet.</p>') + '</section>' +
      '<section class="part" data-part="documents"><h2>Documents</h2>' + docLinks(p) + '</section>' + connections(p) + gallery(p),
    document: ({ p, d }) => cover({ p, d }) + '<div class="sheet">' + contents(p, d) + '<div class="body">' + L.body(p, d) + '</div></div>' + turn(p, d),
  };
  const failed = '<header class="cover"><h1>No documents</h1><p class="lede">The Library could not read this workspace. Run <code>horsemen check</code> in its folder, then load this page again.</p></header>';
  const connections = p => p.diagrams.length ? '<section class="part" data-part="connections"><h2>How it connects</h2>' + p.diagrams.slice(0, 2).map(L.diagram).join('') + '</section>' : '';
  const gallery = p => p.shots.length ? '<section class="part" data-part="screens"><h2>Screens</h2><ul class="gallery">' + p.shots.slice(0, 6).map((s, i) => '<li>' + shot(p, i) + '<span>' + esc(L.clip(s.title, 60)) + '</span></li>').join('') + '</ul></section>' : '';
  const facts = (p, d) => '<dl class="facts-line">' + [['File', d.path], ['Length', Math.max(1, Math.round(d.words / 230)) + ' min read'], d.key === 'progress' && p.date && ['Newest', L.when(p.date, { month: 'short', day: 'numeric', year: 'numeric' })]].filter(Boolean).map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>';
  const cover = c => hooks[c.theme || document.documentElement.dataset.theme]?.cover?.(c, L.kit) ?? plainCover(c);
  const plainCover = ({ p, d }) => d ? '<header class="cover"><h1>' + d.label + '</h1><p class="lede">' + L.lede(p, d) + '</p>' + facts(p, d) + '</header>'
    : '<header class="cover"><h1>' + esc(p.name) + '</h1><p class="lede">' + esc(p.mission) + '</p></header>';
  const contents = (p, d) => { const list = d.outline.filter(s => s.level === 2 || (d.key === 'features' && s.level === 3)).slice(0, 40); return list.length > 2 ? '<nav class="contents" aria-label="In this document"><ol>' + list.map(s =>
    '<li data-level="' + s.level + '"><a href="' + href(p, d, s.slug) + '">' + (/^\d{4}-\d{2}-\d{2}$/.test(s.title) ? L.when(s.title, { month: 'short', day: 'numeric' }) : esc(s.title)) + '</a></li>').join('') + '</ol></nav>' : ''; };
  const turn = (p, d) => { const i = p.docs.indexOf(d), a = p.docs[i - 1], b = p.docs[i + 1]; return '<nav class="turn" aria-label="More documents">' + (a ? '<a rel="prev" href="' + href(p, a) + '">' + icon('prev') + '<span>' + a.label + '</span></a>' : '<span></span>') + (b ? '<a rel="next" href="' + href(p, b) + '"><span>' + b.label + '</span>' + icon('next') + '</a>' : '<a rel="next" href="' + href(p.workspace ? null : p) + '"><span>' + esc(p.name) + '</span>' + icon('next') + '</a>') + '</nav>'; };
  L.kit = { docLinks, standing, shot, facts, contents, turn, connections, gallery, states, cover: plainCover };

  /* ---------- the bar and the tree ---------- */
  const themeName = w => chosen(w) === 'mix' ? 'Mix' : THEMES.find(t => t.id === chosen(w)).name;
  function drawBar(w) {
    bar.innerHTML = '<button type="button" id="menu" aria-controls="tree" aria-expanded="' + document.body.classList.contains('tree-open') + '" title="Show or hide the tree (\\)">' + icon('menu') + '<span class="sr">Projects</span></button>' +
      '<nav class="crumbs" aria-label="You are here"><a href="#/"' + (w.p ? '' : ' aria-current="page"') + '>' + esc(L.workspace.name) + '</a>' + (w.p && !w.p.workspace ? icon('chevron', 14) + '<a href="' + href(w.p) + '"' + (w.d ? '' : ' aria-current="page"') + '>' + esc(w.p.name) + '</a>' : '') +
      (w.d ? icon('chevron', 14) + '<span aria-current="page">' + w.d.label + '</span>' : '') + '</nav>' +
      '<button type="button" id="open-find" title="Find in every document (/)">' + icon('search') + '<span>Find</span></button><button type="button" id="open-wardrobe" title="Change the theme (T)">' + icon('theme') + '<span>' + themeName(w) + '</span></button>';
    $('menu').onclick = toggleTree; $('open-find').onclick = openFind; $('open-wardrobe').onclick = openWardrobe;
  }
  const fresh = p => p.latest && p.date >= state.since && !L.isRead(p.latest.item);
  function drawTree(w) {
    const row = p => {
      const open = state.open.has(p.id) || w.p === p, here = w.p === p && !w.d;
      return '<li class="branch" data-state="' + p.state + '" style="--p:' + esc(p.color) + '"><div class="row"><button type="button" data-branch="' + esc(p.id) + '" aria-expanded="' + open + '" aria-label="Documents of ' + esc(p.name) + '">' + icon('chevron', 16) + '</button>' +
        '<a href="' + (p.workspace ? '#/' : href(p)) + '"' + (here || (p.workspace && w.view === 'home') ? ' aria-current="page"' : '') + '><i class="chip"></i><span>' + esc(p.name) + '</span>' + (!p.workspace && fresh(p) ? '<em class="new" title="You have not read its newest day">New</em>' : '') + '</a></div>' +
        '<ul' + (open ? '' : ' hidden') + '>' + p.docs.map(d => '<li><a href="' + href(p, d) + '"' + (w.p === p && w.d === d ? ' aria-current="page"' : '') + '>' + icon(d.key, 16) + '<span>' + d.label + '</span></a></li>').join('') + '</ul></li>';
    };
    const top = L.workspace.docs.length || L.projects.length !== 1 ? row(L.workspace) : '';
    tree.innerHTML = '<ul class="branches">' + top + L.byName.map(row).join('') + '</ul>' + (L.demo ? '<p class="note">This is a fictional sample. Run <code>horsemen open</code> in your folder.</p>' : '');
    for (const b of tree.querySelectorAll('[data-branch]')) b.onclick = () => {
      const on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', on); b.closest('.branch').querySelector('ul').hidden = !on;
      on ? state.open.add(b.dataset.branch) : state.open.delete(b.dataset.branch); keep();
    };
    tree.querySelector('ul ul [aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  function setTree(on, remember) { document.body.classList.toggle('tree-open', on); $('menu')?.setAttribute('aria-expanded', on); if (remember) { state.tree = on; keep(); } }
  const toggleTree = () => setTree(!document.body.classList.contains('tree-open'), !narrow());

  /* ---------- drawing a page ---------- */
  let shown = '', turnNo = 0, stop = null;
  async function draw(kind = 'page') {
    const w = where(), id = worn(w), me = ++turnNo, page = [id, w.p?.id, w.d?.key].join('/');
    if (page === shown && kind === 'page') return arrive(w);
    await load(id); if (me !== turnNo) return;
    const paint = async () => {
      if (!await dress(id, () => me === turnNo)) return;
      shown = page;
      const c = { ...w, theme: id }, own = hooks[id] || {}, make = own[w.view];
      stop?.(); stop = null;
      document.documentElement.style.setProperty('--p', w.p?.color || '#888'); document.documentElement.style.setProperty('--on-p', L.onColor(w.p?.color || '#888888'));
      document.body.dataset.view = w.view; document.body.dataset.doc = w.d?.key || '';
      stage.innerHTML = '<div class="page page-' + w.view + '"' + (w.d ? ' data-doc="' + w.d.key + '"' : '') + '>' + (w.lost ? '<p class="lost">That document is not in this workspace. Choose one from the tree.</p>' : '') + (window.HORSEMEN_FAILED ? failed : make ? make(c, L.kit) : pages[w.view](c)) + '</div>';
      L.settle(stage); drawBar(w); drawTree(w);
      stop = !window.HORSEMEN_FAILED && own.mount?.(stage, c, L.kit) || null;
      document.title = [w.d?.label, w.p && !w.p.workspace && w.p.name, L.workspace.name].filter(Boolean).join(' · ');
      if (narrow()) setTree(false);
    };
    await document.fonts?.ready; if (me !== turnNo) return;
    if (document.startViewTransition && !calm() && document.visibilityState === 'visible' && turnNo > 1) {
      document.documentElement.dataset.motion = kind;
      const t = document.startViewTransition(paint); t.ready.catch(() => {}); t.finished.catch(() => {}); await t.updateCallbackDone.catch(() => {});
    } else await paint();
    if (me !== turnNo) return;
    arrive(w, true);
    document.body.dataset.at = location.hash || '#/';
  }
  function arrive(w, moved) {
    const el = w.section && document.getElementById(w.section);
    if (el) { el.scrollIntoView({ block: 'start', behavior: moved || calm() ? 'auto' : 'smooth' }); el.classList.remove('landed'); void el.offsetWidth; el.classList.add('landed'); }
    else if (moved) scrollTo(0, 0);
    for (const a of stage.querySelectorAll('.contents a')) a.toggleAttribute('aria-current', !!w.section && a.hash === href(w.p, w.d, w.section));
  }
  const go = hash => { if (hash) location.hash = hash; };

  /* ---------- find ---------- */
  function openFind() {
    finder.innerHTML = '<form method="dialog"><label>' + icon('search') + '<input type="search" placeholder="Find in every document" aria-label="Find in every document" autocomplete="off" spellcheck="false"></label><button aria-label="Close">' + icon('close') + '</button></form><ol class="hits"></ol><p class="hint"></p>';
    const input = finder.querySelector('input'), list = finder.querySelector('.hits'), hint = finder.querySelector('.hint');
    const quick = () => L.recent.flatMap(p => [{ url: href(p), top: p.name, line: p.mission }]).slice(0, 7);
    const show = () => {
      const q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const mark = s => { let out = esc(s); for (const w of words) out = out.replace(new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>'); return out; };
      const hits = q ? L.search(q).map(h => ({ url: href(h.p, h.d, h.slug), top: h.p.name + ' / ' + h.d.label + (h.slug ? ' / ' + h.title : ''), line: h.line })) : quick();
      list.innerHTML = hits.map(h => '<li><a href="' + h.url + '"><b>' + mark(h.top) + '</b><span>' + mark(h.line) + '</span></a></li>').join('');
      hint.textContent = q && !hits.length ? 'No document has all of those words. Use fewer words.' : q ? hits.length + (hits.length === 40 ? ' best matches' : hits.length === 1 ? ' match' : ' matches') : 'Type any word, name or date.';
    };
    input.oninput = show; show();
    finder.onkeydown = e => {
      const links = [...list.querySelectorAll('a')], i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (links[i + 1] || links[0])?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); i > 0 ? links[i - 1].focus() : input.focus(); }
      else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); links[0]?.click(); }
    };
    list.onclick = e => { if (e.target.closest('a')) finder.close(); };
    finder.showModal(); input.focus();
  }

  /* ---------- the wardrobe ---------- */
  function openWardrobe() {
    const w = where(), own = w.p && !w.p.workspace;
    let scope = own && state.projects[w.p.id] ? 'project' : 'all';
    const tiles = [...THEMES, { id: 'mix', name: 'Mix', about: 'Each document in the theme that suits it' }];
    const show = () => {
      const on = scope === 'project' ? state.projects[w.p.id] : state.theme;
      wardrobe.innerHTML = '<header><h2>Theme</h2>' + (own ? '<fieldset><legend class="sr">Use the theme for</legend>' + [['all', 'All projects'], ['project', 'Only ' + w.p.name]].map(([v, t]) => '<label><input type="radio" name="scope" value="' + v + '"' + (scope === v ? ' checked' : '') + '><span>' + esc(t) + '</span></label>').join('') + '</fieldset>' : '') +
        '<form method="dialog"><button aria-label="Close">' + icon('close') + '</button></form></header><ul class="tiles">' + tiles.map(t => '<li><button type="button" data-tile="' + t.id + '" aria-pressed="' + (t.id === on) + '"><span class="art" aria-hidden="true"><i></i><i></i><i></i><em>' + esc(t.name) + '</em></span><b>' + t.name + '</b><small>' + t.about + '</small></button></li>').join('') + '</ul>';
      for (const r of wardrobe.querySelectorAll('[name=scope]')) r.onchange = () => { scope = r.value; if (scope === 'all') { delete state.projects[w.p.id]; keep(); draw('theme'); } show(); wardrobe.querySelector('[name=scope]:checked').focus(); };
      for (const b of wardrobe.querySelectorAll('[data-tile]')) {
        b.onpointerenter = () => b.dataset.tile !== 'mix' && load(b.dataset.tile);
        b.onclick = () => { choose(b.dataset.tile, scope === 'project' ? w.p : null); for (const x of wardrobe.querySelectorAll('[data-tile]')) x.setAttribute('aria-pressed', x === b); };
      }
    };
    show(); wardrobe.showModal(); wardrobe.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function choose(id, p) { if (p) state.projects[p.id] = id; else { state.theme = id; const w = where(); if (w.p) delete state.projects[w.p.id]; } keep(); draw('theme'); }
  function nextTheme(step) { const w = where(), ids = THEMES.map(t => t.id), i = ids.indexOf(worn(w)); choose(ids[(i + step + ids.length) % ids.length], state.projects[w.p?.id] ? w.p : null); say(THEMES.find(t => t.id === worn(where())).name); }

  /* ---------- small things ---------- */
  let timer; function say(text) { $('say').textContent = text; $('say').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('say').classList.remove('on'), 1800); }
  stage.addEventListener('click', e => {
    const b = e.target.closest('[data-read]'); if (!b) return;
    const on = !L.isRead(b.dataset.read); L.setRead(b.dataset.read, on, true); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Read' : 'Mark read';
    b.closest('[data-item]')?.toggleAttribute('data-seen', on); drawTree(where());
  });
  for (const box of [finder, wardrobe]) box.addEventListener('click', e => { if (e.target === box) box.close(); });
  document.addEventListener('click', e => { if (narrow() && document.body.classList.contains('tree-open') && !tree.contains(e.target) && !e.target.closest('#menu')) setTree(false); });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); return openFind(); }
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const w = where(), list = L.byName, i = list.indexOf(w.p);
    if (e.key === '/') { e.preventDefault(); openFind(); }
    else if (e.key === 't') openWardrobe();
    else if (e.key === ',' || e.key === '.') nextTheme(e.key === '.' ? 1 : -1);
    else if (e.key === '\\') toggleTree();
    else if (e.key === 'h') go('#/');
    else if (e.key === ']' || e.key === '[') { const p = list[(i + (e.key === ']' ? 1 : i < 0 ? 0 : -1) + list.length) % list.length]; go(href(p, w.d && p.docs.some(d => d.key === w.d.key) ? w.d : null)); }
    else if (w.p && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !hooks[worn(w)]?.arrows?.[w.view] && !e.target.closest('.table-wrap,.diagram-canvas')) { const n = w.p.docs.indexOf(w.d) + (e.key === 'ArrowRight' ? 1 : -1); if (w.p.docs[n]) go(href(w.p, w.p.docs[n])); }
    else if (e.key === 'n') { const p = L.recent.find(x => fresh(x) && x !== w.p); p ? go(href(p, 'progress', p.latest.slug)) : say('No project has news that you have not read.'); }
    else if (e.key === '?') say('/ find · T themes · , . try themes · [ ] projects · ← → documents · N next new · \\ tree · H home');
  });
  addEventListener('hashchange', () => draw());
  document.querySelector('.skip').onclick = e => { e.preventDefault(); stage.focus(); stage.scrollIntoView(); };  // The hash is the route.
  L.go = go; L.say = say; L.hooks = hooks;
  setTree(state.tree && !narrow());
  draw();
})();
