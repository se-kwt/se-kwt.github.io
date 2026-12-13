// School Calendar (src/_layouts/page-calendar.njk): shows one month at a time, switches between Month, List and Terms, marks today,
// keeps "Upcoming key dates" to the next three from the visitor's date and shows an event's details on hover. Without scripts the list of
// every date shows.
import { startMonth, monthTitle, tipPosition, isoDate } from './calendar-math.js';

export const name = 'calendar';
export const section = null;

const HEADINGS = { list: 'All dates', terms: 'Term dates' };

// The hover card: pointing at an event in the month grid (or reaching it with the keyboard) shows its details beside it. A tap
// or click does the same, and on a day's square shows everything on that day.
function initTip(root) {
  const tip = root.querySelector('[data-cal-tip]');
  if (!tip) return () => {};
  const body = tip.querySelector('.cal-tip__body');
  const content = tip.querySelector('.cal-tip__content');
  let anchor = null;
  let arriving = 0;
  let leaving = 0;

  const show = (target) => {
    clearTimeout(arriving);
    clearTimeout(leaving);
    if (target === anchor) return;
    const ids = (target.dataset.calOpen ?? target.dataset.calDay).trim().split(' ');
    const found = ids.map((id) => document.querySelector(`template[data-cal-detail="${id}"]`)).filter(Boolean);
    if (!found.length) return;
    anchor?.removeAttribute('aria-describedby');
    anchor = target;
    content.replaceChildren(...found.map((t) => t.content.cloneNode(true)));
    target.setAttribute('aria-describedby', tip.id);
    const headroom = document.querySelector('.hdr')?.getBoundingClientRect().bottom ?? 0;
    // the card's height once it has finished growing or shrinking to the new words
    const height = content.offsetHeight;
    const size = { width: tip.offsetWidth, height: height + tip.offsetHeight - body.offsetHeight };
    const at = tipPosition(target.getBoundingClientRect(), size, root.getBoundingClientRect(), headroom);
    body.style.height = `${height}px`;
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
    tip.style.setProperty('--arrow', `${at.arrow}px`);
    tip.classList.toggle('is-below', at.below);
    // settle the new place before showing, so a card that was closed appears there instead of sliding over from its last one
    if (!tip.classList.contains('is-shown')) void tip.offsetWidth;
    tip.classList.add('is-shown');
  };
  const hide = () => {
    clearTimeout(arriving);
    clearTimeout(leaving);
    anchor?.removeAttribute('aria-describedby');
    anchor = null;
    tip.classList.remove('is-shown');
  };
  // a short wait, so the pointer can cross the gap onto the card
  const leave = () => { clearTimeout(arriving); clearTimeout(leaving); leaving = setTimeout(hide, 160); };
  // a pointer only passing over an event does not open the card; once open, it follows at once
  const arrive = (target) => {
    clearTimeout(arriving);
    clearTimeout(leaving);
    if (anchor) show(target);
    else arriving = setTimeout(show, 70, target);
  };

  const chip = (node) => node.closest?.('.cal-chip');
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (tip.contains(e.target)) return clearTimeout(leaving);
    if (chip(e.target)) arrive(chip(e.target));
  });
  root.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const from = tip.contains(e.target) ? tip : chip(e.target);
    if (from && !from.contains(e.relatedTarget)) leave();
  });
  root.addEventListener('focusin', (e) => { if (chip(e.target)?.matches(':focus-visible')) show(chip(e.target)); });
  root.addEventListener('focusout', (e) => { if (chip(e.target)) leave(); });
  document.addEventListener('click', (e) => {
    if (tip.contains(e.target)) return;
    const target = root.contains(e.target) && e.target.closest('[data-cal-open], [data-cal-day]');
    if (target) show(target);
    else hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  window.addEventListener('resize', hide);
  return hide;
}

export function init(today = isoDate()) {
  const cards = [...document.querySelectorAll('[data-cal-upcoming] [data-end]')];
  let shown = 0;
  for (const card of cards) {
    card.hidden = !(card.dataset.end >= today && shown < 3);
    if (!card.hidden) shown += 1;
  }
  const upcoming = document.querySelector('[data-cal-upcoming]');
  if (upcoming) upcoming.hidden = !shown;

  const root = document.querySelector('[data-calendar]');
  if (!root) return;
  const months = [...root.querySelectorAll('[data-month]')];
  const keys = months.map((m) => m.dataset.month);
  const title = root.querySelector('[data-cal-title]');
  const arrows = [...root.querySelectorAll('[data-cal-step]')];
  const views = [...root.querySelectorAll('[data-cal-view]')];
  let at = keys.indexOf(startMonth(keys, today));
  const hideTip = initTip(root);

  const draw = () => {
    hideTip();
    const view = root.dataset.view;
    months.forEach((m, i) => m.classList.toggle('is-shown', i === at));
    title.textContent = HEADINGS[view] || monthTitle(keys[at]);
    for (const arrow of arrows) {
      const next = at + Number(arrow.dataset.calStep);
      arrow.disabled = next < 0 || next >= keys.length;
    }
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.calView === view));
  };

  for (const arrow of arrows) arrow.addEventListener('click', () => {
    at = Math.min(keys.length - 1, Math.max(0, at + Number(arrow.dataset.calStep)));
    draw();
  });
  for (const button of views) button.addEventListener('click', () => { root.dataset.view = button.dataset.calView; draw(); });

  root.querySelector(`[data-date="${today}"]`)?.classList.add('is-today');
  root.classList.add('is-enhanced');
  draw();
}
