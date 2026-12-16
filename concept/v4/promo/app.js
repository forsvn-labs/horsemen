const covers = [...document.querySelectorAll('article')];
const stack = document.querySelector('.stack');
for (const index of [3, 1, 2, 4, 0]) {
  stack.append(covers[index].cloneNode(true));
}

const press = document.querySelector('#print');
const paper = covers[0].cloneNode(true);
press.append(paper);
paper.setAttribute('aria-hidden', 'true');
const swap = document.querySelector('#swap');
swap.onclick = () => {
  const printed = press.classList.toggle('printed');
  swap.setAttribute('aria-pressed', printed);
  swap.textContent = printed ? 'Show CHANGELOG.md' : 'Print the front page';
  paper.setAttribute('aria-hidden', !printed);
  press.firstElementChild.setAttribute('aria-hidden', printed);
};

const stories = [...document.querySelectorAll('#stories button')];
const all = document.querySelector('#all');
const unread = () => stories.filter(row => row.getAttribute('aria-pressed') === 'false').length;
function update() {
  const left = unread();
  document.querySelector('output').textContent = left ? left + ' unread' : 'You are current';
  all.textContent = left ? 'Mark all read' : 'Reset demo';
  document.querySelectorAll('.doors b').forEach((door, i) => {
    door.dataset.unread = stories[i].getAttribute('aria-pressed') === 'true' ? 0 : 1;
  });
}
stories.forEach(row => {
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
