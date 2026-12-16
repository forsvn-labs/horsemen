Press.mountChrome('manifesto');

const app = document.getElementById('app');
const { workspace, products } = Press.DATA;
const product = Press.current();
const subject = product || { ...workspace, color: '#912637', records: { VISION: workspace.vision } };
const ids = (product ? [product] : products).flatMap(p => Press.items(p, 'manifesto'));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const color = p => /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#912637';
const number = i => String(i + 1).padStart(2, '0');
const mission = part => /^our mission$/i.test(part.title);
const base = file => new URL(Press.image((product ? product.path + '/' : '') + file), location.href).href;

function seal(p) {
  const petals = Array.from({length: 36}, (_, i) =>
    `<ellipse rx="14" ry="47" transform="rotate(${i * 5})"/>`).join('');
  return `<svg class="seal" viewBox="-50 -50 100 100" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width=".65">
      ${petals}<circle r="49"/><circle r="31" fill="var(--ground)"/><circle r="28"/>
    </g><text text-anchor="middle" y="14" fill="currentColor">${escape(p.name.charAt(0).toUpperCase())}</text>
  </svg>`;
}

function declaration() {
  const raw = subject.records.VISION;
  const parts = Press.vision(subject).parts.filter(part => !Press.empty(part.body));
  if (!parts.length) return Press.empty(raw) ? '<p>No vision recorded.</p>' : Press.render(raw, base('VISION.md'));
  const intro = Press.sections(raw, 2).find(s => !s.title)?.body.replace(/^# .*$/m, '').trim();
  const preamble = parts.find(s => /^who we serve$/i.test(s.title));
  let article = 0;
  return (intro ? Press.render(intro, base('VISION.md')) : '') + parts.map(part => {
    const numeral = part === preamble ? 'Preamble' : 'Article ' + (['I','II','III','IV','V','VI'][article++] || article);
    const kind = mission(part) ? 'pledge' : part === preamble ? 'preamble' : '';
    const body = /^what we choose$/i.test(part.title)
      ? part.body.replace(/^We choose ([^.]+)\.\s+That costs us ([^.]+)\./, 'We choose $1 — and we accept the loss of $2.')
      : part.body;
    return `<section class="article ${kind}">
      <h2><span class="label">${numeral}</span>${escape(part.title)}</h2>
      <div>${Press.render(body, base('VISION.md'))}</div></section>`;
  }).join('');
}

function minutes() {
  const entries = Press.decisions(product);
  const raw = product.records.DECISIONS;
  const url = base('DECISIONS.md');
  if (!entries.length) return Press.empty(raw) ? '' : `<section class="supplement"><h2>Minutes</h2>${Press.render(raw, url)}</section>`;
  const sections = Press.sections(raw, 2).filter(s => /^\d{4}/.test(s.title));
  return `<section class="supplement"><h2>Minutes</h2>${entries.map((entry, i) => {
    const fields = Object.entries(entry.fields).filter(([, v]) => !Press.empty(v));
    const details = fields.map(([key, value]) => `<dt>${escape(key)}</dt><dd>${Press.inline(value, url)}</dd>`).join('');
    return `<article class="minute">
      <div class="label">No. ${number(i)}<time>${escape(entry.date)}</time></div>
      <div><h3>${Press.inline(entry.title, url)}</h3>
      ${details ? `<dl>${details}</dl>` : Press.render(sections[i].body, url)}</div>
      <button class="file" data-item="${escape(ids[i+1])}"></button>
    </article>`;
  }).join('')}</section>`;
}

function hall() {
  return `<section class="supplement" id="hall"><h2>Hall of Charters</h2>
    <div class="collection">${products.map((p, i) => {
      const parts = Press.vision(p).parts;
      const line = parts.find(mission)?.body;
      return `<a class="card" style="--pigment:${color(p)}" href="${Press.href('manifesto', p.id)}">
        ${seal(p)}<h3>${escape(p.name)}</h3>
        <p>${Press.empty(line) ? 'No mission recorded.' : escape(Press.plain(line))}</p>
        <span class="label">Charter ${number(i)} <span data-count="${escape(p.id)}"></span> ↗</span></a>`;
    }).join('')}</div></section>`;
}

document.title = subject.name + ' · The Manifesto · Horsemen';
app.style.setProperty('--pigment', color(subject));
app.innerHTML = `<header>
  <div class="mast"><a href="${product ? Press.href('manifesto') + '#hall' : '#hall'}">Hall of Charters</a>
    ${seal(subject)}<button id="all">Mark all read</button></div>
  <h1 style="--letters:${Math.max(7, ...subject.name.split(' ').map(word => word.length))}">
    <span class="label">The Manifesto</span>${escape(subject.name)}</h1>
</header>
<div class="sheet">${declaration()}
${product ? '<button class="signature" data-item="' + escape(ids[0]) + '"><span></span><b></b></button>' : ''}
</div>${product ? minutes() : hall()}`;

function update() {
  for (const button of app.querySelectorAll('[data-item]')) {
    const read = Press.isRead(button.dataset.item);
    button.setAttribute('aria-pressed', String(read));
    if (button.classList.contains('signature')) {
      button.querySelector('span').textContent = read ? 'Read & signed' : '×';
      button.querySelector('b').textContent = read ? 'Remove signature' : 'Sign as read';
    } else {
      button.textContent = read ? 'Filed' : 'File as read';
      button.title = read ? 'Mark unread' : 'Mark read';
    }
  }
  for (const counter of app.querySelectorAll('[data-count]')) {
    const count = Press.unread(Press.product(counter.dataset.count), 'manifesto');
    counter.textContent = count ? count + ' unread' : 'Signed';
  }
  const all = document.getElementById('all');
  all.disabled = ids.every(Press.isRead);
  all.textContent = all.disabled ? 'All read' : 'Mark all read';
}

app.addEventListener('click', event => {
  const toggle = event.target.closest('[data-item]');
  if (toggle) Press.toggleRead(toggle.dataset.item);
  if (event.target.id === 'all') Press.markAll(ids);
});
document.addEventListener('press:read', update);
update();
