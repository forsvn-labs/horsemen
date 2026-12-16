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
function art(p, index = 0, path) {
  const seed = products.indexOf(p) + index;
  const rings = Array.from({length: 34}, (_, i) =>
    `<ellipse rx="${32 + i * 3}" ry="${112 + i * 2}" transform="rotate(${i * (2 + seed % 5)}) translate(${seed % 2 ? 38 : 0} 0)"/>`
  ).join('');
  return `<div class="print" aria-hidden="true">
    <svg viewBox="-150 -150 300 300" fill="none" stroke="ivory" stroke-width="2">
      <g transform="rotate(${seed * 23})">${rings}</g>
    </svg>
    ${path ? `<img src="${escapeText(Press.image(path))}" alt="" ${index ? 'loading="lazy"' : ''}>` : ''}
  </div>`;
}

function cover(p, features) {
  const size = Math.min(35, 164 / Math.max(...p.name.split(' ').map(word => word.length)));
  return `<div class="cover" style="--color:${color(p)}">
    ${art(p, 0, p.images?.[0])}
    <div class="imprint label"><span>Horsemen &nbsp; / &nbsp; The Magazine</span>${date(p)}</div>
    <h1 style="font-size:${size}cqw">${escapeText(p.name)}</h1>
    <div class="lines">${features.slice(0, 3).map((f,i) =>
      `<div><small>${page(i)}</small>${title(f)}</div>`).join('')}</div>
    <i aria-hidden="true"></i>
  </div>`;
}

function rack() {
  app.innerHTML = `<header><div class="label">Horsemen &nbsp; / &nbsp; The Magazine</div>
    <h1>The Newsstand</h1><span class="label">${products.length} issues</span></header>
    <div class="rack">${products.map(p =>
      `<a href="${Press.href('magazine', p.id)}" aria-label="Open ${escapeText(p.name)}">
        ${cover(p, Press.features(p))}</a>`).join('')}</div>`;
}

function spread(p, f, i, photos, next) {
  const layout = ['bleed', 'columns', 'quote'][i % 3];
  const extra = Press.fields(f.body)._;
  const steps = f.steps.length ? `<aside><h3>How to</h3><ol>${f.steps.map(step =>
    `<li>${Press.inline(step)}</li>`).join('')}</ol></aside>` : '';
  const result = Press.empty(f.result) ? '' : `<div class="lead">${Press.render(f.result)}</div>`;
  const block = (name, label) => Press.empty(f[name]) ? '' :
    `<div class="${name}"><h3>${label}</h3>${Press.render(f[name])}</div>`;
  const photo = photos.length ? photos[(i - Math.floor(i / 3)) % photos.length] : null;
  const illustration = layout === 'bleed' || layout === 'columns'
    ? art(p, i + 1, photo) : '';
  return `<article class="${layout}" id="page-${page(i)}">
    <div class="running label"><a href="#contents">↑ Contents</a>
      <span>${escapeText(p.name)} &nbsp; / &nbsp; ${page(i)}</span>
      <button aria-pressed="false">Read</button></div>
    ${illustration}
    <div class="story">
      <h2>${title(f)}</h2>${result}
      ${!steps && !Press.empty(extra) ? Press.render(extra) : ''}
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
    <a class="label" href="#">↑ Cover</a></section>`;
}

function issue(p) {
  const features = Press.features(p);
  const ids = features.map(f => Press.itemId(p.id, 'magazine', f.title));
  const design = p.records.DESIGN;
  const hasDesign = !Press.empty(design);
  const photos = (p.images || []).filter(path => !/icon|logo|google-g|\.svg$|\/cover\.png/i.test(path));
  document.title = p.name + ' · The Magazine · Horsemen';
  app.style.setProperty('--color', color(p));
  app.innerHTML = `<nav class="strap label"><a href="./">← Newsstand</a>
      <a href="#contents">Contents ↓</a></nav>
    <div class="opening">${cover(p,features)}
      <section id="contents"><div class="label">The Magazine &nbsp; / &nbsp; ${date(p)}</div>
        <h2>Contents</h2>
        <div class="toc">${features.map((f,i) =>
          `<a href="#page-${page(i)}"><b>${page(i)}</b><span>${title(f)}</span></a>`).join('')}
          ${hasDesign ? `<a href="#lookbook"><b>${page(features.length)}</b><em>The Lookbook</em></a>` : ''}
        </div>
        ${features.length ? '<button id="all">Mark issue read</button>' :
          Press.render(Press.empty(p.records.FEATURES) ? 'No features recorded.' : p.records.FEATURES)}
      </section>
    </div>
    ${features.map((f,i) => spread(p,f,i,photos, i + 1 < features.length ? '#page-' + page(i+1) : hasDesign ? '#lookbook' : '#contents')).join('')}
    ${hasDesign ? lookbook(design) : ''}`;
  const articles = app.querySelectorAll('article');
  const links = app.querySelectorAll('.toc a');
  const all = app.querySelector('#all');
  function refresh() {
    articles.forEach((article,i) => {
      const done = Press.isRead(ids[i]);
      article.classList.toggle('done', done);
      links[i].classList.toggle('done', done);
      article.querySelector('button').setAttribute('aria-pressed', done);
    });
    if (all) {
      all.disabled = ids.every(Press.isRead);
      all.textContent = all.disabled ? '✓ Issue read' : 'Mark issue read';
    }
  }
  articles.forEach((article,i) => article.querySelector('button').onclick = () => Press.toggleRead(ids[i]));
  if (all) all.onclick = () => Press.markAll(ids);
  document.addEventListener('press:read', refresh);
  refresh();
}

app.addEventListener('error', event => {
  if (event.target.matches('.print img')) event.target.remove();
}, true);
if (product) issue(product);
else rack();
