// Fees & Schedules (src/_layouts/page-fees.njk): the tabs and the fee finder. A chosen class and bus area fill the result panel and mark
// the matching table row and area card. The finder is hidden in the markup and shown here, so without scripts nothing is lost.
import { quote } from './fee-math.js';

export const name = 'fees';
export const section = null;

// CBSE / IGCSE tabs over the tuition tables. The list is hidden in the markup, so without scripts both show. An address
// ending in #cbse or #igcse opens that tab.
function initTabs() {
  const list = document.querySelector('[data-fee-tabs]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const panel = (tab) => document.getElementById(tab.getAttribute('aria-controls'));
  const select = (chosen) => {
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === chosen));
      tab.tabIndex = tab === chosen ? 0 : -1;
      panel(tab).hidden = tab !== chosen;
    }
    window.ScrollTrigger?.refresh(); // the page below has moved
  };
  const fromAddress = () => tabs.find((tab) => tab.getAttribute('aria-controls') === window.location.hash.slice(1));

  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length];
    select(next);
    next.focus();
  });
  window.addEventListener('hashchange', () => { const tab = fromAddress(); if (tab) select(tab); });
  list.hidden = false;
  select(fromAddress() || tabs[0]);
}

export function init() {
  initTabs();
  const root = document.querySelector('[data-fee-finder]');
  if (!root) return;
  const form = root.querySelector('form');
  const select = root.querySelector('select');
  const set = (key, text) => { root.querySelector(`[data-fee="${key}"]`).textContent = text; };
  const show = (key, visible) => { root.querySelector(`[data-fee="${key}"]`).hidden = !visible; };
  // no value (no school bus) marks nothing
  const mark = (selector, key, value) => {
    for (const el of document.querySelectorAll(selector)) el.classList.toggle('is-chosen', value !== undefined && el.dataset[key] === value);
  };

  // With two curricula, only the chosen one's classes show; switching picks its first class.
  const chooseCurriculum = () => {
    const curriculum = form.querySelector('input[name="fee-curriculum"]:checked');
    if (!curriculum) return null;
    for (const group of form.querySelectorAll('[data-classes]')) {
      group.hidden = group.dataset.classes !== curriculum.value;
      if (!group.hidden && !group.querySelector('input:checked')) group.querySelector('input').checked = true;
    }
    return curriculum;
  };

  const update = (announce) => {
    const curriculum = chooseCurriculum();
    const cls = curriculum
      ? form.querySelector(`[data-classes="${curriculum.value}"] input:checked`)
      : form.querySelector('input[name="fee-class"]:checked');
    const option = select.options[select.selectedIndex];
    const result = quote(cls.dataset, option.value);
    const area = option.dataset.group === undefined ? option.textContent : `Bus from ${option.textContent}`;
    if (curriculum) {
      const { name, firstDate, secondDate, thirdDate } = curriculum.dataset;
      set('curriculum', name);
      root.querySelectorAll('[data-excluded]').forEach((el) => { el.hidden = el.dataset.excluded !== curriculum.value; });
      root.querySelectorAll('[data-fee="date"]').forEach((el, i) => { el.textContent = [firstDate, secondDate, thirdDate][i]; });
    }
    set('class', cls.dataset.name);
    set('area', area);
    set('total', `KD ${result.total}`);
    set('tuition', `KD ${result.tuition}`);
    set('bus', `KD ${result.bus}`);
    root.querySelectorAll('[data-fee="instalment"]').forEach((el, i) => { el.textContent = `KD ${result.instalments[i]}`; });
    set('class-note', cls.dataset.note);
    show('class-note', Boolean(cls.dataset.note));
    show('bus-note', result.bus > 0);
    if (announce && curriculum) document.querySelector(`[aria-controls="${curriculum.value}"]`)?.click();
    mark('.fees-table tbody tr', 'class', cls.value);
    mark('.fees-bus__card', 'group', option.dataset.group);
    if (announce) set('announce', `${curriculum ? `${curriculum.dataset.name}, ` : ''}${cls.dataset.name}, ${area}: KD ${result.total} for the year`);
  };

  form.addEventListener('change', () => update(true));
  form.addEventListener('submit', (e) => e.preventDefault());
  root.hidden = false;
  update(false); // the browser may restore an earlier choice on back / reload
}
