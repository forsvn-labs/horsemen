Press.mountChrome('gazette');

const paper = Press.current();
const app = document.querySelector('#app');
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const newest = (a,b) => b.date.localeCompare(a.date);
const desks = (paper ? [paper] : Press.DATA.products).map(p => {
  const days = Press.diary(p).sort(newest);
  const stories = days.filter(d => !Press.empty(d.shipped)).map((d,i) => ({
    p, d, i, id: Press.itemId(p.id,'gazette',d.date)
  }));
  return {p, days, stories, date: stories[0]?.d.date || ''};
}).sort(newest);
const ids = desks.flatMap(({p}) => Press.items(p,'gazette'));
const lead = desks[0]?.stories[0];
const title = paper ? 'The '+paper.name+' Gazette' : 'The Morning Edition';
document.title = title+' · Horsemen';

function dateLine(date, full = false) {
  if (!date) return '';
  return new Date(date+'T12:00:00').toLocaleDateString('en-US',{
    weekday:full?'long':undefined, month:full?'long':'short',day:'numeric',year:'numeric'
  });
}
function copy(p, md, file='PROGRESS') {
  return Press.render(md, new URL(Press.image(p.path+'/'+file+'.md'),location.href).href);
}
function trim(text,n) {
  return text.length <= n ? text : text.slice(0,n).replace(/\s+\S*$/,'')+'…';
}
function heading(d) {
  const text = Press.plain(d.shipped).replace(/^- /,'');
  const [first,second] = text.split(/(?<=[.!?])\s+(?:- )?/);
  const headline = trim(first.replace(/\.$/,''),90);
  const deck = second || (first.length>90 ? first : dateLine(d.date,true));
  return [escape(headline),escape(trim(deck,185))];
}

// An engraved sun over ridges. The headline sets the sun, contours and initial.
function plate(headline) {
  const seed = [...headline].reduce((n,c)=>(31*n+c.codePointAt(0))>>>0,0);
  const x = 130+seed%340;
  const rays = Array.from({length:100},(_,i)=>`<path transform="rotate(${i*3.6} ${x} 106)" d="M${x} 47l-8 -470h16Z"/>`).join('');
  const lines = Array.from({length:60},(_,i)=>{
    const y=155+i*3, wave=Math.sin(i/17+seed)*85;
    return `<path fill="none" stroke="currentColor" stroke-width="${1+i/29}" d="M0 ${y} Q150 ${y-wave} 300 ${y} T600 ${y}"/>`;
  }).join('');
  return `<svg viewBox="0 0 600 300" aria-hidden="true" fill="currentColor">
    <g opacity=".25">${rays}</g><circle cx="${x}" cy="106" r="54"/>
    <text x="${x}" y="131" text-anchor="middle" font-size="78" font-weight="bold" fill="var(--paper)">${headline.match(/\p{L}/u)?.[0]||'✦'}</text>${lines}</svg>`;
}
function picture({p,i},headline) {
  const images = (p.images || []).filter(path=>!/(icon|favicon|texture|mobile|sprite)/i.test(path));
  const path = images[i % images.length] || p.images?.[0];
  return `<figure><div class="print">${path ?
    `<img ${i?'loading="lazy"':''} class="${images.length?'':'symbol'}" src="${escape(Press.image(path))}" alt="${escape(p.name)}" data-title="${headline}">` :
    plate(headline)}</div><figcaption>${escape(p.name)} &nbsp; / &nbsp; ${path?'From the archive':'Illustration'} &nbsp; № ${i+1}</figcaption></figure>`;
}
function story(s,format) {
  const {p,d,id} = s;
  const [headline,deck]=heading(d);
  const proof = d.proof.split(/^### /m)[0].trim();
  const body = `<div class="body">${copy(p,d.shipped)}</div>
    ${Press.empty(d.people)?'':`<blockquote><small>For people</small>${copy(p,d.people)}</blockquote>`}
    ${Press.empty(proof)?'':`<div class="proof"><small>Proof</small> ${copy(p,proof)}</div>`}`;
  const label = `<span class="meta"><a href="${Press.href('gazette',p.id)}">${escape(p.name)}</a> · ${dateLine(d.date)}</span>`;
  const toggle = `<button data-read="${escape(id)}" aria-pressed="false" aria-label="Read — ${headline}">Read</button>`;
  const head = `<h3>${headline}</h3>`;
  const art = picture(s,/^Nothing shipped/i.test(headline) ? deck : headline);
  return `<article class="${format}" style="--color:${p.color}">
    ${format==='row' ? `<details><summary>${label}${head}</summary>${art}${body}</details>${toggle}` :
      `<div class="byline">${label}${toggle}</div>
       <div class="spread"><div>${head}<p class="deck">${deck}</p></div>${art}</div>
       ${format==='lead'?body:`<details><summary>Full story</summary>${body}</details>`}`}
  </article>`;
}
function rail() {
  if (paper) {
    const d=desks[0].days[0];
    return `<aside class="status"><h2>Status</h2><small>${dateLine(d?.date)}</small>
      <h3>Next</h3>${copy(paper,d?.next || 'Not recorded')}
      <h3>Blocked</h3>${copy(paper,d?.blocked || 'Not recorded')}
      <a href="#notices">Release notices ↓</a></aside>`;
  }
  return `<aside><h2>In this edition</h2><small>Product <span>Unread</span></small>
    ${desks.map(({p})=>`<a class="entry" href="#desk-${p.id}" style="--color:${p.color}">${escape(p.name)}<i></i><b data-product="${p.id}"></b></a>`).join('')}</aside>`;
}
function section({p,stories}) {
  const list=stories.filter(s=>s!==lead);
  const cut=paper?3:1;
  return `<section id="desk-${p.id}" style="--color:${p.color}">
    <header><h2>${paper?'Earlier editions':escape(p.name)}</h2>
    ${paper?'':`<a href="${Press.href('gazette',p.id)}">Open paper →</a>`}</header>
    ${!stories.length ? copy(p,p.records.PROGRESS || 'No stories yet.') : ''}
    ${stories.includes(lead)&&!paper?'<a class="back" href="#front">↑ See the front page</a>':''}
    <div class="grid">${list.slice(0,cut).map(s=>story(s,'feature')).join('')}</div>
    ${list.slice(cut).map(s=>story(s,'row')).join('')}
  </section>`;
}
function notices(p) {
  const md=p.records.CHANGELOG;
  const releases=Press.changelog(p);
  // Keep wrapped bullets and prose that the shared bullet parser skips.
  const raw=Press.sections(md,2).filter(s=>s.title);
  return `<section id="notices"><header><h2>Classifieds</h2><small>Release notices</small></header>
    <div class="notices">${releases.map((r,i)=>`<details><summary>${escape(Press.plain(r.title))}</summary>
      ${copy(p,raw[i].body || 'No notices recorded.','CHANGELOG')}</details>`).join('') ||
      copy(p,md || 'No release notices yet.','CHANGELOG')}</div></section>`;
}
const dateline=paper?desks[0].days[0]?.date:lead?.d.date;
app.innerHTML=`<div id="front" class="flag"><small>${escape(Press.DATA.workspace.name)} &nbsp; ✦ &nbsp; The Gazette</small>
  <h1>${escape(title)}</h1>
  <div class="band"><span>${paper?`<a href="../gazette/">← Morning Edition</a> № ${desks[0].days.length}`:`${desks.length} products`} · <b data-count></b> unread</span>
  <time>${dateLine(dateline,true)}</time><button id="all">Mark edition read</button></div></div>
  <div class="front">${lead?story(lead,'lead'):'<p>No stories yet.</p>'}${rail()}</div>
  ${desks.filter(d=>!paper||d.stories.length!==1).map(section).join('')}
  ${paper?notices(paper):''}<footer><a href="#front">↑ Back to the front page</a></footer>`;

const all=app.querySelector('#all');
function update() {
  const count=ids.filter(id=>!Press.isRead(id)).length;
  app.querySelector('[data-count]').textContent=count;
  all.disabled=!count;
  app.querySelectorAll('[data-product]').forEach(b=>b.textContent=Press.unread(Press.product(b.dataset.product),'gazette'));
  app.querySelectorAll('[data-read]').forEach(b=>{
    const read=Press.isRead(b.dataset.read);
    b.setAttribute('aria-pressed',String(read));
    b.closest('article').classList.toggle('read',read);
  });
}
app.addEventListener('click',e=>{
  if(e.target===all) Press.markAll(ids);
  if(e.target.matches('[data-read]')) Press.toggleRead(e.target.dataset.read);
});
app.querySelectorAll('img').forEach(img=>{
  img.onerror=()=>{img.parentElement.innerHTML=plate(img.dataset.title)};
  if(img.complete && !img.naturalWidth) img.onerror();
});
document.addEventListener('press:read',update);
update();
