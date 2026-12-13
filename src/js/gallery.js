// Gallery page: the album buttons filter the rows, and a photo opens in a viewer over the page (a <dialog>, so Escape and focus
// are the browser's own). Without this script every photo is still a link to its file.
export const name = 'gallery';
export const section = null; // page-wide

export function init() {
  const root = document.querySelector('[data-gallery]');
  if (!root) return;
  const items = [...root.querySelectorAll('.gallery__item')];
  const buttons = [...root.querySelectorAll('[data-filter]')];
  const viewer = root.querySelector('.lightbox');
  const photo = viewer.querySelector('.lightbox__photo');

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const album = button.dataset.filter;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      for (const item of items) {
        item.hidden = album !== 'all' && item.dataset.album !== album;
        // a photo brought back by a filter is shown at once, not held for the scroll fade
        item.removeAttribute('data-reveal');
        item.removeAttribute('data-reveal-pending');
      }
    });
  }

  if (!viewer.showModal) return;
  let shown = [], at = 0;

  function show(index) {
    at = (index + shown.length) % shown.length;
    const link = shown[at].querySelector('a');
    const image = link.querySelector('img');
    photo.src = link.getAttribute('href');
    photo.alt = image.alt;
    // small originals are enlarged only so far, rather than stretched soft across the screen
    photo.style.maxWidth = Number(link.dataset.width) ? `min(100%, ${Number(link.dataset.width) * 1.6}px)` : '';
    photo.style.width = Number(link.dataset.width) ? `${Number(link.dataset.width) * 1.6}px` : '';
    viewer.querySelector('.lightbox__caption').textContent = image.alt;
    viewer.querySelector('.lightbox__count').textContent = `${at + 1} / ${shown.length}`;
  }

  root.addEventListener('click', (event) => {
    const link = event.target.closest('.gallery__item a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    shown = items.filter((item) => !item.hidden);
    show(shown.indexOf(link.closest('.gallery__item')));
    viewer.showModal();
    document.documentElement.style.overflow = 'hidden';
  });
  viewer.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    shown[at]?.querySelector('a').focus();
  });
  viewer.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step]');
    if (button) return void (button.dataset.step === 'close' ? viewer.close() : show(at + Number(button.dataset.step)));
    // anywhere off the picture and its words closes the viewer
    if (!event.target.closest('.lightbox__photo, .lightbox__words')) viewer.close();
  });
  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(at - 1);
    if (event.key === 'ArrowRight') show(at + 1);
  });
  let startX = null;
  viewer.addEventListener('pointerdown', (event) => { startX = event.pointerType === 'mouse' ? null : event.clientX; });
  viewer.addEventListener('pointerup', (event) => {
    if (startX === null) return;
    const dx = event.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 45) show(at + (dx < 0 ? 1 : -1));
  });
}
