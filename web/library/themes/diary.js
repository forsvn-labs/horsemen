Library.wear('diary', (() => {
  const L = Library, { esc, href, when } = L;
  return {
    home() {
      const live = L.recent.filter(p => p.latest), next = live.filter(p => p.next), stuck = live.filter(p => p.blocked);
      return '<header class="cover"><h1>' + new Date().toLocaleDateString('en-US', { weekday: 'long' }) + ', <u>' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) + '</u></h1><p class="lede">' + esc(L.workspace.mission) + '</p></header>' +
        '<div class="open-book"><section class="todo"><h2>To do next</h2><ul>' + next.map(p => '<li><a href="' + href(p) + '">' + esc(p.name) + '</a> ' + esc(L.clip(p.next, 135)) + '</li>').join('') + '</ul></section>' +
        '<section class="stuck"><h2>Waiting for someone</h2>' + (stuck.slice(0, 6).map(p => '<p class="sticky"><b><a href="' + href(p, 'progress', p.latest.slug) + '">' + esc(p.name) + '</a></b>' + esc(L.clip(p.blocked, 140)) + '</p>').join('') || '<p>Nobody. Every project can move.</p>') + '</section></div>' +
        '<ul class="album">' + live.slice(0, 12).map(p => '<li><div class="photo' + (p.shots[0] ? '' : ' scrap') + '"><a href="' + href(p) + '">' + (p.shots[0] ? '<img src="' + esc(p.shots[0].src) + '" alt="" loading="lazy">' : '<p>' + esc(L.clip(p.latest.headline, 110)) + '</p>') + '<span>' + esc(p.name) + ', ' + when(p.date, { month: 'short', day: 'numeric' }) + '</span></a></div></li>').join('') + '</ul>' +
        '<section class="part"><h2>All pages</h2><ul class="all-pages">' + L.byName.map(p => '<li><b><a href="' + href(p) + '">' + esc(p.name) + '</a></b><br>' + p.docs.map(d => '<a href="' + href(p, d) + '">' + d.label.toLowerCase() + '</a>').join(', ') + '</li>').join('') + '</ul></section>';
    },
    cover: ({ p, d }, kit) => '<header class="cover"><h1><u>' + (d ? d.label : esc(p.name)) + '</u></h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
  };
})());
