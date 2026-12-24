Library.wear('cartridge', (() => {
  const L = Library, { esc, href } = L, C = ['#1a3024', '#47714a', '#93b565', '#d6e5a6'], T = 16, W = 44, H = 25;
  /* 16 × 16 sprites, one character a pixel. 0 to 3 dark to light, space is clear. */
  const ART = {
    knight: ['      000       ', '     03330      ', '     03000      ', '     033330     ', '      0110  00  ', '     011110 030 ', '  00 0111100330 ', ' 0330011100333300', ' 03330000333303 0', '  0333333333300 ', '  03333333330   ', '  0333333330    ', '  033000033 0   ', '  030   03 0    ', '  030   030     ', '  000   000     '],
    house: ['                ', '       00       ', '      0110      ', '     011110     ', '    01111110    ', '   0111111110   ', '  011111111110  ', ' 00000000000000 ', '  0333333333300 ', '  033003300330  ', '  033003300330  ', '  033333333330  ', '  033330033330  ', '  033330033330  ', '  033330033330  ', '  000000000000  '],
    castle: [' 00  00  00  00 ', ' 0100100100100 0', ' 01111111111110 ', ' 01100011000110 ', ' 01111111111110 ', ' 00000000000000 ', '  033333333330  ', '  030333333030  ', '  030330033030  ', '  033300003330  ', '  033300003330  ', '  033300003330  ', '  030300003030  ', '  033300003330  ', '  033300003330  ', '  000000000000  '],
    tree: ['      0000      ', '    00111100    ', '   0112112110   ', '  011211111110  ', '  012111121110  ', ' 01111211111210 ', ' 01211111211110 ', ' 01111121111110 ', '  011211111210  ', '  0111111111100 ', '   0001001000   ', '      0110      ', '      0110      ', '      0110      ', '     011110     ', '    00000000    '],
    rock: ['                ', '                ', '                ', '                ', '      0000      ', '    00333300    ', '   0333333220   ', '  033333322220  ', '  033332222210  ', ' 03333222222110 ', ' 03332222211110 ', ' 03222222111110 ', '  022221111100  ', '   0000000000   ', '                ', '                '],
    flag: ['  0             ', '  0000000       ', '  01111110      ', '  011111110     ', '  01111110      ', '  0000000       ', '  0             ', '  0             '],
  };
  function sprite(g, art, x, y, s = 1) { art.forEach((row, j) => { for (let i = 0; i < Math.min(16, row.length); i++) if (row[i] !== ' ') { g.fillStyle = C[+row[i]]; g.fillRect(x + i * s, y + j * s, s, s); } }); }
  /* A mirrored 12 × 12 item for each tool, always the same for the same name. */
  function item(name) {
    const r = L.dice(name), c = Object.assign(document.createElement('canvas'), { width: 12, height: 12, className: 'sprite' }), g = c.getContext('2d'); c.setAttribute('aria-hidden', 'true');
    const on = Array.from({ length: 12 }, () => Array(12).fill(0));
    for (let y = 2; y < 10; y++) for (let x = 2; x < 6; x++) if (r() < .62 - Math.abs(y - 5.5) * .03 + (x - 2) * .07) on[y][x] = on[y][11 - x] = r() < .55 ? 2 : r() < .5 ? 3 : 1;
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => on[y + a]?.[x + b]);
      if (on[y][x]) { g.fillStyle = C[on[y][x] === 1 ? 1 : on[y][x]]; g.fillRect(x, y, 1, 1); } else if (near) { g.fillStyle = C[0]; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }
  const big = name => { const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16, className: 'sprite' }); c.setAttribute('aria-hidden', 'true'); sprite(c.getContext('2d'), ART[name], 0, 0); return c; };

  function world(id, list) {
    const r = L.dice(id + list.length), solid = Array.from({ length: H }, () => Array(W).fill('')), road = Array.from({ length: H }, () => Array(W).fill(false));
    const cols = Math.ceil(Math.sqrt(list.length * 1.9)), rows = Math.ceil(list.length / cols), cw = (W - 6) / cols, ch = (H - 5) / rows;
    const towns = list.map((p, i) => { const j = Math.floor(i / cols), k = j % 2 ? cols - 1 - i % cols : i % cols; return { p, x: Math.round(3 + (k + .5) * cw + r.range(-.18, .18) * cw), y: Math.round(2 + (j + .5) * ch + r.range(-.2, .2) * ch) }; });
    for (let i = 1; i < towns.length; i++) { let { x, y } = towns[i - 1]; const b = towns[i]; while (x !== b.x) { road[y + 1][x] = true; x += Math.sign(b.x - x); } while (y !== b.y) { road[y + 1][x] = true; y += Math.sign(b.y - y); } road[y + 1][x] = true; }
    const free = (x, y) => !road[y]?.[x] && !towns.some(t => Math.abs(t.x - x) < 3 && y >= t.y - 2 && y <= t.y + 3);
    for (let n = 0; n < 5; n++) { const cx = r.int(3, W - 4), cy = r.int(2, H - 3), a = r.range(2, 4.5), b = r.range(1.3, 2.6); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1 && free(x, y)) solid[y][x] = 'water'; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid[y][x] && free(x, y)) { const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1; if (edge ? r() < .85 : r() < .1) solid[y][x] = r() < .88 ? 'tree' : 'rock'; }
    return { towns, solid, road, r };
  }
  function paint(g, w) {
    const r = L.dice('grass'); g.fillStyle = C[3]; g.fillRect(0, 0, W * T, H * T);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x * T, Y = y * T;
      if (w.road[y][x]) { g.fillStyle = C[2]; g.fillRect(X, Y, T, T); g.fillStyle = C[3]; for (let i = 0; i < 5; i++) g.fillRect(X + r.int(1, 13), Y + r.int(1, 13), 2, 1); }
      else if (w.solid[y][x] === 'water') { g.fillStyle = C[1]; g.fillRect(X, Y, T, T); g.fillStyle = C[2]; for (let i = 0; i < 3; i++) g.fillRect(X + r.int(0, 10), Y + r.int(1, 14), 5, 1); for (const [a, b, q] of [[0, -1, [X, Y, T, 2]], [0, 1, [X, Y + 14, T, 2]], [-1, 0, [X, Y, 2, T]], [1, 0, [X + 14, Y, 2, T]]]) if (w.solid[y + b]?.[x + a] !== 'water') { g.fillStyle = C[0]; g.fillRect(...q); } }
      else if (r() < .3) { g.fillStyle = C[2]; const a = X + r.int(1, 11), b = Y + r.int(3, 12); g.fillRect(a, b, 1, 3); g.fillRect(a + 2, b - 1, 1, 4); g.fillRect(a + 4, b, 1, 3); }
      if (ART[w.solid[y][x]]) sprite(g, ART[w.solid[y][x]], X, Y);
    }
    for (const t of w.towns) { sprite(g, ART[t.p.docs.length > 7 ? 'castle' : 'house'], (t.x - 1) * T, (t.y - 1) * T, 2); if (t.p.blocked) sprite(g, ART.flag, (t.x + 1) * T - 2, (t.y - 1) * T - 5); }
  }
  return {
    home: () => '<header class="world-title"><h1>' + esc(L.workspace.name) + '</h1><p><span class="keys">Walk with the arrow keys. Press Enter to go in.</span><span class="touch">Tap a castle to go in.</span><br>A flag marks a blocked project.</p></header>' +
      '<div class="world"><div class="field-of-play"><canvas width="' + W * T + '" height="' + H * T + '" aria-hidden="true"></canvas></div></div><section class="world-talk" aria-live="polite"></section>' +
      '<section class="part quests"><h2>Open quests</h2><ul>' + L.recent.filter(p => p.next).map(p => '<li><a href="' + href(p) + '">' + esc(p.name) + '</a> ' + esc(L.clip(p.next, 110)) + '</li>').join('') + '</ul></section>',
    cover: ({ p, d }, kit) => '<header class="cover" data-sprite="' + (d ? 'item:' + esc(p.id + d.key) : p.docs.length > 7 ? 'castle' : 'house') + '"><h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + L.lede(p, d) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
    mount(stage, c) {
      const cover = stage.querySelector('[data-sprite]'); if (cover) cover.prepend(cover.dataset.sprite.startsWith('item:') ? item(cover.dataset.sprite) : big(cover.dataset.sprite));
      for (const li of stage.querySelectorAll('.kit li')) li.prepend(item(li.querySelector('b').textContent));
      for (const a of stage.querySelectorAll('.asset')) a.prepend(item(a.id));
      const canvas = stage.querySelector('.world canvas'); if (!canvas) return null;
      const w = world(L.workspace.id, L.recent), g = canvas.getContext('2d'), base = Object.assign(document.createElement('canvas'), { width: W * T, height: H * T }), box = canvas.parentElement, talk = stage.querySelector('.world-talk');
      paint(base.getContext('2d'), w);
      const me = { x: (w.towns[0]?.x || 4) - 2, y: (w.towns[0]?.y || 1) + 1, px: 0, py: 0, left: false }; me.px = me.x; me.py = me.y; let near = null, frame = 0, typing = 0;
      const links = w.towns.map(t => { const a = Object.assign(document.createElement('a'), { className: 'town', href: href(t.p), textContent: t.p.name }); a.style.left = (t.x + .02) / W * 100 + '%'; a.style.top = (t.y + 1.15) / H * 100 + '%'; a.onmouseenter = a.onfocus = () => speak(t); box.append(a); return a; });
      function speak(t) {
        if (near === t) return; near = t; links.forEach((a, i) => a.classList.toggle('here', w.towns[i] === t)); clearInterval(typing);
        const p = t.p, text = p.blocked ? 'We wait: ' + L.clip(p.blocked, 170) : p.next ? 'Next: ' + L.clip(p.next, 180) : 'All quiet here.';
        talk.innerHTML = '<h2>' + esc(p.name) + '</h2><p>' + esc(p.mission) + '</p><p class="says">' + esc(text) + '</p>';
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const says = talk.querySelector('.says'); let n = 0; says.textContent = ''; says.setAttribute('aria-label', text); typing = setInterval(() => { says.textContent = text.slice(0, n += 3); if (n >= text.length) clearInterval(typing); }, 24);
      }
      function draw() {
        g.drawImage(base, 0, 0); const bob = Math.abs(me.px - me.x) + Math.abs(me.py - me.y) > .05 ? Math.round(Math.sin(performance.now() / 45)) : 0;
        g.save(); g.translate(Math.round(me.px * T) + (me.left ? T : 0), Math.round(me.py * T) - 3 + bob); if (me.left) g.scale(-1, 1); sprite(g, ART.knight, 0, 0); g.restore();
      }
      function step() { frame = 0; me.px += Math.max(-.2, Math.min(.2, me.x - me.px)); me.py += Math.max(-.2, Math.min(.2, me.y - me.py)); draw(); if (Math.abs(me.px - me.x) + Math.abs(me.py - me.y) > .01) frame = requestAnimationFrame(step); }
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const onkey = e => {
        if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('#tree')) return;
        if (e.key === 'Enter' && near && !e.target.closest('a,button')) return L.go(href(near.p));
        const k = keys[e.key]; if (!k) return; e.preventDefault(); const x = me.x + k[0], y = me.y + k[1]; if (k[0]) me.left = k[0] < 0;
        if (x < 0 || y < 0 || x >= W || y >= H || w.solid[y][x]) return draw();
        me.x = x; me.y = y; const t = w.towns.find(t => Math.abs(t.x - x) < 2 && y >= t.y - 1 && y <= t.y + 2); if (t) speak(t); frame = frame || requestAnimationFrame(step);
      };
      document.addEventListener('keydown', onkey); draw(); if (w.towns[0]) speak(w.towns[0]);
      return () => { document.removeEventListener('keydown', onkey); clearInterval(typing); cancelAnimationFrame(frame); };
    },
  };
})());
