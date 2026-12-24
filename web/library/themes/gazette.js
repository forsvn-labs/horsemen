Library.wear('gazette', (() => {
  const L = Library, { esc, href, when } = L, year = { year: 'numeric', month: 'long', day: 'numeric' };
  const paper = () => 'The ' + esc(L.workspace.name) + ' Gazette';
  const line = p => '<p class="byline">From <a href="' + href(p) + '">' + esc(p.name) + '</a>, ' + when(p.date, { month: 'long', day: 'numeric' }) + '</p>';
  const head = p => '<h2><a href="' + href(p, 'progress', p.latest.slug) + '">' + esc(p.latest.headline) + '</a></h2>' + line(p);
  const rest = (text, max) => { const t = L.plain(text), f = L.first(text); return esc(L.clip(t.slice(f.length).trim() || t, max)); };
  const photo = p => p.shots[0] ? '<div class="photo"><img src="' + esc(p.shots[0].src) + '" alt=""></div><p class="caption">' + esc(p.name + ', as readers see it' + (p.shots[0].url ? ' at ' + new URL(p.shots[0].url).hostname : '') + '.') + '</p>' : '';
  return {
    home() {
      const news = L.recent.filter(p => p.latest), lead = news.find(p => p.latest.shipped && p.shots.length) || news[0], others = news.filter(p => p !== lead), stuck = news.filter(p => p.blocked);
      const progress = lead?.docs.find(d => d.key === 'progress');
      return '<header><div class="masthead"><h1 style="--n:' + (L.workspace.name.length + 12) + '">' + paper() + '</h1></div>' +
        '<div class="dateline"><span>' + new Date().toLocaleDateString('en-US', { weekday: 'long', ...year }) + '</span><span>' + L.projects.length + ' projects, ' + (stuck.length ? stuck.length + ' held up' : 'none held up') + '</span><span>' + (lead ? 'Latest news ' + when(news[0].date, { month: 'long', day: 'numeric' }) : 'No news yet') + '</span></div></header>' +
        (lead ? '<div class="front"><article class="story lead-story">' + head(lead) + photo(lead) + '<div class="copy">' + L.md(lead.latest.shipped || lead.latest.headline, progress) + (lead.latest.people ? L.md(lead.latest.people, progress) : '') + (lead.latest.proof ? L.md(lead.latest.proof, progress) : '') + '</div></article>' +
          '<div class="second">' + others.slice(0, 4).map(p => '<article class="story">' + head(p) + '<p>' + rest(p.latest.people || p.latest.shipped, 190) + '</p></article>').join('') + '</div>' +
          '<aside class="notices"><h2>Held up</h2>' + (stuck.slice(0, 5).map(p => '<p class="notice"><b><a href="' + href(p, 'progress', p.latest.slug) + '">' + esc(p.name) + '</a></b>' + esc(L.clip(p.blocked, 130)) + '</p>').join('') || '<p>No project is waiting for anyone.</p>') + '</aside></div>' +
          (others.length > 4 ? '<section class="fold"><h2>Around the workspace</h2><div class="briefs">' + others.slice(4).map(p => '<article class="brief"><h3><a href="' + href(p, 'progress', p.latest.slug) + '">' + esc(p.latest.headline) + '</a></h3>' + line(p) + '</article>').join('') + '</div></section>' : '') : '') +
        '<section class="fold"><h2>What comes next</h2><ul class="tomorrow">' + news.filter(p => p.next).map(p => '<li><a href="' + href(p) + '">' + esc(p.name) + '</a><span>' + esc(L.clip(p.next, 150)) + '</span></li>').join('') + '</ul></section>' +
        '<section class="fold"><h2>In this edition</h2><ul class="index">' + L.byName.map(p => '<li><b><a href="' + href(p) + '">' + esc(p.name) + '</a></b><p>' + p.docs.map(d => '<a href="' + href(p, d) + '">' + d.label + '</a>').join(', ') + '</p></li>').join('') + '</ul></section>';
    },
    cover: ({ p, d }, kit) => '<div class="running"><span class="flag">' + paper() + '</span><span>' + (d ? esc(p.name) : p.date ? when(p.date, year) : '') + '</span></div><header class="cover inside"><h1>' + (d ? d.label : esc(p.name)) + '</h1><p class="lede">' + esc(d ? d.lead || d.about : p.mission) + '</p>' + (d ? kit.facts(p, d) : '') + '</header>',
  };
})());
