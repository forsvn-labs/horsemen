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
const tick = '<svg viewBox="0 0 28 26" aria-hidden="true"><path d="M4 6 Q3 15 5 23 L23 22 22 4 Q13 4 3 6"/><path class="pen" d="M7 12 Q10 15 13 19 Q20 6 27 1"/></svg>';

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
    ${earlier.length ? '<h3>Earlier blockers</h3>' + earlier.map(d =>
      `<section><a href="#d${d.date}">${date(d.date)}</a>${render(p, d.blocked)}</section>`).join('') : ''}
    <nav aria-label="Diary dates"><h3>In this diary</h3>${days.map(d =>
      `<a href="#d${d.date}">${date(d.date)} <span>${d.date.slice(0,4)}</span></a>`).join('')}</nav>
  </article>`;
}

function page(p, day) {
  const link = Press.href('diary', p.id);
  if (!day) return `<article data-entry><h2><a href="${link}">${esc(p.name)}</a></h2>
    ${render(p, p.records.PROGRESS || 'No entries yet.')}</article>`;
  const title = product ? date(day.date, true) : `<a href="${link}">${esc(p.name)} ↗</a>`;
  const proof = day.proof.split(/^### /m)[0].trim();
  const story = day.shipped || day.extra || (!day.next && !day.blocked && !day.people && !day.proof ? day.raw : '');
  return `<article data-entry data-id="${esc(dayId(p, day))}" id="${product ? 'd'+day.date : esc(p.id)}" style="--accent:${/^#[a-f0-9]{6}$/i.test(p.color) ? p.color : '#946330'}">
    <header>${product ? 'Diary · ' : date(day.date)+' '}${day.date.slice(0,4)}
      <button aria-label="Mark ${esc(p.name)} ${day.date} as read">${tick}<span>Mark read</span></button>
    </header>
    <h2>${title}</h2>
    ${product && !Press.empty(story) ? render(p, story) : ''}
    ${product && !Press.empty(day.people) ? '<aside class="people"><h3>For people</h3>'+render(p, day.people)+'</aside>' : ''}
    ${next(p, day)}${note(p, day)}
    ${product && !Press.empty(proof) ? '<footer class="receipt"><b>Receipts</b>'+render(p, proof)+'</footer>' : ''}
  </article>`;
}

const days = product ? Press.diary(product) : [];
const team = product ? [] : Press.DATA.products.map(p => ({p, day: Press.diary(p)[0]}))
  .sort((a,b) => Number(blocked(b.day)) - Number(blocked(a.day)) || (b.day?.date || '').localeCompare(a.day?.date || ''));
const pages = product ? (days.length ? [front(product, days), ...days.map(d => page(product, d))] : [page(product)])
  : team.map(({p,day}) => page(p, day));
const spreads = [];
for (let i = 0; i < pages.length; i += 2) {
  spreads.push('<div class="spread">' + pages[i] + (pages[i+1] || '<article class="end" aria-hidden="true">Fin.</article>') + '</div>');
}
app.innerHTML = `<div class="mast">
  <div>${product ? '<a href="../diary/">← Team journal</a>' : '<small>'+esc(Press.DATA.workspace.name)+' · The Diary</small>'}
  <h1>${product ? esc(product.name)+' <em>diary</em>' : 'Team <em>journal</em>'}</h1></div>
  <div class="actions"><span role="status"></span><button id="catch">I’m caught up</button></div>
</div>${spreads.join('') || '<p>No journal entries yet.</p>'}`;

const entries = [...app.querySelectorAll('[data-entry][data-id]')];
const ids = entries.map(e => e.dataset.id);
const catchUp = app.querySelector('#catch');
catchUp.onclick = () => Press.markAll(ids);
for (const entry of entries) entry.querySelector('button').onclick = () => Press.toggleRead(entry.dataset.id);
function sync() {
  for (const sheet of app.querySelectorAll('[data-id]')) {
    const read = Press.isRead(sheet.dataset.id);
    sheet.classList.toggle('read', read);
    const button = sheet.querySelector('button');
    if (button) {
      button.setAttribute('aria-pressed', String(read));
      button.querySelector('span').textContent = read ? 'Read' : 'Mark read';
    }
  }
  const count = ids.filter(id => !Press.isRead(id)).length;
  app.querySelector('[role=status]').textContent = count ? count + (product ? ' unread' : ' unread latest entries') : 'All caught up';
  catchUp.disabled = !count;
}
document.addEventListener('press:read', sync);
sync();
