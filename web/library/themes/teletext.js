Library.wear('teletext', (() => {
  const L = Library, { esc, href } = L;
  const order = L.byName, no = (p, d) => !p || p.workspace ? (d ? 101 + p.docs.indexOf(d) : 100) : 110 + order.indexOf(p) * 10 + (d ? p.docs.indexOf(d) + 1 : 0);
  function at(n) {
    if (n === 100) return '#/'; if (n < 110) { const d = L.workspace.docs[n - 101]; return d ? href(L.workspace, d) : null; }
    const p = order[Math.floor((n - 110) / 10)], k = n % 10; return p && (!k ? href(p) : p.docs[k - 1] ? href(p, p.docs[k - 1]) : null);
  }
  const clock = () => { const d = new Date(); return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }).replace(',', '') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '/' + String(d.getSeconds()).padStart(2, '0'); };
  const row = n => '<p class="status-row"><span class="dial">P' + n + '</span><b>' + esc(L.workspace.name) + ' TEXT</b><span>' + n + '</span><span class="clock">' + clock() + '</span></p>';
  const keys = list => '<nav class="fastext" aria-label="Color keys">' + list.map(([t, h]) => '<a href="' + h + '">' + esc(t) + '</a>').join('') + '</nav>';
  const around = ({ p, d }) => { const all = p && !p.workspace ? [null, ...p.docs] : [null, ...L.workspace.docs], i = all.indexOf(d || null), a = all[i - 1], b = all[i + 1]; return keys([[a === undefined ? 'Index' : a ? a.label : p.name, a === undefined ? '#/' : href(p, a)], [b ? b.label : 'Index', b ? href(p, b) : '#/'], [p.workspace ? 'Index' : p.name, p.workspace ? '#/' : href(p)], ['Main menu', '#/']]); };
  return {
    home() {
      const lead = L.recent.find(p => p.latest), stuck = L.recent.filter(p => p.blocked);
      return row(100) + '<h1 class="sr">' + esc(L.workspace.name) + '</h1><canvas class="mosaic" data-text="' + esc(L.workspace.name) + '" aria-hidden="true"></canvas>' +
        (lead ? '<section class="flash"><h2><a href="' + href(lead, 'progress', lead.latest.slug) + '">' + esc(lead.latest.headline) + '</a></h2><p>' + esc(lead.name) + ', ' + L.when(lead.date) + '. Page ' + no(lead, lead.docs.find(d => d.key === 'progress')) + '</p></section>' : '') +
        '<ul class="index-list">' + L.workspace.docs.map(d => '<li><a href="' + href(L.workspace, d) + '">' + esc(L.workspace.name + ' ' + d.label) + '</a><b>' + no(L.workspace, d) + '</b></li>').join('') + order.map(p => '<li><a href="' + href(p) + '">' + esc(p.name) + '</a><b>' + no(p) + '</b></li>').join('') + '</ul>' +
        (stuck.length ? '<section class="held-up"><h2>Held up</h2><ul>' + stuck.slice(0, 8).map(p => '<li><b>' + no(p) + '</b><span><a href="' + href(p, 'progress', p.latest.slug) + '">' + esc(p.name) + '</a>: ' + esc(L.clip(p.blocked, 95)) + '</span></li>').join('') + '</ul></section>' : '') +
        '<p style="margin-top:1.5rem;color:#0f0">Type a page number, or use the color keys.</p>' + keys([[L.recent[0]?.name || 'Index', L.recent[0] ? href(L.recent[0]) : '#/'], [L.recent[1]?.name || 'Index', L.recent[1] ? href(L.recent[1]) : '#/'], [L.recent[2]?.name || 'Index', L.recent[2] ? href(L.recent[2]) : '#/'], [L.workspace.docs[0] ? 'Vision' : 'Index', L.workspace.docs[0] ? href(L.workspace, L.workspace.docs[0]) : '#/']]);
    },
    cover: ({ p, d }, kit) => row(no(p, d)) + '<header class="cover"><h1><span class="tall">' + (d ? esc(p.name) + ' ' + d.label : esc(p.name)) + '</span></h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p></header>' + around({ p, d }),
    mount(stage, c) {
      const dial = stage.querySelector('.dial'), time = stage.querySelector('.clock'), home = no(c.p, c.d), art = stage.querySelector('.mosaic');
      if (art) {  // The name in 2 × 3 mosaic blocks, one color for each row of characters.
        const probe = document.createElement('canvas').getContext('2d'), text = art.dataset.text.toUpperCase(); probe.canvas.width = 400; probe.canvas.height = 24; probe.font = '16px VT323'; probe.fillStyle = '#fff'; probe.textBaseline = 'top'; probe.fillText(text, 1, 1);
        const w = Math.ceil(probe.measureText(text).width) + 2, px = probe.getImageData(0, 0, w, 16).data, g = art.getContext('2d'), S = 6, colors = ['#f00', '#f00', '#ff0', '#ff0', '#0f0', '#0f0', '#0ff', '#0ff', '#00f', '#00f', '#f0f', '#f0f'];
        let top = 16, low = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 110) { top = Math.min(top, y); low = Math.max(low, y); }
        art.width = w * S; art.height = (low - top + 1) * S; for (let y = top; y <= low; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 110) { g.fillStyle = colors[(y - top) % colors.length]; g.fillRect(x * S, (y - top) * S, S - .6, S - .6); }
        art.style.width = Math.min(100, w * 1.55) + '%';
      }
      let typed = '', wait = 0; const tick = setInterval(() => { time.textContent = clock(); }, 1000);
      const onkey = e => {
        if (!/^\d$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
        clearTimeout(wait); typed += e.key; dial.textContent = 'P' + typed.padEnd(3, '-'); wait = setTimeout(() => { typed = ''; dial.textContent = 'P' + home; }, 2500);
        if (typed.length === 3) { const to = at(+typed); clearTimeout(wait); if (to) L.go(to); else { dial.textContent = 'P' + typed + '?'; wait = setTimeout(() => { dial.textContent = 'P' + home; }, 1500); } typed = ''; }
      };
      document.addEventListener('keydown', onkey);
      return () => { clearInterval(tick); clearTimeout(wait); document.removeEventListener('keydown', onkey); };
    },
  };
})());
