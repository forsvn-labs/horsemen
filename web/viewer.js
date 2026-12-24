/* Workspace catalogue. The only inputs are the reader's current scan and the URL. */
(async function () {
  'use strict';
  const C = HorsemenCatalog, M = HorsemenMarkdown, esc = M.escapeHTML;
  const $ = s => document.querySelector(s);
  const main = $('#catalog'), params = new URLSearchParams(location.search);
  const [owner, target] = location.pathname.split('/').filter(Boolean);
  const workspace = target?.startsWith('~') ? `${owner.toLowerCase()}/${target.slice(1)}` : '';
  const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
  const titles = {vision:'Vision',progress:'Diary',anatomy:'Anatomy',binary:'Binary',design:'Design',
    features:'Features',readme:'Readme',changelog:'Changelog',decisions:'Decisions'};
  const descriptions = {
    vision:'Who we serve and the promise we make.', progress:'What shipped, what changed and what’s next.',
    anatomy:'Trace connections, tools and accounts.', binary:'Find originals and check access.',
    design:'Color, typography and interaction rules.', features:'Try each task, step by step.',
    readme:'Set up the product and get started.', changelog:'Check releases and their proof.', decisions:'Review the choices behind the work.'
  };
  const arrow = '<svg class="arrow" aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 12H21M13 4L21 12 13 20"/></svg>';
  const api = window.HorsemenHostedCatalog || localReader();
  const directory = new Map([['/', 'Workspaces']]);
  const workspaceURL = key => '/' + key.replace('/', '/~');
  const url = (p, key, anchor = '') => {
    const q = new URLSearchParams();
    if (key) q.set('record', key);
    if (api.anonymous) q.set('view', 'public');
    if (p.local_only && !p.shared) q.set('local',p.id);
    return '/' + p.repo + (q.size ? '?' + q : '') + (anchor ? '#' + encodeURIComponent(anchor) : '');
  };
  const recordLink = (p,k,label = titles[k],cls = '') =>
    `<a class="${cls}" data-record="${k}" href="${esc(url(p,k))}">${label}</a>`;
  const date = (value,options = {day:'numeric',month:'short',year:'numeric'}) =>
    value ? new Date(value).toLocaleDateString('en-GB',{...options,timeZone:'UTC'}) : 'Unknown';
  const heading = (title,extra = '') => `<div class="heading"><h2>${title}</h2><small>${extra}</small></div>`;
  const join = items => items.filter(Boolean).join('');
  const {plain,hasList} = C;
  const mission = r => plain(C.section(r?.content,'our-mission') || r?.content?.replace(/^#[^\n]*\n/,'').trim().split('\n\n')[0]);
  const notice = msg => `<p role="status">${esc(msg)}</p>`;
  const unavailable = () => notice('Workspace or product unavailable. Check membership and access, then refresh.');

  function localReader() {
    const headers = {'X-Horsemen-Session':$('meta[name=horsemen-session]').content};
    async function get(path, method = 'GET') {
      const response = await fetch('/api/' + path, {headers,method,cache:'no-store'});
      if (!response.ok) throw Error((await response.json()).error || 'Read failed.');
      return response;
    }
    return {
      login:'Local',
      async scan() {
        await get('scan','POST');
        for (;;) {
          const state = await (await get('status')).json();
          if (state.phase !== 'scanning') return state;
          await new Promise(resolve => setTimeout(resolve,120));
        }
      },
      async load(p) { return (await (await get('project?id=' + p.id)).json()).records; },
      async image(p,link) { return URL.createObjectURL(await (await get(`image?id=${p.id}&link=${link.id}`)).blob()); }
    };
  }

  // Keep local record links inside the product. Other links stay pinned to the source.
  function markup(p,r,text,inline = false) {
    const tmp = document.createElement('template');
    tmp.innerHTML = (inline ? M.inline : M.render)(text || '',r?.url);
    for (const a of tmp.content.querySelectorAll('a')) {
      const dest = new URL(a.href);
      const root = `/${p.repo}/blob/${p.revision}/`;
      const at = dest.origin === 'https://github.com' && dest.pathname.startsWith(root) && C.recordAt(dest.pathname.slice(root.length));
      const key = titles[at] ? at : null;
      if (key) {
        a.href = url(p,key) + dest.hash;
        a.removeAttribute('target');
      } else if (p.local_only && dest.href.startsWith(`https://github.com/${p.repo}/blob/`)) {
        a.replaceWith(a.textContent);
      }
    }
    for (const h of tmp.content.querySelectorAll('h2,h3,h4,h5,h6')) h.id = C.slug(h.textContent);
    return tmp.innerHTML;
  }
  // A field is one line of text in `tag`, or a list with its own layout.
  function field(p,r,text,tag = '') {
    if (hasList(text)) return `<div class="prose">${markup(p,r,text)}</div>`;
    const line = markup(p,r,text || (tag ? 'Unknown' : ''),true);
    return tag ? `<${tag}>${line}</${tag}>` : line;
  }
  function later(p,r,{next,blocked}) {
    const part = (name,text) => `${name}:` + (hasList(text) ? `\n\n${text}\n\n` : ` ${text || 'Unknown'}\n`);
    const html = markup(p,r,part('Next',next) + part('Blocked',blocked));
    return hasList(next) || hasList(blocked) ? `<div class="prose">${html}</div>` : html;
  }
  const inks = [
    '<path d="M10 90A80 80 0 0 1 53 19L53 5 90 42 77 55 60 48 60 60 90 90Z"/><circle cx="62" cy="31" r="4.4" fill="var(--color-paper)"/><path d="M10 90 42 58V90Z" fill="var(--color-paper)"/>',
    '<path d="M8 85 50 12V85ZM50 85 92 12V85Z"/>',
    '<path d="M10 37H30L75 10V90L30 63H10ZM83 31Q100 50 83 69Z"/>',
    '<path fill-rule="evenodd" d="M12 12H88V88H12ZM32 68H68V32H32Z"/><circle cx="50" cy="50" r="12"/>',
    '<path d="M18 10H56a32 32 0 1 1 0 64H40L18 96Z"/><circle cx="55" cy="42" r="12" fill="var(--product)"/>',
    '<circle cx="30" cy="30" r="20"/><circle cx="70" cy="70" r="20"/><path d="M50 10H90V50ZM10 50H50V90Z"/>'
  ];
  function palette(p) {
    const color = p.product.color;
    const channels = color.slice(1).match(/../g).map(h => parseInt(h,16)/255)
      .map(c => c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
    const light = channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
    return `--product:${color};--contrast:${light > .18 ? 'var(--color-ink)' : 'var(--color-paper)'}`;
  }
  function mark(p) {
    const id = p.product.id;
    const index = ['horsemen','conquistador','loa','nook','proof','studio'].indexOf(id);
    const symbol = inks[index] || inks[1 + Array.from(id).reduce((a,c) => a*31 % 65536 + c.charCodeAt(0),0) % 5];
    return `<svg class="mark" style="${palette(p)}" aria-hidden="true" viewBox="0 0 100 100">${symbol}</svg>`;
  }
  function trail(master,p) {
    const href = workspaceURL(master.owner + '/' + master.id);
    $('.trail').innerHTML = `<a data-workspace href="${esc(href)}">${esc(master.name)}</a>` +
      (p ? `<a href="${esc(url(p))}">${esc(p.name)}</a>` : '');
    directory.set(href,master.name);
  }

  function home(groups,shared) {
    main.innerHTML = `<section class="intro wall banner"><div><h1>Workspaces</h1><p>See what shipped, what’s blocked and which product needs you next.</p></div></section>` +
      join([...groups].sort().map(([key,items]) => {
        const w = items[0]?.product.workspace || shared.shared;
        return `<a class="workspace-row" data-workspace href="${esc(workspaceURL(key))}"><h2>${esc(w.name)}</h2>
          <span>${esc(w.owner)} · ${items.length} product${items.length === 1 ? '' : 's'}</span>${arrow}</a>`;
      })) + (!groups.size ? notice('No workspaces found. Run horsemen in a master folder and check the committed product memberships.') : '');
  }

  // A failed repository can be rescanned without refetching its siblings' pinned diaries.
  const summaries = new Map();
  async function row(p) {
    const key = p.id + '@' + p.revision;
    if (summaries.has(key)) return summaries.get(key);
    try {
      const records = await api.load(p,true);
      const result = {p,progress:records.progress,...C.summary(records)};
      if (!result.error) summaries.set(key,result);
      return result;
    } catch (e) {
      return {p,state:'unavailable',error:e.message,latest:{},days:[],blocked:null};
    }
  }
  function productRow(item) {
    const {p,state,blocked,latest,coverage,error} = item;
    if (error) return `<div class="error-row">${esc(p.name)} · Unavailable. ${esc(error)} <button data-retry="${p.id}">Retry</button></div>`;
    const legacy = state === 'legacy';
    const status = legacy ? 'Legacy' : blocked ? 'Blocked' : blocked === null ? 'Blocker unknown' : date(latest.date);
    const excerpt = legacy ? 'Run horsemen migrate' : plain(latest.shipped) || 'No diary entry';
    return `<a class="product-row" href="${esc(url(p))}">${mark(p)}
      <div class="summary"><h3>${esc(p.name)}</h3><span class="${blocked ? 'flag' : ''}">${status}</span>
      <p>${esc(excerpt)}</p>${legacy ? '' : `<small>${blocked === false ? '' : date(latest.date) + ' · '}Next: ${esc(plain(latest.next) || 'Unknown')}${blocked ? ` · Blocked: ${esc(plain(latest.blocked))}` : ''}</small>`}
      ${p.local_only ? '<small>Local only</small>' : ''}</div><div class="meter">${!legacy ? `<span>${coverage} / 8</span><span class="bars" aria-hidden="true">${'<i></i>'.repeat(coverage)}${'<i class="empty"></i>'.repeat(8-coverage)}</span>` : ''}
      ${legacy ? '' : `<small>${state}</small>`}</div>${arrow}</a>`;
  }
  function feed(items) {
    const entries = items.flatMap(({p,progress,days}) => days.slice(0,12).map(day => ({p,progress,day})))
      .sort((a,b) => b.day.date.localeCompare(a.day.date)).slice(0,12);
    return heading('Activity',entries.length ? date(entries[0].day.date,{month:'long',year:'numeric'}) : '') +
      (join(entries.map(({p,progress,day}) => `<article class="activity">${mark(p)}<div>
        <a href="${esc(url(p,'progress',day.date))}"><b>${esc(p.name)}</b><time>${date(day.date,{day:'numeric',month:'short'})}</time></a>
        <p>${esc(plain(day.shipped) || 'Unknown')}</p>${field(p,progress,day.proof)}</div></article>`)) || notice('No diary entries yet.'));
  }
  async function workspacePage(items,shared,missing) {
    const master = shared?.shared || items[0].product.workspace;
    const records = shared ? await api.load(shared) : {};
    document.title = `${master.name} · Horsemen`;
    const summary = mission(records.vision);
    const links = ['vision','anatomy','binary'].filter(k => records[k]).map(k => recordLink(shared,k));
    main.innerHTML = `<section class="intro wall banner"><div><h1>${esc(master.name)}</h1>
      <p>${esc(summary || master.owner)}</p><div class="shared">${join(links)}</div></div></section>
      <div class="columns"><section>${heading('Products','Record coverage')}<div id="rows" aria-live="polite">${notice('Reading diaries…')}</div></section><aside></aside></div>`;
    const rows = [], queue = [...items];
    async function read() { while (queue.length) rows.push(await row(queue.shift())); }
    await Promise.all(Array.from({length:4},read));
    const storage = 'horsemen.filter:' + api.login + ':' + workspace;
    let filter = 'all';
    try { filter = sessionStorage.getItem(storage) || filter; } catch {}
    const filters = {all:'All',blocked:'Blocked',missing:'Missing records'};
    const matches = item => filter === 'blocked' ? item.blocked : filter === 'missing' ? ['missing','incomplete'].includes(item.state) : true;
    function render() {
      rows.sort((a,b) => Number(!!b.blocked)-Number(!!a.blocked) || (b.latest.date || '').localeCompare(a.latest.date || '') || a.p.product.id.localeCompare(b.p.product.id));
      const selected = rows.filter(matches);
      const totals = ['v3','legacy','incomplete','missing'].map(state => `${rows.filter(r => r.state === state).length} ${state}`);
      $('#rows').innerHTML = `<div class="filters">${join(Object.entries(filters).map(([id,text]) =>
        `<button data-filter="${id}" aria-pressed="${id === filter}">${text}${id === 'blocked' ? ' ' + rows.filter(r => r.blocked).length : ''}</button>`))}</div>` +
        (join(selected.map(productRow)) || notice('No matching products.')) +
        join(missing.map(p => notice(`${p.name} · Unavailable. ${p.unavailable}`))) + `<small class="totals">${totals.join(' · ')}</small>`;
      $('aside').innerHTML = feed(selected);
    }
    render();
    $('#rows').onclick = async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.filter) {
        filter = b.dataset.filter;
        try { sessionStorage.setItem(storage,filter); } catch {}
        render();
        $(`[data-filter="${filter}"]`).focus({preventScroll:true});
      } else {
        const i = rows.findIndex(r => r.p.id === b.dataset.retry);
        const previous = rows[i];
        b.disabled = true;
        const result = await row(previous.p);
        rows[rows.indexOf(previous)] = result;
        render();
      }
    };
  }

  function overview(p,records,summary,keys) {
    const {latest,state,coverage} = summary;
    return `<section class="hero" style="${palette(p)}"><div><h1>${esc(p.name)}</h1>
      <p>${esc(mission(records.vision))}</p>${records.vision ? recordLink(p,'vision','Read the vision' + arrow,'btn') : ''}</div>${mark(p)}</section>
      ${state === 'incomplete' || state === 'missing' ? notice(`${state === 'missing' ? 'Missing records' : 'Incomplete records'}. Run horsemen init --product with the child path in your workspace.`) : ''}
      <div class="handoff"><section><h3>${recordLink(p,'progress',latest.date ? date(latest.date) : 'Diary')}</h3>
      <p>${esc(plain(latest.shipped) || 'Unknown')}</p>${field(p,records.progress,latest.proof)}</section>
      <section><h3>Up next</h3><p>${esc(plain(latest.next) || 'Unknown')}</p></section>
      <section><h3>${summary.blocked ? '<span class="flag">Blocked</span>' : 'Blocked'}</h3><p>${esc(plain(latest.blocked) || 'Unknown')}</p></section></div>
      ${heading('Records',`${coverage === null ? 'Unavailable' : coverage + ' / 8'}${p.local_only ? ' · Local only' : ''}`)}
      <div class="record-grid">${join(keys.map(k => {
        const info = `<div><h3>${titles[k]}</h3><p>${descriptions[k]}</p></div><small>${C.files[k]}</small>`;
        return records[k] ? recordLink(p,k,info + arrow) : `<div>${info} Missing</div>`;
      }))}</div>`;
  }

  function diary(p,r,summary) {
    const {days,latest} = summary;
    if (!days.length) return `<div class="prose">${markup(p,r,r.content)}</div>`;
    const months = [...new Set(days.map(d => d.date.slice(0,7)))];
    return `<div class="diary columns"><section><label>Browse months <select id="months">${join(months.map(m =>
      `<option value="${m}">${date(m+'-01',{month:'long',year:'numeric'})}</option>`))}</select></label>
      ${join(days.map(d => `<article class="day" id="${d.date}" data-label="${esc(plain(d.shipped))}"><time datetime="${d.date}"><b>${d.date.slice(-2)}</b>${date(d.date,{weekday:'long'})}</time>
        <div>${hasList(d.shipped) ? `<h2>Shipped</h2><div class="outcomes">${field(p,r,d.shipped)}</div>` : field(p,r,d.shipped,'h2')}
        ${d['for people'] ? field(p,r,d['for people'],'p') : ''}
        ${d !== latest ? later(p,r,d) : ''}
        ${field(p,r,d.proof)}${d.more ? `<div class="prose">${markup(p,r,d.more)}</div>` : ''}</div></article>`))}</section>
      <aside><section><h2>Up next</h2>${field(p,r,latest.next,'p')}</section>
      <h2>Waiting on</h2>${field(p,r,latest.blocked,'p')}</aside></div>`;
  }
  function features(p,r) {
    const tasks = C.tasks(r.content);
    if (!tasks.length) return `<div class="prose">${markup(p,r,r.content)}</div>`;
    return `<div class="tools"><div>${markup(p,r,C.section(r.content,'start'))}</div>
      <input type="search" id="tasks" aria-label="Search tasks" placeholder="Search tasks"></div>` +
      join(tasks.map(t => `<article class="task" id="${esc(t.id)}"><div class="prose"><h2>${esc(t.title)}</h2>${markup(p,r,t.body)}</div></article>`)) +
      '<p hidden id="no-tasks">No tasks match this search.</p>';
  }

  function binary(p,r) {
    const assets = C.assets(r.content);
    const names = {drive:'Google Drive',figma:'Figma',miro:'Miro',dropbox:'Dropbox',onedrive:'OneDrive',pencil:'Pencil',excalidraw:'Excalidraw',doop:'Doop'};
    main.insertAdjacentHTML('beforeend',`<div class="tools"><input type="search" id="assets" aria-label="Search assets" placeholder="Search assets">
      <button class="btn light" aria-pressed="false" data-stale>Show stale (${assets.filter(a => a.state === 'Stale').length})</button></div>
      <div class="columns binary"><section id="stores"></section><aside></aside></div>`);
    let stale = false, selected = hash();
    function render() {
      const q = $('#assets').value.toLowerCase().trim().split(/\s+/);
      const filtered = assets.filter(a => (!stale || a.state === 'Stale') &&
        q.every(term => (JSON.stringify(a) + names[a.store]).toLowerCase().includes(term)));
      const current = filtered.find(a => a.ids.includes(selected)) || filtered[0];
      const storeName = a => Object.hasOwn(names,a.store) ? names[a.store] : a.store || 'Unknown';
      $('#stores').innerHTML = join([...new Set(filtered.map(storeName))].map(store => {
        const list = filtered.filter(a => storeName(a) === store);
        return heading(esc(store),list.length + (list.length === 1 ? ' asset' : ' assets')) +
          join(list.map(a => `<button class="asset" data-id="${esc(a.id)}" aria-pressed="${current === a}">
            <span class="stamp">${esc((a.kind || '?').slice(0,1).toUpperCase())}</span>
            <span><b>${esc(a.title || a.id)}</b><small>${esc(a.kind || 'Unknown')}</small></span><span>${esc(a.owner || 'Unknown')}</span>
            <span class="${a.state === 'Stale' ? 'warn' : ''}">${a.state}<small>${esc(a.verified || 'Unknown')}</small></span>${arrow}</button>`));
      })) || notice(assets.length ? 'No assets match this filter.' : 'No assets recorded.');
      const panel = $('.binary aside');
      panel.hidden = !current;
      if (!current) return;
      const a = current, link = C.original(a), recipe = C.recipe(a);
      panel.innerHTML = `<h2>${esc(a.title || a.id)}</h2><p>${esc(a.purpose || '')}</p>
        <dl>${join(Object.entries({Store:storeName(a),Kind:a.kind,Owner:a.owner,Account:a.account,Access:a.access,
          [a.state]:a.verified,Revision:a.revision}).map(([label,value]) => `<div><dt>${label}</dt><dd>${esc(value || 'Unknown')}</dd></div>`))}</dl>
        <p>${markup(p,r,a['used by'],true)}</p><h3>How agents fetch</h3><p>${esc(recipe)}</p>
        <button data-copy class="btn light">Copy recipe</button> ${link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open original${arrow}</a>` : ''}`;
      $('[data-copy]').onclick = async e => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(recipe); b.textContent = 'Copied'; }
        catch { b.textContent = 'Select the recipe above to copy'; }
      };
    }
    $('#stores').onclick = e => {
      const b = e.target.closest('.asset');
      if (!b) return;
      selected = b.dataset.id;
      history.replaceState(null,'','#' + encodeURIComponent(selected));
      render();
      if (matchMedia('(max-width:900px)').matches) $('.binary aside').scrollIntoView();
      else $('.asset[aria-pressed=true]').focus({preventScroll:true});
    };
    $('[data-stale]').onclick = e => {
      stale = !stale;
      e.currentTarget.setAttribute('aria-pressed',stale);
      e.currentTarget.textContent = stale ? 'Show all' : 'Show stale';
      render();
    };
    $('#assets').oninput = render;
    render();
    if (selected && matchMedia('(max-width:900px)').matches) $('.binary aside').scrollIntoView();
  }

  async function product(p) {
    trail(p.shared || p.product.workspace,p.shared ? null : p);
    const records = await api.load(p);
    const summary = C.summary(records);
    if (summary.state === 'legacy') {
      main.innerHTML = `<div class="title"><h1>${esc(p.name)}</h1></div><h2>Legacy records</h2>
        <p>Run <code>horsemen migrate</code> in the master folder to preview migration.</p>`;
      return;
    }
    const keys = p.shared ? ['vision','anatomy','binary'].filter(k => records[k]) : [...C.keys,...(records.decisions ? ['decisions'] : [])];
    const key = keys.includes(params.get('record')) ? params.get('record') : '';
    const r = records[key];
    document.title = `${key ? titles[key] + ' · ' : ''}${p.name} · Horsemen`;
    if (p.shared && !key) { location.replace(url(p)); return; }
    main.innerHTML = '<nav aria-label="Records">' + recordLink(p,'','Overview') +
      join(keys.filter(k => records[k]).map(k => recordLink(p,k))) + '</nav>';
    const active = $(`nav [data-record="${key}"]`);
    active?.setAttribute('aria-current','page');
    if (active && $('nav').scrollWidth > $('nav').clientWidth) $('nav').scrollLeft = Math.max(0,active.offsetLeft - 100);
    for (const k of keys) if (records[k]) directory.set(url(p,k),titles[k]);
    if (!key) {
      if (summary.error) main.insertAdjacentHTML('beforeend',notice(summary.error + ' Refresh to retry.'));
      main.insertAdjacentHTML('beforeend',overview(p,records,summary,keys));
      return;
    }
    const source = !p.working_copy && r?.url ? `<a class="btn light" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Open ${C.files[key]}${arrow}</a>` : '';
    main.insertAdjacentHTML('beforeend',`<div class="title"><h1>${key === 'binary' ? 'Binary map' : titles[key]}</h1>${source}</div>`);
    if (!r || r.error) {
      main.insertAdjacentHTML('beforeend',notice(r?.error || 'Record missing.') + '<button class="btn">Retry</button>');
      $('#catalog button').onclick = () => location.reload();
      return;
    }
    if (key === 'binary') return binary(p,r);
    let body;
    if (key === 'progress') body = diary(p,r,summary);
    else if (key === 'features') body = features(p,r);
    else {
      const content = r.content.replace(/^---\r?\n[^]*?\n---\r?\n/,'').replace(/^# .*\n/,'');
      body = `<article class="prose ${key}">${markup(p,r,content)}</article>`;
    }
    main.insertAdjacentHTML('beforeend',body);
    const months = $('#months');
    if (months) {
      months.value = (summary.days.find(d => d.date === hash()) || summary.latest).date.slice(0,7);
      months.onchange = () => {
        for (const day of main.querySelectorAll('.day')) day.hidden = !day.id.startsWith(months.value);
      };
      months.onchange();
    }
    if (key === 'anatomy') {
      const article = $('.anatomy');
      const diagrams = [...article.querySelectorAll('figure.diagram')];
      if (diagrams.length) {
        const section = article.querySelector('#how-it-connects');
        if (section && section.nextElementSibling === diagrams[0]) article.prepend(section,...diagrams);
        else article.prepend(...diagrams);
      }
    }
    if ($('#tasks')) {
      const tasks = [...main.querySelectorAll('.task')];
      for (const task of tasks) {
        const example = task.querySelector('.md-image, pre');
        if (!example) continue;
        const parent = example.parentElement;
        const preview = document.createElement('div');
        preview.className = 'preview';
        preview.append(example);
        task.prepend(preview);
        if (parent.textContent.trim() === 'Example:') parent.remove();
      }
      $('#tasks').oninput = e => {
        for (const task of tasks) task.hidden = !task.textContent.toLowerCase().includes(e.target.value.toLowerCase().trim());
        $('#no-tasks').hidden = tasks.some(t => !t.hidden);
      };
    }
    for (const h of main.querySelectorAll('article [id], article[id]')) directory.set(url(p,key,h.id),h.dataset.label || h.querySelector('h2')?.textContent || h.textContent.slice(0,100));
    const loadImage = link => api.image(p,link);
    if (p.private && !p.working_copy) {
      for (const span of main.querySelectorAll('.md-image')) {
        const button = document.createElement('button');
        button.className = 'btn';
        button.textContent = 'Load screenshot';
        span.before(button);
        span.dataset.state = 'private';
        button.onclick = () => {
          delete span.dataset.state;
          HorsemenMedia.hydrate(span.parentElement,{links:r.connections,loadImage});
          button.remove();
        };
      }
    }
    HorsemenMedia.hydrate(main,{links:r.connections,loadImage});
    if (hash()) document.getElementById(hash())?.scrollIntoView();
  }

  const dialog = $('#search'), input = $('#search input');
  function search() {
    const q = input.value.trim().toLowerCase();
    $('#search div').innerHTML = join([...directory].filter(([,label]) => label.toLowerCase().includes(q))
      .map(([path,label]) => `<a href="${esc(path)}">${esc(label)}</a>`)) || notice('No matches.');
  }
  input.oninput = search;
  $('#jump').onclick = () => { input.value = ''; search(); dialog.showModal(); input.focus(); };
  document.addEventListener('keydown',e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#jump').click(); }
    if (e.key === 'Escape') $('#account').open = false;
  });
  $('#account summary').textContent = api.login;
  $('#menu').innerHTML = '<a href="/">Workspaces</a><button>Refresh</button>';
  $('#menu button').onclick = () => location.reload();
  api.menu?.($('#menu')).catch(() => $('#menu').insertAdjacentHTML('beforeend',notice('Refresh to check access.')));
  window.addEventListener('pageshow',e => { if (e.persisted) location.reload(); });
  async function show({projects,issues}) {
    const groups = C.groups(projects), shared = projects.find(p => p.shared);
    if (shared) {
      const key = `${shared.shared.owner.toLowerCase()}/${shared.shared.id}`;
      if (!groups.has(key)) groups.set(key,[]);
    }
    for (const [key,items] of groups) {
      directory.set(workspaceURL(key),items[0]?.product.workspace.name || shared.name);
      if (key === workspace || target && items.some(p => p.repo.toLowerCase() === `${owner}/${target}`.toLowerCase())) {
        for (const p of items) directory.set(url(p),p.name);
      }
    }
    if (!owner) home(groups,shared);
    else if (workspace && groups.has(workspace)) {
      if (params.has('record') && shared) await product(shared);
      else await workspacePage(groups.get(workspace),shared,projects.filter(p => p.unavailable));
    } else {
      const match = projects.find(p => C.membership(p) && p.repo.toLowerCase() === `${owner}/${target}`.toLowerCase() &&
        (params.has('local') ? p.local_only && params.get('local') === p.id : !p.local_only));
      if (match) await product(match);
      else main.innerHTML = unavailable();
    }
    for (const issue of issues) {
      const panel = document.createElement('div');
      panel.className = 'error-row';
      const named = message => (issue.repo ? issue.repo + ': ' : '') + message;
      panel.innerHTML = `<span role="status">${esc(named(issue.message))}</span> <button data-rescan>Retry</button>`;
      const button = panel.querySelector('button');
      button.onclick = async () => {
        if (!api.retry || !issue.repo) return location.reload();
        button.disabled = true;
        try { await show(await api.retry(issue.repo)); }
        catch (e) {
          panel.querySelector('span').textContent = named(e.message);
          button.disabled = false;
        }
      };
      main.append(panel);
    }
  }
  try {
    // The saved discovery appears at once; the fresh one replaces it only if it differs.
    const same = (a,b) => JSON.stringify([a.projects,a.issues]) === JSON.stringify([b.projects,b.issues]);
    const quick = await api.cached?.().catch(() => null);
    if (quick) await show(quick);
    const fresh = await api.scan();
    if (!quick || !same(quick,fresh)) await show(fresh);
  } catch (e) {
    main.innerHTML = notice(e.message + ' Refresh to retry.');
  }
})();
