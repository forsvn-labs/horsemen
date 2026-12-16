// Run with agent-browser eval --stdin < check.js in an isolated home page session.
(() => {
  const check = (ok, reason) => { if (!ok) throw Error(reason) }
  const doors = () => [...document.querySelectorAll('.door')]
  const ids = () => doors().map(d => d.dataset.id)
  const count = p => Press.MEDIA.reduce((n,m) => n + Press.unread(p,m.id), 0)
  const products = Press.DATA.products
  check(document.documentElement.scrollWidth <= innerWidth, 'overflow')
  check(doors().length === products.length, 'missing closets')
  check(ids().every((id,i,a) => !i || count(Press.product(a[i-1])) >= count(Press.product(id))), 'order')
  const deep = new URLSearchParams(location.search).get('open')
  if (deep) check(document.querySelector('.open .door')?.dataset.id === deep, 'deep link')
  for (const door of doors()) {
    if (!door.closest('.open')) door.click()
    const links = door.parentNode.querySelectorAll('a')
    Press.MEDIA.forEach((m,i) => check(links[i].getAttribute('href') === Press.href(m.id,door.dataset.id), m.id))
    door.parentNode.querySelector('.close').click()
  }
  const sort = document.querySelector('select')
  for (const option of ['name','date']) {
    sort.value = option
    sort.dispatchEvent(new Event('change'))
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
    check(Press.isRead(issue) !== before, "headline")
    document.querySelector("[data-issue="+CSS.escape(issue)+"]").click()
  }
  const total = products.reduce((n,p)=>n+count(p),0)
  if (total) {
    document.querySelector('#all').click()
    check(document.querySelector('output').textContent.includes('current'), 'current')
    document.querySelector('#all').click()
    check(products.reduce((n,p)=>n+count(p),0) === total,'undo')
  }
  return {width:innerWidth, closets:ids().length,total}
})()
