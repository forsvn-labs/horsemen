/* Document text to semantic blocks. Every theme styles the same blocks, and no block drops text. */
(function (root) {
  const L = root.Library, { esc, slug, plain, sections, fields, none } = L;
  const md = (text, d) => root.HorsemenMarkdown.render(text || '', d.base);
  const inline = (text, d) => root.HorsemenMarkdown.inline(text || '', d.base);

  const ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4.5 4.5"/>',
    theme: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.9 0-1.3-1-1.6-1-2.7 0-1 .8-1.7 1.9-1.7h1.9a3.7 3.7 0 0 0 3.7-3.9c0-3.9-3.9-6.8-8.5-6.8z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="9.5" r="1"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', out: '<path d="M9 6h9v9M18 6 6.5 17.5"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    prev: '<path d="M19 12H5m6-6-6 6 6 6"/>', next: '<path d="M5 12h14m-6-6 6 6-6 6"/>', stop: '<circle cx="12" cy="12" r="8.5"/><path d="M7.5 12h9"/>',
    vision: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    progress: '<path d="M6 3v18M6 5h11l-2.5 3.5L17 12H6"/>', features: '<path d="M4 6.5h3v3H4zM4 14.5h3v3H4zM11 8h9M11 16h9"/>',
    anatomy: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="9" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="m8.4 6.7 7.2 1.7M6.8 8.4l1.6 7.2M16.2 10.8l-5.5 5.6"/>',
    binary: '<path d="M4 5h16v14H4z"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5V6.500M12 17.5v-2M15.5 12h2M6.5 12h2"/>', design: '<path d="M4 20c4 0 5-1.5 5-4 0-1.5 1.5-2.5 3-1l7-8.5a1.8 1.8 0 0 0-2.5-2.5L8 11c1.5 1.500.5 3-1 3-2.5 0-4 2-3 6z"/>',
    decisions: '<path d="M12 21v-8M12 13 5 6M12 13l7-7M5 10V6h4M15 6h4v4"/>', readme: '<path d="M4 20V9l8-5 8 5v11h-6v-6h-4v6z"/>', changelog: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><circle cx="12" cy="12" r="4"/>',
  };
  const icon = (name, size = 20) => '<svg class="icon" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';

  const lede = (p, d) => !d ? esc(p.mission) : d.opening ? inline(d.opening.replace(/\n/g, ' '), d) : esc(d.about);
  /* Text above the first section, without the paragraph that the cover already shows. */
  const intro = (text, d) => { let t = text.replace(/^#\s+.*$/m, '').trim(); if (d.opening && t.startsWith(d.opening)) t = t.slice(d.opening.length).trim(); return t ? '<div class="intro">' + md(t, d) + '</div>' : ''; };
  const part = (title, body, d, cls = '') => '<section class="part ' + cls + '" data-part="' + slug(plain(title)) + '">' + (title ? '<h2>' + inline(title, d) + '</h2>' : '') + body + '</section>';
  const parts = (text, d, special = {}) => sections(text, 2).map(s => {
    if (!s.title) return intro(s.body, d);
    const own = s.title.toLowerCase();  // A title such as `Constructor` is not a renderer.
    return (Object.hasOwn(special, own) ? special[own](s) : null) ?? part(s.title, '<div class="prose">' + md(s.body, d) + '</div>', d);
  }).join('');

  const FIELD = { shipped: 'Shipped', 'for people': 'For people', next: 'Next', blocked: 'Blocked', proof: 'Proof' };
  const field = ([k, v], d) => !k ? '<div class="prose">' + md(v, d) + '</div>'
    : '<div class="field" data-field="' + slug(k) + '"' + (none(v) ? ' data-none' : '') + '><h3 data-label>' + esc(FIELD[k.toLowerCase()] || k) + '</h3><div class="prose">' + md(v || 'Not recorded.', d) + '</div></div>';
  const readButton = item => '<button type="button" class="mark" data-read="' + esc(item) + '" aria-pressed="' + L.isRead(item) + '">' + icon('check', 16) + '<span>' + (L.isRead(item) ? 'Read' : 'Mark read') + '</span></button>';
  function day(x, d, newest) {
    return '<article class="day' + (newest ? ' newest' : '') + (x.blocked ? ' is-blocked' : '') + '" id="' + esc(x.slug) + '" data-item="' + esc(x.item) + '"' + (L.isRead(x.item) ? ' data-seen' : '') + '>' +
      '<header><h2><time datetime="' + x.date + '"><span class="weekday">' + L.when(x.date, { weekday: 'long' }) + '</span> <span class="date">' + L.when(x.date, { month: 'long', day: 'numeric' }) + '</span> <span class="year">' + x.date.slice(0, 4) + '</span></time>' +
      (x.title.length > 10 ? ' <span class="extra">' + inline(x.title.slice(10).replace(/^\s*[—–:-]\s*/, ''), d) + '</span>' : '') + '</h2>' + readButton(x.item) + '</header>' + x.fields.map(f => field(f, d)).join('') + '</article>';
  }
  function progress(p, d) {
    const all = sections(d.text, 2), other = all.filter(s => s.title && !/^\d{4}-\d{2}-\d{2}/.test(s.title));
    return (all[0] && !all[0].title ? intro(all[0].body, d) : '') + '<div class="days">' + p.days.map((x, i) => day(x, d, !i)).join('') + '</div>' + other.map(s => part(s.title, '<div class="prose">' + md(s.body, d) + '</div>', d)).join('');
  }
  function features(p, d) {
    const card = s => {
      const f = fields(s.body), steps = f[0] && !f[0][0] ? f.shift()[1] : '';
      return '<article class="feature"><h3>' + inline(s.title, d) + '</h3>' + (steps ? '<div class="steps">' + md(steps, d) + '</div>' : '') + (f.length ? '<div class="facts">' + f.map(x => field(x, d)).join('') + '</div>' : '') + '</article>';
    };
    return sections(d.text, 2).map(s => {
      const [lead, ...cards] = sections(s.body, 3).reduce((a, x) => (x.title ? a.push(x) : (a[0] = x), a), [null]);
      if (!s.title) return intro(s.body, d);
      return part(s.title, (lead ? '<div class="prose">' + md(lead.body, d) + '</div>' : '') + (cards.length ? '<div class="features">' + cards.map(card).join('') + '</div>' : ''), d);
    }).join('');
  }
  const STORES = { drive: 'Google Drive', doop: 'Doop', git: 'Git LFS', 'git-lfs': 'Git LFS', figma: 'Figma', s3: 'S3', r2: 'R2' };
  function asset(s, d) {
    const f = fields(s.body.replace(/^\s*[-*]\s+(?=\*\*)/gm, '')), o = Object.fromEntries(f.map(([k, v]) => [k.toLowerCase(), v]));
    const open = /^https:\/\//.test(plain(o.open || '')) ? plain(o.open) : '';
    const rest = f.filter(([k]) => !['title', 'purpose', 'open', 'kind', 'store', 'locator'].includes(k.toLowerCase()));
    return '<article class="asset" id="' + esc(slug(s.title)) + '" data-kind="' + esc(slug(plain(o.kind || 'file'))) + '"><h3>' + inline(o.title || s.title, d) + '</h3>' +
      '<p class="held"><b>' + esc(plain(o.kind || 'original')) + '</b> in <b>' + esc(STORES[plain(o.store || '')] || plain(o.store || 'an unknown store')) + '</b></p>' +
      (o.purpose ? '<div class="purpose prose">' + md(o.purpose, d) + '</div>' : '') +
      '<dl>' + rest.map(([k, v]) => k ? '<div><dt>' + esc(k) + '</dt><dd>' + inline(v, d) + '</dd></div>' : '').join('') + '</dl>' +
      (open ? '<p><a class="open" target="_blank" rel="noopener noreferrer" href="' + esc(open) + '">Open original ' + icon('out', 16) + '</a></p>' : '') +
      (o.locator ? '<details><summary>Locator</summary><p><code>' + esc(plain(o.locator)) + '</code></p><p>ID: <code>' + esc(s.title) + '</code></p></details>' : '') + '</article>';
  }
  function vault(p, d) {
    return sections(d.text, 2).map(s => {
      if (!s.title) return intro(s.body, d);
      const all = sections(s.body, 3), assets = all.filter(x => x.title && /\*\*(Store|Locator|Kind):\*\*/.test(x.body));
      const lead = all.filter(x => !assets.includes(x)).map(x => (x.title ? '### ' + x.title + '\n\n' : '') + x.body).join('\n\n');
      return part(s.title, (lead ? '<div class="prose">' + md(lead, d) + '</div>' : '') + (assets.length ? '<div class="vault">' + assets.map(x => asset(x, d)).join('') + '</div>' : ''), d);
    }).join('');
  }
  function design(p, d) {
    const { data, body } = L.front(d.text), css = v => /^#[0-9a-f]{3,8}$|^(rgb|hsl|oklch|oklab|lab|lch|color)\([^;{}]*\)$/i.test(v);
    const colors = Object.entries(typeof data.colors === 'object' ? data.colors : {}).filter(([, v]) => typeof v === 'string');
    const type = Object.entries(typeof data.typography === 'object' ? data.typography : {}).filter(([, v]) => v && typeof v === 'object');
    const scale = ['rounded', 'spacing'].map(k => [k, Object.entries(typeof data[k] === 'object' ? data[k] : {})]).filter(([, v]) => v.length);
    const swatches = colors.length ? '<ul class="swatches">' + colors.map(([k, v]) => '<li><i' + (css(v) ? ' style="background:' + esc(v) + '"' : '') + '></i><b>' + esc(k) + '</b><code>' + esc(v) + '</code></li>').join('') + '</ul>' : '';
    const faces = type.length ? '<ul class="faces">' + type.map(([k, v]) => '<li>' + (v.fontFamily ? '<span class="specimen" style="font-family:' + esc(String(v.fontFamily).replace(/[;{}"]/g, '')) + '">Aa</span>' : '') + '<b>' + esc(k) + '</b>' + (v.fontFamily ? '<span>' + esc(v.fontFamily) + '</span>' : '') + '<small>' + esc([v.fontWeight, v.fontSize, v.lineHeight].filter(Boolean).join(' · ')) + '</small></li>').join('') + '</ul>' : '';
    const scales = scale.map(([k, list]) => '<dl class="scale"><dt>' + (k === 'rounded' ? 'Corners' : 'Spacing') + '</dt>' + list.map(([n, v]) => '<dd><b>' + esc(n) + '</b> <code>' + esc(v) + '</code></dd>').join('') + '</dl>').join('');
    return (data.description ? '<div class="intro"><p>' + esc(data.description) + '</p></div>' : '') + (swatches + faces + scales ? '<section class="part tokens" data-part="tokens"><h2>Tokens</h2>' + swatches + faces + scales + '</section>' : '') + parts(body, d);
  }
  function decisions(p, d) {
    return sections(d.text, 2).map(s => {
      const m = s.title.match(/^(\d{4}-\d{2}-\d{2})\s*[—–:-]*\s*(.*)$/); if (!m) return parts(s.title ? '## ' + s.title + '\n' + s.body : s.body, d);
      return '<article class="decision" id="' + esc(slug(plain(s.title))) + '"><header><h2>' + inline(m[2] || 'Decision', d) + '</h2><time datetime="' + m[1] + '">' + L.when(m[1], { year: 'numeric', month: 'long', day: 'numeric' }) + '</time></header><div class="prose">' + md(s.body, d) + '</div></article>';
    }).join('');
  }
  function changelog(p, d) {
    return sections(d.text, 2).map(s => !s.title ? parts(s.body, d) : '<article class="release" id="' + esc(slug(plain(s.title))) + '"><h2>' + inline(s.title, d) + '</h2><div class="prose">' + md(s.body, d) + '</div></article>').join('');
  }
  /* A README often opens with HTML for a logo. Keep its text; drop its tags. An example keeps both. */
  function readme(p, d) {
    let fence = '';
    return parts(d.text.split('\n').map(line => {
      const [, mark = '', rest = ''] = line.match(/^[ \t]*(`{3,}|~{3,})(.*)$/) || [];
      if (fence) { if (mark[0] === fence[0] && mark.length >= fence.length && !rest.trim()) fence = ''; return line; }
      if (mark && !(mark[0] === '`' && rest.includes('`'))) { fence = mark; return line; }
      return line.replace(/<\/?(?:p|div|picture|source|img|a|h[1-6]|br|sub|sup|center|b|i|kbd)\b[^>]*>/gi, '');
    }).join('\n'), d);
  }
  const vision = (p, d) => sections(d.text, 2).map(s => !s.title ? parts(s.body, d) : part(s.title, '<div class="prose">' + md(s.body, d) + '</div>', d, /mission/i.test(s.title) ? 'mission' : /never/i.test(s.title) ? 'never' : '')).join('');
  const RENDER = { vision, progress, features, binary: vault, design, decisions, changelog, readme };
  const body = (p, d) => (RENDER[d.key] || ((_, x) => parts(x.text, x)))(p, d);

  /* ---------- after the HTML is in the page ---------- */
  const KINDS = { npm: 'npm packages', pip: 'Python packages', pypi: 'Python packages', cargo: 'Rust crates', runtime: 'Runtimes', manager: 'Package managers', service: 'Services', cli: 'Command-line tools', action: 'GitHub Actions', model: 'Models', app: 'Apps', store: 'Stores', tool: 'Tools', swift: 'Swift packages', brew: 'Homebrew', skill: 'Skills', mcp: 'MCP servers' };
  const FEW = 12;
  /* A table of `kind:name` tools becomes one list for each kind. */
  function stack(wrap) {
    const rows = [...wrap.querySelectorAll('tbody tr')].map(r => [...r.cells]), heads = [...wrap.querySelectorAll('th')].map(h => h.textContent.trim().toLowerCase());
    if (heads[0] !== 'id' || !rows.length || !rows.every(r => /^[a-z][\w-]*:/.test(r[0]?.textContent.trim()))) return false;
    const at = name => heads.indexOf(name), groups = new Map();
    for (const r of rows) {
      const [, kind, name] = r[0].textContent.trim().match(/^([^:]+):(.+)$/);
      if (!groups.has(kind)) groups.set(kind, []);
      groups.get(kind).push('<li><b>' + esc(name) + '</b><span class="ver">' + (r[at('version')]?.innerHTML || '') + '</span><span class="job">' + (r[at('job')]?.innerHTML || '') + '</span><span class="src">' + (r[at('source')]?.innerHTML || '') + '</span></li>');
    }
    const el = document.createElement('div'); el.className = 'stack';
    el.innerHTML = [...groups].map(([kind, list]) => '<section class="kit" data-kind="' + esc(kind) + '"><h4>' + esc(KINDS[kind] || kind) + ' <small>' + list.length + '</small></h4><ul>' + list.slice(0, FEW).join('') + '</ul>' +
      (list.length > FEW ? '<details><summary>Show ' + (list.length - FEW) + ' more</summary><ul>' + list.slice(FEW).join('') + '</ul></details>' : '') + '</section>').join('');
    wrap.replaceWith(el); return true;
  }
  /* Give headings their anchors, send links to the right place and draw the diagrams. */
  function settle(stage) {
    for (const wrap of stage.querySelectorAll('.table-wrap')) if (!stack(wrap)) { wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Table'); }
    const used = new Set([...stage.querySelectorAll('[id]')].map(e => e.id));
    for (const h of stage.querySelectorAll('.body h2,.body h3:not([data-label]),.body h4')) {
      if (h.id || h.closest('.day > header,.decision > header,.asset,.kit') || h.parentElement.matches('.release')) continue;
      const base = slug(h.textContent.trim()); let id = base, n = 0; while (!id || used.has(id)) id = base + '-' + ++n;
      used.add(id); h.id = id;
    }
    for (const span of stage.querySelectorAll('.md-image[data-image]')) {
      const url = span.dataset.image, to = L.resolve(url), file = !to.inside && to.path && [...L.projects].some(p => p.images.includes(to.path)) ? to.path : null;
      if (file) { const img = new Image(); img.src = root.Press.image(file); img.alt = span.dataset.alt || ''; img.loading = 'lazy'; span.replaceChildren(img); }
    }
    for (const a of stage.querySelectorAll('a[href^="http://library.invalid"]')) {
      const to = L.resolve(a.href);
      if (to.inside) { a.href = to.url; a.removeAttribute('target'); a.removeAttribute('rel'); a.classList.add('inside'); }
      else if (to.url) a.href = to.url;
      else { const s = document.createElement('span'); s.className = 'file'; s.title = to.path; s.innerHTML = a.innerHTML; a.replaceWith(s); }
    }
    root.HorsemenMedia.hydrate(stage);
  }
  const diagram = source => '<figure class="diagram" data-diagram="mermaid"><pre class="diagram-source"><code>' + esc(source) + '</code></pre></figure>';
  Object.assign(L, { icon, lede, body, settle, inline, md, day, diagram, readButton });
})(globalThis);
