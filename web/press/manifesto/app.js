Press.mountChrome('manifesto');

const app = document.getElementById('app');
const { workspace, products } = Press.DATA;
const product = Press.current();
const subject = product || { ...workspace, color: '#912637', records: { VISION: workspace.vision } };
const ids = (product ? [product] : products).flatMap(p => Press.items(p, 'manifesto'));
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const color = p => /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#912637';
const number = i => String(i + 1).padStart(2, '0');
const mission = part => /^our mission$/i.test(part.title);
const base = file => Press.recordURL(product, file);

function seal(p) {
  const petals = Array.from({length: 36}, (_, i) =>
    `<ellipse rx="14" ry="47" transform="rotate(${i * 5})"/>`).join('');
  return `<svg class="seal" viewBox="-50 -50 100 100" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width=".65">
      ${petals}<circle r="49"/><circle r="31" fill="var(--ground)"/><circle r="28"/>
    </g><text text-anchor="middle" y="14" fill="currentColor">${escapeHTML(p.name.charAt(0).toUpperCase())}</text>
  </svg>`;
}

const parts = Press.vision(subject).parts.filter(part => !Press.empty(part.body));
const entries = Press.decisions(product);
const pledge = parts.find(mission);
const preamble = parts.find(s => /^who we serve$/i.test(s.title));

function exhibit() {
  if (!product) return '';
  const shot = Press.shotFor(product, '');
  const snippet = Press.terminal(product);
  const image = product.images?.[0];
  const src = shot?.src || (image && Press.image(image));
  const title = shot?.title || product.name;
  return `<figure class="exhibit">
    <div class="label">Exhibit A</div>
    <div class="glass">
      ${src ? `<img loading="lazy" width="1440" height="900" src="${escapeHTML(src)}" alt="${escapeHTML(title)} ${shot ? 'home page' : 'project image'}">` : ''}
      ${snippet ? `<pre${shot || image ? ' hidden' : ''}><code>${escapeHTML(snippet)}</code></pre>` : ''}
      <div class="plate"${shot || image || snippet ? ' hidden' : ''}>${seal(product)}</div>
    </div>
    <figcaption><span>${shot || image ? 'What this promise looks like today' : snippet ? 'Quick start' : 'Charter seal'}</span>
      ${shot ? `<a href="${escapeHTML(shot.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(title)} ↗</a>` : ''}
    </figcaption>
  </figure>`;
}

function index() {
  if (!product) return products.length ? '<a href="#hall">Hall of Charters ↓</a>' : '';
  const jump = (id, label) => `<a href="#${encodeURIComponent(id)}">${label}</a>`;
  return `<nav class="index" aria-label="Charter contents">
    ${jump(ids[0], preamble ? 'Preamble' : 'Vision')}
    ${parts.some(part => part !== preamble) ? jump('articles', 'Articles') : ''}
    <span data-status="${escapeHTML(ids[0])}"></span>
    ${entries.length ? `<details><summary>Amendments <span id="remaining"></span></summary>
      ${entries.map((entry, i) => jump(ids[i+1], `<span>${number(i)} · ${escapeHTML(Press.plain(entry.title))}</span>
        <span data-status="${escapeHTML(ids[i+1])}"></span>`)).join('')}
      </details>` : !Press.empty(product.records.DECISIONS) ? jump('amendments', 'Amendments') : ''}
  </nav>`;
}

function declaration() {
  const raw = subject.records.VISION;
  if (!parts.length) return (Press.empty(raw) ? '<p>No vision recorded.</p>' : Press.render(raw, base('VISION.md'))) + exhibit();
  const intro = Press.sections(raw, 2).find(s => !s.title)?.body.replace(/^# .*$/m, '').trim();
  let article = 0;
  return (intro ? Press.render(intro, base('VISION.md')) : '') + parts.map(part => {
    const numeral = part === preamble ? 'Preamble' : 'Article ' + (['I','II','III','IV','V','VI'][article++] || article);
    const kind = mission(part) ? 'pledge' : part === preamble ? 'preamble' : '';
    const first = part !== preamble && article === 1;
    return `<section class="article ${kind}"${first ? ' id="articles"' : ''}>
      <h2 style="--order:${Math.min(article, 5)}"><span class="label">${numeral}</span>${escapeHTML(part.title)}</h2>
      <div>${Press.render(part.body, base('VISION.md'))}</div></section>
      ${part === pledge ? exhibit() : ''}`;
  }).join('') + (pledge ? '' : exhibit());
}

function amendments() {
  const raw = product.records.DECISIONS;
  const url = base('DECISIONS.md');
  if (!entries.length) return Press.empty(raw) ? '' : `<section class="supplement" id="amendments"><h2>Amendments</h2>${Press.render(raw, url)}</section>`;
  const sections = Press.sections(raw, 2).filter(s => /^\d{4}/.test(s.title));
  return `<section class="supplement" id="amendments"><h2>Amendments</h2>${entries.map((entry, i) => {
    const fields = Object.entries(entry.fields).filter(([, v]) => !Press.empty(v));
    const details = fields.map(([key, value]) => `<dt>${escapeHTML(key)}</dt><dd>${Press.inline(value, url)}</dd>`).join('');
    return `<article class="minute" id="${escapeHTML(ids[i+1])}">
      <div class="label">No. ${number(i)}<time>${escapeHTML(entry.date)}</time></div>
      <div><h3>${Press.inline(entry.title, url)}</h3>
      ${details ? `<dl>${details}</dl>` : Press.render(sections[i].body, url)}</div>
      <button class="file" data-read="${escapeHTML(ids[i+1])}"></button>
    </article>`;
  }).join('')}</section>`;
}

function hall() {
  if (!products.length) return '<p class="supplement">No charters recorded yet.</p>';
  return `<section class="supplement" id="hall"><h2>Hall of Charters</h2>
    <div class="collection">${products.map((p, i) => {
      const parts = Press.vision(p).parts;
      const line = parts.find(mission)?.body;
      const shot = Press.shotFor(p, '');
      const [vision, ...decisions] = Press.items(p, 'manifesto');
      return `<a id="${escapeHTML(vision)}" class="card" style="--pigment:${color(p)}" href="${Press.href('manifesto', p.id)}">
        ${decisions.map(id => `<span class="destination" id="${escapeHTML(id)}"></span>`).join('')}
        ${shot ? `<img loading="lazy" width="1440" height="900" alt="" src="${escapeHTML(shot.src)}">` : seal(p)}<h3>${escapeHTML(p.name)}</h3>
        <p>${Press.empty(line) ? 'No mission recorded.' : escapeHTML(Press.plain(line))}</p>
        <span class="label">Charter ${number(i)} <span data-count="${escapeHTML(p.id)}"></span> ↗</span></a>`;
    }).join('')}</div></section>`;
}

document.title = subject.name + ' · The Manifesto · Horsemen';
app.style.setProperty('--pigment', color(subject));
app.innerHTML = `<header>
  <div class="mast">${product ? `<a href="${Press.href('manifesto')}">← All charters</a>` : index()}
    ${seal(subject)}</div>
  <h1${product ? ' data-vt="product-name"' : ''} style="--letters:${Math.max(7, ...subject.name.split(' ').map(word => word.length))}">
    <span class="label">The Manifesto</span>${escapeHTML(subject.name)}</h1>
</header>
${product ? index() : ''}
<div class="sheet"${product ? ` id="${escapeHTML(ids[0])}"` : ''}>${declaration()}
${product ? `<button class="signature" data-read="${escapeHTML(ids[0])}"><span class="line" aria-hidden="true">
    <svg class="autograph" viewBox="0 0 210 72" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.1">
      <path pathLength="1" d="M5 43 C23 38 53 2 44 12 Q36 21 20 56
        C24 38 32 21 41 15 C77 -6 84 23 42 33
        C31 36 28 33 39 33 C57 34 50 62 74 49
        C97 34 81 31 74 44 C65 63 100 45 106 36
        C98 29 83 58 96 50 Q102 47 108 35
        C97 60 117 42 127 33 C120 26 104 54 117 47
        C131 39 151 3 143 9 C135 16 120 49 131 45
        C146 41 165 24 186 26 C216 29 139 45 77 55 Q17 65 58 63 L159 56"/>
    </svg>
    <span class="wax"><i>${escapeHTML(subject.name.charAt(0).toUpperCase())}</i></span>
  </span><b></b></button>` : ''}
</div>${product ? amendments() : hall()}
<footer>${ids.length > 1 ? '<button id="all">Mark all read</button>' : ''}
  <h2>Continue reading</h2>
  <div id="next"></div>
  <a href="${Press.href('diary', product?.id)}">${escapeHTML(subject.name)} · The Diary →</a>
</footer>`;

app.addEventListener('error', event => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) return;
  const figure = img.closest('figure');
  if (!figure) return img.remove();
  const image = product.images?.[0];
  if (image && img.getAttribute('src') !== Press.image(image)) {
    img.src = Press.image(image);
    img.alt = product.name + ' project image';
    figure.querySelector('figcaption a')?.remove();
    figure.querySelector('figcaption span').textContent = 'Project image';
    return;
  }
  img.remove();
  const fallback = figure.querySelector('.glass > *');
  fallback.hidden = false;
  figure.querySelector('figcaption a')?.remove();
  figure.querySelector('figcaption span').textContent = fallback.matches('pre') ? 'Quick start' :
    fallback.matches('img') ? 'Project image' : 'Charter seal';
}, true);

function update() {
  for (const button of app.querySelectorAll('[data-read]')) {
    const read = Press.isRead(button.dataset.read);
    button.setAttribute('aria-pressed', String(read));
    button.title = read ? 'Mark unread' : 'Mark read';
    const label = read ? 'Read ✓' : 'Mark read';
    if (button.classList.contains('signature')) {
      button.querySelector('b').textContent = label;
    } else button.textContent = label;
  }
  for (const status of app.querySelectorAll('[data-status]')) {
    status.textContent = Press.isRead(status.dataset.status) ? 'Read ✓' : 'Unread';
  }
  const remaining = document.getElementById('remaining');
  if (remaining) {
    const count = ids.slice(1).filter(id => !Press.isRead(id)).length;
    remaining.textContent = count ? count + ' unread' : 'Read ✓';
  }
  for (const counter of app.querySelectorAll('[data-count]')) {
    const count = Press.unread(Press.product(counter.dataset.count), 'manifesto');
    counter.textContent = count ? count + ' unread' : 'Signed';
  }
  const all = document.getElementById('all');
  const next = Press.queue('manifesto')[0];
  const target = document.getElementById('next');
  if (next) {
    const [pid, medium] = next.split(':');
    const href = Press.href(medium, pid) + '#' + encodeURIComponent(next);
    const name = Press.MEDIA.find(m => m.id === medium).name;
    target.innerHTML = `<a href="${href}">Next unread · ${escapeHTML(Press.product(pid).name)} · ${name} →</a>`;
  } else target.textContent = 'All caught up.';
  if (!all) return;
  all.disabled = ids.every(Press.isRead);
  all.textContent = all.disabled ? 'All read' : 'Mark all read';
}

app.addEventListener('click', event => {
  const toggle = event.target.closest('[data-read]');
  if (toggle) Press.toggleRead(toggle.dataset.read);
  // The keyring can highlight an amendment on its charter in the hall.
  const card = event.target.closest('.card');
  if (card) {
    const hash = Array.from(card.querySelectorAll('.destination')).find(el => '#' + encodeURIComponent(el.id) === location.hash);
    card.hash = hash ? location.hash : '';
  }
  if (event.target.id === 'all') Press.markAll(ids);
});
document.addEventListener('press:read', update);
update();

const glass = app.querySelector('.glass');
if (glass && 'IntersectionObserver' in window) {
  const light = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    glass.classList.add('lit');
    light.disconnect();
  }, { rootMargin: '-48px 0px -80px' });
  light.observe(glass);
}
