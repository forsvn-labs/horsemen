'use strict';
/* Catch-up home (Option C, map + change overlay; docs/product/catch-up.md). This file draws; web/catchup.js holds the rules.
   - The Since control and Mark caught up in the header. The anchor lives in browser storage per project and moves only
     on Mark caught up. With no visit marked, 7 days.
   - A change plate under each core record card on Home: a "changed since" stamp and the signal changes with evidence links.
   - The change rail: Waiting on you, the Decisions ledger, and the folded line. In List view (a phone opens in it) the
     rail blocks move into the list: Waiting on you first, then the records, then Decisions and the folded line.
   It uses app.js globals (a classic script): projects, current, records, canvasKey, world, api, openPeek, recordOpener,
   showToast, icon, escapeHTML, renderPositions, fitCanvas, cardOf. */
(function () {
  const C = window.HorsemenCatchup;
  if (!C || typeof world === 'undefined') return;  // app.js did not load: there is no map to draw on.
  const CORE = ['vision', 'progress', 'usage', 'structure'];
  const NAMES = { vision: 'VISION', progress: 'PROGRESS', usage: 'USAGE', structure: 'ANATOMY' };
  const PLATE_ITEMS = 3;
  const $ = s => document.querySelector(s);
  const esc = s => escapeHTML(String(s ?? ''));
  const store = C.store((() => { try { return window.localStorage; } catch { return null; } })());
  const bar = $('#catchup-bar'), select = $('#since'), commitField = $('#since-commit'), markButton = $('#caught-up');
  const rail = $('#change-rail'), top = $('#catchup-top'), bottom = $('#catchup-bottom'), stage = $('.stage');
  const plates = new Map(), responses = new Map();
  let state = null, briefing = null, failure = null, run = 0, shifts = {}, fitted = null, since = '';

  const project = () => projects[current] || null;
  const home = () => !!project() && canvasKey === 'home' && document.body.dataset.state === 'ready';
  const listMode = () => world.classList.contains('list');
  const link = (l, extra = '') => `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer"${l.path ? ` data-diff-path="${esc(l.path)}"` : ''}${extra}>${esc(l.label)}</a>`;
  const recordTag = key => key && NAMES[key] ? `<span class="record-tag ${key}">${icon(key)}${NAMES[key]}</span>` : '';
  const when = iso => iso ? `<time datetime="${esc(String(iso).slice(0, 10))}">${esc(C.shortDate(iso))}</time>` : '';
  const meta = parts => `<p class="catchup-meta">${parts.filter(Boolean).map(p => `<span>${p}</span>`).join('')}</p>`;

  /* ---------------------------------------------------------------- the header control */
  function renderBar() {
    const p = project(), show = home();
    bar.hidden = !show;
    if (!show || !state) return;
    const visit = select.querySelector('option[value=visit]');
    visit.textContent = state.visit ? 'Last visit · ' + C.shortDate(state.visit.at) : 'Last visit (none yet)';
    const choice = C.anchor(state.choice, { visit: state.visit, commit: state.commit }).choice;
    select.value = state.choice === 'visit' ? 'visit' : choice;
    commitField.closest('label').hidden = select.value !== 'commit';
    if (select.value === 'commit' && document.activeElement !== commitField) commitField.value = state.commit || '';
    markButton.disabled = !briefing || !!briefing.blocked || !!failure || !p?.revision || p.working_copy;
  }
  select.addEventListener('change', () => {
    const p = project(); if (!p) return;
    if (select.value === 'commit') { commitField.closest('label').hidden = false; commitField.focus(); if (!C.anchor('commit', { commit: commitField.value }).sha) return; }
    state = store.write(C.storageKey(p), { ...state, choice: select.value, commit: select.value === 'commit' ? commitField.value.trim() : state.commit });
    load();
  });
  bar.addEventListener('submit', e => {
    e.preventDefault();
    const p = project(), value = commitField.value.trim();
    if (!p) return;
    if (!/^[0-9a-f]{7,40}$/i.test(value)) { showToast('Enter a commit SHA: 7 to 40 letters 0-9 and a-f.'); commitField.focus(); return; }
    state = store.write(C.storageKey(p), { ...state, choice: 'commit', commit: value.toLowerCase() });
    load();
  });
  markButton.addEventListener('click', () => {
    const p = project(); if (!p || !p.revision) return;
    state = store.write(C.storageKey(p), { ...state, choice: 'visit', visit: { at: new Date().toISOString().slice(0, 19) + 'Z', sha: p.revision } });
    showToast(store.persistent ? 'Caught up at commit ' + p.revision.slice(0, 7) + '. New changes show on your next visit.'
      : 'Caught up for this tab. Browser storage is off, so the next visit starts at 7 days.');
    load();
  });

  /* ---------------------------------------------------------------- loading */
  function load() {
    const p = project(), mine = ++run;
    briefing = null; failure = null;
    if (!p || document.body.dataset.state !== 'ready') { clear(); return; }
    state = store.read(C.storageKey(p));
    const now = Math.floor(Date.now() / 60000) * 60000, anchor = C.anchor(state.choice, { visit: state.visit, commit: state.commit, now });
    since = anchor.label;
    const query = '/api/changes?id=' + encodeURIComponent(p.id) + (anchor.sha ? '&sha=' + anchor.sha : '') + (anchor.since ? '&since=' + encodeURIComponent(anchor.since) : '');
    const key = p.id + '|' + p.revision + '|' + query;
    renderBar(); render(anchor);
    const request = responses.get(key) || api(query);
    responses.set(key, request);
    request.then(data => {
      if (mine !== run) return;
      const base = 'https://github.com/' + p.repo + '/blob/' + p.revision + '/' + (p.root ? p.root.split('/').map(encodeURIComponent).join('/') + '/' : '');
      const now = Object.fromEntries([...CORE, 'decisions'].map(k => [k, typeof records[k]?.content === 'string' ? records[k].content : null]));
      briefing = C.build({ repo: p.repo, base, now, changes: data });
      if (data.anchor?.date) since = C.shortDate(data.anchor.date);
      renderBar(); render(anchor);
    }, error => {
      responses.delete(key);
      if (mine !== run) return;
      failure = error.message || 'Changes could not be read.';
      renderBar(); render(anchor);
    });
  }
  function clear() {
    run++; briefing = null; failure = null; state = null; shifts = {}; fitted = null;
    for (const plate of plates.values()) plate.remove();
    plates.clear(); top.replaceChildren(); bottom.replaceChildren();
    rail.hidden = true; bar.hidden = true; stage.classList.remove('has-rail');
  }

  /* ---------------------------------------------------------------- the change rail */
  function render(anchor) {
    relocate();
    const show = home();
    rail.hidden = !show || listMode(); stage.classList.toggle('has-rail', show && !listMode());
    top.hidden = bottom.hidden = !show;
    if (!show) { for (const plate of plates.values()) plate.hidden = true; return; }
    const p = project();
    if (!briefing && !failure) {
      top.innerHTML = `<p class="catchup-summary" role="status">Reading changes since ${esc(anchor.label.replace(/^Last visit · /, ''))}…</p>`;
      bottom.replaceChildren(); renderPlates(); return;
    }
    if (failure) {
      top.innerHTML = `<p class="catchup-note" role="status">${icon('warning')}<span>Changes are not available. ${esc(failure)}</span></p>` + waitingHTML(C.build({ repo: p.repo, base: '', now: { progress: records.progress?.content ?? null, decisions: records.decisions?.content ?? null }, changes: { open: { items: [], error: 'not read' } } }), true);
      bottom.innerHTML = decisionsHTML(null); renderPlates(); return;
    }
    const b = briefing, changed = CORE.filter(k => b.records[k]?.changed).length, cores = CORE.filter(k => b.records[k]).length;
    const notes = [anchor.note, ...b.notes].filter(Boolean).map(n => `<p class="catchup-note">${icon('warning')}<span>${esc(n)}</span></p>`).join('');
    const summary = b.blocked ? `<p class="catchup-note" role="status">${icon('warning')}<span>${esc(b.blocked)}</span></p>`
      : `<p class="catchup-summary" role="status">${b.empty ? `Nothing changed since ${esc(since)}.` : `Since ${esc(since)}: ${changed} of ${cores} records changed${b.direction ? ', including the direction' : ''}.`}</p>`;
    top.innerHTML = summary + notes + waitingHTML(b);
    bottom.innerHTML = b.blocked ? '' : decisionsHTML(b) + foldedHTML(b);
    for (const button of top.querySelectorAll('[data-open-record]')) button.onclick = () => openPeek(button.dataset.openRecord, button);
    for (const button of bottom.querySelectorAll('[data-open-record]')) button.onclick = () => openPeek(button.dataset.openRecord, button);
    renderPlates(); hashDiffLinks(rail.parentNode);
  }
  function waitingHTML(b, partial = false) {
    const rows = b.waiting.map(w => {
      if (w.kind === 'decision') return `<li class="catchup-item"><p class="catchup-title">${esc(w.title)}</p>${meta(['<span class="state-tag">Decision Open</span>', when(w.date), w.by ? 'Asked by ' + esc(w.by) : '', recordTag(w.record), ...w.links.map(l => link(l))])}</li>`;
      if (w.kind === 'review') return `<li class="catchup-item"><p class="catchup-title">${esc(w.title)}</p>${meta([recordTag('progress'), w.by ? 'By ' + esc(w.by) : '', ...w.links.map(l => link(l))])}</li>`;
      return `<li class="catchup-item"><p class="catchup-title">${esc(w.title)}</p>${meta([recordTag('progress'), 'Next action', '<button type="button" class="link-btn" data-open-record="progress">PROGRESS record</button>'])}</li>`;
    }).join('');
    const notes = partial ? '' : b.waitingNotes.map(n => `<p class="catchup-quiet">${esc(n)}</p>`).join('');
    return `<section class="catchup-section waiting" aria-labelledby="catchup-waiting"><header><h2 id="catchup-waiting">Waiting on you</h2><span class="catchup-count">${esc(C.plural(b.waiting.length, 'item'))}</span></header>`
      + (rows ? `<ol class="catchup-list">${rows}</ol>` : '<p class="catchup-quiet">Nothing waits on you.</p>') + notes + '</section>';
  }
  function decisionsHTML(b) {
    const file = records.decisions && !records.decisions.error ? records.decisions : null;
    let body;
    if (!file) body = '<p class="catchup-quiet">No DECISIONS.md yet. Add one line for each decision: date, decision, why, who decided, and a link to the discussion.</p>';
    else if (!b) body = '<p class="catchup-quiet"><button type="button" class="link-btn" data-open-record="decisions">Open DECISIONS.md</button></p>';
    else if (!b.decisions.length) body = `<p class="catchup-quiet">No new decisions since ${esc(since)}. <button type="button" class="link-btn" data-open-record="decisions">Open DECISIONS.md</button></p>`;
    else body = '<ol class="catchup-list">' + b.decisions.map(d => `<li class="catchup-item decision"><p class="catchup-title">${esc(d.decision)}${d.open ? ' <span class="state-tag">Open</span>' : ''}${d.status === 'changed' ? ' <span class="state-tag quiet">Changed</span>' : ''}</p>`
      + (d.why ? `<p class="catchup-why">Why: ${esc(d.why)}</p>` : '') + meta([when(d.date), 'By ' + esc(d.by), ...d.links.map(l => link(l)), recordTag(d.record)]) + '</li>').join('') + '</ol>';
    const malformed = b?.malformed ? `<p class="catchup-quiet">${esc(C.plural(b.malformed, 'line'))} in DECISIONS.md ${b.malformed === 1 ? 'does' : 'do'} not follow the format. Run horsemen check.</p>` : '';
    const count = b && file ? `<span class="catchup-count">${esc(b.decisions.length + ' since ' + since)}</span>` : '';
    return `<section class="catchup-section decisions" aria-labelledby="catchup-decisions"><header><h2 id="catchup-decisions">Decisions</h2>${count}</header>${body}${malformed}</section>`;
  }
  function foldedHTML(b) {
    const f = b.folded, items = f.list.map(c => `<li>${when(c.date)} <span class="folded-title">${esc(c.title)}</span>${meta([c.by ? esc(c.by) : '', link({ label: c.sha.slice(0, 7), href: c.url })])}</li>`).join('');
    const prs = f.merged.map(pr => `<li>${when(pr.merged_at)} <span class="folded-title">${esc(pr.title)}</span>${meta(['Merged, not in PROGRESS', pr.author ? 'By ' + esc(pr.author) : '', link({ label: 'PR #' + pr.number, href: pr.url })])}</li>`).join('');
    const more = f.more ? `<p class="catchup-quiet">${esc(C.plural(f.more, 'older commit'))} not listed.</p>` : '';
    const count = f.commits + f.merged.length;
    const details = count ? `<details class="folded-details"><summary>Show ${esc(f.commits ? C.plural(f.commits, 'commit') : '')}${f.commits && f.merged.length ? ' and ' : ''}${esc(f.merged.length ? C.plural(f.merged.length, 'merged PR') : '')}</summary>${prs ? `<ol class="folded-list">${prs}</ol>` : ''}${items ? `<ol class="folded-list">${items}</ol>` : ''}${more}</details>` : '';
    return `<section class="catchup-section folded" aria-label="Other changes"><p class="folded-line">${esc(f.text)}</p>${details}</section>`;
  }

  /* ---------------------------------------------------------------- the plates under the record cards */
  function itemHTML(item) {
    let text;
    if (item.before && item.after) text = `${item.section ? `“${esc(item.section)}” ` : ''}changed from <del>${esc(item.before)}</del> → <strong>${esc(item.after)}</strong>`;
    else if (item.after) text = `${item.section ? `“${esc(item.section)}”: ` : ''}added <strong>${esc(item.after)}</strong>`;
    else if (item.before) text = `${item.section ? `“${esc(item.section)}”: ` : ''}removed <del>${esc(item.before)}</del>`;
    else text = esc(({ ship: 'Shipped: ', next: 'Next action: ', blocker: 'New blocker: ', open: 'Open: ' })[item.kind] || '') + `<strong>${esc(item.text)}</strong>`;
    return `<li><p class="change-line">${when(item.date)} ${text}</p>${meta([item.by ? 'By ' + esc(item.by) : '', ...item.links.map(l => link(l))])}</li>`;
  }
  function plateHTML(key, r) {
    if (!r) return '';
    if (r.error) return `<p class="plate-stamp quiet">${esc(r.error)}</p>`;
    if (!r.changed) return `<p class="plate-stamp quiet">No change since ${esc(since)}</p>`;
    const stamp = `<p class="plate-stamp"><span class="stamp-dot" aria-hidden="true"></span>${esc(r.stamp.label)}${r.stamp.date ? ' · ' + esc(C.shortDate(r.stamp.date)) : ''}</p>`;
    if (!r.items.length) return stamp + `<p class="catchup-quiet">Edits outside the signal rules. They fold into other commits.</p>`;
    const shown = r.items.slice(0, PLATE_ITEMS), rest = r.items.length - shown.length;
    return stamp + `<ol class="change-items">${shown.map(itemHTML).join('')}</ol>` + (rest ? `<p class="catchup-quiet">${esc(C.plural(rest, 'more change'))} in ${link(r.items[0].links.find(l => l.path) || r.items[0].links[0])}</p>` : '');
  }
  function renderPlates() {
    const show = home() && (briefing || failure);
    for (const key of CORE) {
      const card = cardOf(key), r = briefing && !briefing.blocked ? briefing.records[key] : null;
      let plate = plates.get(key);
      if (!show || !card || card.hidden || !r) { if (plate) plate.hidden = true; continue; }
      if (!plate) {
        plate = document.createElement('div'); plate.className = 'change-plate ' + key; plate.dataset.plate = key; plate.setAttribute('role', 'group');
        plates.set(key, plate);
      }
      if (plate.previousElementSibling !== card) card.after(plate);
      plate.setAttribute('aria-label', (r.changed ? 'Changes to ' : 'No changes to ') + NAMES[key] + ' since ' + since);
      plate.classList.toggle('signal', !!r.stamp?.signal); plate.classList.toggle('quiet', !r.changed);
      plate.innerHTML = plateHTML(key, r); plate.hidden = false;
    }
    hashDiffLinks(world);
    place(true);
    if (show && briefing && fitted !== project()?.id && !listMode()) { fitted = project()?.id; frame(); }
  }
  /* Plates sit under their cards. Cards without a saved place move down so plates do not cover the next row. */
  function place(relayout = false) {
    if (listMode()) return;
    for (const [key, plate] of plates) {
      const card = cardOf(key);
      if (plate.hidden || !card) continue;
      plate.style.left = card.style.left; plate.style.top = (parseFloat(card.style.top) + card.offsetHeight - 1) + 'px';
      plate.style.width = card.offsetWidth + 'px'; plate.style.translate = card.style.translate || '';
    }
    if (!relayout) return;
    const height = key => { const plate = plates.get(key); return plate && !plate.hidden ? plate.offsetHeight + 16 : 0; };
    const first = Math.max(height('vision'), height('progress')), second = first + Math.max(height('usage'), height('structure'));
    const next = { usage: first, structure: first, readme: second, changelog: second, 'design-doc': second, 'taste-doc': second, decisions: second };
    if (JSON.stringify(next) !== JSON.stringify(shifts)) { shifts = next; renderPositions(); }
  }
  /* Show the map at reading size: fit its width, at most 100%, from the top. Fit (Shift 1) still shows everything. */
  function frame() {
    const cards = [...world.querySelectorAll('.card[data-artifact]:not(.canvas-node)')].filter(el => !el.hidden);
    if (!cards.length) return;
    const left = Math.min(...cards.map(el => position(el.dataset.artifact)[0])), right = Math.max(...cards.map(el => position(el.dataset.artifact)[0] + el.offsetWidth));
    const topY = Math.min(...cards.map(el => position(el.dataset.artifact)[1]));
    const z = Math.max(.6, Math.min(1, (canvas.clientWidth - 60) / Math.max(1, right - left)));
    camera = { x: (canvas.clientWidth - (right - left) * z) / 2 - left * z, y: 28 - topY * z, z };
    renderCamera();
  }
  function follow(id, translate) { const plate = plates.get(id); if (plate) plate.style.translate = translate; }
  const shift = key => (home() && shifts[key]) || 0;

  /* GitHub compare pages anchor each file at #diff-<SHA-256 of its path>. */
  function hashDiffLinks(scope) {
    if (!crypto?.subtle) return;
    for (const a of scope.querySelectorAll('a[data-diff-path]:not([data-hashed])')) {
      a.dataset.hashed = '1';
      if (!a.href.includes('/compare/')) continue;
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(a.dataset.diffPath)).then(d => {
        a.href = a.href.split('#')[0] + '#diff-' + [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
      }, () => {});
    }
  }

  /* List view: the rail blocks join the list. Canvas view: they go back to the rail. */
  function relocate() {
    if (listMode()) {
      if (world.firstElementChild !== top) world.prepend(top);
      const supporters = world.querySelector('.supporters');
      if (supporters && supporters.previousElementSibling !== bottom) supporters.before(bottom);
    } else if (top.parentNode !== rail) rail.append(top, bottom);
  }
  function sync() {
    renderBar();
    if (state) render(C.anchor(state.choice, { visit: state.visit, commit: state.commit }));
    else { rail.hidden = true; stage.classList.remove('has-rail'); top.hidden = bottom.hidden = true; }
  }

  /* The canvas does not start a drag or a selection on a plate or the rail blocks in the list. */
  world.addEventListener('pointerdown', e => { if (e.target.closest('.change-plate,.catchup-top,.catchup-bottom')) e.stopPropagation(); }, true);

  window.HorsemenCatchupView = { load, clear, sync, place, follow, shift, get briefing() { return briefing; } };
  if (document.body.dataset.state === 'ready') load();
})();
