Library.wear('codex', (() => {
  const L = Library, { esc, href } = L, BLUE = '#1f3f86', RED = '#a3231a', GOLD = '#c4922b', GREEN = '#2f6b4c', PALE = '#f0d993', INK = '#2b1a10';
  const spiral = (x, y, r, turn, flip) => { let d = ''; for (let i = 0; i <= 26; i++) { const a = turn + flip * i * .42, q = r * (1 - i / 30); d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return d; };
  /* An illuminated initial: a gold frame, a quartered field, white filigree and the letter. */
  function initial(word, cls = 'initial') {
    const r = L.dice('initial' + word), letter = [...L.plain(word)][0]?.toUpperCase() || 'H', [a, b] = r() < .5 ? [BLUE, RED] : [RED, BLUE];
    let art = ''; for (const [x, y, t] of [[50, 50, 0], [150, 50, 1.57], [150, 150, 3.14], [50, 150, 4.71]]) { const f = r() < .5 ? 1 : -1; art += '<path d="' + spiral(x, y, 34, t + r.range(-.4, .4), f) + '"/><path d="' + spiral(x + r.range(-9, 9), y + r.range(-9, 9), 15, t + 2, -f) + '"/>'; for (let i = 0; i < 6; i++) art += '<circle cx="' + (x + r.range(-40, 40)).toFixed(1) + '" cy="' + (y + r.range(-40, 40)).toFixed(1) + '" r="1.6" fill="#f7e8c2" stroke="none"/>'; }
    const bud = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="9" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="1.5"/><circle cx="' + x + '" cy="' + y + '" r="3.5" fill="' + a + '"/>';
    return '<svg class="' + cls + '" viewBox="-14 -14 228 228" aria-hidden="true"><rect x="-8" y="-8" width="216" height="216" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="1.5"/><rect x="3" y="3" width="194" height="194" fill="' + a + '" stroke="' + INK + '"/><path d="M100 3H197V100H100zM3 100H100V197H3z" fill="' + b + '"/><g fill="none" stroke="#f7e8c2" stroke-width="2" stroke-linecap="round" opacity=".9">' + art + '</g>' +
      '<rect x="3" y="3" width="194" height="194" fill="none" stroke="' + PALE + '" stroke-width="3"/>' + bud(-4, -4) + bud(204, -4) + bud(-4, 204) + bud(204, 204) + '<text x="100" y="158" text-anchor="middle" font-family="Grenze Gotisch" font-weight="600" font-size="190" fill="' + PALE + '" stroke="' + INK + '" stroke-width="7" paint-order="stroke" stroke-linejoin="round">' + esc(letter) + '</text></svg>';
  }
  /* The border grows to the length of the page: one stem, leaves in three pigments, gold berries. */
  function vine(seed, tall, wide) {
    const r = L.dice('vine' + seed), step = 84, k = 100 / wide, H = tall * k; let stem = 'M50 0', art = '', y = 0, side = r() < .5 ? 1 : -1;
    while (y < H - 60) {
      const next = Math.min(H, y + step), bow = side * r.range(20, 34), my = (y + next) / 2, tint = r.pick([BLUE, RED, GREEN, GOLD]), alt = r.pick([BLUE, RED, GREEN]);
      stem += 'Q' + (50 + bow) + ' ' + my + ' 50 ' + next;
      const x = 50 + bow / 2, s = -side, lx = x + s * r.range(24, 36), ly = my + r.range(-14, 10);
      art += '<path d="M' + x + ' ' + my + 'Q' + (x + s * 16) + ' ' + (my - 26) + ' ' + lx + ' ' + ly + 'Q' + (x + s * 14) + ' ' + (my + 12) + ' ' + x + ' ' + my + 'z" fill="' + tint + '" stroke="' + INK + '" stroke-width=".8"/><path d="M' + x + ' ' + my + 'Q' + (x + s * 15) + ' ' + (my - 8) + ' ' + lx + ' ' + ly + '" fill="none" stroke="' + PALE + '" stroke-width="1"/>';
      if (r() < .62) art += '<path d="' + spiral(x + side * 13, my + 24, 13, side > 0 ? 3.14 : 0, side) + '" fill="none" stroke="' + INK + '" stroke-width="1.1"/><circle cx="' + (x + side * 13) + '" cy="' + (my + 24) + '" r="5" fill="' + GOLD + '" stroke="' + INK + '" stroke-width=".8"/>';
      if (r() < .4) { const fx = 50 - bow * .9, fy = next - 12; for (let i = 0; i < 5; i++) { const q = i * 1.257 + .3; art += '<circle cx="' + (fx + Math.cos(q) * 7) + '" cy="' + (fy + Math.sin(q) * 7) + '" r="5" fill="' + alt + '" stroke="' + INK + '" stroke-width=".7"/>'; } art += '<circle cx="' + fx + '" cy="' + fy + '" r="4" fill="' + GOLD + '" stroke="' + INK + '" stroke-width=".7"/>'; }
      for (let i = 0; i < 3; i++) art += '<circle cx="' + r.range(8, 92) + '" cy="' + r.range(y, next) + '" r="1.9" fill="' + GOLD + '" stroke="' + INK + '" stroke-width=".5"/>';
      y = next; side = -side;
    }
    return '<path d="' + stem + '" fill="none" stroke="' + INK + '" stroke-width="5.5"/><path d="' + stem + '" fill="none" stroke="' + GREEN + '" stroke-width="3.6"/>' + art;
  }
  const count = n => ['no projects', 'one project', 'two projects', 'three projects', 'four projects', 'five projects', 'six projects', 'seven projects', 'eight projects', 'nine projects', 'ten projects', 'eleven projects', 'twelve projects'][n] || n + ' projects';
  return {
    home: () => '<header class="cover">' + initial(L.workspace.name) + '<h1>' + esc(L.workspace.name) + '</h1><p class="lede">' + esc(L.workspace.mission) + '</p></header><p class="incipit">Here begins the book of ' + esc(L.workspace.name) + ', in which are written ' + count(L.projects.length) + ', the newest first.</p><div class="book">' +
      L.recent.map(p => '<article class="leaf">' + initial(p.name, 'versal') + '<h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2><p>' + esc(L.clip(p.mission, 180)) + '</p>' + (p.blocked || p.next ? '<p class="rubric"><b>' + (p.blocked ? 'It waits.' : 'Next.') + '</b> ' + esc(L.clip(p.blocked || p.next, 140)) + '</p>' : '') + '<ul class="docs mini">' + p.docs.map(d => '<li><a href="' + href(p, d) + '"><b>' + d.label + '</b></a></li>').join('') + '</ul></article>').join('') + '</div>',
    cover: ({ p, d }, kit) => '<header class="cover">' + initial(d ? d.label : p.name) + '<h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
    mount(stage, c) {
      const page = stage.querySelector('.page'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'vine'); svg.setAttribute('aria-hidden', 'true'); page.prepend(svg);
      let last = 0, wait = 0; const grow = () => { const b = svg.getBoundingClientRect(); if (!b.width || Math.abs(b.height - last) < 80) return; last = b.height; svg.setAttribute('viewBox', '0 0 100 ' + b.height * 100 / b.width); svg.innerHTML = vine((c.p?.id || '') + (c.d?.key || ''), b.height, b.width); };
      grow(); const watch = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(grow, 120); }); watch.observe(page); return () => watch.disconnect();
    },
  };
})());
