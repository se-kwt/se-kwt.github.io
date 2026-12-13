// Admissions pages (src/_layouts/page-admissions.njk): the documents tracker. Ticked documents fill the progress ring, change the
// message and are remembered on this device. The tick boxes and the CSS count work without this script.
export const name = 'admissions';
export const section = null;

const KEY = 'aiis-documents';

export function progress(done, total) {
  const complete = total > 0 && done === total;
  const message = complete ? 'All set. You are ready to register.' : done ? `${total - done} more to go.` : 'Tick what you already have.';
  return { share: total ? done / total : 0, complete, message };
}

export function init() {
  const root = document.querySelector('[data-docs]');
  if (!root) return;
  const boxes = [...root.querySelectorAll('input[type="checkbox"]')];
  const message = root.querySelector('[data-docs-message]');
  const reset = root.querySelector('.adm-docs__reset');

  const update = () => {
    const ticked = boxes.filter((b) => b.checked);
    const now = progress(ticked.length, boxes.length);
    root.style.setProperty('--done', now.share);
    root.classList.toggle('is-complete', now.complete);
    message.textContent = now.message;
    reset.hidden = !ticked.length;
  };
  // storage can be blocked (private windows); the tracker still works, it just forgets
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(boxes.filter((b) => b.checked).map((b) => b.value))); } catch {} };

  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    for (const box of boxes) box.checked = saved.includes(box.value);
  } catch {}

  root.addEventListener('change', () => { update(); save(); });
  reset.addEventListener('click', () => { for (const box of boxes) box.checked = false; update(); save(); });
  update();
}
