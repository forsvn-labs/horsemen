const covers = [...document.querySelectorAll('.shelf article')];
const stack = document.querySelector('.stack');
for (const index of [3, 1, 2, 4, 0]) {
  stack.append(covers[index].cloneNode(true));
}

const stories = [...document.querySelectorAll('#stories button')];
const all = document.querySelector('#all');
const unread = () => stories.filter(row => row.getAttribute('aria-pressed') === 'false').length;
function update() {
  const left = unread();
  const output = document.querySelector('output');
  const before = output.textContent[0];
  output.innerHTML = left ? `<span data-before="${before}">${left}</span> unread` : 'You are current';
  output.classList.toggle('current', !left);
  if (left && Number(before) > left) output.firstChild.className = 'roll';
  all.textContent = left ? 'Mark all read' : 'Reset demo';
  document.querySelectorAll('.doors b').forEach((door, i) => {
    door.dataset.unread = stories[i].getAttribute('aria-pressed') === 'true' ? 0 : 1;
  });
}
stories.forEach(row => {
  const title = document.createElement('span');
  title.append(row.lastChild);
  title.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true">
    <path d="M2 11 Q42 6 108 8 T210 6 Q264 3 298 6 M284 7 Q250 6 195 9"/></svg>`);
  row.append(title);
  row.onclick = () => {
    row.setAttribute('aria-pressed', row.getAttribute('aria-pressed') !== 'true');
    update();
  };
});
all.onclick = () => {
  const read = unread() > 0;
  stories.forEach(row => row.setAttribute('aria-pressed', read));
  update();
};
update();

const story = document.querySelector('.change');
const sheet = story.querySelector('.sheet');
const crease = sheet.firstElementChild.cloneNode(true);
crease.classList.add('fold');
crease.setAttribute('aria-hidden', 'true');
sheet.append(crease);
const fan = stack.cloneNode(true);
fan.className = 'fan stack';
sheet.after(fan);

// One set of keyframes. A paused CSS animation uses the same ranges in older engines.
function cue(node, name, start, end) {
  node.classList.add('cued');
  node.style.setProperty('--cue', name);
  node.style.setProperty('--start', start + '%');
  node.style.setProperty('--end', end + '%');
}
story.querySelectorAll('pre span').forEach((line, i) => cue(line, 'dissolve', 4 + i * 3, 14 + i * 3));
[...sheet.children].forEach(page => {
  [...page.children].forEach((part, i) => cue(part, 'typeset', 9 + i * 4, 20 + i * 4));
});
[...fan.children].forEach((cover, i) => {
  cue(cover, 'spread', 65 + i * 3, 83 + i * 3);
  const light = document.createElement('div');
  light.className = 'light';
  cue(light, 'glint', 73 + i * 3, 85 + i * 3);
  cover.append(light);
});

cue(sheet.firstElementChild, 'crease', 54, 55);
cue(crease, 'fold', 54, 69);
cue(sheet, 'bind', 59, 73);

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const nativeScroll = CSS.supports('animation-timeline: view()') && CSS.supports('view-timeline-inset: 1px 0') && CSS.supports('animation-range: contain 0% contain 100%');
story.classList.toggle('native', nativeScroll);
let stop = () => {};
function setup() {
  stop();
  story.classList.toggle('running', !reduced.matches);
  if (reduced.matches || nativeScroll) return;
  const stage = story.querySelector('.stage');
  const animations = story.getAnimations({subtree: true}).map(animation => {
    const style = animation.effect.target.style;
    return [animation, parseFloat(style.getPropertyValue('--start')), parseFloat(style.getPropertyValue('--end'))];
  });
  let frame, top, travel;
  function measure() {
    top = story.offsetTop - parseFloat(getComputedStyle(stage).top);
    travel = story.offsetHeight - stage.offsetHeight;
    schedule();
  }
  function draw() {
    frame = 0;
    const position = (scrollY - top) * 100 / travel;
    for (const [animation, start, end] of animations) {
      animation.currentTime = Math.max(0, Math.min(1, (position - start) / (end - start))) * 1000;
    }
  }
  function schedule() { frame ||= requestAnimationFrame(draw); }
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      measure();
      addEventListener('scroll', schedule, {passive:true});
    } else removeEventListener('scroll', schedule);
  });
  observer.observe(story);
  addEventListener('resize', measure);
  measure();
  stop = () => {
    observer.disconnect();
    removeEventListener('resize', measure);
    removeEventListener('scroll', schedule);
    cancelAnimationFrame(frame);
  };
}
setup();
reduced.addEventListener('change', setup);

const fine = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
stack.addEventListener('pointermove', event => {
  if (!fine.matches || event.pointerType === 'touch') return;
  const rect = stack.getBoundingClientRect();
  stack.style.setProperty('--pitch', (0.5 - (event.clientY - rect.top) / rect.height) * 8 + 'deg');
  stack.style.setProperty('--yaw', ((event.clientX - rect.left) / rect.width - 0.5) * 8 + 'deg');
});
stack.addEventListener('pointerleave', () => stack.removeAttribute('style'));

const proofs = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    proofs.unobserve(entry.target);
    if (!reduced.matches) entry.target.classList.add('wipe');
  }
});
document.querySelectorAll('.proofs img').forEach(img => proofs.observe(img));
