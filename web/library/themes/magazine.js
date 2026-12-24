Library.wear('magazine', (() => {
  const L = Library, { esc, href } = L;
  const pages = p => Math.max(1, Math.round(p.words / 400));
  const line = p => '<div class="line"><h2><a href="' + href(p) + '">' + esc(p.name) + '</a></h2><p>' + esc(L.clip(p.latest?.headline || p.mission, 95)) + '</p></div>';
  return {
    home() {
      const lead = L.recent.find(p => p.shots.length) || L.recent[0], rest = L.recent.filter(p => p !== lead); let page = 3;
      const n = Math.max(4, L.workspace.name.length), starts = new Map(L.recent.map(p => { const at = page; page += pages(p); return [p, at]; }));
      return '<header class="issue" style="--c:' + esc(lead?.color || '#ddd') + ';--on:' + L.onColor(lead?.color || '#dddddd') + ';--fit:' + Math.round(132 / n) + 'vw"><h1>' + esc(L.workspace.name) + '</h1><div class="lines">' + (lead ? line(lead) : '') + rest.slice(0, 2).map(line).join('') + '</div>' +
        '<div class="subject">' + (lead?.shots[0] ? '<img src="' + esc(lead.shots[0].src) + '" alt="' + esc(lead.name) + '">' : '<b aria-hidden="true">' + esc((lead?.name || L.workspace.name)[0]) + '</b>') + '</div><div class="lines">' + rest.slice(2, 5).map(line).join('') + '</div></header>' +
        '<section class="spread"><h2>Contents</h2><ol class="toc">' + L.recent.map(p => '<li><span class="pg" title="' + pages(p) + ' pages">' + starts.get(p) + '</span><div><h3><a href="' + href(p) + '">' + esc(p.name) + '</a></h3><p>' + esc(p.mission) + '</p>' + (p.docs.length ? '<ul class="docs mini">' + p.docs.map(d => '<li><a href="' + href(p, d) + '"><b>' + d.label + '</b></a></li>').join('') + '</ul>' : '') + '</div></li>').join('') + '</ol></section>';
    },
    cover: ({ p, d }, kit) => '<header class="cover opener' + (d ? '' : ' big') + '"><h1>' + (d ? '<em>' + d.label + '</em>' : esc(p.name)) + '</h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
  };
})());
