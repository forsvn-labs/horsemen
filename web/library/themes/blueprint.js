Library.wear('blueprint', (() => {
  const L = Library, { esc, href } = L;
  /* Squarified treemap: a room's floor area follows the amount written about the project. */
  function rooms(items, x, y, w, h) {
    const out = [], total = items.reduce((n, i) => n + i.v, 0); let list = items.map(i => ({ ...i, a: i.v / total * w * h }));
    while (list.length) {
      const side = Math.min(w, h), worst = row => { const s = row.reduce((n, i) => n + i.a, 0), big = Math.max(...row.map(i => i.a)), small = Math.min(...row.map(i => i.a)); return Math.max(side * side * big / (s * s), s * s / (side * side * small)); };
      let row = [list[0]], k = 1; while (k < list.length && worst([...row, list[k]]) <= worst(row)) row.push(list[k++]);
      const s = row.reduce((n, i) => n + i.a, 0), deep = s / side; let at = 0;
      for (const i of row) { const long = i.a / deep; out.push(w >= h ? { ...i, x, y: y + at, w: deep, h: long } : { ...i, x: x + at, y, w: long, h: deep }); at += long; }
      if (w >= h) { x += deep; w -= deep; } else { y += deep; h -= deep; }
      list = list.slice(k);
    }
    return out;
  }
  const block = rows => '<dl class="titleblock">' + rows.filter(r => r[1]).map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>';
  return {
    home() {
      const plan = rooms(L.projects.map(p => ({ p, v: Math.max(30, Math.sqrt(p.words)) })).sort((a, b) => b.v - a.v), 0, 0, 160, 100);
      return '<header class="cover"><h1>' + esc(L.workspace.name) + '</h1><p class="lede">' + esc(L.workspace.mission) + '</p>' + block([['Drawing', 'Ground floor, every project'], ['Rooms', String(L.projects.length)], ['Floor area', L.projects.reduce((n, p) => n + p.words, 0).toLocaleString('en-US') + ' words'], ['Last revised', L.recent[0]?.date && L.when(L.recent[0].date, { month: 'long', day: 'numeric', year: 'numeric' })]]) + '</header>' +
        '<div class="plan" style="--rooms:' + L.projects.length + '"><p class="measure"><span>' + L.projects.reduce((n, p) => n + p.docs.length, 0) + ' documents</span></p>' + plan.map(({ p, x, y, w, h }) => '<article class="room" data-state="' + p.state + '" style="left:' + x / 1.6 + '%;top:' + y + '%;width:' + w / 1.6 + '%;height:' + h + '%;--w:' + w / 1.6 + ';--long:' + Math.max(...p.name.split(/\s/).map(s => s.length)) + '"><h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2>' +
          (h > 14 ? '<p>' + esc(L.clip(p.blocked || p.next || p.mission, h > 24 && w > 34 ? 170 : h > 19 ? 85 : 48)) + '</p>' : '') + '<p class="area">' + p.docs.length + ' documents, ' + p.words.toLocaleString('en-US') + ' words</p><span class="door"></span></article>').join('') + '</div>' +
        '<p class="legend"><span><i></i>Open for work: the room shows its next step</span><span><i class="hatch"></i>Blocked: the room shows what it waits for</span></p>' +
        '<section class="list-all"><h2>Schedule of rooms</h2><ul>' + L.byName.map(p => '<li><b><a href="' + href(p) + '">' + esc(p.name) + '</a></b><br>' + p.docs.map(d => '<a href="' + href(p, d) + '">' + d.label + '</a>').join(', ') + '</li>').join('') + '</ul></section>';
    },
    cover: ({ p, d }) => '<header class="cover"><h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' +
      block(d ? [['Project', p.name], ['File', d.path], ['Sheet', p.docs.indexOf(d) + 1 + ' of ' + p.docs.length], ['Last revised', p.date && L.when(p.date, { month: 'long', day: 'numeric', year: 'numeric' })]] : [['Project', p.name], ['Sheets', String(p.docs.length)], ['Tools', p.stack.length ? String(p.stack.length) : ''], ['Originals in the vault', p.vault.length ? String(p.vault.length) : ''], ['Last revised', p.date && L.when(p.date, { month: 'long', day: 'numeric', year: 'numeric' })]]) + '</header>',
  };
})());
