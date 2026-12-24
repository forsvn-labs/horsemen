Library.wear('manifesto', (() => {
  const L = Library, { esc, href } = L, B = '#14110d', R = '#c21c0d', C = '#ecdfc3';
  /* Suprematist forms: circles, bars and wedges only. */
  function forms(seed, dark) {
    const r = L.dice(seed), a = r.range(-34, -20), cx = r.range(1090, 1210), cy = r.range(190, 280), k = dark ? C : B;
    return '<svg class="forms" viewBox="0 0 1400 700" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><circle cx="' + cx + '" cy="' + cy + '" r="' + r.range(150, 230) + '" fill="' + R + '"/>' +
      '<g transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"><path d="M' + (cx - 250) + ' ' + (cy - 8) + 'h700v16h-700z" fill="' + k + '"/><path d="M' + (cx - 60) + ' ' + (cy + 60) + 'h700v54h-700z" fill="' + (dark ? '#5d5346' : B) + '"/><path d="M' + (cx + 40) + ' ' + (cy - 200) + 'h26v330h-26z" fill="' + k + '"/><path d="M' + (cx + 90) + ' ' + (cy - 150) + 'h10v240h-10z" fill="' + k + '"/></g>' +
      '<path d="M' + (cx - 40) + ' ' + (cy + 330) + 'l270 -90 -60 170z" fill="' + k + '"/><circle cx="' + (cx + 190) + '" cy="' + (cy + 210) + '" r="34" fill="none" stroke="' + k + '" stroke-width="14"/></svg>';
  }
  return {
    home: () => '<header class="poster">' + forms(L.workspace.id) + '<h1' + (L.workspace.name.length > 9 ? ' class="long"' : '') + '>' + esc(L.workspace.name) + '</h1><p class="slab">' + esc(L.workspace.mission || 'Every project. One room.') + '</p></header><div class="ranks">' +
      L.recent.map(p => '<article class="rank"><h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2><div><p>' + esc(L.clip(p.mission, 170)) + '</p>' + (p.blocked || p.next ? '<p class="order"><b>' + (p.blocked ? 'Blocked.' : 'Next.') + '</b> ' + esc(L.clip(p.blocked || p.next, 140)) + '</p>' : '') + '</div></article>').join('') + '</div>',
    cover: ({ p, d }, kit) => '<header class="cover sheetposter">' + forms(p.id + (d?.key || ''), true) + '<h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + esc(d ? d.key === 'vision' ? p.name : d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
  };
})());
