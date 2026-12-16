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
let active = new URLSearchParams(location.search).get('open') || Press.current()?.id
let undo
const wall = $('#wall')
function render() {
  const today = new Date()
  const midnight = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())
  let total = 0
  for (const c of closets) {
    c.media = Press.MEDIA.map(m => ({...m, count:Press.unread(c.p,m.id)}))
    c.count = c.media.reduce((n,m)=>n+m.count,0)
    total += c.count
  }
  $('output').textContent = total ? 'You are ' + total + (total===1?' item':' items') + ' behind' : '✓ You are current'
  $('#all').textContent = undo ? 'Undo mark all' : 'Mark all read'
  $('#all').disabled = !total && !undo
  const order = $('select').value
  const list = closets.filter(c => $('#needs').ariaPressed !== 'true' || c.blocked)
  list.sort((a,b) => (order==='date' ? b.date.localeCompare(a.date) : order==='count' ? b.count-a.count : 0) || a.p.name.localeCompare(b.p.name))
  $('sup').textContent = list.length
  wall.innerHTML = list.map(({p,date,headline,blocked,number,media,issue})=>{
    const age = (midnight-Date.parse(date))/86400000
    const state = age<3?'Fresh':age<14?'Aging':'Dusty'
    const when = Number.isFinite(age) ? new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' · '+state : 'Undated'
    const paint = /^#[a-f0-9]{6}$/i.test(p.color) ? p.color : '#506056'
    const name = escapeText(p.name)
    const open = active===p.id
    return `<article class="${open?'open':''}" style="--paint:${paint}">
    <button class="door" data-id="${escapeText(p.id)}" aria-expanded="${open}" aria-controls="inside${number}" ${open?'inert':''}>
      <span class="hardware"><b>${number}</b><i></i></span>
      <span class="ticket"><strong>${name}</strong>
        <span class="headline" title="${escapeText(headline)}">${issue && Press.isRead(issue)?'<s>'+escapeText(headline)+'</s>':escapeText(headline)}</span>
        <small>${blocked?'<em title="Needs me" aria-label="Needs me">◆</em>':''}${when}</small>
      </span>
      <span class="lock" aria-hidden="true"></span>
      <span class="badges">${media.map(m=>`<span title="${m.name}" aria-label="${m.name}, ${m.count} unread"><svg viewBox="0 0 24 24" aria-hidden="true">${symbols[m.id]}</svg>${m.count}</span>`).join('')}</span>
    </button>
    ${issue ? `<button class="read" aria-label="Mark ${name} headline read" title="${Press.isRead(issue)?'Mark headline unread':'Mark headline read'}" aria-pressed="${Press.isRead(issue)}" data-issue="${escapeText(issue)}" ${open?'inert':''}>✓</button>` : ''}
    <div class="inside" id="inside${number}" ${open?'':'inert'}>
      <button class="close" aria-label="Close ${name}">${name}<span>×</span></button>
      ${media.map(m=>`<a href="${Press.href(m.id,p.id)}" title="${m.reads}"><i class="${m.id}" aria-hidden="true"></i>${m.name}<b aria-label="${m.count} unread">${m.count}</b></a>`).join('')}
    </div></article>`
  }).join('') || '<p>No closets here.</p>'
}
function toggle(article, open) {
  const door = article.querySelector('.door')
  article.classList.toggle('open',open)
  door.setAttribute('aria-expanded',open)
  door.inert = open
  article.querySelector('.read')?.toggleAttribute('inert',open)
  article.querySelector('.inside').inert = !open
  active = open ? door.dataset.id : null
  ;(open ? article.querySelector('.close') : door).focus({preventScroll:true})
}
wall.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  if (button.matches('.read')) {
    const issue = button.dataset.issue
    undo = null
    Press.toggleRead(issue)
    wall.querySelector('[data-issue="' + CSS.escape(issue) + '"]')?.focus()
    return
  }
  const current = $('.open')
  if (current) toggle(current,false)
  if (button.matches('.door')) toggle(button.parentNode,true)
  const url = new URL(location.href)
  if (active) url.searchParams.set('open',active)
  else url.searchParams.delete('open')
  history.replaceState(null,'',url)
})
wall.addEventListener('keydown',event=>{
  if (event.key==='Escape') event.target.closest('.open')?.querySelector('.close').click()
})
$('#needs').onclick = event => {
  event.currentTarget.ariaPressed = String(event.currentTarget.ariaPressed !== 'true')
  render()
}
$('select').onchange = render
$('#all').onclick = () => {
  if (undo) {
    const ids = undo
    undo = null
    Press.markAll(ids,false)
  } else {
    undo = products.flatMap(p=>Press.MEDIA.flatMap(m=>Press.items(p,m.id))).filter(id=>!Press.isRead(id))
    Press.markAll(undo)
  }
}
document.addEventListener('press:read',render)
render()
$('.open')?.scrollIntoView({block:'nearest'})
// A history restore can retain the in-memory Press store from before the visit.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload()
})
