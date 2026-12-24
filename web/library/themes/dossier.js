Library.wear('dossier', (() => {
  const L = Library, { esc, href } = L;
  const stamp = p => '<span class="stamp ' + p.state + '">' + (p.blocked ? 'Blocked' : p.next ? 'Open' : 'On file') + '</span>';
  const clip = '<svg viewBox="0 0 34 84" fill="none" stroke="#6d747b" stroke-width="3.5" stroke-linecap="round" aria-hidden="true"><path d="M25 22v42a9 9 0 0 1-18 0V16a7 7 0 0 1 14 0v42a3 3 0 0 1-6 0V24"/></svg>';
  const tabs = (p, d) => '<nav class="tabs" aria-label="Documents of ' + esc(p.name) + '"><a href="' + href(p) + '"' + (d ? '' : ' aria-current="page"') + '>' + esc(p.name) + '</a>' + p.docs.map(x => '<a href="' + href(p, x) + '"' + (x === d ? ' aria-current="page"' : '') + '>' + x.label + '</a>').join('') + '</nav>';
  const open = (p, d, body) => tabs(p, d) + '<div class="case"><div class="paper">' + body + '</div></div>';
  const cover = (p, d, kit) => { const shot = p.shots[d ? p.docs.indexOf(d) % p.shots.length : 0]; return '<header class="cover"><h1>' + (d ? d.label : esc(p.name)) + '</h1>' + (p.workspace ? '' : stamp(p)) + '<div><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</div>' + (shot ? '<figure class="clipped">' + clip + '<img src="' + esc(shot.src) + '" alt=""></figure>' : '') + '</header>'; };
  return {
    home: () => '<div class="drawer"><header class="drawer-label"><h1>' + esc(L.workspace.name) + '</h1><p>' + esc(L.workspace.mission) + '</p></header>' + L.recent.map((p, i) => '<article class="folder" style="--t:' + [0, 2, 1, 3, .5, 2.5][i % 6] + ';--p:' + esc(p.color) + '"><a class="tab" href="' + href(p) + '"><i></i>' + esc(p.name) + '</a><div class="front"><p>' + (p.latest ? '<b>' + L.when(p.date, { month: 'short', day: 'numeric' }) + '</b> ' : '') + esc(p.latest?.headline || p.mission) + '.' + (p.blocked || p.next ? '<br><b>' + (p.blocked ? 'Waits for:' : 'Next:') + '</b> ' + esc(L.clip(p.blocked || p.next, 130)) : '') + '</p>' + stamp(p) + '</div></article>').join('') + '</div>',
    project: ({ p }, kit) => open(p, null, cover(p, null, kit) + '<section class="part" data-part="now"><h2>' + (p.latest ? L.when(p.date) : 'Now') + '</h2>' + (kit.standing(p) || '<p>No progress is recorded yet.</p>') + '</section><section class="part" data-part="documents"><h2>In this file</h2>' + kit.docLinks(p) + '</section>' + kit.connections(p) + kit.gallery(p)),
    document: ({ p, d }, kit) => open(p, d, cover(p, d, kit) + '<div class="sheet">' + kit.contents(p, d) + '<div class="body">' + L.body(p, d) + '</div></div>' + kit.turn(p, d)),
  };
})());
