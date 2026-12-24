Library.wear('transit', (() => {
  const L = Library, { esc, href, DOCS } = L;
  const shade = c => L.onColor(c) === '#111' && /^#(?:[ef][0-9a-f]){3}$/i.test(c) ? '#8a94a3' : c;  // White lines vanish on a white map.
  function map() {
    const list = L.recent, n = list.length, gap = n > 10 ? 47 : 60, top = 118, mid = top + (n - 1) * gap / 2, H = top + (n - 1) * gap + 70, hub = 92, cols = DOCS.filter(d => list.some(p => p.docs.some(x => x.key === d.key)));
    const reach = (n - 1) * gap / 2, x0 = hub + 46 + reach + 70, step = Math.max(24, Math.min(62, (1030 - x0) / (cols.length - 1 || 1))), R = 14;
    const W = Math.max(1030, x0 + (cols.length - 1) * step) + 70 + Math.max(8, ...list.map(p => p.name.length)) * 9.6;  // Many projects need a wider map, never closer stops.
    const track = i => {  // Straight out of the hub, 45 degrees to its own row, then straight on. The outer lines leave first, so no two cross.
      const y = top + i * gap, far = Math.abs(i - (n - 1) / 2), s = mid + (i - (n - 1) / 2) * 11, dy = y - s, bend = hub + 34 + ((n - 1) / 2 - far) * 7, end = bend + Math.abs(dy), up = Math.sign(dy), last = x0 + (cols.length - 1) * step + 26;
      if (Math.abs(dy) < 2 * R) return 'M' + hub + ' ' + s + 'H' + bend + 'L' + end + ' ' + y + 'H' + last;
      const k = R * .7;
      return 'M' + hub + ' ' + s + 'H' + (bend - R) + 'Q' + bend + ' ' + s + ' ' + (bend + k) + ' ' + (s + up * k) + 'L' + (end - k) + ' ' + (y - up * k) + 'Q' + end + ' ' + y + ' ' + (end + R) + ' ' + y + 'H' + last;
    };
    const river = 'M' + (hub + 190) + ' -30V' + (mid - 150) + 'L' + (hub + 330) + ' ' + (mid - 10) + 'V' + (mid + 90) + 'L' + (hub + 250) + ' ' + (mid + 170) + 'V' + (H + 30);
    return '<svg class="map" style="min-width:' + Math.round(W * .8) + 'px" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Map of every project and its documents"><path class="river" d="' + river + '"/>' +
      cols.map((d, i) => '<text class="col" transform="translate(' + (x0 + i * step - 2) + ' ' + (top - 24) + ') rotate(-38)">' + d.label + '</text>').join('') +
      list.map((p, i) => { const y = top + i * gap, c = shade(p.color), wide = 20 + p.name.length * 9.6;
        return '<g class="line" style="--i:' + i + '"><path class="track" pathLength="1" d="' + track(i) + '" stroke="' + esc(c) + '"/>' + cols.map((d, j) => { const doc = p.docs.find(x => x.key === d.key); return doc ? '<a href="' + href(p, doc) + '" aria-label="' + esc(p.name + ', ' + d.label) + '"><title>' + esc(p.name + ', ' + d.label) + '</title><circle class="stop" cx="' + (x0 + j * step) + '" cy="' + y + '" r="7.5"/></a>' : ''; }).join('') +
          '<a href="' + href(p) + '"><rect x="' + (x0 + (cols.length - 1) * step + 26) + '" y="' + (y - 14) + '" width="' + wide + '" height="28" rx="4" fill="' + esc(c) + '"/><text class="plate" x="' + (x0 + (cols.length - 1) * step + 26 + wide / 2) + '" y="' + (y + 6) + '" text-anchor="middle" fill="' + L.onColor(c) + '">' + esc(p.name) + '</text>' + (p.blocked ? '<g class="shut" transform="translate(' + (x0 + (cols.length - 1) * step + wide + 44) + ' ' + y + ')"><title>Blocked</title><circle r="9"/><path d="M-5 0h10"/></g>' : '') + '</a></g>'; }).join('') +
      '<rect class="hub" x="' + (hub - 14) + '" y="' + (mid - (n - 1) * 5.5 - 14) + '" width="28" height="' + ((n - 1) * 11 + 28) + '" rx="14"/><text class="hubname" text-anchor="middle" transform="translate(' + (hub - 34) + ' ' + mid + ') rotate(-90)">' + esc(L.workspace.name) + '</text></svg>';
  }
  return {
    home: () => '<h1 class="sr">' + esc(L.workspace.name) + '</h1><p class="lede" style="margin:0">' + esc(L.workspace.mission) + '</p><div class="mapwrap" tabindex="0" role="region" aria-label="Map">' + map() + '</div><p class="mapkey"><span><svg width="22" height="22" viewBox="-11 -11 22 22"><circle r="7.5" fill="#fff" stroke="#101b2b" stroke-width="3.2"/></svg>Document</span><span><svg width="24" height="24" viewBox="-12 -12 24 24" stroke="#b51c1c" stroke-width="3.5" fill="none"><circle r="9"/><path d="M-5 0h10"/></svg>Blocked project</span></p>' +
      '<section class="status"><h2>Service on every line</h2><ul>' + L.recent.map(p => '<li data-state="' + p.state + '" style="--p:' + esc(shade(p.color)) + ';--on:' + L.onColor(shade(p.color)) + '"><a href="' + href(p) + '">' + esc(p.name) + '</a><b>' + (p.blocked ? 'Blocked' : p.next ? 'Moving' : 'No update') + '</b><p>' + esc(L.clip(p.blocked || p.next || p.mission, 190)) + '</p></li>').join('') + '</ul></section>',
    cover: ({ p, d }, kit) => '<header class="cover transit"><div class="sign"><h1>' + (d ? d.label : esc(p.name)) + '</h1></div><ul class="strip" aria-label="Documents of ' + esc(p.name) + '">' + p.docs.map(x => '<li><a href="' + href(p, x) + '"' + (x === d ? ' aria-current="page"' : '') + '><span>' + x.label + '</span></a></li>').join('') + '</ul><p class="lede">' + L.lede(p, d) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
  };
})());
