// School Anthem (src/_layouts/page-anthem.njk): lights the verse being read and dims the others as the page scrolls.
// Without scripts every verse shows at full strength.

export const name = 'anthem';
export const section = null;

// The last verse whose top has passed the reading line; at the foot of the page the last verse, which may never reach it.
export function currentVerse(tops, line, atEnd) {
  if (atEnd) return tops.length - 1;
  return tops.reduce((current, top, i) => (top < line ? i : current), 0);
}

export function init() {
  const root = document.querySelector('[data-anthem]');
  const verses = root ? [...root.querySelectorAll('.anthem p')] : [];
  if (!verses.length) return;

  let waiting = false;
  const light = () => {
    waiting = false;
    const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const on = currentVerse(verses.map((v) => v.getBoundingClientRect().top), window.innerHeight * 0.55, atEnd);
    verses.forEach((v, i) => v.classList.toggle('is-on', i === on));
  };
  const later = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(light);
  };

  light();
  root.classList.add('is-following');
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later);
}
