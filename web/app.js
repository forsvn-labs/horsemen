'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
/* Keep the Taste card available to projects that still have the legacy file. */
const OPTIONAL_CARDS=['design-doc','taste-doc','decisions'];
const names={vision:'VISION.md',progress:'PROGRESS.md',usage:'USAGE.md',structure:'ANATOMY.md',readme:'README.md',changelog:'CHANGELOG.md','design-doc':'DESIGN.md','taste-doc':'TASTE.md',decisions:'DECISIONS.md'};
let projects=[],current=0,zoom=1,records={},opener=null,request=0,scanRun=0;
/* Canvases: Home shows the records. Each record has a canvas of its sections; a canvas file
   (.horsemen/canvas/<name>.canvas) adds its elements at their saved places. A file with another name is a board.
   HorsemenCanvasView makes the drawing; the elements have fixed places and nothing about them is saved.
   sectionSpots and sectionNodes hold every element of the open canvas, by ID. */
let canvasKey='home',needsFit=false,shownProject=null,canvasFiles=new Map(),canvasView=null,recordsLoaded=false;const sectionSpots=new Map(),sectionNodes=new Map(),lastCanvas=new Map(),cameras=new Map();
const F=HorsemenCanvasFormat,V=HorsemenCanvasView;
const session=$('meta[name="horsemen-session"]').content;
const titles={vision:'Vision',progress:'Progress',usage:'Usage',structure:'Anatomy',readme:'README',changelog:'Changelog','design-doc':'Design','taste-doc':'Taste',decisions:'Decisions'};
const icon=(name,cls='icon')=>'<svg class="'+cls+'" aria-hidden="true"><use href="/assets/icons/'+(name.startsWith('seal-')?'seals':'icons')+'.svg#'+name+'"/></svg>';
const kindIcon=kind=>kind==='document'?'document':kind==='external'?'external':'link';
const {escapeHTML,safeURL}=HorsemenMarkdown;
const renderMarkdown=(text,base)=>HorsemenMarkdown.render(text,base);
const hosted=!!window.HorsemenHosted, copy=(local,remote)=>hosted?remote:local;
async function api(path,method='GET'){if(hosted)return HorsemenHosted.api(path,method);const r=await fetch(path,{method,headers:{'X-Horsemen-Session':session},cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data}
function showToast(message){$('#toast').textContent=message;$('#toast').hidden=false;setTimeout(()=>$('#toast').hidden=true,3500)}
let peekTrail=[],peekRequest=0,peekMode='overview';
/* A link to open: a local #p=<id>&c=<canvas>&n=<element>&r=<record> hash, or in hosted mode a readable /owner/repo?canvas=&node=&record= share link. */
let pendingLink=window.HorsemenHosted?.target?{target:HorsemenHosted.target,r:HorsemenHosted.target.record,c:HorsemenHosted.target.canvas,n:HorsemenHosted.target.node}:HorsemenSections.parseHash(location.hash);
const linkMatches=p=>!!(p&&pendingLink)&&(pendingLink.target?HorsemenReader.matchesTarget(p,pendingLink.target):p.id===pendingLink.p);
/* The place a link names: the open canvas and, when one section card is selected, that card. */
function viewState(){const only=selected.size===1?[...selected][0]:null;return {canvas:canvasKey==='home'?null:canvasKey,node:canvasKey!=='home'&&sectionSpots.has(only)?only:null}}
function syncHash(){
  const p=projects[current],key=$('#peek').open?peekTrail[0]?.key:null,record=Object.hasOwn(names,key||'')?key:null,view=viewState();
  if(window.HorsemenHosted){if(!p)return;const u=new URL(HorsemenHosted.shareURL(p,record,view.canvas,view.node));if(location.pathname+location.search!==u.pathname+u.search||location.hash)try{history.replaceState(null,'',u.pathname+u.search)}catch{}return}
  const hash=p?HorsemenSections.formatHash({p:p.id,c:view.canvas,n:view.node,r:record}):'';
  if(location.hash!==hash)try{history.replaceState(null,'',hash||location.pathname)}catch{}
}
function initialReaderMode(key){
  if(key==='changelog')return 'overview';
  try {return localStorage.getItem('horsemen-reader-start') === 'overview' || Object.hasOwn(viewChoices(),key) ? 'overview' : 'document'}
  catch {return 'document'}
}
function setPeekMode(mode){if(mode==='overview'){try{localStorage.setItem('horsemen-reader-start','overview')}catch{}}peekMode=mode;renderPeek();$('.peek-content').focus({preventScroll:true})}
function openDailyChanges(button){
  if(viewMode('changelog')!=='rich')setViewMode('changelog','rich');
  openPeek('changelog',button);
}
$('#daily-changes').onclick=()=>openDailyChanges($('#daily-changes'));
function openPeek(key,button,section=null,mode=initialReaderMode(key)){const r=records[key];if(!r)return;opener=button;peekRequest++;peekTrail=[{key,record:r,nodeId:key}];peekMode=mode;renderPeek();if(!$('#peek').open)$('#peek').showModal();markOutline();$('.peek-content').focus({preventScroll:true});if(section)showSection(key,section);syncHash()}
/* A section card opens the reading view at its section: in the layout of the record when the layout names the section, else in the full document.
   Diagrams and images load after the text, so the section holds its place for a moment unless the reader moves. */
let sectionAnchor=null;
function showSection(key,id){
  const sections=HorsemenSections.parse(records[key]?.content||'');if(!sections.some(s=>s.id===id))return;
  let targets=outlineTargets.filter(el=>el.dataset.outline||el.tagName==='H2'),at=HorsemenSections.headingIndex(sections,id,targets.map(el=>el.dataset.outline||el.textContent));
  if(at<0){
    if(peekMode!=='document'){peekMode='document';renderPeek()}
    targets=[...$('#peek-content').querySelectorAll('.prose h2')];at=HorsemenSections.headingIndex(sections,id,targets.map(el=>el.textContent),{byOrder:true});
  }
  revealHeading(targets[at]);
}
function revealHeading(target){
  if(!target)return;$('#peek-content').revealPage?.(target);
  for(let fold=target.closest('details');fold;fold=fold.parentElement?.closest('details'))fold.open=true;
  target.scrollIntoView({block:'start',behavior:'instant'});markOutline();sectionAnchor={el:target,until:performance.now()+2500};
}
new ResizeObserver(()=>{if(sectionAnchor&&sectionAnchor.el.isConnected&&performance.now()<sectionAnchor.until)sectionAnchor.el.scrollIntoView({block:'start',behavior:'instant'});else sectionAnchor=null}).observe($('#peek-content'));
for(const type of ['wheel','pointerdown','keydown','touchstart'])$('#peek').addEventListener(type,()=>{sectionAnchor=null},{passive:true,capture:true});
/* The layout choice is saved for each record type. Only "rich" and "list" are kept; a type without a saved choice uses its default. */
const viewChoices=()=>{try{const saved=JSON.parse(localStorage.getItem('horsemen-peek-views')||'{}');return saved&&typeof saved==='object'?saved:{}}catch{return {}}};
const viewMode=key=>['rich','list'].includes(viewChoices()[key])?viewChoices()[key]:HorsemenViews.defaultMode(key);
function setViewMode(key,mode){const saved=viewChoices();saved[key]=mode==='list'?'list':'rich';try{localStorage.setItem('horsemen-peek-views',JSON.stringify(saved))}catch{}}
/* A record that does not follow its template reads as its own document. */
const documentBody=record=>{
  const text=record.content||'';
  return /(?:^|\/)DESIGN\.md$/.test(record.path||record.name||'')
    ? text.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n/, '') : text;
};
const readerText=record=>HorsemenViews.withoutTitle(documentBody(record)).replace(/<!--[^]*?-->/g,'\n\n');
const documentHTML=record=>{const text=readerText(record);return '<div class="view view-document" data-layout="document">'+(text.trim()?'<div class="prose document">'+HorsemenMarkdown.render(text,record.url,0,true)+'</div>':'<p class="empty-note">This record is empty.</p>')+'</div>'};
function overviewHTML(key,record){return HorsemenViews.render(key,record,{mode:viewMode(key),progressRecord:records.progress,now:Date.now(),links:record.connections?.length||0})||documentHTML(record)}
/* Stated facts ("Updated: 2026-11-18 · Stage: pilot") form the quiet line under the record name. Dates show as relative time. */
function factsLine(record){
  const facts=HorsemenPreview.facts(documentBody(record));
  return facts.map(f=>{const m=f.value.match(/^(\d{4}-\d{2}-\d{2})\b\s*(.*)$/),r=m&&HorsemenViews.relative(m[1]);return {text:r?f.label+' '+r.text.toLocaleLowerCase()+(m[2]?' '+m[2]:''):f.label+': '+f.value,title:r?r.iso:''}});
}
const entryTitle=entry=>Object.hasOwn(titles,entry.key)?titles[entry.key]:entry.record?.name||entry.link?.title||'Document';
/* Keep each Markdown heading with its content. Work on rendered blocks so
   fenced code, tables, and author-written details keep their structure. */
function installReaderPages(content) {
  const doc = content.querySelector('.document.prose');
  if (!doc) return;
  const headings = 'h1,h2,h3,h4,h5,h6';
  for (const heading of [...doc.querySelectorAll(headings)].reverse()) {
    const fold = document.createElement('details');
    fold.className = 'reader-fold';
    fold.open = true;
    const summary = document.createElement('summary');
    heading.before(fold);
    fold.append(summary);
    summary.append(heading);
    while (fold.nextElementSibling) {
      const next = fold.nextElementSibling;
      const peer = next.matches('.reader-fold') && next.firstElementChild.firstElementChild;
      if (peer && peer.tagName <= heading.tagName) break;
      fold.append(next);
    }
  }
  const blocks = [...doc.children];
  const pages = [];
  let page, length = 0;
  for (const block of blocks) {
    if (!page || block.matches('.reader-fold') || length >= 3000) {
      page = document.createElement('section');
      page.className = 'reader-page';
      doc.append(page);
      pages.push(page);
      length = 0;
    }
    page.append(block);
    length += block.textContent.length;
  }
  if (pages.length < 2) return;
  const nav = document.createElement('nav');
  nav.className = 'reader-pages';
  nav.setAttribute('aria-label', 'Document pages');
  nav.innerHTML = '<button type="button" class="reader-prev" aria-label="Previous page" title="Previous page">'+icon('chevron-right')+'</button><select aria-label="Document page"></select><button type="button" class="reader-next" aria-label="Next page" title="Next page">'+icon('chevron-right')+'</button>';
  const [prev, select, next] = nav.children;
  const pageTitles=pages.map((el,i)=>el.querySelector(headings)?.textContent || (i?'Continued':'Introduction'));
  const continuation=document.createElement('button');
  continuation.type='button';continuation.className='reader-continue';
  continuation.innerHTML='<span><small>Next page</small><strong></strong></span>'+icon('chevron-right');
  doc.after(continuation);
  pages.forEach((el,i)=>{
    el.tabIndex=-1;el.setAttribute('aria-label',pageTitles[i]);
    select.add(new Option((i+1)+' / '+pages.length+' · '+pageTitles[i],i));
  });
  continuation.onclick=()=>{
    const i=select.selectedIndex+1;
    if(i>=pages.length)return;
    show(i);
    pages[i].focus({preventScroll:true});
    pages[i].scrollIntoView({block:'start',behavior:'instant'});
  };
  function show(i, fromControl=false) {
    pages.forEach((el, n) => { el.hidden = n !== i; });
    if (fromControl) $('.peek-content').scrollTo({top:0,behavior:'instant'});
    select.selectedIndex = i;
    prev.disabled = !i;
    next.disabled = i === pages.length - 1;
    continuation.hidden=next.disabled;
    continuation.querySelector('strong').textContent=pageTitles[i+1]||'';
    sizeOutline();
    markOutline();
  }
  select.onchange = () => show(select.selectedIndex,true);
  prev.onclick = () => show(select.selectedIndex - 1,true);
  next.onclick = () => show(select.selectedIndex + 1,true);
  content.revealPage = el => {
    const index = pages.findIndex(page => page.contains(el));
    if (index >= 0) show(index);
  };
  $('.reader-toolbar').append(nav);
  show(0);
}

function renderPeek(savedMedia){
  $('.reader-toolbar').replaceChildren();
  const entry=peekTrail.at(-1);if(!entry)return;sectionAnchor=null;
  const r=entry.record,core=Object.hasOwn(names,entry.key);$('#peek').dataset.kind=entry.key;$('#peek-kind').innerHTML=icon(core?entry.key:kindIcon(entry.link?.kind||'document'));$('#peek-title').textContent=entryTitle(entry);
  /* One quiet line under the name: the file for linked documents, then the facts the record states. */
  const sub=$('#peek-sub');sub.replaceChildren();
  if(!core&&(r.path||entry.link?.path))sub.append(Object.assign(document.createElement('span'),{className:'path',textContent:r.path||entry.link.path}));
  for(const f of r.error?[]:factsLine(r)){const s=document.createElement('span');s.textContent=f.text;if(f.title)s.title=f.title;sub.append(s)}
  sub.hidden=!sub.childNodes.length;
  $('#peek-back').hidden=peekTrail.length<2;
  renderPeekPath();renderPeekMenu(entry);
  const href=r.url||entry.link?.href,open=$('#peek-open');
  if(href&&safeURL(href,location.href)){open.href=href;open.hidden=false;const label=entry.link?.kind==='external'?'Open link':'Open on GitHub';open.setAttribute('aria-label',label);open.title=label}else{open.removeAttribute('href');open.hidden=true}
  $('#source-content').textContent=r.content||r.error||(entry.loading?'Loading document…':'')||'This external document has not been loaded.';
  $('#peek-content').hidden=peekMode==='source';$('#source-content').hidden=peekMode!=='source';
  const content=$('#peek-content');delete content.revealPage;content.replaceChildren();content.dataset.mode=peekMode;$('.peek-content').scrollTo({top:0,behavior:'instant'});
  if(entry.link&&entry.link.kind!=='document'){
    const ref=HorsemenViews.proofKind(entry.link.href),pr=HorsemenViews.prRef(entry.link.href),kinds={pr:'Pull request',commit:'Commit',release:'Release',checks:'Checks',issue:'Issue'};
    content.innerHTML='<div class="external-document">'+(ref&&kinds[ref.kind]?'<p><span class="chip '+ref.kind+'">'+escapeHTML(ref.label)+'</span></p>':'')+'<p>'+escapeHTML(kinds[ref?.kind]||'A link')+' from '+escapeHTML(entry.link.source)+'. Horsemen does not load its contents.</p><p class="external-address">'+escapeHTML(entry.link.href)+'</p></div>';
    if(pr&&pr.repo===projects[current]?.repo){const area=document.createElement('section');area.className='part evidence-block';area.innerHTML='<h3 class="part-title">Pull request details</h3><p class="quiet">Load the title, merge state, and description from GitHub. A merged pull request alone does not prove delivery.</p>';area.append(prButton(area,pr.number));content.firstChild.append(area)}
  }else if(entry.loading)content.innerHTML='<div class="reader-loading" role="status">Loading document…</div>';
  else if(r.error)content.innerHTML='<div class="callout">'+escapeHTML(r.error)+'</div>';
  else if(peekMode==='document')content.innerHTML=documentHTML(r);
  else content.innerHTML=overviewHTML(entry.key,r);
  if(peekMode==='document')content.insertAdjacentHTML('afterbegin','<p class="mode-bar">Full document <button type="button" class="link-btn" data-peek-mode="overview">Show overview</button></p>');
  if(r.connections?.length&&peekMode!=='source'){
    const panel=document.createElement('section');panel.className='part connections-panel';
    panel.dataset.outline='Linked documents';panel.innerHTML='<div class="connections-heading"><h3 class="part-title">Linked documents</h3></div><ul class="connection-grid"></ul>';
    const graph=document.createElement('button');graph.className='link-btn';graph.textContent='Show on canvas';graph.onclick=()=>{showCanvas('home');expandConnections(entry.nodeId,r);$('#peek').close();fitCanvas()};panel.querySelector('.connections-heading').append(graph);
    if(expandedConnections.has(entry.nodeId)){const collapse=document.createElement('button');collapse.className='link-btn';collapse.textContent='Hide on canvas';collapse.onclick=()=>{expandedConnections.delete(entry.nodeId);refreshGraph();renderPeek()};panel.querySelector('.connections-heading').append(collapse)}
    for(const link of r.connections){const li=document.createElement('li'),b=document.createElement('button');b.className='connection-card';b.dataset.connection=link.id;b.innerHTML=icon(kindIcon(link.kind))+'<strong>'+escapeHTML(link.title)+'</strong><small>'+escapeHTML(link.path||new URL(link.href).hostname)+'</small>';b.onclick=()=>openConnection(link,entry.nodeId,b);li.append(b);panel.querySelector('.connection-grid').append(li)}
    const slot=content.querySelector('[data-connections-slot]');if(slot)slot.replaceWith(panel);else content.append(panel);
    content.querySelectorAll('a').forEach(a=>{
      // Keep the feature URL or exact usage heading when opening a shipped action.
      if((entry.key==='progress'||entry.key==='changelog')&&a.textContent.trim()==='Try it')return;
      const link=r.connections.find(l=>l.href===a.href);
      if(link)a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();openConnection(link,entry.nodeId,a)};
    });
  }else content.querySelector('[data-connections-slot]')?.remove();
  if(entry.key==='changelog'&&!r.error&&peekMode==='overview')addEvidence(r);
  /* Code blocks get a Copy button. */
  for(const pre of content.querySelectorAll('.prose pre')){const b=document.createElement('button');b.type='button';b.className='copy';b.dataset.copy=pre.textContent.trim();b.setAttribute('aria-label','Copy code');b.textContent='Copy';pre.classList.add('has-copy');pre.append(b)}
  /* Diagrams and repository images: drawn and loaded after the content is in place. */
  if(savedMedia)content.querySelectorAll(readerMedia).forEach((slot,i)=>{
    const ready=savedMedia[i];
    if(ready)slot.replaceWith(ready);
  });
  HorsemenMedia.hydrate(content,{links:r.connections||[],loadImage:imageURL});
  /* The full document is one click away from an overview that is not already the document. */
  if(peekMode==='overview'&&!entry.loading&&!r.error&&!(entry.link&&entry.link.kind!=='document')&&!content.querySelector('[data-layout=document],[data-layout=guide]'))content.insertAdjacentHTML('beforeend','<p class="more-bar"><button type="button" class="link-btn" data-peek-mode="document">Read the full document</button></p>');
  if(content.querySelector('.daily-bullets'))markNewChanges(content);
  installReaderPages(content);
  renderPeekNav();
}
// Keep a snapshot for this visit so changing reader modes does not clear its markers.
let dailyVisit=null;
$('#peek').addEventListener('close',()=>{dailyVisit=null;for(const entry of peekTrail)delete entry.place});
function markNewChanges(content){
  const project=projects[current];
  const key='horsemen-daily-seen:'+JSON.stringify([project.repo||project.id,project.root||'']);
  const items=[...content.querySelectorAll('[data-change-day]')];
  try{
    if(dailyVisit?.key!==key){
      const saved=JSON.parse(localStorage.getItem(key)||'null');
      dailyVisit={key,previous:Array.isArray(saved)?new Set(saved):null};
    }
    const ids=items.map(item=>{
      // Store fingerprints only. Source links can change whenever the repository revision changes.
      const copy=item.cloneNode(true);
      copy.querySelectorAll('.item-meta').forEach(el=>el.remove());
      let hash=2166136261;
      for(const char of copy.textContent)hash=Math.imul(hash^char.codePointAt(0),16777619);
      return item.dataset.changeDay+':'+(hash>>>0);
    });
    items.forEach((item,i)=>{
      if(!dailyVisit.previous||dailyVisit.previous.has(ids[i]))return;
      const marker=document.createElement('small');
      marker.className='daily-new';marker.textContent='New';
      item.prepend(marker,' ');
      const row=item.closest('details');
      if(row&&!row.querySelector('summary .daily-new'))row.querySelector('summary').append(' ',marker.cloneNode(true));
    });
    localStorage.setItem(key,JSON.stringify(ids));
  }catch{/* The daily view also works with browser storage disabled. */}
}
const readingPreferences=[
  {key:'readingWidth',attribute:'data-reading-width',title:'Reading width',choices:[['standard','Standard'],['wide','Wide']]},
  {key:'readingAlign',attribute:'data-reading-align',title:'Reading column',choices:[['center','Middle'],['left','Left'],['right','Right']]},
  {key:'workspaceTabs',attribute:'data-workspace-tabs',title:'Workspace tabs',choices:[['side','Vertical tabs'],['top','Top tab bar']]},
];
for(const pref of readingPreferences){
  let value;
  try{value=localStorage.getItem('horsemen-'+pref.key)}catch{}
  document.documentElement.dataset[pref.key]=pref.choices.find(([id])=>id===value)?.[0]||pref.choices[0][0];
}
/* The ⋯ menu: the layouts for this record, the full document, and the Markdown source. */
function renderPeekMenu(entry){
  const menu=$('#peek-menu'),r=entry.record,core=Object.hasOwn(names,entry.key)&&!entry.link;menu.replaceChildren();
  const add=(label,on,run,attrs={})=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',on);b.innerHTML='<span>'+escapeHTML(label)+'</span>'+icon('check');for(const [k,v] of Object.entries(attrs))b.setAttribute(k,v);b.onclick=()=>{toggleMenu(menu,false);run()};menu.append(b);return b};
  const group=label=>menu.append(Object.assign(document.createElement('span'),{className:'menu-label',textContent:label}));
  group('Show as');
  if(core&&!r.error){const l=HorsemenViews.layouts(entry.key),mode=viewMode(entry.key);for(const v of [l.first,l.first==='list'?'rich':'list'])add(l[v],peekMode==='overview'&&mode===v,()=>{setViewMode(entry.key,v);setPeekMode('overview')},{'data-view-choice':v})}
  else add('Overview',peekMode==='overview',()=>setPeekMode('overview'),{'data-peek-mode':'overview'});
  add('Full document',peekMode==='document',()=>setPeekMode('document'),{id:'show-document','data-peek-mode':'document'});
  add('Markdown source',peekMode==='source',()=>setPeekMode('source'),{id:'show-source','data-peek-mode':'source'});
  for(const pref of readingPreferences){
    group(pref.title);
    const row=document.createElement('div');row.className='reading-options';
    row.setAttribute('role','group');row.setAttribute('aria-label',pref.title);menu.append(row);
    for(const [id,label] of pref.choices)row.append(add(label,document.documentElement.dataset[pref.key]===id,()=>{
      document.documentElement.dataset[pref.key]=id;
      try{localStorage.setItem('horsemen-'+pref.key,id)}catch{}
      renderPeekMenu(entry);$('#peek-more').focus();
    },{[pref.attribute]:id}));
  }

}
/* The path to this document. It appears only below the first level; each earlier step is a way back. */
function renderPeekPath(){
  const path=$('#peek-meta');path.replaceChildren();if(peekTrail.length<2)return;
  peekTrail.forEach((e,i)=>{
    if(i)path.append(Object.assign(document.createElement('span'),{className:'sep',textContent:'/'}));
    const last=i===peekTrail.length-1,el=document.createElement(last?'span':'button');el.textContent=entryTitle(e);
    if(last)el.className='here';else el.onclick=()=>returnToDocument(i);path.append(el);
  });
}
/* Keep old direct links valid without listing a migrated stack twice. */
const readable=()=>Object.keys(names).filter(key=>records[key]&&!records[key].error);
/* Where focus returns when a record closes: its Home card, or on a record canvas the card or control that opened the reading view. */
const recordOpener=key=>{const card=recordCards.find(b=>b.dataset.artifact===key);return card&&!card.hidden?card:opener?.isConnected&&!opener.hidden?opener:$('[data-canvas="'+canvasKey+'"]')};
function stepRecord(delta){const order=readable(),at=order.indexOf(peekTrail[0]?.key);if(order.length<2)return;const key=order[(Math.max(at,0)+delta+order.length)%order.length];openPeek(key,recordOpener(key))}
let outlineTargets=[];
function renderPeekNav(){
  const list=$('#peek-records'),root=peekTrail[0]?.key;list.replaceChildren();
  const entry=peekTrail.at(-1),seen=new Set();
  for(const link of entry?.record.connections||[]){
    if(!link.path||link.kind==='external'||link.path===entry.record.path||seen.has(link.path))continue;
    seen.add(link.path);
    const button=document.createElement('button');
    button.type='button';button.className='peek-record';button.title=link.path;
    button.innerHTML=icon(kindIcon(link.kind));
    button.append(document.createTextNode(link.path));
    button.onclick=()=>openConnection(link,entry.nodeId,button);
    list.append(button);
  }
  if(!list.children.length){
    const empty=document.createElement('p');
    empty.className='related-empty';
    empty.textContent=entry?.loading?'Loading…':'No related files';
    list.append(empty);
  }
  const order=readable(),at=order.indexOf(root);
  for(const [id,delta] of [['#peek-prev',-1],['#peek-next',1]]){const b=$(id);b.hidden=order.length<2||peekTrail.length>1;if(!b.hidden){b.querySelector('small').textContent=delta<0?'Previous record':'Next record';b.querySelector('strong').textContent=titles[order[(Math.max(at,0)+delta+order.length)%order.length]]}}
  const outline=$('#peek-outline');outline.replaceChildren();
  const content=$('#peek-content'),marked=content.querySelectorAll('[data-outline]');
  outlineTargets=peekMode==='source'?[]:[...(marked.length?marked:content.querySelectorAll('.prose h2,.prose h3'))];
  outlineTargets.forEach((el,i)=>{
    el.id='peek-section-'+i;const b=document.createElement('button');b.textContent=el.dataset.outline||el.textContent;b.dataset.target=el.id;if(el.tagName==='H3'&&!el.dataset.outline)b.className='sub';
    b.onclick=()=>{content.revealPage?.(el);for(let fold=el.closest('details');fold;fold=fold.parentElement?.closest('details'))fold.open=true;if(el.tagName==='DETAILS')el.open=true;el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};outline.append(b);
  });
  sizeOutline();markOutline();
}
/* "On this page" appears only for long records: four or more sections on a page about twice the visible height. */
function sizeOutline(){const area=$('.peek-content');$('#peek-outline-nav').hidden=!(outlineTargets.filter(el=>el.getClientRects().length).length>=4&&area.clientHeight&&area.scrollHeight>area.clientHeight*1.8)}
function markOutline(){
  const area=$('.peek-content'),top=area.getBoundingClientRect().top;const visible=outlineTargets.filter(el=>el.getClientRects().length);let active=visible[0];
  /* Before the sheet is shown nothing has a position, so the first section stays marked. */
  if(area.clientHeight)for(const el of visible)if(el.getBoundingClientRect().top-top<=120)active=el;
  for(const b of $('#peek-outline').children){const on=b.dataset.target===active?.id;if(on)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')}
}
let outlineFrame=0;$('.peek-content').addEventListener('scroll',()=>{cancelAnimationFrame(outlineFrame);outlineFrame=requestAnimationFrame(markOutline)},{passive:true});
new ResizeObserver(()=>sizeOutline()).observe($('.peek-content'));
$('#peek-prev').onclick=()=>stepRecord(-1);$('#peek-next').onclick=()=>stepRecord(1);
$('#peek').addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('#peek-sub,input,textarea,select,.table-wrap,pre,[role=menu]'))return;
  const prev=e.key==='ArrowLeft';
  e.preventDefault();
  const pageButton=$('.reader-toolbar .reader-'+(prev?'prev':'next'));
  if(pageButton&&peekMode==='document'){pageButton.click();return}
  if(peekTrail.length===1)stepRecord(prev?-1:1);
});
// A visit lasts only while this reader trail is open.
const readerMedia='figure.diagram,.md-image';
const readerTheme=()=>[root.dataset.style,root.dataset.mode,root.dataset.theme].join('/');
function matchingReaderLinks(selector,key){
  return $$(selector).filter(el=>(el.dataset.connection||el.href||el.title)===key);
}
function returnToDocument(index){
  peekRequest++;
  peekTrail.length=index+1;
  const place=peekTrail[index].place;
  peekMode=place?.mode||'overview';
  if(place&&place.theme!==readerTheme()){
    for(const node of place.media)if(node?.matches('figure.diagram[data-state=drawn]'))delete node.dataset.state;
  }
  renderPeek(place?.media);
  delete peekTrail[index].place;
  const content=$('#peek-content'),area=$('.peek-content');
  if(place){
    const page=content.querySelectorAll('.reader-page')[place.page];
    if(page)content.revealPage?.(page);
    content.querySelectorAll('details').forEach((fold,i)=>{
      if(i<place.folds.length)fold.open=place.folds[i];
    });
    area.scrollTo({top:place.scroll,behavior:'instant'});
    sizeOutline();markOutline();
  }
  const target=place&&matchingReaderLinks(place.selector,place.key)[place.occurrence];
  (target?.getClientRects().length?target:area).focus({preventScroll:true});
}
async function openConnection(link,parentId,trigger){
  const nodeId=ensureConnectionNode(parentId,link,false),existing=Object.entries(records).find(([,r])=>r.path===link.path);
  if(peekTrail.length>=32){showToast('Return to an earlier document before going deeper.');return}
  const cached=existing?.[1]||connectionNodes.get(nodeId)?.record;
  const entry={key:existing?.[0]||'document',record:cached||{name:link.title},loading:!cached&&link.kind==='document',link,nodeId};
  if(trigger&&peekTrail.length){
    const content=$('#peek-content');
    const selector=trigger.matches('a')?'#peek-content a':trigger.matches('.connection-card')?'#peek-content .connection-card':'#peek-records button';
    const key=trigger.dataset.connection||trigger.href||trigger.title;
    const media=[...content.querySelectorAll(readerMedia)].map(el=>
      ['shown','drawn','error'].includes(el.dataset.state)?el:null);
    peekTrail.at(-1).place={media,theme:readerTheme(),selector,key,occurrence:matchingReaderLinks(selector,key).indexOf(trigger),mode:peekMode,page:$('.reader-pages select')?.selectedIndex,
      folds:[...content.querySelectorAll('details')].map(fold=>fold.open),
      scroll:$('.peek-content').scrollTop};
    for(const el of media)el?.remove();
  }
  peekTrail.push(entry);peekMode='overview';const version=++peekRequest,projectVersion=request;renderPeek();if(!$('#peek').open)$('#peek').showModal();markOutline();
  if(!entry.loading)return;
  try{
    const record=await api('/api/document?id='+projects[current].id+'&link='+link.id);
    if(version!==peekRequest||projectVersion!==request||!$('#peek').open)return;
    entry.record=record;
    const node=connectionNodes.get(nodeId);
    if(node&&!record.error)node.record=record;
  }catch(error){
    if(version!==peekRequest||projectVersion!==request||!$('#peek').open)return;
    entry.record={name:link.title,error:error.message};
  }
  entry.loading=false;
  renderPeek();
}
$('#peek-back').onclick=()=>returnToDocument(peekTrail.length-2);

/* Repository images: the app's reader returns the bytes of a registered image link; the page shows them as a blob: URL.
   URLs are kept for the open project and released when the records change. */
let imageCache=new Map();
function releaseImages(){for(const url of imageCache.values())url.then(u=>URL.revokeObjectURL(u),()=>{});imageCache=new Map()}
function imageURL(link){
  /* A file that edit mode added and did not save yet shows from memory (canvas-editor.js). */
  const draft=window.HorsemenEditor?.media(link);if(draft)return draft;
  const p=projects[current],key=p.id+':'+link.id,path='/api/image?id='+encodeURIComponent(p.id)+'&link='+encodeURIComponent(link.id);
  if(!imageCache.has(key)){
    const load=hosted?api(path).then(data=>new Blob([data.bytes],{type:data.type})):fetch(path,{headers:{'X-Horsemen-Session':session},cache:'no-store'}).then(async r=>{if(r.ok)return r.blob();let message='';try{message=(await r.json()).error}catch{}throw Error(message||'It could not be loaded.')});
    const url=load.then(blob=>URL.createObjectURL(blob));url.catch(()=>imageCache.get(key)===url&&imageCache.delete(key));imageCache.set(key,url);
  }
  return imageCache.get(key);
}
/* Tables (CSV and TSV): the reader returns the text of a registered file; the view rules write the rows as escaped text.
   The text is kept for the open project, as images are. */
let tableCache=new Map();
function tableText(link){
  const draft=window.HorsemenEditor?.table(link);if(draft)return draft;
  const p=projects[current],key=p.id+':'+link.id;
  if(!tableCache.has(key)){const load=api('/api/table?id='+encodeURIComponent(p.id)+'&link='+encodeURIComponent(link.id));load.catch(()=>tableCache.get(key)===load&&tableCache.delete(key));tableCache.set(key,load)}
  return tableCache.get(key);
}
function loadTables(){
  const version=request,key=canvasKey;
  for(const n of sectionNodes.values()){
    if(n.kind!=='table'||!n.load)continue;
    const show=(html,state)=>{if(version!==request||key!==canvasKey)return;const stage=cardOf(n.id)?.querySelector('.sheet-stage');if(stage&&stage.dataset.state==='loading'){stage.innerHTML=html;stage.dataset.state=state}};
    tableText(n.link).then(data=>show(V.sheetHTML(n,typeof data?.text==='string'?data.text:''),'shown'),e=>show(V.sheetErrorHTML(e.message),'error'));
  }
}
/* Players: the frame is made only after a click on the button of its card, so no provider is contacted before.
   The frame address comes from the view rules (canvas-embeds.js), never from the page, and must be inside frame-src. */
function loadEmbed(n,el){
  const stage=el.querySelector('.embed-stage'),E=HorsemenEmbeds;
  if(!stage||n.kind!=='embed')return;
  if(n.embed.native){
    const source = E.directMedia(n.url);
    if(!source)return;
    const media = document.createElement(source.kind === 'video' ? 'video' : 'img');
    media.className = 'embed-frame';
    if(source.kind === 'video'){media.controls = true;media.playsInline = true}
    else {media.alt = n.title;media.referrerPolicy = 'no-referrer'}
    media.onerror = () => {stage.textContent = 'Preview unavailable. Open the original file below.'};
    stage.replaceChildren(media);
    media.src = n.url;
    return;
  }
  if(!E.frameAllowed(n.embed.frame))return;
  const frame=document.createElement('iframe');
  frame.className='embed-frame';frame.src=n.embed.frame;frame.title=n.embed.name+': '+V.nodeTitle(n);
  frame.setAttribute('sandbox',E.SANDBOX);frame.referrerPolicy=n.embed.referrer;frame.allow='fullscreen; picture-in-picture; encrypted-media';frame.allowFullscreen=true;
  stage.replaceChildren(frame);stage.dataset.state='playing';frame.focus({preventScroll:true});
}
function prButton(area,n){const p=projects[current],b=document.createElement('button');b.className='btn';b.textContent='Load PR #'+n;b.onclick=async()=>{const version=request;b.disabled=true;try{const pr=await api('/api/pr?project='+p.id+'&number='+n);if(version!==request)return;const box=document.createElement('div');box.className='prose';box.innerHTML='<h4>'+escapeHTML(pr.title)+'</h4><p class="quiet">'+escapeHTML(pr.merged?'Merged · '+pr.merged_at:pr.state)+' · '+escapeHTML(pr.merge_commit_sha||'No merge commit')+'</p>'+renderMarkdown(pr.body||'No PR description.',pr.html_url);area.append(box);HorsemenMedia.hydrate(box);b.remove()}catch(e){b.disabled=false;showToast(e.message)}};return b}
function addEvidence(record){const p=projects[current],urls=[...record.content.matchAll(/https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/g)].filter(m=>m[1]===p.repo);if(!urls.length)return;const area=document.createElement('section');area.className='part evidence-block';area.dataset.outline='Pull requests';area.innerHTML='<h3 class="part-title">Pull requests</h3><p class="quiet">Load a pull request’s title, merge state, and description. A merged pull request alone does not prove delivery.</p>';const row=document.createElement('div');row.className='pr-buttons';for(const n of new Set(urls.map(m=>m[2])))row.append(prButton(area,n));area.append(row);$('#peek-content').append(area)}
/* Mode links and Copy buttons inside the peek. The content is replaced on each render, so the handler sits on its container. */
$('#peek-content').addEventListener('click',e=>{
  const mode=e.target.closest('[data-peek-mode]');
  if(mode){setPeekMode(mode.dataset.peekMode);return}
  const copy=e.target.closest('[data-copy]');
  if(copy){const text=copy.dataset.copy;Promise.resolve(navigator.clipboard?.writeText(text)).then(()=>{if(!navigator.clipboard)throw Error();copy.textContent='Copied';setTimeout(()=>{copy.textContent='Copy'},1600)}).catch(()=>showToast('Copy is not available. Select the text and copy it.'))}
});
// Only a press and release on the backdrop dismisses a dialog. Selecting text
// inside and releasing outside must leave the reader open.
for(const dialog of document.querySelectorAll('#peek,#palette,#shortcuts')){
  let backdropPress=false;
  const outside=e=>{
    const r=dialog.getBoundingClientRect();
    return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);
  };
  dialog.addEventListener('pointerdown',e=>{backdropPress=e.button===0&&outside(e)});
  dialog.addEventListener('pointerup',e=>{if(backdropPress&&outside(e))dialog.close();backdropPress=false});
  dialog.addEventListener('pointercancel',()=>{backdropPress=false});
}
$('#close-peek').onclick=()=>$('#peek').close();$('#peek').addEventListener('close',()=>{peekRequest++;toggleMenu($('#peek-menu'),false);opener?.focus({preventScroll:true});syncHash()});
$('#peek-more').onclick=()=>toggleMenu($('#peek-menu'));
const recordCards=$$('[data-artifact]');for(const b of recordCards){b.disabled=true;bindArtifact(b)}
const waiting='<span class="waiting">Waiting for source…</span>';
function clearRecords(){$('#daily-changes').hidden=true;window.HorsemenCatchupView?.clear();request++;records={};canvasFiles=new Map();recordsLoaded=false;releaseImages();tableCache=new Map();clearConnections();buildCanvas();renderRail();if($('#peek').open)$('#peek').close();for(const id of ['#peek-title','#peek-sub','#peek-meta','.reader-toolbar','#peek-content','#source-content','#peek-records','#peek-outline','#peek-menu'])$(id).replaceChildren();for(const b of $$('[data-artifact]')){b.disabled=true;const body=b.querySelector('.cardbody');if(body)body.innerHTML=waiting}}
/* The quiet line under the project name: where it lives, when Progress says it was updated, and the commit read. */
function projectMeta(p){
  const updated=records.progress&&!records.progress.error?HorsemenPreview.facts(records.progress.content).find(f=>/^updated$/i.test(f.label)):null,r=updated&&HorsemenViews.relative(updated.value.slice(0,10));
  return [p.repo+(p.root?' / '+p.root:''),r?'updated '+r.text.toLocaleLowerCase():'',p.working_copy?'Working copy':'commit '+p.revision.slice(0,7)].filter(Boolean).join(' · ');
}
function setPrivacy(p){$('#privacy').hidden=!p?.private||p.working_copy;$('#privacy').title=p?.private?'Private repository':''}
/* The canvases of the open project: Home, each record that is found, then the boards (canvas files with other names) in name order.
   Names come from files, so each lookup uses own keys only: a board can have a name such as "constructor". */
const isRecordKey=key=>Object.hasOwn(names,key);
const hasCanvas=key=>key==='home'||(isRecordKey(key)?!!records[key]&&!records[key].error:canvasFiles.has(key)&&!F.reserved(key));
const boardKeys=()=>[...canvasFiles.keys()].filter(name=>!F.reserved(name)).sort();
const canvasKeys=()=>projects[current]?['home',...Object.keys(names).filter(key=>hasCanvas(key)),...boardKeys()]:[];
const canvasTitle=key=>key==='home'?'Home':isRecordKey(key)?titles[key]:V.title(key);
/* The card of an ID on the open canvas. A canvas element can have the ID of a record ("progress"); the hidden Home card is not it. */
const cardOf=id=>$((canvasKey==='home'?'':'.canvas-node')+'[data-artifact="'+id+'"]');
/* The header names the open canvas: the project on Home, the record or the board on its canvas. */
function renderHeader(){
  const p=projects[current];if(!p)return;const home=canvasKey==='home',v=home?null:canvasView,parts=[];
  if(v?.sections)parts.push(v.sections+(v.sections===1?' section':' sections'));
  if(v?.fromFile)parts.push(v.fromFile+(v.fromFile===1?' element':' elements')+' from '+canvasKey+'.canvas');
  $('#project-name').textContent=home?p.name:canvasTitle(canvasKey);
  $('#project-description').textContent=[...parts,projectMeta(p)].join(' · ');
  window.HorsemenEditor?.sync();
}
/* The message of a canvas file that is not valid, was not read, or has elements that do not show. File text is set as text. */
function renderNotice(){
  const box=$('#canvas-notice'),notice=canvasKey==='home'?null:canvasView?.notice;box.hidden=!notice;box.replaceChildren();if(!notice)return;
  box.dataset.level=notice.level;box.innerHTML=icon(notice.level==='info'?'canvas':'warning');
  box.append(Object.assign(document.createElement('p'),{textContent:notice.text}));
  const file=canvasFiles.get(canvasKey),href=file&&safeURL(file.url,location.href);
  if(href){const a=Object.assign(document.createElement('a'),{className:'link-btn',target:'_blank',rel:'noopener noreferrer',href,textContent:'Open the file on GitHub'});box.append(a)}
  if(notice.details.length>1){
    const more=document.createElement('details'),list=document.createElement('ul');more.append(Object.assign(document.createElement('summary'),{textContent:'Show '+notice.details.length+' faults'}),list);
    for(const line of notice.details)list.append(Object.assign(document.createElement('li'),{textContent:line}));box.append(more);
  }
}
/* One element of a canvas. A card that opens something is a button. A note, a link card, an image, a file card, and a group
   can hold links, so they are not buttons: they take focus and selection, and Enter selects them. */
/* cn/lite 0.5.2, MIT. See vendor/cn.LICENSE.txt. */
const cn = function() {
	let str = "";
	for (let i = 0; i < arguments.length; i++) {
		const tmp = arguments[i];
		if (tmp && typeof tmp === "string") {
			if (str) str += " ";
			str += tmp;
		}
	}
	return str;
};

function nodeElement(n){
  const open=V.openable(n),card=n.kind==='section'||n.kind==='record',el=document.createElement(open?'button':'div');
  if(open)el.type='button';else{el.tabIndex=0;el.setAttribute('role','group')}
  const fileCard=!card&&!['note','group'].includes(n.kind)&&!(n.kind==='image'&&n.load);
  el.className=cn('artifact canvas-node',card&&'card section-card',card&&n.record,
    !card&&'file-node',!card&&n.kind,fileCard&&'card',n.saved&&'saved',(n.missing||n.exists===false)&&'missing');
  el.dataset.artifact=n.id;el.dataset.node=n.id;el.dataset.kind=n.kind;
  el.innerHTML=V.cardHTML(n)+V.linksHTML(n);el.setAttribute('aria-label',V.cardLabel(n));
  for(const [i, line] of [...el.querySelectorAll('.card-links .card-line')].entries()){
    const dest = n.destinations[i], project = projects[current];
    const anchor = document.createElement('a');
    anchor.href = hosted ? HorsemenHosted.shareURL(project, null, dest.canvas, dest.node)
      : HorsemenSections.formatHash({p:project.id,c:dest.canvas,n:dest.node});
    anchor.textContent = line.textContent;
    anchor.onclick = event => {
      event.stopPropagation();
      if(event.metaKey || event.ctrlKey || event.shiftKey)return;
      event.preventDefault();
      showCanvas(dest.canvas,dest.node);
    };
    line.replaceChildren(anchor);
  }
  if(!hosted && n.kind === 'link' && /^https:\/\/linear\.app\/[\w-]+\/issue\//.test(n.url)){
    const load = document.createElement('button');
    load.className = 'btn embed-load';
    load.textContent = 'Read Linear issue';
    load.onclick = async event => {
      event.stopPropagation();
      load.disabled = true;
      try {
        const issue = await api('/api/issue?url=' + encodeURIComponent(n.url));
        load.replaceWith(document.createTextNode(issue.identifier + ' · ' + issue.state + ' · ' + issue.title));
      } catch(error){showToast(error.message);load.disabled = false}
    };
    el.querySelector('.cardbody').append(load);
  }
  if(n.saved){el.style.width=n.width+'px';el.style.height=n.height+'px'}
  if(n.kind==='embed'){el.style.setProperty('--ratio',n.embed.ratio);el.querySelector('.embed-load').addEventListener('click',e=>{e.stopPropagation();loadEmbed(n,el)})}
  setTone(el,n.color);bindArtifact(el,open);
  return el;
}
/* A colour is a preset of the active theme or a hex value that the reader checked. */
function setTone(el,color){const tone=V.tone(color);if(tone?.preset)el.dataset.tone=tone.preset;else if(tone){el.dataset.tone='hex';el.style.setProperty('--tone',tone.hex)}}
/* Cards of the open canvas. Home keeps its record cards. Another canvas gets its elements in the order of the list view. */
function buildCanvas(){
  for(const el of $$('.canvas-node'))el.remove();sectionSpots.clear();sectionNodes.clear();canvasView=null;
  const home=canvasKey==='home',p=projects[current];
  for(const el of recordCards)el.hidden=!home||(OPTIONAL_CARDS.includes(el.dataset.artifact)&&!records[el.dataset.artifact]?.path);world.dataset.canvas=canvasKey;
  if(!home&&p){
    /* In edit mode (hosted, canvas-editor.js) the draft of this canvas shows in place of its file. */
    const file=window.HorsemenEditor?.file(canvasKey)??canvasFiles.get(canvasKey)??null;
    canvasView=V.compose({key:canvasKey,records,root:p.root,file,canvases:canvasKeys().filter(key=>key!=='home'),base:'https://github.com/'+p.repo+'/blob/'+p.revision+'/'+(p.root?p.root.split('/').map(encodeURIComponent).join('/')+'/':'')});
    for(const node of V.listOrder(canvasView.nodes)){world.append(nodeElement(node));sectionSpots.set(node.id,[node.x,node.y]);sectionNodes.set(node.id,node)}
    /* Repository images that this canvas file names load from blob: addresses, as in a record. */
    HorsemenMedia.hydrate(world,{links:file?.links||[],loadImage:imageURL});
    loadTables();
  }
  const empty=!home&&recordsLoaded&&!sectionNodes.size;
  $('#canvas-note').hidden=!empty;if(empty)$('#canvas-note').textContent=isRecordKey(canvasKey)?'This record is empty.':'This canvas has no elements to show.';
  needsFit=world.classList.contains('list');
  renderNotice();refreshGraph();renderPositions();
}
/* Bring a card that a link names into view: in the list by scrolling, on a large canvas by zooming to it. */
function revealNode(id){
  const el=cardOf(id);if(!el)return;
  if(world.classList.contains('list'))el.scrollIntoView({block:'center',behavior:'instant'});else if(camera.z<.6||!inView(el))fitCanvas(true);
  el.focus({preventScroll:true});
}
const inView=el=>{const r=el.getBoundingClientRect(),c=canvas.getBoundingClientRect();return r.right>c.left&&r.left<c.right&&r.bottom>c.top&&r.top<c.bottom};
/* Change canvas inside the open project. Each canvas keeps its camera until the project changes. */
function showCanvas(key,node=null){
  const p=projects[current];if(!p)return;if(!hasCanvas(key))key='home';
  if(key!==canvasKey){
    cancelGesture();cameras.set(canvasKey,{...camera});canvasKey=key;lastCanvas.set(p.id,key);buildCanvas();setSelection(new Set());
    const saved=cameras.get(key);if(saved&&!world.classList.contains('list')){camera={...saved};renderCamera()}else fitCanvas();
    if(world.classList.contains('list'))canvas.scrollTo({top:0,behavior:'instant'});
    renderHeader();renderRail();window.HorsemenCatchupView?.sync();
  }
  if(node&&sectionSpots.has(node)){setSelection(new Set([node]));revealNode(node)}
  syncHash();
}
async function selectProject(index){
  /* The canvas to show: the one a link names, the one open before a reload of the same project, or the last one of this project. */
  const keep=shownProject&&projects[index]?.id===shownProject?viewState():null;
  clearRecords();const version=request;current=index;const p=projects[index],link=linkMatches(p)?pendingLink:null;shownProject=p.id;
  const wanted=link?{canvas:link.c,node:link.n}:keep||{canvas:lastCanvas.get(p.id)||null,node:null};
  canvasKey=wanted.canvas||'home';cameras.clear();buildCanvas();renderHeader();setPrivacy(p);renderRail();
  $$('[data-project]').forEach(b=>{const on=+b.dataset.project===index;b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false')});
  syncHash();document.body.dataset.state='loading';loadCanvas();
  try{
    const data=await api('/api/project?id='+p.id);if(version!==request)return;records=data.records;recordsLoaded=true;
    $('#daily-changes').hidden=!records.changelog||!!records.changelog.error;
    /* Canvas files: the reader gives the text; the format reader checks it once. A file that was not read keeps its error. */
    canvasFiles=new Map();
    for(const [name,file] of Object.entries(data.canvases||{}))if(F.validName(name)&&file)canvasFiles.set(name,{name,path:file.path,url:file.url,blob:typeof file.blob==='string'?file.blob:null,error:typeof file.content==='string'?null:String(file.error||'The canvas file could not be read.'),parsed:typeof file.content==='string'?F.parse(file.content):null,links:Array.isArray(file.connections)?file.connections:[]});
    for(const b of recordCards){const r=records[b.dataset.artifact];if(!r)continue;b.disabled=false;b.classList.toggle('missing',!!r.error);const body=b.querySelector('.cardbody');if(body)body.innerHTML=previewHTML(b.dataset.artifact,r,b.classList.contains('supporter'))}
    if(!hasCanvas(canvasKey)){if(link)showToast(isRecordKey(canvasKey)?titles[canvasKey]+' is not in this project.':'This project has no canvas with the name “'+canvasKey+'”.');canvasKey='home'}
    lastCanvas.set(p.id,canvasKey);installRecordLinks();buildCanvas();renderHeader();renderRail();document.body.dataset.state='ready';loadCanvas();
    /* Catch-up (catchup-view.js): changes since the reader's anchor, on Home. */
    window.HorsemenCatchupView?.load();
    if(wanted.node&&canvasKey!=='home'){
      if(sectionSpots.has(wanted.node)){setSelection(new Set([wanted.node]));revealNode(wanted.node)}
      else if(link)showToast('That card is not in '+canvasTitle(canvasKey)+' now. Its heading or its ID may have changed.');
    }
    /* A link with an open record: the reading view opens at the section of the selected card when the card shows that record. */
    if(link){pendingLink=null;const at=viewState().node,card=at?sectionNodes.get(at):null;if(link.r&&isRecordKey(link.r)&&records[link.r])openPeek(link.r,at?cardOf(at):recordOpener(link.r),card&&card.record===link.r?card.section:null)}
    syncHash();
  }catch(e){if(version!==request)return;document.body.dataset.state='error';$('#scan-status').textContent=e.message}
}
/* A card shows a few key lines: the first one larger, the rest small. Supporting records show one line. */
function previewHTML(key,record,short){
  if(record.error)return '<span class="card-note">Not available. '+escapeHTML(record.error)+'</span>';
  const items=HorsemenPreview.preview(key,record.content).items.slice(0,short?1:3);
  if(!items.length)return '<span class="card-note">This record is empty.</span>';
  const cue=short?'':'<span class="record-cue">'+escapeHTML(items[0].label)+'</span>';
  return cue+items.map((item,i)=>'<span class="'+(i||short?'card-line':'card-lead')+'">'+(i&&!short?'<span class="card-label">'+escapeHTML(item.label)+'</span> ':'')+escapeHTML(item.text)+'</span>').join('');
}
/* The project list. Search appears only when the list is long. */
const SEARCH_FROM=9;
function renderProjects(){
  const nav=$('#projects'),query=$('#project-search').value;nav.replaceChildren();let shown=0;
  $('.project-search').hidden=projects.length<SEARCH_FROM&&!query&&document.activeElement!==$('#project-search');
  if(workspacePop.hidden){renderRail();return}
  const seen=new Set(),twins=new Set();
  for(const {name} of projects){if(seen.has(name))twins.add(name);else seen.add(name)}
  projects.forEach((p,i)=>{
    if(!HorsemenPreview.matchesProject(p,query))return;shown++;
    const b=document.createElement('button');b.className='project';b.dataset.project=i;b.title=p.repo+(p.root?' / '+p.root:'');
    b.classList.toggle('active',i===current);b.setAttribute('aria-current',i===current?'page':'false');
    b.innerHTML='<span>'+escapeHTML(p.name)+'</span>'+(p.private?icon('lock','icon private-mark'):'')+(twins.has(p.name)?'<small>'+escapeHTML(p.repo+(p.root?' / '+p.root:''))+'</small>':'');
    b.onclick=()=>{pendingLink=null;toggleWorkspace(false);workspaceToggle.focus();selectProject(i)};nav.append(b);
  });
  $('#no-projects').hidden=shown!==0||!query.trim();renderRail();
}
/* The rail: the project switcher at the top, then the canvases of the open project (Home and each record that is found). */
const workspaceToggle=$('#workspace-toggle'),workspacePop=$('#workspace-pop');
function renderRail(){
  const p=projects[current],where=p?p.repo+(p.root?' / '+p.root:''):'';
  $('#workspace-name').textContent=p?p.name:'Projects';$('#workspace-repo').textContent=where;workspaceToggle.disabled=!projects.length;
  workspaceToggle.setAttribute('aria-label',p?'Project: '+p.name+'. Switch project':'Switch project');
  const nav=$('#canvases'),keys=canvasKeys(),broken=key=>{const file=key!=='home'&&canvasFiles.get(key);return !!file&&!!(file.error||file.parsed?.fatal)},face=keys.map(key=>key+(broken(key)?'!':'')).join();
  if(face!==nav.dataset.face){
    nav.dataset.face=face;nav.replaceChildren();let boards=false;
    for(const key of keys){
      const board=key!=='home'&&!isRecordKey(key);
      if(board&&!boards){boards=true;nav.append(Object.assign(document.createElement('p'),{className:'navlabel boards-label',textContent:'Boards'}))}
      const b=document.createElement('button');b.type='button';b.className='project canvas-link '+(board?'board':key);b.dataset.canvas=key;
      b.innerHTML=icon(board?'canvas':key)+'<span>'+escapeHTML(canvasTitle(key))+'</span>'+(broken(key)?icon('warning','icon canvas-fault'):'');
      if(broken(key))b.title='The canvas file '+key+'.canvas is not valid.';
      b.onclick=()=>showCanvas(key);nav.append(b);
    }
  }
  for(const b of nav.querySelectorAll('[data-canvas]')){const on=b.dataset.canvas===canvasKey;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
  $('.canvases-nav').hidden=!keys.length;
}
function toggleWorkspace(open=workspacePop.hidden){
  if(open===!workspacePop.hidden)return;
  workspacePop.hidden=!open;workspaceToggle.setAttribute('aria-expanded',open);
  if(open){closeMenus();renderProjects();($('.project-search').hidden?$('#projects .active')||$('#projects button'):$('#project-search'))?.focus()}
  else if($('#project-search').value){$('#project-search').value='';renderProjects()}
}
workspaceToggle.onclick=()=>toggleWorkspace();
$('.workspace').addEventListener('keydown',e=>{
  if(workspacePop.hidden)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggleWorkspace(false);workspaceToggle.focus();return}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const items=$$('#projects [data-project]'),at=items.indexOf(document.activeElement),down=e.key==='ArrowDown';if(!items.length)return;
  e.preventDefault();e.stopPropagation();items[at<0?(down?0:items.length-1):(at+(down?1:-1)+items.length)%items.length].focus();
});
$('.workspace').addEventListener('focusout',e=>{if(!workspacePop.hidden&&e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))toggleWorkspace(false)});
$('#project-search').oninput=renderProjects;$('#project-search').onblur=()=>{if(!$('#project-search').value)renderProjects()};
function receiveProjects(found){
  const selected=projects[current]?.id;
  projects=found.sort((a,b)=>a.repo.localeCompare(b.repo)||a.root.localeCompare(b.root));
  const index=projects.findIndex(p=>p.id===selected);current=Math.max(0,index);renderProjects();
  const wanted=pendingLink?projects.findIndex(linkMatches):-1;
  if(wanted>=0&&!linkMatches(projects[current]))selectProject(wanted);
  else if(index<0&&projects.length)selectProject(0);
}
/* Scan status shows only while discovery runs or when something needs attention. The menu keeps the last result. */
function showStatus(state,suffix){
  $('#scan-status').textContent=state.phase==='error'?'Discovery failed':state.completed+' / '+state.total+' repositories checked · '+state.projects.length+' projects found'+suffix;
  if(state.finished_at&&state.phase!=='scanning')$('#scan-summary').textContent='Checked '+new Date(state.finished_at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+' · '+state.projects.length+(state.projects.length===1?' project':' projects');
  $('#issues').hidden=!state.issues.length;$('#issues').textContent=state.issues.map(i=>(i.repo?i.repo+': ':'')+i.message).join('\n');
  if(state.account)$('#account').textContent=state.account;
}
const scanning=on=>{document.body.dataset.scan=on?'running':'done'};
async function scan(){
  const run=++scanRun;shownProject=null;canvasKey='home';clearRecords();projects=[];renderProjects();$('#connect').disabled=true;setPrivacy(null);
  $('#project-name').textContent='Finding your projects';$('#project-description').textContent=copy('Reading default branches. Your files stay on this machine.','Reading default branches. Horsemen stores none of your project data.');
  document.body.dataset.state='scanning';scanning(true);$('#scan-status').textContent='Connecting to GitHub…';
  try{
    await api('/api/scan','POST');
    while(run===scanRun){
      const state=await api('/api/status');if(run!==scanRun)return;
      showStatus(state,state.phase==='scanning'?' · Scanning…':'');receiveProjects(state.projects);
      if(state.phase!=='scanning'){scanning(false);if(!projects.length){document.body.dataset.state=state.phase;$('#project-name').textContent=state.phase==='error'?'GitHub needs attention':'No Horsemen projects found';$('#project-description').textContent='A project needs at least two core records, including VISION or PROGRESS (legacy STATUS also works).'}break}
      await new Promise(r=>setTimeout(r,hosted?200:1000));
    }
  }catch(e){if(run===scanRun){$('#scan-status').textContent=e.message;document.body.dataset.state='error';scanning(false)}}
  finally{if(run===scanRun)$('#connect').disabled=false}
}
async function clearWorkspace(){
  scanRun++;shownProject=null;canvasKey='home';clearRecords();projects=[];renderProjects();await api('/api/clear','POST');scanning(false);
  $('#connect').disabled=false;$('#issues').textContent='';$('#issues').hidden=true;$('#scan-summary').textContent='';setPrivacy(null);
  $('#project-name').textContent='Workspace cleared';$('#project-description').textContent='Refresh GitHub to load your projects again.';
  $('#scan-status').textContent=copy('Local memory cleared. GitHub sign-in is unchanged.','Workspace cleared from this tab. You are still signed in.');
  document.body.dataset.state='idle';syncHash();
}
$('#connect').onclick=()=>{closeMenus();scan()};$('#clear').onclick=()=>{closeMenus();clearWorkspace()};
const canvas=$('.canvas'), world=$('#map');
const defaults={vision:[0,0],progress:[360,0],usage:[0,248],structure:[360,248],readme:[0,496],changelog:[233,496],'design-doc':[466,496],'taste-doc':[699,496],decisions:[932,496]};
let layouts={},camera={x:30,y:30,z:1},gesture=null,spaceDown=false,suppressClick=false,pinch=null;
const pointers=new Map();let highestLayer=2;
let selected=new Set(),tool='select';const expandedConnections=new Map(),baseRelations=[],loadingLinks=new Set();
try{const saved=JSON.parse(localStorage.getItem('horsemen-local-layouts-v1')||'{}');for(const [id,layout] of Object.entries(saved)){const clean={};for(const key of Object.keys(layout)){if(!Object.hasOwn(defaults,key)&&!/^link-[a-f0-9]{24}$/.test(key))continue;const pos=layout[key];if(Array.isArray(pos)&&pos.length===2&&pos.every(n=>Number.isFinite(n)&&Math.abs(n)<1e7))clean[key]=pos}layouts[id]=clean}}catch{}
function positions(){return layouts[projects[current]?.id || "empty"]??(layouts[projects[current]?.id || "empty"]={})}
/* A card without a saved place moves down on Home when catch-up plates sit above it (catchup-view.js). */
function position(key){const saved=sectionSpots.get(key)??positions()[key];if(saved)return saved;const d=defaults[key],dy=d&&window.HorsemenCatchupView?.shift(key);return dy?[d[0],d[1]+dy]:d}
function saveLayout(){try{localStorage.setItem('horsemen-local-layouts-v1',JSON.stringify(layouts))}catch{}}
const wires=document.createElementNS('http://www.w3.org/2000/svg','svg');wires.classList.add('wires');wires.setAttribute('aria-hidden','true');world.prepend(wires);
const relations=[];
const connectionNodes=new Map(),cardToggles=new Map();
function clearConnections(){
  for(const control of cardToggles.values())control.remove();cardToggles.clear();
  for(const node of connectionNodes.values()){node.element?.remove();delete defaults[node.id]}
  connectionNodes.clear();relations.length=0;baseRelations.length=0;expandedConnections.clear();loadingLinks.clear();selected.clear();peekTrail=[];peekRequest++;updateSelection();drawWires();
}
function ensureConnectionNode(parentId,link,visible){
  const core=Object.entries(records).find(([,r])=>r.path&&r.path===link.path);
  let id=core?.[0];
  if(!id){
    let node=[...connectionNodes.values()].find(n=>n.link.href===link.href);
    if(!node){id='link-'+link.id;node={id,link,parentId,element:null};connectionNodes.set(id,node)}else id=node.id;
    if(visible&&!node.element){
      const parent=position(parentId)||[0,0];const siblings=[...connectionNodes.values()].filter(n=>n.parentId===parentId&&n.element).length;
      defaults[id]=[parent[0]-350,parent[1]+siblings*210];
      const b=document.createElement('button');b.className='artifact connected-node';b.dataset.artifact=id;b.dataset.documentPath=link.path||'';
      b.innerHTML=icon(kindIcon(link.kind))+'<strong>'+escapeHTML(link.title)+'</strong><small>'+escapeHTML(link.path||new URL(link.href).hostname)+'</small>';b.setAttribute('aria-label','Open '+link.title);
      bindArtifact(b);world.append(b);node.element=b;
    }
  }
  if(visible&&parentId!==id){if(!expandedConnections.has(parentId))expandedConnections.set(parentId,new Set());expandedConnections.get(parentId).add(id)}
  return id;
}
function connectionTrail(parentId){
  const trail=[],seen=new Set();let id=parentId;
  while(id&&!seen.has(id)&&trail.length<31){seen.add(id);if(records[id]){trail.unshift({key:id,record:records[id],nodeId:id});break}const node=connectionNodes.get(id);if(!node)break;if(node.record)trail.unshift({key:'document',record:node.record,nodeId:id,link:node.link});id=node.parentId}
  return trail;
}
const shownLinks=()=>new Set([...connectionNodes.values()].filter(n=>n.element&&!n.element.hidden).map(n=>n.id));
/* Linked cards that just appeared take free space beside their parent. Cards already on the canvas and cards the operator moved stay put. */
function arrangeLinked(before){
  if(world.classList.contains('list'))return;
  const saved=positions(),moving=new Set([...shownLinks()].filter(id=>!before.has(id)&&!Object.hasOwn(saved,id)));if(!moving.size)return;
  const box=id=>{const el=cardOf(id),p=position(id);return{x:p[0],y:p[1],w:el.offsetWidth,h:el.offsetHeight}};
  const fixed=$$('[data-artifact]').filter(el=>!el.hidden&&!moving.has(el.dataset.artifact)).map(el=>box(el.dataset.artifact));
  const groups=[],seen=new Set(Object.keys(names)),queue=[...seen];
  for(let i=0;i<queue.length;i++){
    const parent=queue[i],children=[];
    for(const child of expandedConnections.get(parent)||[]){if(seen.has(child))continue;seen.add(child);queue.push(child);if(moving.has(child)){const el=connectionNodes.get(child).element;children.push({id:child,w:el.offsetWidth,h:el.offsetHeight})}}
    if(children.length)groups.push(moving.has(parent)?{parentId:parent,children}:{parent:box(parent),children});
  }
  for(const [id,spot] of HorsemenCanvas.arrange(fixed,groups,40))defaults[id]=spot;
}
function expandConnections(parentId,record){
  const before=shownLinks();
  for(const id of HorsemenCanvas.pathToRoot(parentId,connectionNodes,Object.keys(names))){const node=connectionNodes.get(id);if(node)ensureConnectionNode(node.parentId,node.link,true)}
  for(const link of record.connections||[])ensureConnectionNode(parentId,link,true);
  refreshGraph();arrangeLinked(before);renderPositions();
}
function installRecordLinks(){
  for(const [key,r] of Object.entries(records)){
    for(const link of r.connections||[]){const target=Object.entries(records).find(([,v])=>v.path&&v.path===link.path);if(target&&target[0]!==key)baseRelations.push([key,target[0],'links to'])}

  }
}

function refreshGraph(){
  const visible=HorsemenCanvas.visibleGraph(Object.keys(names),expandedConnections);
  for(const node of connectionNodes.values())if(node.element)node.element.hidden=canvasKey!=='home'||!visible.has(node.id);
  relations.length=0;
  for(const edge of baseRelations)relations.push(edge);
  for(const [parent,children] of expandedConnections){if(!visible.has(parent))continue;for(const child of children)if(child!==parent&&visible.has(child)&&!relations.some(([a,b])=>a===parent&&b===child))relations.push([parent,child,'links to'])}
  setSelection(selected);drawWires();
}
async function toggleConnections(id){
  if(expandedConnections.has(id)){expandedConnections.delete(id);refreshGraph();return}
  const version=request,token=version+':'+id,node=connectionNodes.get(id);let record=records[id]||node?.record;
  if(loadingLinks.has(token))return;loadingLinks.add(token);updateSelection();
  try{
    if(!record&&node?.link.kind==='document'){record=await api('/api/document?id='+projects[current].id+'&link='+node.link.id);if(version!==request)return;node.record=record}
    if(!record?.connections?.length){showToast(record?.error||'No linked documents found in this artifact.');return}
    expandConnections(id,record);
  }catch(error){if(version===request)showToast(error.message)}
  finally{loadingLinks.delete(token);if(version===request)updateSelection()}
}

const svgNode=(name,attrs={})=>{const el=document.createElementNS(wires.namespaceURI,name);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);return el};
// Keep each connector's DOM nodes while dragging. Only its endpoints can
// change its geometry, so unrelated edges need no layout reads or SVG writes.
const edgeUpdates=new Map();
function bindEdge(from,to,update){
  for(const id of [from,to]){
    if(!edgeUpdates.has(id))edgeUpdates.set(id,new Set());
    edgeUpdates.get(id).add(update);
  }
  update();
}
function drawWires(){
  edgeUpdates.clear();wires.replaceChildren();if(world.classList.contains('list'))return;
  if(canvasKey!=='home'){
    for(const edge of canvasView?.edges||[]){
      const a=sectionNodes.get(edge.from),b=sectionNodes.get(edge.to);if(!a||!b)continue;
      const group=svgNode('g',{class:'edge','data-edge':edge.id});setTone(group,edge.color);
      const path=svgNode('path');
      path.append(Object.assign(svgNode('title'),{textContent:edge.label||'Connector'}));group.append(path);
      const heads=V.edgeGeometry(a,b,edge).heads.map(()=>svgNode('polygon'));
      group.append(...heads);
      const label=edge.label?Object.assign(svgNode('text'),{textContent:edge.label.length>48?edge.label.slice(0,47).trimEnd()+'…':edge.label}):null;
      if(label)group.append(label);
      wires.append(group);
      bindEdge(edge.from,edge.to,()=>{
        const shape=V.edgeGeometry(a,b,edge);path.setAttribute('d',shape.d);
        heads.forEach((head,i)=>head.setAttribute('points',shape.heads[i]));
        if(label){label.setAttribute('x',shape.mid[0]);label.setAttribute('y',shape.mid[1])}
      });
    }
    return;
  }
  for(const [a,b,label] of relations){
    const ea=cardOf(a),eb=cardOf(b);if(!ea||!eb||ea.hidden||eb.hidden)continue;
    const path=svgNode('path'),start=svgNode('circle',{r:3.5}),end=svgNode('circle',{r:3.5});
    path.append(Object.assign(svgNode('title'),{textContent:label}));wires.append(path,start,end);
    bindEdge(a,b,()=>{
      const pa=position(a),pb=position(b),aw=ea.offsetWidth,ah=ea.offsetHeight,bw=eb.offsetWidth,bh=eb.offsetHeight;
      const ax=pa[0]+aw/2,ay=pa[1]+ah/2,bx=pb[0]+bw/2,by=pb[1]+bh/2;
      const horizontal=Math.abs(bx-ax)>Math.abs(by-ay);
      const x1=ax+(horizontal?Math.sign(bx-ax)*aw/2:0),x2=bx-(horizontal?Math.sign(bx-ax)*bw/2:0);
      const y1=ay+(horizontal?0:Math.sign(by-ay)*ah/2),y2=by-(horizontal?0:Math.sign(by-ay)*bh/2);
      path.setAttribute('d',horizontal?`M ${x1} ${y1} C ${(x1+x2)/2} ${y1}, ${(x1+x2)/2} ${y2}, ${x2} ${y2}`:`M ${x1} ${y1} C ${x1} ${(y1+y2)/2}, ${x2} ${(y1+y2)/2}, ${x2} ${y2}`);
      start.setAttribute('cx',x1);start.setAttribute('cy',y1);end.setAttribute('cx',x2);end.setAttribute('cy',y2);
    });
  }
}
function renderPositions(){for(const el of $$('[data-artifact]')){el.style.translate='';const p=position(el.dataset.artifact);el.style.left=p[0]+'px';el.style.top=p[1]+'px'}drawWires();renderCardToggles();window.HorsemenCatchupView?.place()}
function renderCamera(){const list=world.classList.contains('list');world.style.transform=list?'none':`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;zoom=camera.z;$('#zoom-label').textContent=Math.round(zoom*100)+'%';$('#zoom-out').disabled=list||zoom<=.15;$('#zoom-in').disabled=list||zoom>=3.5;$('#fit').disabled=list;canvas.style.backgroundSize=`${24*zoom}px ${24*zoom}px`;canvas.style.backgroundPosition=`${camera.x}px ${camera.y}px`}
function zoomAt(next,x=canvas.clientWidth/2,y=canvas.clientHeight/2){next=Math.max(.15,Math.min(3.5,next));const wx=(x-camera.x)/camera.z,wy=(y-camera.y)/camera.z;camera={x:x-wx*next,y:y-wy*next,z:next};renderCamera()}
function fitCanvas(onlySelected=false){if(world.classList.contains('list'))return;const nodes=$$('[data-artifact]').filter(e=>!e.hidden&&(!onlySelected||selected.has(e.dataset.artifact)));if(!nodes.length)return;const minX=Math.min(...nodes.map(e=>position(e.dataset.artifact)[0])),minY=Math.min(...nodes.map(e=>position(e.dataset.artifact)[1])),maxX=Math.max(...nodes.map(e=>position(e.dataset.artifact)[0]+e.offsetWidth)),maxY=Math.max(...nodes.map(e=>position(e.dataset.artifact)[1]+e.offsetHeight));const top=32,bottom=76,room=Math.max(120,canvas.clientHeight-top-bottom),z=Math.max(.15,Math.min(1,(canvas.clientWidth-60)/(maxX-minX),room/(maxY-minY)));/* Keep clear of the zoom control. */camera={x:(canvas.clientWidth-(maxX-minX)*z)/2-minX*z,y:top+(room-(maxY-minY)*z)/2-minY*z,z};renderCamera()}
function loadCanvas(){gesture=null;pointers.clear();pinch=null;renderPositions();fitCanvas()}
function setView(list){cancelGesture();world.classList.toggle('list',list);canvas.classList.toggle('list-mode',list);$('#canvas-view').setAttribute('aria-pressed',!list);$('#list-view').setAttribute('aria-pressed',list);renderCamera();drawWires();renderCardToggles();window.HorsemenCatchupView?.sync();if(!list&&needsFit){needsFit=false;fitCanvas()}}
$('#list-view').onclick=()=>setView(true);$('#canvas-view').onclick=()=>setView(false);
$('#zoom-out').onclick=()=>zoomAt(camera.z/1.2);$('#zoom-in').onclick=()=>zoomAt(camera.z*1.2);$('#fit').onclick=()=>fitCanvas();
function resetLayout(){layouts[projects[current]?.id || "empty"]={};saveLayout();arrangeLinked(new Set());loadCanvas();showToast('Layout reset for '+(projects[current]?.name || 'workspace')+'.')}
function openArtifact(id,button){
  /* An element of a canvas: a section card opens the reading view of its record at that section, a portal opens its canvas,
     and a document card opens the document. The card stays selected, so the link names it. Other elements do not open. */
  const element=canvasKey==='home'?null:sectionNodes.get(id);
  if(element){
    if(!V.openable(element))return;
    if(selected.size!==1||!selected.has(id))setSelection(new Set([id]));
    if(element.kind==='portal'){showCanvas(element.target);canvas.focus({preventScroll:true});return}
    if(element.kind==='document'){opener=button;peekTrail=[];return openConnection(element.link,isRecordKey(canvasKey)?canvasKey:null)}
    return openPeek(element.record,button,element.section);
  }
  if(isRecordKey(id)&&records[id])return openPeek(id,button);
  const node=connectionNodes.get(id);if(!node)return;
  opener=button;peekTrail=connectionTrail(node.parentId);openConnection(node.link,node.parentId);
}
function bindArtifact(button,opens=true){
  const editing=()=>!!window.HorsemenEditor?.editing();
  button.title=(opens?(editing()?'Double-click to open':'Click to open'):'Click to select')+' · Shift-click to change selection';
  const innerControl=target=>target.closest('a[href],.embed-load,.sheet-scroll,video,audio');
  button.onclick=e=>{
    if(innerControl(e.target))return;
    if(world.classList.contains('list')){if(opens)openArtifact(button.dataset.artifact,button);return}
    if(e.detail===0)setSelection(HorsemenCanvas.hitSelection(selected,button.dataset.artifact,e.shiftKey));
    else if(opens&&!e.shiftKey&&tool!=='hand'&&!spaceDown&&!editing())openArtifact(button.dataset.artifact,button);
  };
  button.ondblclick=e=>{
    if(editing()&&opens&&tool!=='hand'&&!spaceDown&&!innerControl(e.target))openArtifact(button.dataset.artifact,button);
  };
  /* An element that is not a button: Enter selects it, as a click does. */
  if(button.tagName!=='BUTTON')button.onkeydown=e=>{if(e.target!==button||e.key!=='Enter'||world.classList.contains('list')||selected.has(button.dataset.artifact))return;e.preventDefault();e.stopPropagation();setSelection(new Set([button.dataset.artifact]))};
}
function setSelection(next){selected=new Set([...next].filter(id=>{const el=cardOf(id);return el&&!el.hidden&&!el.disabled}));updateSelection()}
function renderCardToggles(cards=$$('[data-artifact]')){
  const list=world.classList.contains('list'),origin=world.getBoundingClientRect(),scale=list?1:camera.z;
  for(const card of cards){
    if(card.classList.contains('canvas-node'))continue;  // Linked-document branches belong to the cards of Home.
    const id=card.dataset.artifact,node=connectionNodes.get(id),record=(isRecordKey(id)?records[id]:null)||node?.record;
    const state=HorsemenCanvas.branchControl({count:record?.connections?.length||0,canLoad:node?.link.kind==='document'&&!record,expanded:expandedConnections.has(id),loading:loadingLinks.has(request+':'+id)});
    let control=cardToggles.get(id);
    if(!state.visible){control?.remove();cardToggles.delete(id);card.classList.remove('has-link-control');continue}
    if(!control){
      control=document.createElement('button');control.type='button';control.className='card-links-toggle';control.dataset.cardToggle=id;
      // This is a sibling, visually placed on the card: never nest a button in a button.
      control.onpointerdown=e=>e.stopPropagation();
      control.onkeydown=e=>{if(['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.stopPropagation()};
      control.onclick=e=>{e.stopPropagation();toggleConnections(id)};
      control.ondblclick=e=>e.stopPropagation();
      world.append(control);cardToggles.set(id,control);
    }
    card.classList.add('has-link-control');
    control.hidden=card.hidden||card.disabled;control.disabled=state.disabled;
    const face=state.label+'|'+state.disabled;if(control.dataset.face!==face){control.dataset.face=face;control.innerHTML=icon(state.disabled?'refresh':'chevron-right')+'<span>'+escapeHTML(state.label)+'</span>'}
    control.setAttribute('aria-expanded',state.expanded);
    control.setAttribute('aria-busy',state.disabled);
    const name=record?.name||node?.link.title||names[id];
    const action=state.expanded?'Collapse':'Expand';
    control.setAttribute('aria-label',action+' linked items for '+name);control.title=action+' linked items';
    if(control.hidden)continue;
    const rect=card.getBoundingClientRect(),inset=10;
    /* Top-right corner, level with the card title. */
    control.style.left=((rect.right-origin.left)/scale-control.offsetWidth-12)+'px';
    control.style.top=((rect.top-origin.top)/scale+inset)+'px';
    control.style.zIndex=String((Number(card.style.zIndex)||1)+1);
  }
}

function updateSelection(){
  for(const el of $$('[data-artifact]')){const on=selected.has(el.dataset.artifact)&&!el.hidden;el.classList.toggle('canvas-selected',on);if(el.tagName==='BUTTON')el.setAttribute('aria-pressed',on)}
  const id=selected.size===1?[...selected][0]:null,element=id&&canvasKey!=='home'?sectionNodes.get(id):null,record=(isRecordKey(id||'')?records[id]:null)||connectionNodes.get(id)?.record;
  $('#selection-label').textContent=selected.size===0?'':selected.size>1?selected.size+' cards selected.'
    :element?V.nodeTitle(element)+' selected.'+(V.openable(element)?' Press Enter to open.':'')
    :(record?.name||connectionNodes.get(id)?.link.title||names[id])+' selected. Press Enter to open.';
  renderCardToggles();if(document.body.dataset.state==='ready')syncHash();
  window.HorsemenEditor?.selection();
}
function setTool(next){cancelGesture();tool=next;canvas.dataset.tool=next}
function openSelected(){const id=selected.size===1?[...selected][0]:null;if(id)openArtifact(id,cardOf(id))}
function collapseAll(){expandedConnections.clear();refreshGraph()}
const marquee=document.createElement('div');marquee.className='selection-marquee';marquee.hidden=true;canvas.append(marquee);
function localPoint(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.x,y:e.clientY-r.y}}
function worldPoint(pt){return{x:(pt.x-camera.x)/camera.z,y:(pt.y-camera.y)/camera.z}}
/* Elements of a canvas have fixed places, except in edit mode: then each element of the open canvas can move. */
const editable=id=>!!window.HorsemenEditor?.editing()&&sectionNodes.has(id);
const canMove=id=>editable(id)||!sectionSpots.has(id);
function setSpot(id,p){if(editable(id)){sectionSpots.set(id,p);const n=sectionNodes.get(id);n.x=p[0];n.y=p[1]}else positions()[id]=p}
let dragFrame=0;
function stopDragFrame(){
  cancelAnimationFrame(dragFrame);dragFrame=0;
}
function paintDrag(time,pan=true){
  dragFrame=0;
  if(gesture?.kind!=='move'||!gesture.point)return;
  const {point,worldStart,origins}=gesture;
  // Pan faster nearer the edge. Scale by time so high-refresh displays feel the same.
  const elapsed=Math.min(32,Math.max(0,time-(gesture.lastPaint??time-16)));
  gesture.lastPaint=time;
  const axis=(v,size)=>Math.min(1,Math.max(0,(32-v)/32))-Math.min(1,Math.max(0,(v-size+32)/32));
  const dx=pan?axis(point.x,canvas.clientWidth)*elapsed*.65:0;
  const dy=pan?axis(point.y,canvas.clientHeight)*elapsed*.65:0;
  if(dx||dy){camera.x+=dx;camera.y+=dy;renderCamera()}
  const current=worldPoint(point),cards=[],updates=new Set();
  for(const [id,origin] of Object.entries(origins)){
    const pos=[origin[0]+current.x-worldStart.x,origin[1]+current.y-worldStart.y];
    setSpot(id,pos);
    const card=cardOf(id);
    if(card){
      // A full redraw can update left and top while the pointer is down.
      const x=pos[0]-parseFloat(card.style.left),y=pos[1]-parseFloat(card.style.top);
      card.style.translate=x+'px '+y+'px';cards.push(card);window.HorsemenCatchupView?.follow(id,card.style.translate);
    }
    for(const update of edgeUpdates.get(id)||[])updates.add(update);
  }
  for(const update of updates)update();
  renderCardToggles(cards);
  if(dx||dy)dragFrame=requestAnimationFrame(paintDrag);
}
function cancelGesture(){
  if(gesture||pinch)suppressClick=true;
  stopDragFrame();
  if(gesture?.origins){camera={...gesture.camera};renderCamera();for(const [id,p] of Object.entries(gesture.origins))setSpot(id,p);renderPositions()}
  if(gesture?.kind==='pan'){camera={...gesture.camera};renderCamera()}
  gesture=null;pointers.clear();pinch=null;marquee.hidden=true;canvas.classList.remove('grabbing');
}
canvas.addEventListener('pointerdown',e=>{
  suppressClick=false;
  if(e.target.closest('[data-card-toggle]'))return;
  if(world.classList.contains('list')||![0,1,2].includes(e.button))return;
  if(e.target.closest('.canvas-node video'))return;
  if(e.button===0&&tool!=='hand'&&!spaceDown&&e.target.closest('.canvas-node a[href],.canvas-node .embed-load,.canvas-node .sheet-scroll'))return;  // A link, a player button, and a table stay controls.
  const node=e.target.closest('[data-artifact]');if(node?.disabled)return;
  const pt=localPoint(e);pointers.set(e.pointerId,pt);
  if(e.isTrusted)(node||canvas).setPointerCapture(e.pointerId);
  if(pointers.size===2){
    if(gesture?.kind==='move'){stopDragFrame();for(const [id,p] of Object.entries(gesture.origins))setSpot(id,p);renderPositions()}
    const [a,b]=[...pointers.values()],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    pinch={distance:Math.hypot(a.x-b.x,a.y-b.y),z:camera.z,wx:(mid.x-camera.x)/camera.z,wy:(mid.y-camera.y)/camera.z};
    gesture=null;marquee.hidden=true;suppressClick=true;e.preventDefault();return;
  }
  const pan=spaceDown||tool==='hand'||e.button!==0||(!node&&e.pointerType==='touch');
  if(pan){gesture={id:e.pointerId,kind:'pan',start:pt,camera:{...camera},moved:false};canvas.classList.add('grabbing')}
  else if(node){
    const id=node.dataset.artifact;if(!node.classList.contains('canvas-node'))node.style.zIndex=++highestLayer;/* Elements of a canvas keep their layer: a group stays behind its cards. */setSelection(HorsemenCanvas.hitSelection(selected,id,e.shiftKey));
    /* Section cards have fixed places: a drag that starts on one moves the canvas. */
    const origins=Object.fromEntries([...selected].filter(canMove).map(key=>[key,[...position(key)]]));
    gesture=Object.keys(origins).length?{id:e.pointerId,kind:'move',start:pt,worldStart:worldPoint(pt),camera:{...camera},moved:false,origins}:{id:e.pointerId,kind:'pan',start:pt,camera:{...camera},moved:false};node.focus({preventScroll:true});
  }else{
    const before=e.shiftKey?new Set(selected):new Set();setSelection(before);canvas.focus({preventScroll:true});
    gesture={id:e.pointerId,kind:'marquee',start:pt,moved:false,before};
  }
  e.preventDefault();
});
window.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const pt=localPoint(e);pointers.set(e.pointerId,pt);
  if(pinch&&pointers.size===2){const [a,b]=[...pointers.values()],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},z=Math.max(.15,Math.min(3.5,pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.distance)));camera={x:mid.x-pinch.wx*z,y:mid.y-pinch.wy*z,z};renderCamera();return}
  if(!gesture||gesture.id!==e.pointerId)return;
  const dx=pt.x-gesture.start.x,dy=pt.y-gesture.start.y;if(Math.hypot(dx,dy)>4)gesture.moved=true;if(!gesture.moved)return;
  if(gesture.kind==='move'){gesture.point=pt;canvas.classList.add('grabbing');if(!dragFrame)dragFrame=requestAnimationFrame(paintDrag)}
  else if(gesture.kind==='pan'){canvas.classList.add('grabbing');camera.x=gesture.camera.x+dx;camera.y=gesture.camera.y+dy;renderCamera()}
  else{
    const left=Math.min(pt.x,gesture.start.x),top=Math.min(pt.y,gesture.start.y),width=Math.abs(dx),height=Math.abs(dy);
    Object.assign(marquee.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});marquee.hidden=false;
    const origin=worldPoint({x:left,y:top}),rect={...origin,w:width/camera.z,h:height/camera.z},next=new Set(gesture.before);
    for(const el of $$('[data-artifact]')){if(el.hidden||el.disabled)continue;const p=position(el.dataset.artifact);if(HorsemenCanvas.insideRect({x:p[0],y:p[1],w:el.offsetWidth,h:el.offsetHeight},rect))next.add(el.dataset.artifact)}
    setSelection(next);
  }
});
function finishPointer(e){
  if(!pointers.has(e.pointerId))return;
  if(gesture?.kind==='move'&&gesture.moved){stopDragFrame();gesture.point=localPoint(e);paintDrag(performance.now(),false);renderPositions()}
  const wasPinch=!!pinch;pointers.delete(e.pointerId);
  if(gesture?.moved||wasPinch)suppressClick=true;
  if(gesture?.kind==='move'&&gesture.moved&&window.HorsemenEditor?.editing())HorsemenEditor.moved(Object.keys(gesture.origins));else saveLayout();
  gesture=null;pinch=null;marquee.hidden=true;canvas.classList.remove('grabbing');
  if(pointers.size){const [id,pt]=[...pointers.entries()][0];gesture={id,kind:'pan',start:pt,camera:{...camera},moved:true}}
}
window.addEventListener('pointerup',finishPointer);window.addEventListener('pointercancel',cancelGesture);
canvas.addEventListener('contextmenu',e=>{if(!world.classList.contains('list'))e.preventDefault()});
canvas.addEventListener('click',e=>{if(e.target.closest('[data-card-toggle]'))return;if(e.isTrusted&&e.detail>0&&suppressClick){e.preventDefault();e.stopImmediatePropagation();suppressClick=false}},true);
canvas.addEventListener('wheel',e=>{
  if(world.classList.contains('list'))return;
  /* Over a table that has more rows or columns than show, the wheel scrolls the table. Ctrl or Cmd still zooms. */
  const sheetArea=!e.ctrlKey&&!e.metaKey&&e.target.closest?.('.canvas-node .sheet-scroll');
  if(sheetArea&&(e.shiftKey||e.deltaX?sheetArea.scrollWidth>sheetArea.clientWidth+1:sheetArea.scrollHeight>sheetArea.clientHeight+1))return;
  e.preventDefault();const factor=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
  if(e.ctrlKey||e.metaKey||e.buttons===4){const p=localPoint(e);zoomAt(camera.z*Math.exp(-e.deltaY*factor*.002),p.x,p.y)}
  else{camera.x-=(e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX)*factor;camera.y-=(e.shiftKey&&!e.deltaX?0:e.deltaY)*factor;renderCamera()}
},{passive:false});
window.addEventListener('keydown',e=>{
  if(e.target.closest('dialog,input,textarea,select,[contenteditable=true]')||world.classList.contains('list'))return;
  if(e.target.closest('video'))return;
  if(e.code==='Space'){if(e.target.closest('button,a')&&(!canvas.contains(e.target)||e.target.closest('.embed-load')))return;/* Space presses a control outside the canvas, and a player button. */e.preventDefault();spaceDown=true;canvas.classList.add('pan-ready');return}
  if(e.key.toLowerCase()==='h'&&!e.ctrlKey&&!e.metaKey){setTool('hand');return}
  if((e.key.toLowerCase()==='v'||e.key==='1')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){setTool('select');return}
  if(e.shiftKey&&e.code==='KeyC'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();collapseAll();return}
  const active=canvas.contains(e.target)||$('.zoom').contains(e.target);if(!active)return;
  if(e.target.closest('.sheet-scroll')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key))return;  // The keys scroll the table.
  if(e.key==='Escape'){e.preventDefault();cancelGesture();setSelection(new Set());setTool('select');return}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();setSelection(new Set($$('[data-artifact]').filter(b=>!b.hidden&&!b.disabled).map(b=>b.dataset.artifact)));return}
  /* Enter opens the selected card. With focus on another card, Enter selects that card first, as a click does. */
  if(e.key==='Enter'&&selected.size===1&&!e.target.closest('a[href],.embed-load')){const focused=e.target.closest('[data-artifact]');if(!focused||selected.has(focused.dataset.artifact)){e.preventDefault();openSelected();return}}
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(d){e.preventDefault();const focused=e.target.closest('[data-artifact]');if(e.altKey&&focused)setSelection(new Set([focused.dataset.artifact]));const movable=[...selected].filter(canMove);if(movable.length){const step=e.altKey?20:e.shiftKey?10:1;for(const id of movable){const p=position(id);setSpot(id,[p[0]+d[0]*step,p[1]+d[1]*step])}renderPositions();if(window.HorsemenEditor?.editing())HorsemenEditor.moved(movable);else saveLayout()}else{camera.x-=d[0]*60;camera.y-=d[1]*60;renderCamera()}return}
  if(e.shiftKey&&e.code==='Digit1'){e.preventDefault();fitCanvas();return}
  if(e.shiftKey&&e.code==='Digit2'){e.preventDefault();fitCanvas(true);return}
  if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')zoomAt(1);else zoomAt(camera.z*(e.key==='-'?1/1.2:1.2))}
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){spaceDown=false;canvas.classList.remove('pan-ready')}});
window.addEventListener('blur',()=>{spaceDown=false;canvas.classList.remove('pan-ready');cancelGesture()});
canvas.dataset.tool='select';
/* Menus: the account menu in the rail and the ⋯ menu in a record. Arrow keys move, Escape closes, a click outside closes. */
const accountMenu=$('#menu'),themeQuery=matchMedia('(prefers-color-scheme: dark)');
const menuButton=menu=>menu===accountMenu?$('#menu-toggle'):$('#peek-more');
const menuItems=menu=>[...menu.querySelectorAll('[role^=menuitem]')].filter(el=>!el.hidden&&!el.closest('[hidden]'));
function toggleMenu(menu,open=menu.hidden){
  if(open&&menu.hidden===false)return;
  menu.hidden=!open;menuButton(menu).setAttribute('aria-expanded',open);
  if(open)(menu.querySelector('[aria-checked=true]')||menuItems(menu)[0])?.focus();
}
function closeMenus(){for(const m of [accountMenu,$('#peek-menu')])if(!m.hidden)toggleMenu(m,false)}
for(const menu of [accountMenu,$('#peek-menu')])menu.addEventListener('keydown',e=>{
  const items=menuItems(menu),at=items.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggleMenu(menu,false);menuButton(menu).focus()}
  else if(['ArrowDown','ArrowUp','ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();e.stopPropagation();const tile=items[at];
    let next=at+(e.key==='ArrowDown'||e.key==='ArrowRight'?1:-1);
    if(tile?.matches('[data-style-choice]')){
      const tiles=[...tile.parentElement.children],index=tiles.indexOf(tile);
      next=at-index+HorsemenThemes.galleryStep(index,e.key,tiles.length);
    }
    items[(next+items.length)%items.length]?.focus();
  }
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();e.stopPropagation();items[e.key==='Home'?0:items.length-1]?.focus()}
  else if(e.key==='Tab')toggleMenu(menu,false);
});
$('#menu-toggle').onclick=()=>{toggleWorkspace(false);toggleMenu(accountMenu)};
document.addEventListener('pointerdown',e=>{
  if(!workspacePop.hidden&&!e.target.closest('.workspace'))toggleWorkspace(false);
  if(!accountMenu.hidden&&!e.target.closest('#menu,#menu-toggle'))toggleMenu(accountMenu,false);
  if(!$('#peek-menu').hidden&&!e.target.closest('#peek-menu,#peek-more'))toggleMenu($('#peek-menu'),false);
});
/* Themes: one choice. The selected tile shows its options: Engraved palettes, or a mode for a theme with light and dark.
   The default (Engraved, System palette, System mode) is not saved, so a later default can change it. */
const T=HorsemenThemes,root=document.documentElement,paletteChoices=[{id:'system',label:'System',note:'Follows this device'},...T.themes];
const modeChoices=[{id:'system',label:'System',icon:'device'},{id:'light',label:'Light',icon:'sun'},{id:'dark',label:'Dark',icon:'moon'}];
const readSaved=key=>{try{return localStorage.getItem(key)}catch{return null}};
const save=(key,value)=>{try{if(value==null)localStorage.removeItem(key);else localStorage.setItem(key,value)}catch{}};
function themePrefs(){return {style:readSaved('horsemen-style'),type:readSaved('horsemen-type'),theme:readSaved('horsemen-theme'),mode:readSaved('horsemen-mode'),prefersDark:themeQuery.matches}}
function applyTheme(choice={}){
  if(choice.style!==undefined){save('horsemen-style',choice.style===T.styles[0].id?null:choice.style);save('horsemen-type',null)}
  if(choice.theme!==undefined)save('horsemen-theme',choice.theme==='system'?null:choice.theme);
  if(choice.mode!==undefined)save('horsemen-mode',choice.mode==='system'?null:choice.mode);
  const prefs=themePrefs(),now=T.attributes(prefs),style=T.styles.find(s=>s.id===now.style);
  root.dataset.style=now.style;root.dataset.mode=now.mode;if(now.theme)root.dataset.theme=now.theme;else delete root.dataset.theme;
  const palette=prefs.theme&&T.resolve(prefs.theme,false)===T.resolve(prefs.theme,true)?now.theme||T.resolve(prefs.theme,false):'system';
  const mode=style.modes.includes(prefs.mode)?prefs.mode:'system';
  for(const b of accountMenu.querySelectorAll('[data-style-choice]'))b.setAttribute('aria-checked',b.dataset.styleChoice===now.style);
  for(const b of accountMenu.querySelectorAll('[data-theme-choice]'))b.setAttribute('aria-checked',b.dataset.themeChoice===palette);
  for(const b of accountMenu.querySelectorAll('[data-mode-choice]'))b.setAttribute('aria-checked',b.dataset.modeChoice===mode);
  /* Previews show the mode that each theme would use now. */
  for(const p of document.querySelectorAll('.theme-preview,.theme-chip')){
    if(p.dataset.style==='engraved')p.dataset.swatch=T.resolve(prefs.theme,prefs.prefersDark);
    else p.dataset.mode=T.resolveMode(p.dataset.style,prefs.mode,prefs.prefersDark);
  }
  $('#palette-row').hidden=!style.palettes;$('#mode-row').hidden=style.palettes||style.modes.length<2;
  const detail=style.palettes?paletteChoices.find(t=>t.id===palette).label:style.modes.length>1?modeChoices.find(m=>m.id===mode).label:'';
  $('#theme-name').textContent=style.label+(detail?' · '+detail:'');
  return now;
}
/* A preview is a small card and a line of text, drawn by the theme's own tokens. */
/* Previews show each theme as it would look now: Engraved in the current palette, others in the current mode. */
function previewAttrs(s){const prefs=themePrefs();return 'data-style="'+s.id+'" '+(s.palettes?'data-swatch="'+T.resolve(prefs.theme,prefs.prefersDark)+'"':'data-mode="'+T.resolveMode(s.id,prefs.mode,prefs.prefersDark)+'"')}
const themePreview=s=>'<span class="theme-preview" '+previewAttrs(s)+' aria-hidden="true"><span class="tp-card"><b class="tp-title"><i></i>Progress</b><span class="tp-line">Invite three operators</span></span></span>';
const themeChip=s=>'<span class="theme-chip" '+previewAttrs(s)+' aria-hidden="true">Aa</span>';
const radio=(attrs,label)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitemradio');for(const [k,v] of Object.entries(attrs))b.dataset[k]=v;b.setAttribute('aria-label',label);return b};
for(const s of T.styles){
  const b=radio({styleChoice:s.id},s.label+': '+s.note);b.className='theme-tile';b.title=s.note;
  b.innerHTML=themePreview(s)+'<span class="tile-name"><span>'+escapeHTML(s.label)+'</span>'+icon('check')+'</span>';
  b.onclick=()=>applyTheme({style:s.id});$('#menu .theme-gallery').append(b);
}
/* Engraved palettes are swatches with their names on hover and for screen readers. */
for(const t of paletteChoices){
  const b=radio({themeChoice:t.id},t.label+': '+t.note);b.title=t.label;
  const chips=t.id==='system'?['bone','ink']:[t.id];
  b.innerHTML='<span class="swatch">'+chips.map(id=>'<span data-swatch="'+id+'"><i></i><i></i></span>').join('')+'</span>';
  b.onclick=()=>applyTheme({style:'engraved',theme:t.id});$('#palette-row').append(b);
}
for(const m of modeChoices){
  const b=radio({modeChoice:m.id},m.id==='system'?'System: follows this device':m.label);
  b.innerHTML=icon(m.icon)+'<span>'+m.label+'</span>';
  b.onclick=()=>applyTheme({mode:m.id});$('#mode-row').append(b);
}
themeQuery.addEventListener('change',()=>applyTheme());applyTheme();

/* Shortcut sheet: from Jump or the ? key. */
const sheet=$('#shortcuts');
function openShortcuts(){closeMenus();if(palette.open)palette.close();if(!sheet.open)sheet.showModal();$('#close-shortcuts').focus()}
$('#close-shortcuts').onclick=()=>sheet.close();
window.addEventListener('keydown',e=>{if(e.key==='?'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('input,textarea,select,[contenteditable=true]')&&!$('#peek').open&&!palette.open){e.preventDefault();sheet.open?sheet.close():openShortcuts()}});

/* Jump: one field that reaches every project, record, view, and theme. */
const palette=$('#palette');let paletteShown=[],paletteAt=0;
const headingIndex=new WeakMap();
function headingCommands(key){
  const record=records[key],cached=headingIndex.get(record);
  if(cached&&cached.source===record.content)return cached.items;
  const parents=[],items=[];
  for(const heading of F.headings(readerText(record))){
    parents.length=heading.level-1;
    const label=HorsemenPreview.plain(heading.text);
    const hint=[titles[key],...parents.filter(Boolean)].join(' › ');
    items.push({group:'Document sections',icon:key,label,hint,searchText:(label+' '+hint).toLocaleLowerCase(),run:()=>{
      openPeek(key,recordOpener(key),null,'document');
      revealHeading($('#peek-content [data-reader-line="'+heading.line+'"]'));
    }});
    parents.push(label);
  }
  headingIndex.set(record,{source:record.content,items});return items;
}
function paletteItems(){
  const items=[],leave=()=>{if($('#peek').open)$('#peek').close()},list=world.classList.contains('list'),one=selected.size===1?[...selected][0]:null;
  if(records.changelog&&!records.changelog.error)items.push({group:'Views',icon:'changelog',label:'Daily changes',hint:'Changelog',run:()=>openDailyChanges(recordOpener('changelog'))});
  for(const key of readable())items.push({group:'Records',icon:key,label:titles[key],hint:names[key],run:()=>openPeek(key,recordOpener(key))});
  for(const key of canvasKeys())if(key!==canvasKey){const board=key!=='home'&&!isRecordKey(key);items.push({group:'Canvases',icon:board?'canvas':key,label:canvasTitle(key)+' canvas',hint:key==='home'?'Records':board?'Board':'Sections',run:()=>{leave();showCanvas(key)}})}
  for(const node of connectionNodes.values())if(node.element&&!node.element.hidden)items.push({group:'Linked documents',icon:kindIcon(node.link.kind),label:node.link.title,hint:node.link.path||node.link.href,run:()=>openArtifact(node.id,node.element)});
  projects.forEach((p,i)=>{if(i!==current)items.push({group:'Projects',icon:'layers',label:p.name,hint:p.repo+(p.root?' / '+p.root:''),run:()=>{leave();pendingLink=null;selectProject(i)}})});
  const canvasOnly=run=>()=>{leave();setView(false);run()};
  items.push({group:'Actions',icon:list?'canvas':'list',label:list?'Show the canvas':'Show the list',hint:'View',run:()=>{leave();setView(!list)}});
  if(one)items.push({group:'Actions',icon:'expand',label:'Open the selected card',hint:'Enter',run:()=>{leave();openSelected()}});
  items.push({group:'Actions',icon:'fit',label:'Fit all cards',hint:'Shift + 1',run:canvasOnly(()=>fitCanvas())},
    {group:'Actions',icon:'select',label:'Select tool',hint:'V',run:canvasOnly(()=>setTool('select'))},
    {group:'Actions',icon:'hand',label:'Hand tool',hint:'H',run:canvasOnly(()=>setTool('hand'))},
    {group:'Actions',icon:'collapse',label:'Collapse all linked branches',hint:'Shift + C',run:()=>{leave();collapseAll()}},
    ...(canvasKey==='home'?[{group:'Actions',icon:'reset',label:'Reset layout',hint:'Canvas',run:canvasOnly(resetLayout)}]:[]),
    {group:'Actions',icon:'keyboard',label:'Keyboard shortcuts',hint:'?',run:openShortcuts},
    {group:'Actions',icon:'refresh',label:'Refresh GitHub',hint:'Scan again',run:()=>{leave();scan()}},
    {group:'Actions',icon:'clear',label:'Clear workspace',hint:copy('Remove the scan from memory','Remove the scan from this tab'),run:()=>{leave();clearWorkspace()}});
  if(hosted&&projects[current])items.push({group:'Actions',icon:'link',label:'Copy link',hint:'Share',run:()=>$('#share-link')?.click()});
  for(const item of window.HorsemenEditor?.actions()||[])items.push({group:'Edit',...item,run:()=>{leave();item.run()}});
  const active=T.styles.find(st=>st.id===root.dataset.style);
  for(const st of T.styles)items.push({group:'Themes',chip:themeChip(st),label:st.label+' theme',hint:st.note,run:()=>applyTheme({style:st.id})});
  if(active.palettes)for(const t of paletteChoices)items.push({group:'Themes',icon:t.id==='system'?'device':t.scheme==='dark'?'moon':'sun',label:'Engraved palette: '+t.label,hint:t.note,run:()=>applyTheme({style:'engraved',theme:t.id})});
  else if(active.modes.length>1)for(const m of modeChoices)items.push({group:'Themes',icon:m.icon,label:m.id==='system'?'System mode':m.label+' mode',hint:m.id==='system'?'Follows this device':active.label,run:()=>applyTheme({mode:m.id})});
  return items;
}
const resultList=$('#palette-list'),jumpInput=$('#palette-input'),jumpBatch=16;
let firstResult=0,endResult=0,selectedResult=null;
function resultRows(start,end){
  const fragment=document.createDocumentFragment();
  for(let i=start;i<end;i++){
    const item=paletteShown[i];
    if(i===firstResult||item.group!==paletteShown[i-1]?.group){
      fragment.append(Object.assign(document.createElement('p'),{className:'navlabel',textContent:item.group}));
    }
    const row=document.createElement('button');
    row.type='button';row.tabIndex=-1;row.id='palette-option-'+i;row.dataset.index=i;
    row.setAttribute('role','option');row.setAttribute('aria-selected','false');
    row.setAttribute('aria-posinset',i+1);row.setAttribute('aria-setsize',paletteShown.length);
    row.innerHTML=(item.chip||icon(item.icon))+'<span>'+escapeHTML(item.label)+'</span><small>'+escapeHTML(item.hint)+'</small>';
    fragment.append(row);
  }
  return fragment;
}
function appendResults(end){
  const next=Math.min(end,paletteShown.length);
  resultList.append(resultRows(endResult,next));endResult=next;
}
function resetResults(start){
  firstResult=endResult=start;
  resultList.replaceChildren();appendResults(start+jumpBatch);
}
function prependResults(){
  const previous=firstResult,anchor=document.getElementById('palette-option-'+previous);
  const top=anchor.getBoundingClientRect().top;
  firstResult=Math.max(0,previous-jumpBatch);
  if(paletteShown[previous].group===paletteShown[previous-1].group)resultList.firstElementChild.remove();
  resultList.prepend(resultRows(firstResult,previous));
  resultList.scrollTop+=anchor.getBoundingClientRect().top-top;
}
function renderPalette(){
  const words=jumpInput.value.toLocaleLowerCase().split(/\s+/).filter(Boolean),items=paletteItems();
  paletteShown=words.length?items.filter(item=>{
    const hay=(item.group+' '+item.label+' '+item.hint).toLocaleLowerCase();
    return words.every(word=>hay.includes(word));
  }):items;
  if(words.length)for(const key of readable()){
    for(const section of headingCommands(key))if(words.every(word=>section.searchText.includes(word)))paletteShown.push(section);
  }
  paletteAt=0;selectedResult=null;resetResults(0);resultList.scrollTop=0;
  $('#palette-clear').hidden=!jumpInput.value;
  if(!paletteShown.length)resultList.append(Object.assign(document.createElement('p'),{className:'palette-empty',textContent:'No results. Try a project, record, or action.'}));
  markPalette(false);
}
function markPalette(scroll=true){
  if(paletteAt===paletteShown.length-1&&paletteAt>=endResult)resetResults(Math.max(0,paletteShown.length-jumpBatch));
  else if(paletteAt===0&&firstResult>0)resetResults(0);
  else if(paletteAt<firstResult)prependResults();
  else if(paletteAt>=endResult&&paletteShown.length)appendResults(endResult+jumpBatch);
  selectedResult?.setAttribute('aria-selected','false');
  selectedResult=document.getElementById('palette-option-'+paletteAt);
  if(!selectedResult){jumpInput.removeAttribute('aria-activedescendant');return}
  selectedResult.setAttribute('aria-selected','true');jumpInput.setAttribute('aria-activedescendant',selectedResult.id);
  if(scroll)selectedResult.scrollIntoView({block:'nearest'});
}
resultList.onscroll=()=>{
  if(firstResult>0&&resultList.scrollTop<1)prependResults();
  else if(endResult<paletteShown.length&&resultList.scrollHeight-resultList.clientHeight-resultList.scrollTop<100)appendResults(endResult+jumpBatch);
};
resultList.onclick=e=>{
  const row=e.target.closest('[role=option]');
  if(row){const item=paletteShown[Number(row.dataset.index)];palette.close();item.run()}
};
resultList.onpointermove=e=>{
  const row=e.target.closest('[role=option]');
  if(row&&Number(row.dataset.index)!==paletteAt){paletteAt=Number(row.dataset.index);markPalette(false)}
};
$('#palette-clear').onclick=()=>{jumpInput.value='';renderPalette();jumpInput.focus()};
$('#palette-close').onclick=()=>palette.close();
function openPalette(){if(palette.open)return;closeMenus();if(sheet.open)sheet.close();$('#palette-input').value='';paletteAt=0;renderPalette();palette.showModal();$('#palette-input').focus()}
$('#jump').onclick=openPalette;$('#palette-input').oninput=()=>{paletteAt=0;renderPalette()};
$('#palette-input').onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();palette.close();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(paletteShown.length){paletteAt=(paletteAt+(e.key==='ArrowDown'?1:-1)+paletteShown.length)%paletteShown.length;markPalette()}}
  else if(e.key==='Enter'){e.preventDefault();const item=paletteShown[paletteAt];if(item){palette.close();item.run()}}
};

window.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();if(palette.open)palette.close();else openPalette()}},true);
if(/Mac|iPhone|iPad/.test(navigator.platform))$('#jump-key').textContent='⌘ K';

new ResizeObserver(()=>{drawWires();renderCardToggles()}).observe(world);
renderPositions();fitCanvas();


async function boot(){
  try{
    const state=await api('/api/status');
    if(['ready','partial'].includes(state.phase)){
      projects=state.projects.sort((a,b)=>a.repo.localeCompare(b.repo)||a.root.localeCompare(b.root));renderProjects();
      showStatus(state,' · Last scan '+new Date(state.finished_at).toLocaleTimeString());scanning(false);
      if(projects.length){await selectProject(Math.max(0,pendingLink?projects.findIndex(linkMatches):0));return}
    }
    await scan();
  }catch(e){$('#scan-status').textContent=e.message;document.body.dataset.state='error';scanning(false)}
}
/* Hosted mode: the background check of the saved discovery index finished. */
document.addEventListener('horsemen:projects',event=>{
  const state=event.detail;if(!['ready','partial'].includes(state.phase))return;
  /* The background check can find a new commit of the open project before its own check does. Then the open project reloads too. */
  const open=shownProject&&projects[current]?.id===shownProject?projects[current]:null;
  receiveProjects(state.projects);
  showStatus(state,' · Checked '+new Date(state.finished_at).toLocaleTimeString());
  const now=open&&projects[current]?.id===open.id?projects[current]:null;
  if(now&&now.revision!==open.revision)reloadOpen(now);
});
/* Hosted mode: an open project moved to a new commit. Reload it, but never under an open record. */
function reloadOpen(next){
  const reload=()=>{if(projects[current]?.id!==next.id)return;selectProject(current);showToast('Updated to commit '+next.revision.slice(0,7)+'.')};
  if($('#peek').open){showToast('A new commit is ready. It loads when you close this record.');$('#peek').addEventListener('close',reload,{once:true})}else reload();
}
document.addEventListener('horsemen:updated',event=>{
  const next=event.detail,index=projects.findIndex(p=>p.id===next.id);if(index<0)return;
  projects[index]={...projects[index],...next};if(index!==current)return;
  reloadOpen(next);
});
/* Phone: Fit would shrink canvas cards below reading size, so the list comes first. The canvas stays one tap away. */
if(matchMedia('(max-width: 640px)').matches)setView(true);
boot();
