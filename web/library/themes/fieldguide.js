Library.wear('fieldguide', (() => {
  const L = Library, { esc, href } = L, f = n => n.toFixed(1);
  const hue = c => { const n = parseInt(String(c).slice(1), 16), [r, g, b] = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255), a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i; if (d < .06) return 38; return (60 * (a === r ? ((g - b) / d) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) + 360) % 360; };
  /* Leaf outlines along the x axis, length 1. */
  const LEAF = [w => t => w * Math.sin(Math.PI * t ** .8), w => t => w * .62 * Math.sin(Math.PI * t), w => t => w * 1.15 * Math.sin(Math.PI * t ** .55) * (1 - t * .25), w => t => w * Math.sin(Math.PI * t ** .85) * (.72 + .28 * Math.abs(Math.sin(t * 15))), w => t => w * Math.sin(Math.PI * t ** .7) * (.55 + .45 * Math.abs(Math.cos(t * 9.4)))];
  function leaf(shape, x, y, angle, len, tint, r, strong = 1) {
    const w = LEAF[shape](.26), n = 18, bend = r.range(-.18, .18), c = Math.cos(angle), s = Math.sin(angle), at = (t, h) => { const u = t * len, v = (h + bend * t * t) * len; return f(x + u * c - v * s) + ' ' + f(y + u * s + v * c); };
    let up = '', down = ''; for (let i = 0; i <= n; i++) { up += (i ? 'L' : 'M') + at(i / n, w(i / n)); down = 'L' + at(i / n, -w(i / n)) + down; }
    let veins = 'M' + at(0, 0); for (let i = 1; i <= 8; i++) veins += 'L' + at(i / 8, 0); for (let i = 1; i < 7; i++) { const t = i / 8; veins += 'M' + at(t, 0) + 'L' + at(t + .1, w(t + .1) * .78) + 'M' + at(t, 0) + 'L' + at(t + .1, -w(t + .1) * .78); }
    return '<path class="wash" d="' + up + down + 'z" fill="' + tint + '" opacity="' + .78 * strong + '" transform="translate(' + f(r.range(-2, 2)) + ' ' + f(r.range(-2, 2)) + ')"/><path class="line" d="' + up + down + 'z" stroke-width="1.1" opacity="' + strong + '"/><path class="line" d="' + veins + '" stroke-width=".55" opacity="' + .8 * strong + '"/>';
  }
  function flower(kind, x, y, size, color, r) {
    const n = [5, 8, 6, 13, 4][kind], long = [1, 1.1, 1, 1.2, .95][kind], wide = [.44, .22, .34, .13, .52][kind], turn = r.range(0, 1); let out = '';
    for (let i = 0; i < n; i++) { const a = turn + i * 6.283 / n, c = Math.cos(a), s = Math.sin(a), q = size * long, w = size * wide, p = (u, v) => f(x + u * c - v * s) + ' ' + f(y + (u * s + v * c) * .86); const d = 'M' + p(size * .12, 0) + 'C' + p(q * .35, w * 1.5) + ' ' + p(q * .9, w * 1.3) + ' ' + p(q, 0) + 'C' + p(q * .9, -w * 1.3) + ' ' + p(q * .35, -w * 1.5) + ' ' + p(size * .12, 0) + 'z'; out += '<path class="wash" d="' + d + '" fill="' + color + '" opacity=".82"/><path class="line" d="' + d + 'M' + p(size * .3, 0) + 'L' + p(q * .78, 0) + '" stroke-width=".8"/>'; }
    out += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(size * .2) + '" fill="#d9a62c" stroke="#39402c" stroke-width=".9"/>'; for (let i = 0; i < 7; i++) out += '<circle cx="' + f(x + r.range(-.13, .13) * size) + '" cy="' + f(y + r.range(-.13, .13) * size) + '" r=".9" fill="#39402c"/>';
    return out;
  }
  const bud = (x, y, a, size, color) => '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(a * 57.3) + ')"><path class="wash" d="M0 0C' + size * .3 + ' ' + -size * .5 + ' ' + size + ' ' + -size * .3 + ' ' + size * 1.2 + ' 0C' + size + ' ' + size * .3 + ' ' + size * .3 + ' ' + size * .5 + ' 0 0z" fill="' + color + '" opacity=".8"/><path class="line" d="M0 0C' + size * .3 + ' ' + -size * .5 + ' ' + size + ' ' + -size * .3 + ' ' + size * 1.2 + ' 0C' + size + ' ' + size * .3 + ' ' + size * .3 + ' ' + size * .5 + ' 0 0zM' + size * .1 + ' 0L' + size + ' 0M0 0C' + size * .2 + ' ' + -size * .4 + ' ' + size * .5 + ' ' + -size * .45 + ' ' + size * .7 + ' ' + -size * .3 + '" stroke-width=".9"/></g>';
  /* A project as a plant: leaves are documents, flowers are features, roots are tools, a red fallen bud is a blocker. */
  function plant(p, { labels = false, d = null } = {}) {
    const r = L.dice('plant' + p.id), W = labels ? 560 : 340, H = 460, x0 = W / 2, ground = 372, kind = r.int(0, 4), shape = r.int(0, 4), h = hue(p.color), petal = 'hsl(' + f(h) + ' 62% 62%)', green = i => 'hsl(' + f(74 + r.range(0, 34)) + ' ' + f(r.range(28, 42)) + '% ' + f(r.range(50, 63)) + '%)';
    const n = p.docs.length, lean = r.range(-26, 26), top = 92, curve = t => ({ x: x0 + Math.sin(t * 2.4 + (lean > 0 ? 0 : 3.14)) * Math.abs(lean) * t, y: ground - (ground - top) * t }); let stem = 'M' + f(x0) + ' ' + ground, out = '', text = '';
    for (let i = 1; i <= 24; i++) { const q = curve(i / 24); stem += 'L' + f(q.x) + ' ' + f(q.y); }
    const roots = Math.min(26, 5 + p.stack.length); let under = ''; for (let i = 0; i < roots; i++) { const a = Math.PI * (.1 + .8 * (i + r.range(.2, .8)) / roots), q = r.range(24, 74), x = x0 + Math.cos(a) * q * 1.25, y = ground + Math.sin(a) * q; under += 'M' + f(x0) + ' ' + ground + 'Q' + f(x0 + Math.cos(a) * q * .35 + r.range(-7, 7)) + ' ' + f(ground + Math.sin(a) * q * .75) + ' ' + f(x) + ' ' + f(y); if (r() < .6) under += 'M' + f((x + x0) / 2) + ' ' + f((y + ground) / 2 + 5) + 'l' + f(r.range(-11, 11)) + ' ' + f(r.range(5, 13)); }
    out += '<path class="line" d="' + under + '" stroke-width="1" opacity=".75" style="stroke:#7b5c3c"/><path class="line" d="' + stem + '" stroke-width="4.6" style="stroke:#6f8a48"/><path class="line" d="' + stem + '" stroke-width="1" transform="translate(-2.4 0)"/><path class="line" d="' + stem + '" stroke-width=".7" transform="translate(2.3 0)"/>';
    p.docs.forEach((doc, i) => {
      const t = .1 + .68 * i / Math.max(1, n - 1), q = curve(t), right = i % 2 ? 1 : -1, len = (labels ? 96 : 88) * (1.05 - t * .5) * (.8 + .35 * Math.min(1, doc.words / 1500)), a = right > 0 ? -.55 + r.range(-.2, .15) : Math.PI + .55 + r.range(-.15, .2), faint = d && d !== doc ? .5 : 1;
      const art = leaf(shape, q.x, q.y, a, len, d === doc ? 'hsl(22 62% 62%)' : green(i), r, faint);
      if (!labels) { out += art; return; }
      const ex = q.x + Math.cos(a) * len, ey = q.y + Math.sin(a) * len, lx = right > 0 ? W - 86 : 86;
      out += '<a href="' + href(p, doc) + '"' + (d === doc ? ' aria-current="page"' : '') + '>' + art + '<path class="leader" d="M' + f(ex + right * 4) + ' ' + f(ey) + 'L' + f(lx - right * 6) + ' ' + f(ey) + '"/><text x="' + lx + '" y="' + f(ey + 5) + '" text-anchor="' + (right > 0 ? 'start' : 'end') + '">' + doc.label + '</text></a>';
    });
    const blooms = Math.max(1, Math.min(7, p.features.length)), head = curve(1), size = [0, 38, 30, 27, 24, 22, 20, 19][blooms];
    for (let i = blooms - 1; i >= 0; i--) { const a = -Math.PI / 2 + (i - (blooms - 1) / 2) * (blooms > 4 ? .5 : .62), q = i === (blooms - 1) / 2 ? 30 : r.range(40, 66), x = head.x + Math.cos(a) * q, y = head.y + Math.sin(a) * q * .8 + 8; out += '<path class="line" d="M' + f(head.x) + ' ' + f(head.y) + 'Q' + f(head.x + Math.cos(a) * q * .3) + ' ' + f(head.y + Math.sin(a) * q * .7) + ' ' + f(x) + ' ' + f(y) + '" stroke-width="1.9" style="stroke:#6f8a48"/>' + flower(kind, x, y, size, petal, r); }
    if (p.blocked || p.next) { const q = curve(.84), side = lean > 0 ? -1 : 1, x = q.x + side * 46, y = q.y + (p.blocked ? 34 : -20); out += '<path class="line" d="M' + f(q.x) + ' ' + f(q.y) + 'Q' + f(q.x + side * 40) + ' ' + f(q.y - 26) + ' ' + f(x) + ' ' + f(y) + '" stroke-width="1.7" style="stroke:' + (p.blocked ? '#8a5a35' : '#6f8a48') + '"/>' + bud(x, y, p.blocked ? 1.5 : -1.2, 15, p.blocked ? '#c4532f' : petal); }
    return '<svg class="plant" viewBox="0 0 ' + W + ' ' + H + '" ' + (labels ? 'role="group" aria-label="Documents of ' + esc(p.name) + '"' : 'aria-hidden="true"') + '><path class="leader" d="M' + (x0 - 120) + ' ' + ground + 'h70m100 0h70" stroke-dasharray="7 5"/>' + out + text + '</svg>';
  }
  return {
    home: () => '<header class="guide-head"><h1>' + esc(L.workspace.name) + '</h1><p>' + esc(L.workspace.mission) + '</p></header><p class="reading"><span>Leaves are documents.</span><span>Flowers are features.</span><span>Roots are tools.</span><span>A new bud is a next step.</span><span>A red bud that hangs is a blocker.</span></p><div class="plates">' + L.recent.map(p => '<article class="plate">' + plant(p) + '<h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2><p>' + esc(L.clip(p.mission, 95)) + '</p>' + (p.blocked ? '<p class="thorn">Blocked: ' + esc(L.clip(p.blocked, 80)) + '</p>' : '') + '</article>').join('') + '</div>',
    cover: ({ p, d }, kit) => '<header class="cover specimen-page"><div><h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + L.lede(p, d) + '</p>' + (d ? kit.facts(p, d) : '') + '</div>' + plant(p, { labels: true, d }) + '</header>',
    mount(stage, c) {
      for (const [i, el] of [...stage.querySelectorAll('.feature')].entries()) { const r = L.dice('sprig' + c.p.id + i), h = hue(c.p.color); el.insertAdjacentHTML('afterbegin', '<svg class="sprig plant" viewBox="0 0 72 96" aria-hidden="true"><path class="line" d="M36 94Q' + r.int(28, 44) + ' 64 36 34" stroke-width="1.8" style="stroke:#6f8a48"/>' + leaf(i % 5, 36, 74, -.6, 30, 'hsl(84 36% 58%)', r) + leaf(i % 5, 36, 62, Math.PI + .6, 26, 'hsl(94 32% 56%)', r) + flower(i % 5, 36, 28, 22, 'hsl(' + (h + i * 23) % 360 + ' 58% 64%)', r) + '</svg>'); }
      return null;
    },
  };
})());
