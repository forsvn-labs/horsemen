Press.mountChrome('magazine');

const app = document.querySelector('#app');
const { products } = Press.DATA;
const product = Press.current();
const pad = n => String(n).padStart(2, '0');
const escapeText = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const title = feature => escapeText(Press.plain(feature.title));
const color = p => /^#[\da-f]{6}$/i.test(p.color) ? p.color : '#303530';
const page = i => pad(i * 2 + 2);

function date(p) {
  const day = Press.diary(p)[0]?.date;
  return day ? new Date(day + 'T00:00:00Z').toLocaleDateString('en', {
    month: 'long', year: 'numeric', timeZone: 'UTC'
  }) : 'Special edition';
}

// Offset ellipses trace a different print for each issue.
function art(p, index = 0) {
  const seed = products.indexOf(p) + index;
  const rings = Array.from({length: 34}, (_, i) =>
    `<ellipse rx="${32 + i * 3}" ry="${112 + i * 2}" transform="rotate(${i * (2 + seed % 5)}) translate(${seed % 2 ? 38 : 0} 0)"/>`
  ).join('');
  return `<div class="print" aria-hidden="true">
    <svg viewBox="-150 -150 300 300" fill="none" stroke="ivory" stroke-width="2">
      <g transform="rotate(${seed * 23})">${rings}</g>
    </svg>
  </div>`;
}

function photo(shot) {
  return `<img loading="lazy" src="${escapeText(shot.src)}" alt="${escapeText(shot.title || shot.url)}">`;
}

function caption(shot) {
  return `Seen here: <a href="${escapeText(shot.url)}" target="_blank" rel="noopener">${escapeText(shot.title || shot.url)} ↗</a>`;
}

function fallback(p, i) {
  const images = p.images || [];
  if (images.length) return `<div class="print">${photo({
    src: Press.image(images[i % images.length]), title: p.name + ' · ' + images[i % images.length].split('/').pop()
  })}</div>`;
  return terminalOrArt(p,i);
}

function terminalOrArt(p,i) {
  const code = Press.terminal(p);
  if (code) return `<div class="print code"><pre class="terminal"><span>● ● ● &nbsp; Terminal</span><code>${escapeText(code)}</code></pre></div>`;
  return art(p,i);
}

function homeShot(p) {
  return Press.shotFor(p, '', 'phone') || Press.shotFor(p, '');
}

// Keep linked pages together with their instructions. Rotate unlinked pages
// through the remaining captures, including the phone edition of the home page.
function illustrations(p, features) {
  const desktop = Press.shots(p);
  const phones = Press.shots(p, 'phone');
  const all = [...desktop, ...phones];
  const linked = features.map(f => {
    const shot = Press.shotFor(p,f.body) || Press.shotFor(p,f.body,'phone');
    if (!shot) return null;
    // The shared matcher ignores fragments and queries. Prefer the exact URL
    // when several captures belong to different sections of the same page.
    const exact = desktop.filter(s => f.body.includes(s.url)).sort((a,b) => b.url.length-a.url.length)[0];
    return exact || (f.body.includes(shot.url.replace(/[?#].*$/, '').replace(/\/$/, '')) ? shot : null);
  });
  let previous = all.length > 1 ? [homeShot(p).src] : [], cursor = 0;
  return features.map((_,i) => {
    if (!all.length) return fallback(p,i+1);
    const match = linked[i];
    const rotation = [...all.slice(cursor), ...all.slice(0,cursor)];
    const fresh = rotation.filter(s => !previous.includes(s.src));
    const available = fresh.filter(s => s.src !== linked[i+1]?.src);
    const phone = phones.find(s => fresh.includes(s) && (!match || s.url === match.url));
    const preferred = fresh.find(s => s.src === match?.src);
    const first = (i % 3 === 1 && phone) || preferred || (match && phone)
      || available[0] || fresh[0] || all[0];
    if (!match) cursor = (all.indexOf(first) + 1) % all.length;
    const pair = i % 3 === 2 && all.length > 2 && first.kind === 'desktop'
      && available.find(s => s.title !== first.title && s.url !== first.url && s.kind === 'desktop');
    const shots = pair ? [first,pair] : [first];
    previous = shots.map(s => s.src);
    const style = pair ? 'diptych' : first.kind;
    return `<figure class="${style}">
      <div class="photos">${shots.map(s => `<div class="frame ${s.kind}">${photo(s)}</div>`).join('')}</div>
      <figcaption>${shots.map(caption).join(' &nbsp; / &nbsp; ')}</figcaption>
    </figure>`;
  });
}

function cover(p, features) {
  const size = Math.min(35, 164 / Math.max(...p.name.split(' ').map(word => word.length)));
  return `<div class="cover" style="--color:${color(p)}">
    ${homeShot(p) ? `<div class="print">${photo(homeShot(p))}</div>` : fallback(p,0)}
    <div class="imprint label"><span>Horsemen &nbsp; / &nbsp; The Magazine</span>${date(p)}</div>
    <h1 ${product ? 'data-vt="product-name"' : ''} style="font-size:${size}cqw">${escapeText(p.name)}</h1>
    <div class="lines">${features.slice(0, 3).map((f,i) =>
      `<div><small>${page(i)}</small>${title(f)}</div>`).join('')}</div>
    <i aria-hidden="true"></i><span class="gloss" aria-hidden="true"></span>
  </div>`;
}

function rack() {
  // The shared Next unread control sets a local hash on workspace pages.
  // A magazine rack contains covers only, so open the corresponding issue.
  function openItem() {
    const id = decodeURIComponent(location.hash.slice(1));
    const p = Press.product(id.split(':')[0]);
    if (p && Press.items(p,'magazine').includes(id))
      location.replace(Press.href('magazine',p.id) + location.hash);
  }
  addEventListener('hashchange',openItem);
  document.addEventListener('click', e => { if (e.target.closest('.press-next')) openItem(); });
  document.addEventListener('keydown', e => { if (e.key === 'n') openItem(); });
  openItem();
  app.innerHTML = `<header><div class="label">Horsemen &nbsp; / &nbsp; The Magazine</div>
    <h1>The Newsstand</h1><span class="label">${products.length} issues</span></header>
    <div class="rack">${products.map(p =>
      `<a href="${Press.href('magazine', p.id)}" aria-label="Open ${escapeText(p.name)}">
        ${cover(p, Press.features(p))}</a>`).join('') || '<p>No issues available yet.</p>'}</div>`;
}

function spread(p, f, i, illustration, id, next) {
  const layout = ['bleed', 'columns', 'quote'][i % 3];
  const extra = Press.fields(f.body)._;
  const steps = f.steps.length ? `<aside><h3>How to</h3><ol>${f.steps.map(step =>
    `<li>${Press.inline(step)}</li>`).join('')}</ol></aside>` : '';
  const result = Press.empty(f.result) ? '' : `<div class="lead">${Press.render(f.result)}</div>`;
  const block = (name, label) => Press.empty(f[name]) ? '' :
    `<div class="${name}"><h3>${label}</h3>${Press.render(f[name])}</div>`;
  return `<article class="${layout}" id="${escapeText(id)}">
    <div class="running label"><a href="#contents">↑ Contents</a>
      <span>${escapeText(p.name)} &nbsp; / &nbsp; ${page(i)}</span>
      <button aria-pressed="false">Mark read</button></div>
    ${illustration}
    <div class="story">
      <h2>${title(f)}</h2>${result}
      ${!steps && !Press.empty(extra) ? Press.render(extra) : ''}
      ${Press.empty(f.body) ? '<p>No instructions recorded yet.</p>' : ''}
      ${block('example','Example')}
    </div>
    <div class="guide">${steps}${block('tip','Pro tip')}${block('limits','Limits')}</div>
    <footer class="label"><span>${date(p)}</span>
      <a href="${next}">Next &nbsp; →</a></footer>
  </article>`;
}

function lookbook(md) {
  const front = md.match(/^---\r?\n([\s\S]*?)\n---(?:\r?\n|$)/);
  const tokens = front?.[1] || '';
  const paints = [], types = [];
  let section, role;
  for (const line of tokens.split('\n')) {
    const pair = line.match(/^( *)([\w-]+):\s*(.*?)\s*$/);
    if (!pair) continue;
    const [, indent, name, raw] = pair;
    const value = raw.replace(/^["']|["']$/g, '');
    if (!indent) section = name;
    else if (section === 'colors' && /^#([a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(value)) {
      paints.push(`<div class="swatch"><div style="background:${value}"></div>${name}<br>${value}</div>`);
    } else if (section === 'typography') {
      if (!value) role = name;
      if (name === 'fontFamily') {
        const family = value.replace(/[^\w ,.-]/g, '');
        types.push(`<div class="specimen"><span class="label">${role || 'Type'}</span>
          <span style="font-family:${family}, ${role === 'mono' ? 'monospace' : 'Georgia'}">
          ${escapeText(value.split(',')[0])} &nbsp; Aa 0123</span></div>`);
      }
    }
  }
  return `<section id="lookbook">
    <a class="label" href="#contents">↑ Contents</a><h2>The Lookbook</h2>
    ${paints.length ? `<h3>Palette</h3><div class="palette">${paints.join('')}</div>` : ''}
    ${types.length ? '<h3>Typography</h3>' + types.join('') : ''}
    <div class="notes">${Press.render(md.slice(front?.[0].length || 0))}</div>
    <a class="label" href="#cover">↑ Cover</a></section>`;
}

function issue(p) {
  const features = Press.features(p);
  const ids = features.map(f => Press.itemId(p.id, 'magazine', f.title));
  const design = p.records?.DESIGN;
  const hasDesign = !Press.empty(design);
  const photos = illustrations(p, features);
  document.title = p.name + ' · The Magazine · Horsemen';
  app.style.setProperty('--color', color(p));
  app.innerHTML = `<nav id="cover" class="strap label"><a href="${Press.href('magazine')}">← Newsstand</a>
      <button id="open" aria-controls="contents" aria-expanded="false">Open issue →</button></nav>
    <div class="opening">
      <div class="sheet">
        <div class="front">${cover(p,features)}</div>
        ${homeShot(p) ? `<div class="credit">${caption(homeShot(p))}</div>` : ''}
      </div>
      <section id="contents" tabindex="-1"><div class="label">The Magazine &nbsp; / &nbsp; ${date(p)}</div>
        <h2>Contents</h2>
        <div class="toc">${features.map((f,i) =>
          `<a href="#${escapeText(ids[i])}"><b>${page(i)}</b><span>${title(f)}</span>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path pathLength="1" d="M2 12 Q6 15 9 20 Q15 10 22 4"/></svg></a>`).join('')}
          ${hasDesign ? `<a href="#lookbook"><b>${page(features.length)}</b><em>The Lookbook</em></a>` : ''}
        </div>
        ${features.length ? '<button id="all">Mark all read</button>' :
          Press.render(Press.empty(p.records?.FEATURES) ? 'No features recorded.' : p.records?.FEATURES)}
      </section>
    </div>
    ${features.map((f,i) => spread(p,f,i,photos[i],ids[i], ids[i+1] ? '#' + escapeText(ids[i+1]) : hasDesign ? '#lookbook' : '#continue')).join('')}
    ${hasDesign ? lookbook(design) : ''}
    <footer id="continue"><h2>Continue reading</h2>
      <div id="unread"></div><a href="${Press.href('gazette',p.id)}">${escapeText(p.name)} · The Gazette →</a>
    </footer>`;
  const articles = app.querySelectorAll('article');
  const links = app.querySelectorAll('.toc a');
  const all = app.querySelector('#all');
  function refresh() {
    articles.forEach((article,i) => {
      const done = Press.isRead(ids[i]);
      article.classList.toggle('done', done);
      links[i].classList.toggle('done', done);
      links[i].setAttribute('aria-label', Press.plain(features[i].title) + (done ? ', read' : ', unread'));
      const button = article.querySelector('button');
      button.setAttribute('aria-pressed', done);
      button.textContent = done ? 'Read' : 'Mark read';
    });
    const next = Press.queue('magazine')[0];
    const [pid, medium] = next?.split(':') || [];
    const target = ids.includes(next) ? '' : Press.href(medium,pid);
    const label = ids.includes(next) ? title(features[ids.indexOf(next)]) :
      escapeText(Press.product(pid)?.name) + ' · ' + Press.MEDIA.find(m => m.id === medium)?.name;
    app.querySelector('#unread').innerHTML = next
      ? `<a href="${target}#${escapeText(next)}">Next unread · ${label} →</a>`
      : 'All caught up.';
    if (all) {
      all.disabled = ids.every(Press.isRead);
      all.textContent = all.disabled ? '✓ Issue read' : 'Mark all read';
    }
  }
  articles.forEach((article,i) => article.querySelector('button').onclick = () => Press.toggleRead(ids[i]));
  if (all) all.onclick = () => Press.markAll(ids);
  document.addEventListener('press:read', refresh);
  refresh();
  bindOpening();
  if ('IntersectionObserver' in window && !calm.matches) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        reveal.unobserve(entry.target);
      }
    });
    app.querySelectorAll('.story h2').forEach(h => reveal.observe(h));
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');

function bindOpening() {
  const opening = app.querySelector('.opening');
  const front = opening.querySelector('.front');
  const contents = opening.querySelector('#contents');
  const button = app.querySelector('#open');
  function turn(open, initial = false) {
    if (!initial) opening.classList.add("interactive");
    opening.classList.toggle('opened', open);
    front.inert = open;
    opening.querySelector('.sheet').inert = open;
    contents.inert = !open;
    button.ariaExpanded = String(open);
    button.textContent = open ? '← Show cover' : 'Open issue →';
  }
  turn(Boolean(location.hash && location.hash !== '#cover') || scrollY > 40, true);
  button.onclick = () => {
    turn(!front.inert);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  };
  front.onclick = () => turn(true);
  addEventListener('scroll', () => {
    if (!front.inert && scrollY > 40) turn(true);
  }, {passive:true});
  app.addEventListener('click', e => {
    if (e.target.closest('a[href="#contents"]')) turn(true);
    if (e.target.closest('a[href="#cover"]')) {
      e.preventDefault();
      history.replaceState(null, '', '#cover');
      scrollTo({top:0, behavior:'instant'});
      turn(false);
      button.focus({preventScroll:true});
    }
  });
  addEventListener('hashchange', () => {
    if (location.hash) turn(location.hash !== '#cover');
  });
}

// Only the selected sheet travels from the rack into the issue.
addEventListener('pageswap', e => {
  if (!e.viewTransition || product || calm.matches) return;
  const link = [...app.querySelectorAll('.rack a')].find(a => a.href === e.activation?.entry?.url);
  if (!link) return;
  const sheet = link.querySelector('.cover');
  sheet.style.viewTransitionName = 'issue-sheet';
  e.viewTransition.finished.catch(() => {}).then(() => sheet.style.removeProperty('view-transition-name'));
});
addEventListener('pagereveal', e => {
  if (!e.viewTransition || !product || calm.matches || location.hash) return;
  const from = window.navigation?.activation?.from?.url;
  if (!from || new URL(from).pathname !== location.pathname || new URL(from).searchParams.has('p')) return;
  const sheet = app.querySelector('.front .cover');
  sheet.style.setProperty('--gloss-delay', 'var(--press-view)');
  sheet.style.viewTransitionName = 'issue-sheet';
  e.viewTransition.finished.catch(() => {}).then(() => sheet.style.removeProperty('view-transition-name'));
});

app.addEventListener('error', event => {
  const img = event.target;
  if (!img.matches('.print img, figure img')) return;
  const index = [...app.querySelectorAll('article')].indexOf(img.closest('article')) + 1;
  const p = product || products[[...app.querySelectorAll('.rack a')].indexOf(img.closest('a'))];
  const plate = img.closest('.print, figure');
  if (!p || !plate) return;
  const capture = p.shots?.some(s => Press.image(s.file) === img.getAttribute('src'));
  if (!index) app.querySelector('.credit')?.remove();
  plate.outerHTML = capture ? fallback(p,index) : terminalOrArt(p,index);
}, true);
if (product) issue(product);
else rack();
