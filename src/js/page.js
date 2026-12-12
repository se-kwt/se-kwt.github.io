// Inner pages (src/_layouts/page.njk): the mobile "In this section" dropdown, the numbered "steps" accordion and the opening photo panels.
// The word/marker reveal and the fade-ups reuse animate-text.js and reveals.js (class .animate-text, attribute data-reveal).
// Progressive enhancement: with no JS the steps panels are simply open and the dropdown list is hidden by CSS only below 600 px,
// so nothing is ever unreachable. Page-wide module (runs on every page, does nothing when the markup is absent).
export const name = 'page';
export const section = null;

function initSectionNav() {
  for (const nav of document.querySelectorAll('[data-section-subnav]')) {
    const toggle = nav.querySelector('button');
    const head = nav.querySelector('header');
    if (!toggle || !head) continue;
    const set = (open) => { nav.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open)); };
    head.addEventListener('click', (e) => { if (!e.target.closest('a')) set(!nav.classList.contains('is-open')); });
  }
}

function initSteps() {
  for (const group of document.querySelectorAll('[data-steps]')) {
    const items = [...group.querySelectorAll('.page-steps__item')];
    const set = (item, open) => {
      item.classList.toggle('is-open', open);
      item.querySelector('.page-steps__trigger')?.setAttribute('aria-expanded', String(open));
    };
    group.classList.add('is-enhanced'); // collapses every panel (CSS); opening is by the buttons below
    for (const item of items) {
      item.querySelector('.page-steps__trigger')?.addEventListener('click', () => {
        const open = !item.classList.contains('is-open');
        if (open) items.forEach((other) => { if (other !== item) set(other, false); }); // one open at a time
        set(item, open);
      });
    }
  }
}

// photo panels: the panel last pointed at, tapped or focused is the open one
function initPanels() {
  for (const group of document.querySelectorAll('[data-panels]')) {
    const items = [...group.querySelectorAll('.page-panels__item')];
    group.classList.add('is-enhanced');
    for (const item of items) {
      const open = () => items.forEach((other) => other.classList.toggle('is-open', other === item));
      for (const type of ['mouseenter', 'focusin', 'click']) item.addEventListener(type, open);
    }
  }
}

export function init() {
  initSectionNav();
  initSteps();
  initPanels();
}
