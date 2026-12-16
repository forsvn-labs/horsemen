Press.mountChrome('home')
const { workspace, products } = Press.DATA
const $ = selector => document.querySelector(selector)
const escapeText = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
$('.stamp').textContent = 'Master key  /  @' + (workspace.owner || workspace.name)
$('h1').textContent = workspace.name
const mission = Press.sections(workspace.vision,2).find(s => /mission|manifesto/i.test(s.title))
$('.identity p').textContent = Press.plain(mission?.body || workspace.vision)
$('#morning').href = Press.href('gazette')

const symbols = {
  gazette: '<path d="M5 5h16v13q0 2-2 2H5q-3 0-3-3V9h3v8M8 9h10M8 13h4v4H8zM15 13h3m-3 4h3"/>',
  manifesto: '<path d="M4 8V5q0-2 2-2h13q2 0 2 2v2h-4M6 3q2 0 2 2v13q0 3-3 3h11q2 0 2-3V5q0-2 1-2M8 16H3v3q0 2 2 2M11 8h4m-4 4h4"/>',
  diary: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18M11 8h6M11 11h4"/>',
  blueprint: '<path d="M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15"/>',
  magazine: '<path d="M5 3h15v16H5zM2 6v16h15M8 7h9M8 16l4-5 2 2 3-2"/>'
}
const closets = products.map((p,i) => {
  const days = Press.diary(p)
  const date = days[0]?.date
  const shipped = days.find(day => !Press.empty(day.shipped))
  const text = Press.plain(shipped?.shipped || days[0]?.extra || 'No headline yet').replace(/^[-•] /,'')
  const headline = text.match(/^.*?[.!?](?=\s|$)/)?.[0] || text
  return {p, date:date || '', headline, blocked:!Press.empty(days[0]?.blocked),
    issue:shipped && Press.itemId(p.id,'gazette',shipped.date), number:String(i+1).padStart(2,'0')}
})
// Home uses ?open. A ?p link would keep the shared keyring scoped after closing.
let active = new URLSearchParams(location.search).get('open') || Press.current()?.id
if (Press.productId) location.replace(Press.home(active))
$('#start').onclick = () => Press.goNext('home')

function preview(p, mirror = false) {
  const shot = Press.shotFor(p, '') || Press.shotFor(p, '', 'phone')
  const image = p.images?.find(path => !/icon|favicon|logo/i.test(path)) || p.images?.[0]
  const title = escapeText(shot?.title || p.name)
  const shell = Press.terminal(p)
  const frame = mirror ? 'mirror' : 'window'
  if (shot || image) {
    const photo = `<img loading="lazy" src="${escapeText(shot?.src || Press.image(image))}" alt="${title}">`
    const link = mirror && shot && /^https?:\/\//i.test(shot.url)
    return `<span class="${frame} ${shot?.kind || 'art'}">${link
      ? `<a href="${escapeText(shot.url)}" title="${title}" target="_blank" rel="noopener">${photo}<span>${title} ↗</span></a>`
      : photo}</span>`
  }
  if (shell) return `<span class="${frame} terminal"><code>${escapeText(shell)}</code></span>`
  return mirror ? '<span class="mirror plain">Choose a publication below.</span>' : ''
}
const wall = $('#wall')
function renderFooter() {
  const next = Press.queue('home')[0]
  const [pid, medium] = next?.split(':') || []
  const product = Press.product(active) || Press.product(pid) || products[0]
  const following = Press.MEDIA[(Press.MEDIA.findIndex(m => m.id === medium) + 1) % Press.MEDIA.length]
  $('footer').innerHTML = `<strong>Continue reading</strong>
    ${next ? `<a href="${Press.href(medium,pid)}#${encodeURIComponent(next)}">Next unread · ${escapeText(Press.product(pid).name)} · ${Press.MEDIA.find(m=>m.id===medium).name} →</a>` : 'You are current.'}
    ${product ? `<a href="${Press.href(following.id, product.id)}">${escapeText(product.name)} · ${following.name} ↗</a>` : ''}`
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function firstVisit() {
  try {
    const key = 'press.home.unlocked'
    if (sessionStorage.getItem(key)) return false
    sessionStorage.setItem(key, '1')
    return !reduced.matches
  } catch { return false }
}

function badge(m, previous) {
  const old = previous?.find(item => item.id === m.id)?.count
  const roll = !reduced.matches && old != null && old !== m.count
  return `<span class="digit${roll?' roll':''}"><span data-old="${old ?? ''}">${m.count}</span></span>`
}

function render() {
  const before = new Map()
  if (!reduced.matches) {
    for (const el of wall.querySelectorAll('article')) before.set(el.id, el.getBoundingClientRect())
  }
  const today = new Date()
  const midnight = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())
  let total = 0
  for (const c of closets) {
    const read = c.issue && Press.isRead(c.issue)
    c.change = c.media && c.read !== read ? (read ? 'marked' : 'unmarked') : ''
    c.read = read
    c.previous = c.media
    c.media = Press.MEDIA.map(m => ({...m, count:Press.unread(c.p,m.id)}))
    c.count = c.media.reduce((n,m)=>n+m.count,0)
    total += c.count
  }
  $('output').textContent = total ? 'You are ' + total + (total===1?' item':' items') + ' behind' : '✓ You are current'
  $('#all').disabled = !total
  $('#start').hidden = !total
  renderFooter()
  const order = $('select').value
  const list = closets.filter(c => $('#needs').ariaPressed !== 'true' || c.blocked)
  list.sort((a,b) => (order==='date' ? b.date.localeCompare(a.date) : order==='count' ? b.count-a.count : 0) || a.p.name.localeCompare(b.p.name))
  $('sup').textContent = list.length
  wall.innerHTML = list.map(({p,date,headline,blocked,number,media,issue,count,previous,change})=>{
    const age = (midnight-Date.parse(date))/86400000
    const state = age<3?'Fresh':age<14?'Aging':'Dusty'
    const when = Number.isFinite(age) ? new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' · '+state : 'Undated'
    const paint = /^#[a-f0-9]{6}$/i.test(p.color) ? p.color : '#506056'
    const name = escapeText(p.name)
    const open = active===p.id
    return `<article id="closet-${escapeText(p.id)}" class="${open?'open':''}" style="--paint:${paint}">
    <div class="panel">
    <button class="door" aria-label="Open ${name} · ${count} unread · ${escapeText(headline)}" data-id="${escapeText(p.id)}" aria-expanded="${open}" aria-controls="inside${number}" ${open?'inert':''}>
      <span class="hardware"><b>${number}</b><span class="lock" aria-hidden="true"></span></span>
      ${preview(p)}
      <span class="ticket"><strong>${name}</strong>
        <span class="headline ${change}" title="${escapeText(headline)}">${issue && Press.isRead(issue)?'<s>'+escapeText(headline)+'</s>':escapeText(headline)}</span>
        <small>${blocked?'<em title="Needs me" aria-label="Needs me">◆</em>':''}${when}</small>
      </span>
      <span class="badges">${media.map(m=>`<span title="${m.name}" aria-label="${m.name}, ${m.count} unread"><svg viewBox="0 0 24 24" aria-hidden="true">${symbols[m.id]}</svg>${badge(m,previous)}</span>`).join('')}</span>
    </button>
    ${issue ? `<button class="read" id="${escapeText(issue)}" aria-label="${Press.isRead(issue)?'Read':'Mark read'} · ${name} headline" title="${Press.isRead(issue)?'Mark headline unread':'Mark headline read'}" aria-pressed="${Press.isRead(issue)}" data-issue="${escapeText(issue)}" ${open?'inert':''}>${Press.isRead(issue)?'✓ Read':'Mark read'}</button>` : ''}
    </div>
    <div class="inside" id="inside${number}" ${open?'':'inert'}>
      <button class="close" aria-label="Close ${name}"><strong ${open?'data-vt="product-name"':''}>${name}</strong><span>×</span></button>
      ${preview(p,true)}
      ${media.map((m,i)=>`<a style="--step:${i*22}ms" class="shelf" href="${Press.href(m.id,p.id)}" title="${m.reads}"><i class="${m.id}" aria-hidden="true"></i><span>${m.name}<small>${m.reads}</small></span><b aria-label="${m.count} unread">${badge(m,previous)}</b></a>`).join('')}
    </div></article>`
  }).join('') || '<p>No closets here.</p>'
  if (!before.size) return
  for (const el of wall.querySelectorAll('article')) {
    const start = before.get(el.id)
    if (!start) continue
    const end = el.getBoundingClientRect()
    const x = start.left - end.left, y = start.top - end.top
    if (x || y) el.animate([{transform:`translate(${x}px,${y}px)`}, {transform:'none'}],
      {duration:300,easing:getComputedStyle(el).getPropertyValue('--press-ease').trim()})
  }
}
function toggle(article, open) {
  const door = article.querySelector('.door')
  article.classList.toggle('open',open)
  const title = article.querySelector('.close strong')
  if (open) title.dataset.vt = 'product-name'
  else delete title.dataset.vt
  door.setAttribute('aria-expanded',open)
  door.inert = open
  article.querySelector('.read')?.toggleAttribute('inert',open)
  article.querySelector('.inside').inert = !open
  active = open ? door.dataset.id : null
  renderFooter()
  history.replaceState(null,'',Press.home(active))
  const target = open ? article.querySelector('.close') : door
  target.focus({preventScroll:true})
  article.scrollIntoView({block:'nearest'})
}
wall.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  if (button.matches('.read')) {
    const issue = button.dataset.issue
    Press.toggleRead(issue)
    wall.querySelector('[data-issue="' + CSS.escape(issue) + '"]')?.focus()
    return
  }
  const current = $('.open')
  if (current) toggle(current,false)
  if (button.matches('.door')) toggle(button.closest('article'),true)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.target.closest('.press-switch')) $('.open .close')?.click()
})
$('#needs').onclick = event => {
  event.currentTarget.ariaPressed = String(event.currentTarget.ariaPressed !== 'true')
  if (event.currentTarget.ariaPressed === 'true' && !closets.find(c => c.p.id === active)?.blocked) {
    active = null
    history.replaceState(null,'', Press.home())
  }
  render()
}
$('select').onchange = render
$('#all').onclick = () => {
  Press.markAll(products.flatMap(p=>Press.MEDIA.flatMap(m=>Press.items(p,m.id))))
}
document.addEventListener('press:read',render)
render()
if (!Press.productId && firstVisit()) {
  const columns = getComputedStyle(wall).gridTemplateColumns.split(' ').length
  $('.master').classList.add('unlock')
  wall.querySelectorAll('.panel').forEach((panel, i) => {
    // Sweep by column, including later rows. Last reflection ends at 880 ms.
    const delay = columns > 1 ? (i % columns) * 240 / (columns - 1) : Math.min(i, 3) * 80
    panel.style.setProperty('--delay', delay + 'ms')
    panel.classList.add('unlock')
    panel.addEventListener('animationend', event => {
      if (event.target === panel) panel.classList.remove('unlock')
    })
  })
}
if (!Press.productId && $('.open')) toggle($('.open'),true)
// A history restore can retain the in-memory Press store from before the visit.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload()
})
