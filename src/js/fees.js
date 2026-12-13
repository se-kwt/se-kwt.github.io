// Fees & Schedules (src/_layouts/page-fees.njk): the fee finder. A chosen class and bus area fill the result panel and mark
// the matching table row and area card. The finder is hidden in the markup and shown here, so without scripts nothing is lost.
import { quote } from './fee-math.js';

export const name = 'fees';
export const section = null;

export function init() {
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

  const update = (announce) => {
    const cls = form.querySelector('input[name="fee-class"]:checked');
    const option = select.options[select.selectedIndex];
    const result = quote(cls.dataset, option.value);
    const area = option.dataset.group === undefined ? option.textContent : `Bus from ${option.textContent}`;
    set('class', cls.dataset.name);
    set('area', area);
    set('total', `KD ${result.total}`);
    set('tuition', `KD ${result.tuition}`);
    set('bus', `KD ${result.bus}`);
    root.querySelectorAll('[data-fee="instalment"]').forEach((el, i) => { el.textContent = `KD ${result.instalments[i]}`; });
    set('class-note', cls.dataset.note);
    show('class-note', Boolean(cls.dataset.note));
    show('bus-note', result.bus > 0);
    mark('.fees-table tbody tr', 'class', cls.value);
    mark('.fees-bus__card', 'group', option.dataset.group);
    if (announce) set('announce', `${cls.dataset.name}, ${area}: KD ${result.total} for the year`);
  };

  form.addEventListener('change', () => update(true));
  form.addEventListener('submit', (e) => e.preventDefault());
  root.hidden = false;
  update(false); // the browser may restore an earlier choice on back / reload
}
