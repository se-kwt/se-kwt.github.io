// Promise cut-out figures and their glow: black and white, with a soft spotlight of colour that follows the mouse
// (css/promises.css). Desktop with a mouse only: phones, tablets and pages without JS keep them in full colour.
export const name = 'color-lens';
export const section = null; // page-wide

export function init() {
  const boxes = [...document.querySelectorAll('.promise__cutout-art')].filter((box) => box.querySelector('.tp > img'));
  if (!boxes.length) return;

  // A second, colour copy of each figure sits on top; CSS shows it (and the colour glow) only around the pointer.
  for (const box of boxes) {
    const img = box.querySelector('.tp > img');
    const colour = img.cloneNode();
    colour.alt = '';
    colour.setAttribute('aria-hidden', 'true');
    colour.classList.add('lens__colour');
    img.after(colour);
    box.classList.add('lens');
  }

  let pointer = null;
  let queued = false;
  const update = () => {
    queued = false;
    for (const box of boxes) {
      const r = box.getBoundingClientRect();
      const inside = !!pointer && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
      box.classList.toggle('lens--on', inside);
      if (!inside) continue; // keep the last position so the colour fades out where the pointer left
      box.style.setProperty('--lens-x', `${pointer.x - r.left}px`);
      box.style.setProperty('--lens-y', `${pointer.y - r.top}px`);
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  // Position is checked against each box (not hover events), because neighbouring rows overlap the figures.
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer = { x: e.clientX, y: e.clientY };
    queue();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; queue(); });
  window.addEventListener('scroll', queue, { passive: true }); // the figure moves under a still pointer
}
