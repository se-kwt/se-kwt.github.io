// Value side panels: clicking a photo in the values section opens its <dialog>, which slides in from the left.
// The native modal dialog traps focus and hands it back to the photo on close; this adds the slide and the ways to close it.
export const name = 'value-panels';
export const section = null; // page-wide; the dialogs sit outside the pinned values section

const DURATION = 500; // matches the transition in value-panel.css

export function init() {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('[data-value-panel]').forEach((opener) => {
    const panel = document.getElementById(opener.dataset.valuePanel);
    if (!panel) return;
    let timer = 0;
    let byPointer = false;

    const close = () => {
      if (!panel.open || timer) return;
      panel.classList.remove('is-open');
      if (reduced.matches) { panel.close(); return; }
      timer = setTimeout(() => panel.close(), DURATION); // let it slide away first
    };

    opener.addEventListener('click', (e) => {
      byPointer = e.detail > 0; // 0 means Enter or Space
      root.classList.add('value-panel-open');
      panel.showModal();
      void panel.offsetWidth; // flush, so the slide starts from off screen
      panel.classList.add('is-open');
    });
    // the panel's content covers its whole box, so a click that lands on the dialog itself is on the dimmed page
    panel.addEventListener('click', (e) => { if (e.target === panel || e.target.closest('[data-value-close]')) close(); });
    panel.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc
    panel.addEventListener('close', () => {
      clearTimeout(timer);
      timer = 0;
      panel.classList.remove('is-open');
      root.classList.remove('value-panel-open');
      if (byPointer) opener.blur();
    });
  });
}
