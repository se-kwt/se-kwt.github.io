// The Admission Enquiry form (src/_includes/enquiry-form.njk): one step at a time, then an email to the admissions office that the
// parent sends from their own mail app. Nothing is stored or posted anywhere. Without this script the whole form shows.
export const name = 'enquiry';
export const section = null;

const readable = (iso) => {
  const day = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(day.getTime()) ? iso : day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

export function enquiryMail(v, to) {
  const subject = `Admission enquiry: ${v.grade}, ${v.curriculum}`;
  const body = [
    'Hello AIIS admissions,', '', 'I would like to enquire about a place for my child.', '',
    `Child's name: ${v.child}`, `Date of birth: ${readable(v.dob)}`, `Current grade: ${v.current}`, `Applying for: ${v.grade}`, `Curriculum: ${v.curriculum}`, '',
    `Parent's name: ${v.parent}`, `Phone: ${v.phone}`, `Email: ${v.email}`, ...(v.message ? [`Question: ${v.message}`] : []), '', 'Thank you',
  ].join('\r\n');
  return { subject, body, href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}

export function init() {
  const form = document.querySelector('[data-enquiry]');
  if (!form) return;
  const steps = [...form.querySelectorAll('fieldset[data-step]')];
  const dots = [...form.querySelectorAll('[data-dot]')];
  const part = (selector) => form.querySelector(selector);
  const done = part('[data-done]');
  const fieldsIn = (step) => [...step.querySelectorAll('input, select, textarea')];
  const firstBad = (step) => fieldsIn(step).find((field) => !field.checkValidity());
  let at = 0;
  let mail = null;

  const show = (i, focus) => {
    at = i;
    steps.forEach((step, n) => { step.hidden = n !== i; });
    dots.forEach((dot, n) => {
      dot.classList.toggle('is-done', n < i);
      if (n === i) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
    });
    if (focus) fieldsIn(steps[i])[0].focus();
  };
  const next = () => {
    const bad = firstBad(steps[at]);
    if (bad) bad.reportValidity();
    else if (at < steps.length - 1) show(at + 1, true);
  };

  // each step is checked as it is left; the browser's own whole-form check would trip over the steps that are out of sight
  form.noValidate = true;
  form.classList.add('is-live');
  show(0);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (at < steps.length - 1) { next(); return; } // Enter on an earlier step
    const badAt = steps.findIndex((step) => firstBad(step));
    if (badAt >= 0) { show(badAt); firstBad(steps[badAt]).reportValidity(); return; }
    const values = {};
    for (const field of steps.flatMap(fieldsIn)) if (field.type !== 'radio' || field.checked) values[field.name] = field.value.trim();
    mail = enquiryMail(values, form.dataset.to);
    part('[data-mail]').href = mail.href;
    part('[data-steps]').hidden = true;
    done.hidden = false;
    done.focus();
    window.location.href = mail.href;
  });

  form.addEventListener('click', (event) => {
    const on = (selector) => event.target.closest(selector);
    if (on('[data-next]')) next();
    else if (on('[data-back]')) show(at - 1, true);
    else if (on('[data-restart]')) {
      form.reset();
      done.hidden = true;
      part('[data-steps]').hidden = false;
      part('[data-copied]').textContent = '';
      show(0, true);
    } else if (on('[data-copy]') && mail) {
      const say = (words) => { part('[data-copied]').textContent = words; };
      navigator.clipboard.writeText(mail.body).then(() => say('Copied.'), () => say('Copying is blocked here. Use “Open the email again”.'));
    }
  });
}
