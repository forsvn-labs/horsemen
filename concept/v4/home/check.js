// Run with agent-browser eval --stdin < check.js in an isolated home page session.
(() => {
  const check = (ok, reason) => { if (!ok) throw Error(reason) }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const doors = () => [...document.querySelectorAll('.door')]
  const ids = () => doors().map(d => d.dataset.id)
  const count = p => Press.MEDIA.reduce((n,m) => n + Press.unread(p,m.id), 0)
  const products = Press.DATA.products
  check(document.documentElement.scrollWidth <= innerWidth, 'overflow')
  check(doors().length === products.length, 'missing closets')
  check(ids().every((id,i,a) => !i || count(Press.product(a[i-1])) >= count(Press.product(id))), 'order')
  const deep = new URLSearchParams(location.search).get('open')
  check(document.querySelector('#start') && document.querySelector('#morning').getAttribute('href') === Press.href('gazette'), 'hero')
  if (deep) check(document.querySelector('.open .door')?.dataset.id === deep, 'deep link')
  for (const door of doors()) {
    if (!door.closest('.open')) door.click()
    const article = door.closest('article')
    check(document.querySelectorAll('[data-vt="product-name"]').length === 1 && article.querySelector('.close [data-vt]')?.textContent === Press.product(door.dataset.id).name, 'open title')
    const p = Press.product(door.dataset.id)
    check(article.id === 'closet-'+p.id && document.activeElement === article.querySelector('.close'), 'open focus or anchor')
    check(location.search === new URL(Press.home(p.id),location.href).search, 'closet URL')
    const bounds = article.getBoundingClientRect()
    if (innerWidth <= 720 && innerHeight >= 700) check(bounds.top >= 48 && bounds.bottom <= document.querySelector('.press-tabs').getBoundingClientRect().top, 'tabs cover closet')
    check(document.documentElement.scrollWidth <= innerWidth, 'open overflow')
    const shot = Press.shotFor(p,'') || Press.shotFor(p,'','phone')
    if (shot) check(door.querySelector('img') && article.querySelector('.mirror a').href === shot.url, 'shot')
    else if (!p.images?.length && Press.terminal(p)) check(door.querySelector('code'), 'terminal')
    const links = article.querySelectorAll('.shelf')
    Press.MEDIA.forEach((m,i) => check(links[i].textContent.includes(m.reads) && +links[i].querySelector('b').textContent === Press.unread(p,m.id), 'shelf'))
    Press.MEDIA.forEach((m,i) => check(links[i].getAttribute('href') === Press.href(m.id,door.dataset.id), m.id))
    if (door === doors()[0]) document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
    else article.querySelector('.close').click()
    check(!document.querySelector('[data-vt]'), 'closed title')
    check(document.activeElement === door && !article.matches('.open'), 'return focus')
  }
  const sort = document.querySelector('select')
  for (const option of ['name','date']) {
    sort.value = option
    sort.dispatchEvent(new Event('change'))
    if (calm) check(!document.querySelector('#wall').getAnimations({subtree:true}).some(a=>a.effect.target.matches('article')), 'reduced sort')
    const keys = ids().map(id => option === 'name' ? Press.product(id).name : Press.diary(Press.product(id))[0]?.date || '')
    check(keys.every((v,i) => !i || (option === 'name' ? keys[i-1].localeCompare(v)<=0 : keys[i-1]>=v)), option)
  }
  document.querySelector('#needs').click()
  check(ids().length === products.filter(p=>!Press.empty(Press.diary(p)[0]?.blocked)).length,'blocked')
  document.querySelector('#needs').click()
  const issue = document.querySelector(".read")?.dataset.issue
  if (issue) {
    const before = Press.isRead(issue)
    document.querySelector(".read").click()
    check(!!document.querySelector('.badges .roll') === !calm, 'count roll')
    check(Press.isRead(issue) !== before, "headline")
    document.querySelector("[data-issue="+CSS.escape(issue)+"]").click()
  }
  const total = products.reduce((n,p)=>n+count(p),0)
  if (total) {
    document.querySelector('#all').click()
    check(document.querySelector('output').textContent.includes('current'), 'current')
    document.querySelector('.press-toast.on button').click()
    check(products.reduce((n,p)=>n+count(p),0) === total,'undo')
  }
  return {width:innerWidth, closets:ids().length,total}
})()
