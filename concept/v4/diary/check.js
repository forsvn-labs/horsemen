// Run in agent-browser eval on a product diary or the team journal.
(() => {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const p = Press.current();
  const ids = p ? Press.items(p, 'diary') : Press.DATA.products.flatMap(x => Press.items(x,'diary').slice(0,1));
  const all = selector => [...document.querySelectorAll(selector)];
  check(document.documentElement.scrollWidth <= innerWidth, 'horizontal overflow');
  check(all('[data-vt]').length === 1 && document.querySelector('h1[data-vt="product-name"]'), 'shared title');
  const pages = all('[data-entry]');
  check(pages.every((page,i) => {
    const links = [...page.querySelectorAll('.turns a')];
    const adjacent = [pages[i-1], pages[i+1]].filter(Boolean);
    return page.querySelector('.margin-tick path') && (!p || (links.length === adjacent.length &&
      links.every((a,j) => a.hash.slice(1) === adjacent[j].id && a.offsetHeight >= 40)));
  }), 'margin or day links');
  check(all('[data-date]').every(a => (parseFloat(getComputedStyle(a.querySelector('.pen')).strokeDashoffset) === 0) === Press.isRead(a.dataset.date)), 'index ink');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    check(all('.turning *').every(node => getComputedStyle(node).animationName === 'none'), 'spatial motion');
    check(all('.pen').every(node => getComputedStyle(node).transitionDuration === '0s'), 'delayed ink');
    check(all('figure img').every(node => getComputedStyle(node).filter === 'none'), 'undeveloped photo');
  }
  const anchors = p ? ids : Press.DATA.products.flatMap(x => Press.items(x,'diary'));
  check(anchors.every(id => all('[id="' + id + '"]').length === 1), 'missing or duplicate anchor');
  check(all('.front nav a').length === (p ? ids.length : 0), 'incomplete index');
  check(all('.front nav a').every(a => document.getElementById(a.hash.slice(1)) && a.classList.contains('read') === Press.isRead(a.hash.slice(1))), 'index state');
  check(all('article button').every(b => b.offsetHeight >= 40 && b.offsetWidth >= 40 && b.ariaPressed === String(Press.isRead(b.closest('article').id))), 'read control');
  check(all('.continue a').length > 0, 'missing footer');
  check(p || all('[data-count]').length === Press.DATA.products.length, 'team counts');
  const photos = all('.snapshot a');
  check(new Set(photos.map(a => a.href)).size === photos.length, 'duplicate photo');
  check(photos.every(a => a.querySelector('img[loading=lazy][alt]') && a.textContent.trim()), 'photo metadata');
  if (p) {
    const days = Press.diary(p);
    for (const a of photos) {
      const day = days.find(d => Press.itemId(p.id, 'diary', d.date) === a.closest('article').id);
      check(day === days[0] || (day.shipped + '\n' + day.proof).includes(a.href.replace(/\/$/, '')), 'unrelated photo');
    }
  }
  check(!Press.demo || all('.continue a, .mast a, .archive a, h2 a').every(a => new URL(a.href).searchParams.has('demo')), 'lost demo');
  return [innerWidth, ids.length, photos.length];
})()
