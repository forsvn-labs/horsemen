Press.mountChrome('gazette');

const paper = Press.current();
const app = document.querySelector('#app');
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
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
  return Press.render(md, Press.recordURL(p, file+'.md'));
}
function trim(text,n) {
  return text.length <= n ? text : text.slice(0,n).replace(/\s+\S*$/,'')+'…';
}
function heading(d) {
  const text = Press.plain(d.shipped).replace(/^- /,'');
  const [first,second] = text.split(/(?<=[.!?])\s+(?:- )?/);
  const headline = trim(first.replace(/\.$/,''),90);
  const deck = second || (first.length>90 ? first : dateLine(d.date,true));
  return [escapeHTML(headline),escapeHTML(trim(deck,185))];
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
function picture({p,d,i},headline,stage=0) {
  const text = [d.shipped,d.proof,d.people].join('\n');
  const desktop = Press.shotFor(p,text);
  const phone = Press.shotFor(p,text,'phone');
  const shot = desktop || phone;
  if (!stage && shot) {
    const host = new URL(shot.url).host;
    const title = escapeHTML(shot.title || p.name);
    const inset = desktop && phone && desktop.url === phone.url && !i;
    return `<figure class="photo">
      <button type="button" title="Toggle full color" class="print ${inset?'pair':''}" aria-pressed="false" aria-label="Show full color for ${title}">
        <img loading="lazy" class="${shot.kind}" src="${escapeHTML(shot.src)}" alt="${title} — ${shot.kind} view">
        ${inset?`<img loading="lazy" class="phone inset" src="${escapeHTML(phone.src)}" alt="${title} — phone view">`:''}
      </button>
      <figcaption><a href="${escapeHTML(shot.url)}" target="_blank" rel="noopener">Photo: ${title} — live at ${escapeHTML(host)} ↗</a></figcaption>
    </figure>`;
  }
  const images = (p.images || []).filter(path=>!/(icon|favicon|texture|mobile|sprite)/i.test(path));
  const path = images[i % images.length] || p.images?.[0];
  const wire = Press.terminal(p);
  let art,credit;
  if (stage < 2 && path) {
    art = `<div class="print"><img loading="lazy" class="${images.length?'':'symbol'}" src="${escapeHTML(Press.image(path))}" alt="${escapeHTML(p.name)}"></div>`;
    credit = 'From the archive';
  } else if (wire) {
    art = `<div class="wire"><small>✦ &nbsp; From the wire &nbsp; / &nbsp; Terminal</small><pre><code>${escapeHTML(wire)}</code></pre></div>`;
    credit = 'Quick start';
  } else {
    art = `<div class="print">${plate(headline)}</div>`;
    credit = 'Illustration';
  }
  return `<figure>${art}<figcaption>${escapeHTML(p.name)} &nbsp; / &nbsp; ${credit} &nbsp; № ${i+1}</figcaption></figure>`;
}
function story(s,format) {
  const {p,d,id} = s;
  const [headline,deck]=heading(d);
  const proof = d.proof.split(/^### /m)[0].trim();
  const body = `<div class="body">${copy(p,d.shipped)}</div>
    ${Press.empty(d.people)?'':`<blockquote><small>For people</small>${copy(p,d.people)}</blockquote>`}
    ${Press.empty(proof)?'':`<div class="proof"><small>Proof</small> ${copy(p,proof)}</div>`}`;
  const label = `<span class="meta">${paper?escapeHTML(p.name):`<a href="${Press.href('gazette',p.id)}">${escapeHTML(p.name)}</a>`} · ${dateLine(d.date)}</span>`;
  const toggle = `<button data-read="${escapeHTML(id)}" aria-pressed="false" aria-describedby="title-${escapeHTML(id)}">Mark read</button>`;
  const head = `<h3 id="title-${escapeHTML(id)}"><span>${headline}</span></h3>`;
  const art = picture(s,/^Nothing shipped/i.test(headline) ? deck : headline);
  return `<article id="${escapeHTML(id)}" tabindex="-1" class="${format}" style="--color:${p.color}">
    ${format==='row' ? `<details><summary>${label}${head}</summary>${art}${body}</details>${toggle}` :
      `<div class="byline">${label}${toggle}</div>
       <div class="spread"><div>${head}<p class="deck">${deck}</p></div>${art}</div>
       ${format==='lead'?body:`<details><summary>Full story</summary>${body}</details>`}`}
  </article>`;
}
function indexLink(s, label) {
  const [headline] = heading(s.d);
  return `<a class="entry" href="#${encodeURIComponent(s.id)}" data-story="${escapeHTML(s.id)}">
    <span>${label || dateLine(s.d.date)}<em>${headline}</em></span><b></b></a>`;
}
function rail() {
  const index = desks.map(({p,stories})=>{
    if (paper) return stories.map(s=>indexLink(s)).join('');
    const [first,...rest]=stories;
    return `<div class="desk" style="--color:${p.color}">
      ${first?indexLink(first,escapeHTML(p.name)):`<a href="#desk-${p.id}">${escapeHTML(p.name)} · No stories yet</a>`}
      ${rest.length?`<details><summary>${rest.length} earlier</summary>${rest.map(s=>indexLink(s)).join('')}</details>`:''}
      <a class="section-link" href="#desk-${p.id}">Section ↓</a>
    </div>`;
  }).join('');
  const d=desks[0]?.days[0];
  return `<aside><details class="index" ${matchMedia('(min-width:781px)').matches?'open':''}>
    <summary><h2>In this edition</h2></summary>
    <nav aria-label="Story index">${index || 'No stories yet.'}</nav></details>
    ${paper?`<a class="notices-link" href="#notices">Release notices ↓</a>
      <details class="status"><summary>Status · ${dateLine(d?.date) || 'Undated'}</summary>
      <h3>Next</h3>${copy(paper,Press.empty(d?.next)?'No next step recorded.':d.next)}
      <h3>Blocked</h3>${copy(paper,Press.empty(d?.blocked)?'No blockers recorded.':d.blocked)}</details>`:''}</aside>`;
}
function section({p,stories}) {
  const list=stories.filter(s=>s!==lead);
  const cut=paper?3:1;
  return `<section id="desk-${p.id}" style="--color:${p.color}">
    <header><h2>${paper?'Earlier editions':escapeHTML(p.name)}</h2>
    ${paper?'':`<a href="${Press.href('gazette',p.id)}">Open paper →</a>`}</header>
    ${!stories.length ? copy(p,Press.empty(p.records?.PROGRESS)?'No stories yet.':p.records.PROGRESS) : ''}
    ${stories.includes(lead)&&!paper?'<a class="back" href="#front">↑ See the front page</a>':''}
    <div class="grid">${list.slice(0,cut).map(s=>story(s,'feature')).join('')}</div>
    ${list.slice(cut).map(s=>story(s,'row')).join('')}
  </section>`;
}
function notices(p) {
  const md=p.records?.CHANGELOG;
  const releases=Press.changelog(p);
  // Keep wrapped bullets and prose that the shared bullet parser skips.
  const raw=Press.sections(md,2).filter(s=>s.title);
  return `<section id="notices"><header><h2>Classifieds</h2><small>Release notices</small></header>
    <div class="notices">${releases.map((r,i)=>`<details><summary>${escapeHTML(Press.plain(r.title))}</summary>
      ${copy(p,raw[i].body || 'No notices recorded.','CHANGELOG')}</details>`).join('') ||
      copy(p,Press.empty(md)?'No release notices yet.':md,'CHANGELOG')}</div></section>`;
}
const dateline=paper?desks[0].days[0]?.date:lead?.d.date;
app.innerHTML=`<div id="front" class="flag"><small>${escapeHTML(Press.DATA.workspace.name)} &nbsp; ✦ &nbsp; The Gazette</small>
  <h1${paper?' data-vt="product-name"':''}>${escapeHTML(title)}</h1>
  <div class="band"><span>${paper?`<a href="${Press.href('gazette')}">← All papers · The Morning Edition</a>`:`${desks.length} products`} <i class="separator">·</i> <b data-count></b> unread</span>
  <time>${dateLine(dateline,true)}</time><button id="all">Mark all read</button></div></div>
  <div class="front">${rail()}${lead?story(lead,'lead'):'<p>No stories yet. Check the records below for updates.</p>'}</div>
  ${desks.filter(d=>!paper||d.stories.length!==1).map(section).join('')}
  ${paper?notices(paper):''}<footer><h2>Continue reading</h2><div id="continue"></div>
    <a class="to-medium" href="${Press.href('manifesto',paper?.id)}">${escapeHTML(paper?.name || Press.DATA.workspace.name)} · The Manifesto →</a>
    <a class="back" href="#front">↑ Back to the front page</a></footer>`;

const all=app.querySelector('#all');
function continuation() {
  const id=Press.queue('gazette')[0];
  if (!id) return 'All caught up ✓';
  const [pid,medium]=id.split(':');
  const target=document.getElementById(id)?'':Press.href(medium,pid);
  const name=Press.MEDIA.find(m=>m.id===medium).name;
  const storyTitle=document.getElementById('title-'+id)?.textContent;
  return `<a data-next="${escapeHTML(id)}" href="${target}#${encodeURIComponent(id)}">Next unread · ${escapeHTML(Press.product(pid).name)} — ${escapeHTML(storyTitle || name)} →</a>`;
}
// Measure the actual lines, including balanced wraps and the short last line.
function ruleHeadline(head) {
  const box=head.getBoundingClientRect();
  const lines=[...head.firstElementChild.getClientRects()];
  const paths=lines.map((r,i)=>{
    const x=r.left-box.left, y=r.top-box.top+r.height*.54;
    const w=r.width, bend=Math.min(3,r.height*.07);
    return `<path pathLength="1" style="--line:${i};--reverse:${lines.length-i-1}"
      d="M${x} ${y+bend} q${w*.19} ${-bend*1.6} ${w*.4} ${-bend}
      t${w*.33} ${-bend*.22} l${w*.12} ${-bend*.65} ${w*.15} ${bend*.35}"/>`;
  });
  head.querySelector('.pencil')?.remove();
  head.insertAdjacentHTML('beforeend',`<svg aria-hidden="true" class="pencil" style="--lines:${lines.length}">${paths.join('')}</svg>`);
}
const resize=new ResizeObserver(entries=>entries.forEach(({target})=>ruleHeadline(target)));
app.querySelectorAll('article h3').forEach(head=>resize.observe(head));

function update() {
  const count=ids.filter(id=>!Press.isRead(id)).length;
  app.querySelector('[data-count]').textContent=count;
  all.disabled=!count;
  app.querySelector('#continue').innerHTML=continuation();
  app.querySelectorAll('[data-story]').forEach(a=>{
    const read=Press.isRead(a.dataset.story);
    a.dataset.state=read?'Read':'Unread';
    a.querySelector('b').textContent=read?'✓ Read':'Unread';
  });
  const buttons=[...app.querySelectorAll('[data-read]')];
  const changed=buttons.filter(b=>Press.isRead(b.dataset.read)!==b.closest('article').classList.contains('read'));
  changed.forEach((b,i)=>{
    const delay=Press.isRead(b.dataset.read)?Math.min(i*55,200*i/Math.max(1,changed.length-1)):0;
    b.closest('article').style.setProperty('--wait',delay+'ms');
  });
  buttons.forEach(b=>{
    const read=Press.isRead(b.dataset.read);
    b.textContent=read?'Read':'Mark read';
    b.setAttribute('aria-pressed',String(read));
    b.closest('article').classList.toggle('read',read);
  });
}
app.addEventListener('click',e=>{
  const jump=e.target.closest('a[href^="#"]');
  // A repeated jump has no hashchange event for the shared highlighter.
  if(jump && jump.hash===location.hash && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    Press.focusHash();
  }
  if(e.target===all) Press.markAll(ids);
  if(e.target.matches('[data-read]')) Press.toggleRead(e.target.dataset.read);
  const photo=e.target.closest('.photo button');
  if(photo) photo.setAttribute('aria-pressed',String(photo.getAttribute('aria-pressed')!=='true'));
});
// Keep the printed original accessible. Its color proof shares the image cache.
app.querySelectorAll('.photo button').forEach(button=>{
  const proof=document.createElement('span');
  proof.className='color-proof';
  proof.setAttribute('aria-hidden','true');
  for(const img of button.querySelectorAll('img')) {
    const twin=img.cloneNode();
    twin.alt='';
    proof.append(twin);
  }
  button.append(proof);
  function origin(e) {
    const r=button.getBoundingClientRect();
    button.style.setProperty('--x',e.clientX-r.left+'px');
    button.style.setProperty('--y',e.clientY-r.top+'px');
  }
  button.addEventListener('pointerenter',origin);
  button.addEventListener('pointerdown',origin);
  button.addEventListener('focus',()=>{
    if(button.matches(':focus-visible')) {
      button.style.removeProperty('--x');
      button.style.removeProperty('--y');
    }
  });
});
const storiesById=new Map(desks.flatMap(({stories})=>stories.map(s=>[s.id,s])));
function fallback(img) {
  if(!img.isConnected || img.closest('.color-proof')) return;
  if(img.matches('.inset')) {
    img.parentElement.classList.remove('pair');
    img.parentElement.querySelector('.color-proof .inset')?.remove();
    img.remove();
    return;
  }
  const story=storiesById.get(img.closest('article').id);
  const figure=img.closest('figure');
  figure.outerHTML=picture(story,heading(story.d)[0],figure.matches('.photo')?1:2);
}
app.addEventListener('error',e=>{
  if(e.target.matches('figure img')) fallback(e.target);
},true);
app.querySelectorAll('figure img').forEach(img=>{
  if(img.complete && !img.naturalWidth) fallback(img);
});
document.addEventListener('press:read',update);
update();
