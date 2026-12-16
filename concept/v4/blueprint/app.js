if (typeof document !== 'undefined') Press.mountChrome('blueprint');

const num = n => String(n).padStart(2,'0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#'+c.charCodeAt(0)+';');
const date = d => [d.getFullYear(),num(d.getMonth()+1),num(d.getDate())].join('-');
const stale = (value, today = date(new Date())) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && Date.parse(today)-Date.parse(value) > 30*86400000;

function rows(body) {
  const cells = line => line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(s=>s.trim().replace(/\\\|/g,'|'));
  const lines = body.split('\n'), result = [];
  for (let i=1; i<lines.length; i++) {
    if (!lines[i].includes('|') || !cells(lines[i]).every(c=>/^:?-{2,}:?$/.test(c))) continue;
    const headers = cells(lines[i-1]).map(h=>Press.plain(h).toLowerCase());
    while (lines[i+1]?.includes('|')) {
      const values = cells(lines[++i]);
      result.push(Object.fromEntries(headers.map((key,j)=>[key,values[j] || ''])));
    }
  }
  return result;
}

function parse({ANATOMY='',BINARY=''}) {
  const specs = Press.sections(ANATOMY.replace(/^# .+$/m,''),2);
  const tools = [], accounts = [], parts = [], nodes = new Map(), edges = [];
  for (const {title,body} of specs) {
    const account = /accounts/i.test(title);
    if (!account && !/stack|tools|services/i.test(title)) continue;
    const group = account ? accounts : tools;
    const entries = rows(body);
    if (account) for (const row of entries) {
      const alias=Press.plain(row.alias), service=Press.plain(row['service id']).replace(/^service:/,'');
      if (Press.empty(alias) || Press.empty(service)) continue;
      const from='a'+nodes.size, to='s'+encodeURIComponent(service);
      nodes.set(from,{view:'access',label:alias,detail:'Account · '+alias});
      nodes.set(to,{view:'access',label:service,detail:'Service · '+service});
      edges.push({view:'access',from,to,label:Press.plain(row.environment)});
    }
    const names = entries.map(r=>r.alias || r.id || r.tool || r.service || r.name);
    if (!names.length) names.push(...Press.bullets(body).map(s=>s.split(':')[0]));
    for (const name of names.filter(n=>!Press.empty(n))) {
      const label = Press.plain(name).replace(/^[\w-]+:/,'');
      if (!group.includes(label)) group.push(label);
    }
  }
  for (const {title,body} of Press.sections(BINARY,3)) {
    if (!title) continue;
    const fields = Press.fields(body.replace(/^\s*[-*]\s+\*\*/gm,'**'));
    if (fields.store || fields.kind || fields.open) parts.push({title,...fields});
  }
  if (!parts.length) parts.push(...rows(BINARY).filter(r=>r.store || r.kind));
  let view = 0;
  function endpoints(raw) {
    return raw.split(/\s+&\s+(?![^[]*\])/).map(value=>{
      const m = value.trim().match(/^([\w-]+)(?:\[(.*)\])?;?$/);
      if (!m) return null;
      const [,key,detail] = m, id = view+"-"+key;
      if (detail || !nodes.has(id)) {
        const text = (detail || key).replace(/^\(?["']?|["']?\)?$/g,'').split(/<br\s*\/?>/i);
        nodes.set(id,{view,label:text[0], detail:text.join(' · '), store:detail?.startsWith('(')});
      }
      return id;
    }).filter(Boolean);
  }
  for (const [,block] of ANATOMY.matchAll(/```mermaid\s+([\s\S]*?)```/gi)) {
    view++;
    for (const line of block.split('\n')) {
      const m = line.match(/^\s*(.+?)\s*(<?-->|-\.->|-\.(.*?)\.->)\s*(?:\|([^|]*)\|)?\s*(.+)$/);
      if (!m) continue;
      const sources = endpoints(m[1]), targets = endpoints(m[5]);
      for (const from of sources) for (const to of targets)
        edges.push({from,to,label:(m[4] || m[3] || '').trim().replace(/^"|"$/g,''),view,both:m[2]==='<-->',dotted:m[2].startsWith('-.')});
    }
  }
  edges.sort((a,b)=>Number(a.view==='access')-Number(b.view==='access'));
  return {specs,tools,accounts,parts,nodes,edges};
}

if (typeof document === 'undefined') module.exports = {parse,stale,photos,continuation,plotTiming};
else start();

function drawing(plan,view,uid,mini=false) {
  const nodes = [...plan.nodes].filter(([,n])=>n.view===view);
  const edges = plan.edges.filter(e=>e.view===view);
  if (!nodes.length) return '<p>See the component groups and specifications below.</p>';
  const height = 160*Math.ceil(nodes.length/3)+68;
  const points = new Map(nodes.map(([id],i)=>{
    const row = Math.floor(i/3);
    return [id,{x:160+290*(row%2 ? 2-i%3 : i%3),y:114+160*row,ports:0}];
  }));
  const arrow = 'url(#arrow'+uid+')';
  const wires = edges.map(({from,to,dotted,both,label},i)=>{
    const a=points.get(from), b=points.get(to);
    const ax=a.x+((a.ports++*37)%140)-70, bx=b.x+((b.ports++*37)%140)-70;
    const offset = 55+(i*13)%46;
    const dir = b.y>=a.y ? 1 : -1;
    const side = (a.x+b.x>900 ? 874-i%6*5 : 26+i%6*5);
    let d;
    if (a.y===b.y && b.x-a.x===290 && !a.direct) {
      a.direct=true;
      d='M'+(a.x+108)+' '+a.y+'H'+(b.x-109);
    } else if (a.y===b.y && a.x-b.x===290 && !a.reverse) {
      a.reverse=true;
      d='M'+(a.x-108)+' '+(a.y+15)+'H'+(b.x+109);
    } else if (a.y===b.y) {
      const sign = a.y===114 || i%2 ? 1 : -1;
      d=`M${ax} ${a.y+sign*40}V${a.y+sign*offset}H${bx}V${b.y+sign*41}`;
    } else {
      d=`M${ax} ${a.y+dir*40}V${a.y+dir*offset}`;
      if (Math.abs(a.y-b.y)>160) d+=`H${side}V${b.y-dir*offset}`;
      d+=`H${bx}V${b.y-dir*41}`;
    }
    return `<path data-path="${from} ${to}" d="${d}" marker-end="${arrow}" ${both?'marker-start="'+arrow+'"':''} ${dotted?'stroke-dasharray="5 5"':''}><title>${esc(label)}</title></path>`;
  }).join('');
  const components = nodes.map(([id,n],i)=>{
    const {x,y}=points.get(id);
    const lines=(n.label || id).match(/.{1,17}(?:\s|$)|.{1,17}/g);
    if (lines.length>2) lines.splice(1,lines.length-1,lines[1].slice(0,16)+'…');
    const symbol=id.startsWith('a') ?
      '<circle cy="-9" r="8"/><path d="M-15 17V9Q0 -7 15 9V17Z"/>' : n.store ?
      '<ellipse cy="-11" rx="15" ry="6"/><path d="M-15 -11V11a15 6 0 0 0 30 0V-11M-15 0a15 6 0 0 0 30 0"/>' :
      '<path d="M0 -19L17 -10V10L0 19L-17 10V-10ZM-17 -10L0 0L17 -10M0 0V19M-9 -14L8 -5V14"/>';
    return `<g transform="translate(${x} ${y})" ${mini?'':`class="node" data-node="${id}" role="button" aria-label="Trace ${esc(n.label)}" tabindex="0" aria-pressed="false"`}>
      <title>${esc(n.detail)}</title>
      <rect x="-108" y="-40" width="216" height="80" fill="#083e67"/>
      <path d="M-108 -32h8v-8M100 40v-8h8M-55 -40v80" opacity=".65"/>
      <g transform="translate(-81 0)">${symbol}</g>
      <text x="-43" y="-17" class="ref">C–${num(i+1)}</text>
      ${lines.map((line,j)=>`<text x="-43" y="${5+j*18}">${esc(line.trim())}</text>`).join('')}
    </g>`;
  }).join('');
  return `<svg class="plot" viewBox="0 0 900 ${height}" fill="none" stroke="currentColor" aria-label="System drawing, ${nodes.length} components">
    <defs><marker id="arrow${uid}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path fill="currentColor" stroke="none" d="M0 0L8 4L0 8Z"/></marker></defs>
    <path d="M52 50V16m0 12H328M572 28H848M848 16V50M47 33l10 -10M843 33l10 -10"/>
    <text x="450" y="32" text-anchor="middle" class="ref">${num(nodes.length)} COMPONENTS / ${num(edges.length)} LINKS</text>
    <g class="wires">${wires}</g>${components}</svg>`;
}

function photos(p) {
  const shots=[...Press.shots(p,'desktop'),...Press.shots(p,'phone')];
  const log=Press.terminal(p);
  if (!shots.length) return log ?
    `<div class="console"><h2>Console log</h2><pre tabindex="0">${esc(log)}</pre></div>` :
    '<p>No site photographs on file</p>';
  return `<h2>Site photographs <span>× ${num(shots.length)}</span></h2>
    <div class="strip" tabindex="0" role="region" aria-label="Site photographs">${shots.map(({src,url,title,kind},i)=>{
      const device=kind==='phone'?'Phone':'Desktop';
      return `<figure class="${kind}">
        <img src="${esc(src)}" alt="${esc(title||url)} on ${device.toLowerCase()}" loading="lazy">
        <figcaption><small>PH-${num(i+1)} / ${device}</small>
          <a href="${esc(url)}" target="_blank" rel="noopener">${esc(title||url)} ↗</a>
        </figcaption></figure>`;
    }).join('')}</div>`;
}

function continuation(p) {
  const next=Press.queue('blueprint')[0];
  const [pid,medium]=next?.split(':')||[];
  const unread=next ?
    `<a href="${Press.href(medium,pid)}#${encodeURIComponent(next)}">Next unread · ${esc(Press.product(pid).name)} / ${Press.MEDIA.find(m=>m.id===medium).name} →</a>` :
    '<span>All caught up</span>';
  return `<h2>Continue reading</h2>${unread}
    <a href="${Press.href('magazine',p?.id)}">${esc(p?.name||Press.DATA.workspace.name)} / The Magazine →</a>`;
}

function start() {
  const app=document.querySelector('#app'), products=Press.DATA.products, p=Press.current();
  const key = product=>Press.itemId(product.id,'blueprint','anatomy');
  const sheet = product=>'A–'+num(products.indexOf(product)+1);
  const revised = product=>esc(product.lastCommit?.slice(0,10)||'Undated');
  const readButton = product=>`<button data-read="${esc(key(product))}"></button>`;
  const heading=(kicker,title,control)=>`<header><div><small>${kicker}</small><h1${p?' data-vt="product-name"':''}>${esc(title)}</h1></div>${control}</header>`;
  if (!p) {
    app.innerHTML=heading('The Blueprint / '+num(products.length)+' sheets','Plan room','<button id="all">Mark all read</button>')+
      '<div class="drawer">'+products.map((product,i)=>{
        const plan=parse(product.records);
        const shot=Press.shots(product,'desktop')[0] || Press.shots(product,'phone')[0];
        const src=shot?.src || (product.images?.length && Press.image(product.images[0]));
        return `<article id="${esc(key(product))}" style="--tab:${/^#[0-9a-f]{6}$/i.test(product.color)?product.color:'#123'}">
          <a href="${Press.href('blueprint',product.id)}"><div class="blue mini" aria-hidden="true">${src?`<img alt="" loading="lazy" src="${esc(src)}">`:''}${plan.edges.length?drawing(plan,plan.edges[0].view,i,true):sheet(product)}</div>
          <strong>${esc(product.name)}</strong></a>
          <footer><span>${sheet(product)} / ${revised(product)}</span>${readButton(product)}</footer></article>`;
      }).join('')+'</div>'+(products.length?'':'No project records available.');
    app.querySelector('#all').onclick=()=>Press.markAll(products.map(key).filter(id=>!Press.isRead(id)));
  } else {
    document.title=p.name+' · The Blueprint · Horsemen';
    const plan=parse(p.records), {parts,specs,tools,accounts}=plan;
    const base=new URL(Press.image(p.path+'/'),location.href).href;
    const views=[...new Set(plan.edges.map(e=>e.view))];
    const links=(list,limit)=>esc(list.slice(0,limit).join('  /  ')||'Not recorded')+
      (list.length>limit?` <a href="#specs">+${list.length-limit} more</a>`:'');
    app.innerHTML=heading(`<a href="${Press.href('blueprint')}">← Plan room</a> / ${sheet(p)} / The Blueprint`,p.name,readButton(p))+
      `<nav class="index" aria-label="Sheet index">
        <a href="#${esc(key(p))}">Drawing <span></span></a>
        <a href="#photos">Site photographs</a>
        <a href="#parts">Bill of materials</a>
        <a href="#specs">Specifications</a>
      </nav>
      <section class="blue plate" id="${esc(key(p))}"><div class="frame">
        <div class="layout"><div class="draft">
        <div class="toolbar">${views.map(v=>`<button data-view="${v}">${v==='access'?'Accounts':'Fig. '+num(v)}</button>`).join('')}
          <button id="scale" aria-pressed="false">Enlarge +</button></div>
        <div class="pan" tabindex="0" aria-label="Scrollable drawing"></div>
        <div class="trace" aria-live="polite"></div>
        </div><aside id="photos">${photos(p)}</aside></div>
        <div class="register">
          <div><small>Tools & services</small>${links(tools,8)}</div>
          <div><small>Accounts</small>${links(accounts,6)}</div>
          <div><small>Parts / ${num(parts.length)}</small>${parts.map((part,i)=>`<a class="part" href="#part-${i}" title="${esc(part.title)}">${num(i+1)}</a>`).join('')||'None listed'}</div>
        </div>
        <div class="block"><div class="legend"><small>Legend</small>⟶ Flow　┄► Dotted link　◎ Part</div>
        <div class="approval"><strong hidden>APPROVED<small></small></strong></div><div><small>Drawn by Horsemen</small><b>${esc(p.name)}</b></div>
        <div><small>Last commit</small>${revised(p)}</div><div><small>Sheet</small><b>${sheet(p)}</b></div></div>
      </div></section>
      <h2 id="parts">Bill of materials</h2>
      ${parts.length?`<div class="table-wrap"><table class="bom"><thead><tr><th>No.</th><th>Original</th><th>Store</th><th>Kind</th><th>Owner</th><th>Last verified</th></tr></thead>
      <tbody>${parts.map((part,i)=>{
        const name=esc(Press.plain(part.title||part.name||'Untitled'));
        const verified=part.verified||part['last verified'];
        return `<tr id="part-${i}"><td>${num(i+1)}</td><td>${/^https?:\/\//i.test(part.open)?`<a target="_blank" rel="noopener" href="${esc(part.open)}">${name} ↗</a>`:name}</td>
        ${[part.store,part.kind,part.owner,verified].map(v=>`<td>${Press.empty(v)?'—':esc(Press.plain(v))}${v===verified&&stale(v)?' <mark>STALE</mark>':''}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div>`:'<p>No off-Git parts listed.</p>'}
      ${Press.empty(p.records.BINARY)?'':`<details><summary>Source notes · BINARY.md</summary>${Press.render(p.records.BINARY,base)}</details>`}
      <h2 id="specs">Specifications</h2>
      ${specs.map(({title,body},i)=>`<section class="spec"><h3><small>§ ${num(i+1)}</small>${esc(title||'Overview')}</h3><div>${Press.render(body,base)}</div></section>`).join('')||'<p>No specifications recorded.</p>'}`;
    app.querySelectorAll('.diagram').forEach(fig=>{
      const detail=document.createElement('details');
      detail.innerHTML='<summary>Diagram source</summary>';
      fig.replaceWith(detail); detail.append(fig);
    });
    const pan=app.querySelector('.pan'), trace=app.querySelector('.trace');
    const scale=app.querySelector('#scale');
    const calm=matchMedia('(prefers-reduced-motion: reduce)');
    let roll;
    scale.onclick=async()=>{
      roll?.cancel();
      const closed='inset(0 100% 0 0)', open='inset(0)';
      if (!calm.matches && pan.animate && pan.classList.contains('zoom')) {
        roll=pan.animate({clipPath:[open,closed]},{duration:190,easing:getComputedStyle(app).getPropertyValue('--press-ease-in')});
        try { await roll.finished; } catch { return; }
      }
      const zoom=pan.classList.toggle('zoom');
      if (zoom && !calm.matches && pan.animate)
        roll=pan.animate({clipPath:[closed,open]},{duration:350,easing:getComputedStyle(app).getPropertyValue('--press-ease')});
      const active=pan.querySelector('[aria-pressed=true]');
      if (zoom && active) pan.scrollLeft=active.getBoundingClientRect().left-pan.getBoundingClientRect().left-45;
      scale.setAttribute('aria-pressed',zoom);
      if (!zoom) pan.scrollTo(0,0);
      scale.textContent=zoom?'Fit sheet −':'Enlarge +';
    };
    function show(view) {
      app.querySelectorAll('[data-view]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.view===String(view)));
      pan.innerHTML=drawing(plan,view,'main');
      pan.scrollTo(0,0);
      scale.hidden=!views.length;
      trace.textContent=views.length?'Select a component to trace its connections.':'';
      const nodes=pan.querySelectorAll('[data-node]');
      for (const node of nodes) {
        node.onclick=()=>{
          const id=node.getAttribute('aria-pressed')==='true'?null:node.dataset.node;
          const connected=new Set([id]);
          for (const wire of pan.querySelectorAll('[data-path]')) {
            const ends=wire.dataset.path.split(' ');
            const active=ends.includes(id);
            if (active) ends.forEach(end=>connected.add(end));
            wire.classList.toggle('traced',active);
            wire.classList.toggle('dim',!!id&&!active);
          }
          for (const n of nodes) {
            n.setAttribute('aria-pressed',n.dataset.node===id);
            n.classList.toggle('dim',!!id&&!connected.has(n.dataset.node));
          }
          trace.innerHTML=id?`<b>${esc(plan.nodes.get(id).detail)}</b>`+plan.edges.filter(e=>e.from===id||e.to===id).map(e=>
            `<div>${esc(plan.nodes.get(e.from).label)} ${e.both?'↔':'→'} ${esc(plan.nodes.get(e.to).label)}　${esc(e.label)}</div>`).join(''):'Select a component to trace its connections.';
        };
        node.onkeydown=e=>{if (['Enter',' '].includes(e.key)) { e.preventDefault(); node.onclick(); }};
      }
    }
    app.querySelectorAll('[data-view]').forEach(btn=>btn.onclick=()=>show(btn.dataset.view==='access'?'access':+btn.dataset.view));
    show(views[0]);
    const plate=app.querySelector('.plate');
    onceInView(plate,()=>plotSheet(plate,calm));
    const strip=app.querySelector('.strip');
    onceInView(strip,()=>{
      if (calm.matches || !strip.animate) return;
      [...strip.children].forEach((print,i)=>print.animate(
        {transform:['translateY(105%) rotate(-3deg)','none']},
        {duration:420,delay:Math.min(i,4)*60,easing:getComputedStyle(app).getPropertyValue('--press-ease'),fill:'backwards'}
      ));
    });
  }
  const footer=document.createElement('footer');
  footer.className='continue';
  app.append(footer);
  function refresh() {
    footer.innerHTML=continuation(p);
    for (const btn of app.querySelectorAll('[data-read]')) {
      const id=btn.dataset.read, read=Press.isRead(id);
      if (btn.hasAttribute('aria-pressed') && btn.getAttribute('aria-pressed')!==String(read)) {
        btn.classList.toggle('land',read);
        btn.classList.toggle('lift',!read);
      }
      btn.setAttribute('aria-pressed',read);
      btn.textContent=read?'✓ Read':'Mark read';
      btn.onclick=()=>Press.toggleRead(id);
      btn.closest('article')?.classList.toggle('done',read);
    }
    if (!p) app.querySelector('#all').disabled=products.every(x=>Press.isRead(key(x)));
    else {
      app.querySelector('.index span').textContent=Press.isRead(key(p))?'✓ Read':'Unread';
      let time;
      try { time=JSON.parse(localStorage.getItem('horsemen.read.v1'))?.[key(p)]; } catch {}
      const stamp=app.querySelector('.approval strong');
      const read=Press.isRead(key(p));
      if (!stamp.hidden) stamp.classList.toggle('land',read);
      stamp.hidden=false;
      stamp.setAttribute('aria-hidden',!read);
      if (read) stamp.querySelector('small').textContent=date(new Date(time||Date.now()));
    }
  }
  document.addEventListener('press:read',refresh);
  refresh();
}

// Reserve 100 ms for the grid and 160 ms for the title block.
function plotTiming(lengths) {
  const total=lengths.reduce((sum,n)=>sum+n,0);
  const duration=Math.min(1340,Math.max(500,total/10));
  let distance=0;
  return lengths.map(length=>{
    const start=distance/total*duration;
    distance+=length;
    return {start,end:distance/total*duration};
  });
}

function onceInView(element,run) {
  if (!element || !window.IntersectionObserver) return;
  const bounds=element.getBoundingClientRect();
  if (bounds.top<innerHeight && bounds.bottom>0) return run();
  const observer=new IntersectionObserver(entries=>{
    if (entries.some(entry=>entry.isIntersecting)) {
      observer.disconnect();
      run();
    }
  });
  observer.observe(element);
}

function plotSheet(plate,calm) {
  const plot=plate.querySelector('.plot');
  if (!plot || !plot.animate) return;
  if (calm.matches) {
    plot.animate({opacity:[.5,1]},150);
    return;
  }
  const outlines=[...plot.querySelectorAll('.node rect')];
  const strokes=outlines.concat([...plot.querySelectorAll('[data-path]')]);
  const lengths=strokes.map(path=>path.getTotalLength());
  const steps=plotTiming(lengths);
  const pen=document.createElementNS(plot.namespaceURI,'circle');
  pen.setAttribute('class','pen');
  pen.setAttribute('r',plot.clientWidth<500?8:4);
  plot.append(pen);
  const abort=new AbortController();
  let index=0, frame;
  function reveal(path) {
    path.classList.remove('pending','drawing');
    path.style.removeProperty('stroke-dashoffset');
    path.style.removeProperty('stroke-dasharray');
  }
  function finish() {
    cancelAnimationFrame(frame);
    abort.abort();
    pen.remove();
    plate.classList.remove('plotting');
    strokes.forEach(reveal);
    for (const node of plot.querySelectorAll('.inked')) node.classList.remove('inked');
  }
  for (const type of ['pointerdown','focusin','click']) plate.addEventListener(type,finish,{signal:abort.signal});
  calm.addEventListener('change',finish,{signal:abort.signal});
  plate.classList.add('plotting');
  for (const path of strokes) path.classList.add('pending');
  let start;
  function tick(now) {
    try { advance(now); }
    catch (error) { finish(); throw error; }
  }
  function advance(now) {
    start??=now+100;
    const elapsed=now-start;
    while (index<steps.length && elapsed>=steps[index].end) {
      const path=strokes[index++];
      reveal(path);
      if (path.matches('rect')) path.parentNode.classList.add('inked');
    }
    if (index===steps.length) {
      finish();
      plate.querySelector('.block').animate({clipPath:['inset(0 100% 0 0)','inset(0)']},160);
      return;
    }
    if (elapsed>=0) {
      const {start,end}=steps[index], path=strokes[index], length=lengths[index];
      const distance=length*(elapsed-start)/(end-start);
      const point=path.getPointAtLength(distance);
      // Component boxes use local coordinates. Wires use the sheet origin.
      const offset=path.parentNode.transform.baseVal[0]?.matrix;
      pen.setAttribute('cx',point.x+(offset?.e||0));
      pen.setAttribute('cy',point.y+(offset?.f||0));
      pen.style.opacity=1;
      path.classList.add('drawing');
      path.style.strokeDasharray=length;
      path.style.strokeDashoffset=length-distance;
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
