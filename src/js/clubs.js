// Clubs page (src/_layouts/page-clubs.njk): the interest tabs. Without this script the tabs stay hidden and every club is listed.
export const name = 'clubs';
export const section = null;

export function init() {
  const root = document.querySelector('[data-clubs]');
  if (!root) return;
  const bar = root.querySelector('.clubs-tabs');
  const grid = root.querySelector('.clubs-grid');
  const tabs = [...bar.querySelectorAll('[data-club-tab]')];
  const cards = [...root.querySelectorAll('[data-club-group]')];
  const status = root.querySelector('[data-club-status]');

  const show = (tab) => {
    const group = tab.dataset.clubTab;
    let shown = 0;
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
    for (const card of cards) {
      card.hidden = group !== 'all' && card.dataset.clubGroup !== group;
      if (!card.hidden) card.style.setProperty('--order', shown++);
    }
    status.textContent = `Showing ${shown} clubs`;
    // restart the entrance animation on the cards now showing
    grid.classList.remove('is-changing');
    void grid.offsetWidth;
    grid.classList.add('is-changing');
  };

  for (const tab of tabs) tab.addEventListener('click', () => show(tab));
  bar.hidden = false;
}
