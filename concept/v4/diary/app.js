Press.mountChrome('diary');

const app = document.querySelector('#app');
const product = Press.current();
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const dayId = (p, day) => Press.itemId(p.id, 'diary', day.date);
const clear = text => /^none\b/i.test(Press.plain(text));
const blocked = day => !Press.empty(day?.blocked) && !clear(day.blocked);
const date = (iso, weekday = false) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'long', weekday: weekday ? 'long' : undefined, timeZone: 'UTC'
}).replace(/^(\w+) (\d)/, '$1, $2');
const base = p => new URL('../../../../' + encodeURIComponent(p.id) + '/PROGRESS.md', location.href).href;
const render = (p, md) => Press.render(md, base(p));
const tick = '<svg viewBox="0 0 28 26" aria-hidden="true"><path d="M4 6 Q3 15 5 23 L23 22 22 4 Q13 4 3 6"/><path class="pen" pathLength="1" d="M7 12 Q10 14 12 19 C14 20 16 12 18 11 Q21 6 27 1"/></svg>';

function next(p, day) {
  if (Press.empty(day.next)) return '<p class="quiet">No next step recorded.</p>';
  const tasks = day.next.split(/\n(?=\s*(?:[-*]|\d+\.)\s+)/);
  return '<h3>Up next</h3><ul class="tasks">' + tasks.map(t =>
    '<li>' + tick + '<div>' + render(p, t.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')) + '</div></li>'
  ).join('') + '</ul>';
}

function note(p, day) {
  if (blocked(day)) return '<aside class="stuck"><h3>Stuck</h3>' + render(p, day.blocked) + '</aside>';
  if (!clear(day.blocked)) return '<p class="quiet">No blocker recorded.</p>';
  return '<aside class="free">Nothing stuck.' + (Press.empty(day.blocked) ? '' :
    '<details><summary>What changed</summary>' + render(p, day.blocked) + '</details>') + '</aside>';
}

function front(p, days) {
  const latest = days[0];
  const earlier = days.slice(1, 7).filter(blocked);
  return `<article class="front" data-id="${esc(dayId(p, latest))}">
    <header>Latest entry · ${date(latest.date)} ${latest.date.slice(0,4)}</header>
    <h2>Where we left off</h2>
    ${next(p, latest)}${note(p, latest)}
    <nav aria-label="Diary dates"><h3>In this diary</h3>${days.map(d =>
      `<a href="#${esc(dayId(p,d))}" data-date="${esc(dayId(p,d))}">${tick}${date(d.date)} <span>${d.date.slice(0,4)}</span></a>`).join('')}</nav>
    ${earlier.length ? '<h3>Earlier blockers</h3>' + earlier.map(d =>
      `<section><a href="#${esc(dayId(p,d))}">${date(d.date)}</a>${render(p, d.blocked)}</section>`).join('') : ''}
  </article>`;
}

const usedShots = new Set();
const normalize = url => url.replace(/\/$/, '');

function picture(p, day, latest) {
  const text = day.shipped + '\n' + day.proof;
  const urls = (text.match(/https?:\/\/[^\s)<>\]]+/g) || []).map(u => normalize(u.replace(/[.,;:!]+$/, '')));
  const available = [...Press.shots(p), ...Press.shots(p,'phone')];
  const linked = available.filter(s => urls.includes(normalize(s.url)) && !usedShots.has(normalize(s.url)));
  const match = Press.shotFor(p, text);
  const shot = linked.find(s => s.url === match?.url) || linked[0] || (latest && available[0]);
  if (shot && /^https?:\/\//i.test(shot.url) && !usedShots.has(normalize(shot.url))) {
    usedShots.add(normalize(shot.url));
    const photo = (product && available.find(s => s.kind === 'phone' && s.url === shot.url)) || shot;
    const title = esc(photo.title || p.name);
    return `<figure class="snapshot ${photo.kind}"><a href="${esc(photo.url)}" target="_blank" rel="noopener noreferrer">
      <img loading="lazy" src="${esc(photo.src)}" alt="${esc(p.name)} page preview">
      <span>${title} ↗</span></a></figure>`;
  }
  if (!latest) return '';
  const image = p.images?.[0];
  if (image) return `<figure class="print"><img loading="lazy" src="${esc(Press.image(image))}" alt="${esc(p.name)} artwork"></figure>`;
  const shell = Press.terminal(p);
  if (shell) return `<figure class="terminal"><figcaption>Quick start</figcaption><pre>${esc(shell)}</pre></figure>`;
  return `<div class="seal" aria-hidden="true">${esc(p.name.slice(0,1))}</div>`;
}

function archive(p) {
  const older = Press.diary(p).slice(1);
  if (!older.length) return '';
  return '<nav class="archive" aria-label="Earlier entries for '+esc(p.name)+'">' + older.map(d => {
    const id = esc(dayId(p,d));
    return `<a id="${id}" data-date="${id}" href="${Press.href('diary',p.id)}#${id}">${tick}${date(d.date)} ${d.date.slice(0,4)}</a>`;
  }).join('') + '</nav>';
}

function controls(i) {
  if (!product || days.length < 2) return '';
  const link = (day, label) => day ? `<a href="#${esc(dayId(product,day))}">${label}</a>` : '';
  return `<nav class="turns" aria-label="Diary pages">
    ${link(days[i-1], '← Newer day')}${link(days[i+1], 'Older day →')}
  </nav>`;
}

function page(p, day, latest) {
  const title = product && day ? date(day.date, true) : product ? esc(p.name) :
    `<a href="${Press.href('diary',p.id)}">${esc(p.name)} ↗<small data-count="${esc(p.id)}"></small></a>`;
  if (!day) return `<article><h2>${title}</h2><p>No dated entries yet.</p>
    ${Press.empty(p.records?.PROGRESS) ? '' : render(p, p.records.PROGRESS)}</article>`;
  const proof = day.proof.split(/^### /m)[0].trim();
  const story = day.shipped || day.extra || (!day.next && !day.blocked && !day.people && !day.proof ? day.raw : '');
  return `<article data-entry tabindex="-1" id="${esc(dayId(p, day))}" style="--accent:${/^#[a-f0-9]{6}$/i.test(p.color) ? p.color : '#946330'}">
    <svg class="margin-tick" aria-hidden="true" viewBox="0 0 36 42"><path class="pen" pathLength="1" d="M3 22 Q6 21 11 35 C13 38 14 29 18 24 S26 10 33 4"/></svg>
    <header>${product ? 'Diary · ' : date(day.date)+' '}${day.date.slice(0,4)}
      <button data-label="${esc(p.name)} ${day.date}">${tick}<span>Mark read</span></button>
    </header>
    <h2>${title}</h2>
    ${controls(days.indexOf(day))}
    ${picture(p, day, latest)}
    ${product && !Press.empty(story) ? render(p, story) : ''}
    ${product && !Press.empty(day.people) ? '<aside class="people"><h3>For people</h3>'+render(p, day.people)+'</aside>' : ''}
    ${next(p, day)}${note(p, day)}
    ${product && !Press.empty(proof) ? '<footer class="receipt"><b>Receipts</b>'+render(p, proof)+'</footer>' : ''}
    ${product ? '' : archive(p)}
  </article>`;
}

function continuation() {
  const id = Press.queue('diary')[0];
  let nextLink = 'All caught up';
  if (id) {
    const [pid, medium, key] = id.split(':');
    const label = medium === 'diary' ? date(key) : Press.MEDIA.find(m => m.id === medium).name;
    nextLink = `<a href="${Press.href(medium,pid)}#${esc(id)}">Next unread · ${esc(Press.product(pid).name)} · ${label} →</a>`;
  }
  return `<h2>Continue reading</h2>${nextLink}
    <a href="${Press.href('blueprint',product?.id)}">${product ? esc(product.name) : 'All products'} · The Blueprint →</a>`;
}
const days = product ? Press.diary(product) : [];
const team = product ? [] : Press.DATA.products.map(p => ({p, day: Press.diary(p)[0]}))
  .sort((a,b) => Number(blocked(b.day)) - Number(blocked(a.day)) || (b.day?.date || '').localeCompare(a.day?.date || ''));
const pages = product ? (days.length ? [front(product, days), ...days.map((d,i) => page(product, d, i === 0))] : [page(product)])
  : team.map(({p,day}) => page(p, day, true));
const spreads = [];
for (let i = 0; i < pages.length; i += 2) {
  spreads.push('<div class="spread">' + pages[i] + (pages[i+1] || '<article class="end" aria-hidden="true">Fin.</article>') + '</div>');
}
app.innerHTML = `<div class="mast">
  <div>${product ? '<a href="'+Press.href('diary')+'">← Team journal</a>' : '<small>'+esc(Press.DATA.workspace.name)+' · The Diary</small>'}
  <h1 data-vt="product-name">${product ? esc(product.name)+' <em>diary</em>' : 'Team <em>journal</em>'}</h1></div>
  <div class="actions"><span role="status"></span><button id="catch">Mark read</button></div>
</div>${spreads.join('') || '<p>No journal entries yet.</p>'}<footer class="continue"></footer>`;

const entries = [...app.querySelectorAll('[data-entry]')];
const ids = entries.map(e => e.id);
const catchUp = app.querySelector('#catch');
catchUp.onclick = () => {
  let order = 0;
  for (const node of app.querySelectorAll('[data-entry], [data-date], .front')) {
    const rect = node.getBoundingClientRect();
    const visible = rect.top < innerHeight && rect.bottom > 48 && !node.classList.contains('read');
    node.style.setProperty('--delay', visible ? Math.min(order++, 4) * 55 + 'ms' : '0ms');
  }
  Press.markAll(ids);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const node of app.querySelectorAll('[data-entry], [data-date], .front')) node.style.removeProperty('--delay');
  }));
};
for (const entry of entries) entry.querySelector('button').onclick = () => Press.toggleRead(entry.id);
function sync() {
  for (const sheet of app.querySelectorAll('[data-entry], [data-id], [data-date]')) {
    const read = Press.isRead(sheet.dataset.id || sheet.dataset.date || sheet.id);
    sheet.classList.toggle('read', read);
    if (sheet.dataset.date) sheet.setAttribute('aria-label', sheet.textContent.trim() + (read ? ', read' : ', unread'));
    const button = sheet.querySelector('button');
    if (button) {
      button.setAttribute('aria-pressed', String(read));
      button.setAttribute('aria-label', (read ? 'Read' : 'Mark read') + ' · ' + button.dataset.label);
      button.querySelector('span').textContent = read ? 'Read' : 'Mark read';
    }
  }
  const count = ids.filter(id => !Press.isRead(id)).length;
  for (const node of app.querySelectorAll('[data-count]')) {
    node.textContent = Press.unread(Press.product(node.dataset.count), 'diary') + ' unread in diary';
  }
  app.querySelector('[role=status]').textContent = product ? count + ' unread' : 'Latest entry per product';
  catchUp.title = 'Mark all displayed entries read';
  catchUp.disabled = !count;
  catchUp.hidden = !ids.length;
  catchUp.textContent = !count ? 'All caught up ✓' : "I'm caught up";
  app.querySelector('.continue').innerHTML = continuation();
}
document.addEventListener('press:read', sync);
sync();

const calm = matchMedia('(prefers-reduced-motion: reduce)');
if (!calm.matches && 'IntersectionObserver' in window) {
  const develop = new IntersectionObserver(changes => {
    for (const {target, isIntersecting} of changes) {
      if (!isIntersecting) continue;
      develop.unobserve(target);
      const expose = () => target.classList.add('developed');
      if (target.complete) expose();
      else target.addEventListener('load', expose, {once:true});
    }
  });
  for (const image of app.querySelectorAll('figure img')) {
    image.classList.add('film');
    develop.observe(image);
  }
}

// Temporary paper faces never participate in focus, read state or fragment lookup.
function face(original, side) {
  const wrap = document.createElement('div');
  wrap.className = 'face ' + side;
  const copy = original.cloneNode(true);
  for (const node of [copy, ...copy.querySelectorAll('[data-date]')]) {
    for (const attr of ['data-date','data-id','data-entry']) node.removeAttribute(attr);
  }
  if (original.hasAttribute('data-entry')) copy.classList.add('facsimile');
  copy.removeAttribute('id');
  for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
  wrap.append(copy);
  return wrap;
}

let turning;
function turn(from, to) {
  turning?.remove();
  const offset = Math.max(0, 72 - from.getBoundingClientRect().top);
  history.pushState(null, '', '#' + encodeURIComponent(to.id));
  to.scrollIntoView({block:'start', behavior:'instant'});
  to.focus({preventScroll:true});
  if (!to.animate) return;
  const single = matchMedia('(max-width:900px)').matches;
  const source = single ? from : from.parentElement;
  const target = single ? to : to.parentElement;
  const rect = target.getBoundingClientRect();
  const stage = document.createElement('div');
  stage.className = 'turning' + (single ? ' single' : '');
  stage.inert = true;
  stage.setAttribute('aria-hidden','true');
  Object.assign(stage.style, {
    left: rect.left + target.clientLeft + 'px', top: rect.top + target.clientTop + 'px',
    width: target.clientWidth + 'px', height: Math.min(target.clientHeight,innerHeight) + 'px'
  });
  const front = face(single ? source : source.lastElementChild, 'recto');
  if (!single) stage.append(face(source.firstElementChild,'stationary'));
  stage.append(front);
  app.append(stage);
  turning = stage;
  for (const page of stage.querySelectorAll('.face')) {
    page.scrollTop = offset;
    const index = page.querySelector('.front nav');
    if (index) index.scrollTop = app.querySelector('.spread .front nav').scrollTop;
  }
  if (calm.matches) {
    stage.animate([{opacity:1},{opacity:0}],{duration:120,fill:"forwards"}).onfinish = () => stage.remove();
    return;
  }
  const leaf = document.createElement('div');
  leaf.className = 'leaf';
  leaf.append(front);
  if (!single) leaf.append(face(target.firstElementChild,'verso'));
  stage.append(leaf);
  stage.classList.add('moving');
  leaf.addEventListener('animationend', event => {
    if (event.animationName === 'page-turn') stage.remove();
  });
  leaf.addEventListener('animationcancel', () => stage.remove());
}

if (product) {
  app.addEventListener('click', event => {
    const link = event.target.closest('.spread a[href^="#"]');
    if (!link || event.button || event.metaKey || event.shiftKey || event.altKey || event.ctrlKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!entries.includes(target)) return;
    event.preventDefault();
    turn(link.closest('article'), target);
  });
  app.addEventListener('keydown', event => {
    if (event.metaKey || event.shiftKey || event.altKey || event.ctrlKey || event.target.isContentEditable) return;
    const current = event.target.closest('.spread article');
    if (!current || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    const target = entries[entries.indexOf(current) + (event.key === 'ArrowRight' ? 1 : -1)];
    if (!target) return;
    event.preventDefault();
    turn(current,target);
  });
}
