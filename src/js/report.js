// Community pages: the report as a book whose pages turn. PDF.js (built into js/vendor) draws the pages from the PDF the
// editor uploaded, only once the book is nearly on screen. The "read" and chapter links open the book at their page.
// If the book cannot be made, the cover and every link stay what they were: ordinary links to the file.
import { pagesAt, spreadOf, lastSpread } from './book.js';

export const name = 'report';
export const section = null; // page-wide

const PDFJS = new URL('./vendor/pdfjs/', import.meta.url).href;
const ZOOMS = [1, 1.5, 2.25];
const KEPT = 14; // drawn pages kept for turning back and forth

export function init() {
  const root = document.querySelector('[data-flipbook]');
  if (!root) return;
  const book = makeBook(root);

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-report-page]');
    if (!link || book.failed()) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    root.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' });
    book.open().then((ok) => { if (ok) book.go(Number(link.dataset.reportPage)); else window.location.assign(link.href); });
  });

  if (!('IntersectionObserver' in window)) return void book.open();
  const near = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { near.disconnect(); book.open(); }
  }, { rootMargin: '600px 0px' });
  near.observe(root);
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeBook(root) {
  const $ = (selector) => root.querySelector(selector);
  const view = $('.flipbook__view');
  const bookEl = $('.flipbook__book');
  const [left, right] = root.querySelectorAll('.flipbook__page');
  const leaf = $('.flipbook__leaf');
  const [front, back] = leaf.querySelectorAll('.flipbook__face');
  const thumbs = $('.flipbook__thumbs');
  const number = $('.flipbook__number');
  const button = (action) => $(`[data-flip="${action}"]`);
  const chapters = [...document.querySelectorAll('.community-chapter')].map((a) => ({
    page: Number(a.dataset.reportPage), title: a.querySelector('.community-chapter__title').textContent,
  }));

  let doc, total, ratio, opening, failed = false;
  let two = true, index = 0, zoom = 0, pageW = 0, pageH = 0;
  let busy = false, queued = null;
  const drawn = new Map(); // "page@width" -> promise of a canvas

  function open() {
    if (opening) return opening;
    root.classList.add('is-loading');
    opening = (async () => {
      try {
        const pdfjs = await import(`${PDFJS}pdf.min.mjs`);
        pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
        doc = await pdfjs.getDocument({
          url: root.dataset.src, cMapUrl: `${PDFJS}cmaps/`, cMapPacked: true, standardFontDataUrl: `${PDFJS}standard_fonts/`,
          isEvalSupported: false, disableAutoFetch: true, disableStream: true,
        }).promise;
        total = doc.numPages;
        const size = (await doc.getPage(1)).getViewport({ scale: 1 });
        ratio = size.width / size.height;
        root.classList.add('is-ready');
        number.max = total;
        $('.flipbook__total').textContent = total;
        measure();
        await settle(index);
        wire();
        return true;
      } catch (err) {
        console.error('[report] the book could not be made', err);
        failed = true;
        root.classList.remove('is-ready');
        root.classList.add('is-failed');
        return false;
      } finally {
        root.classList.remove('is-loading');
      }
    })();
    return opening;
  }

  // ---- size ----
  function measure() {
    const full = document.fullscreenElement === root;
    view.style.height = '';
    const room = view.clientWidth - 8;
    two = room >= 700; // narrower than this, two pages are too small to read
    const tallest = full ? view.clientHeight - 56 : Math.min(720, Math.max(360, window.innerHeight - 240));
    const across = two ? 2 : 1;
    let h = tallest, w = h * ratio;
    if (w * across > room) { w = room / across; h = w / ratio; }
    pageW = Math.floor(w);
    pageH = Math.floor(h);
    if (!full) view.style.height = `${pageH + 56}px`;
    size();
  }

  function size() {
    bookEl.style.setProperty('--w', `${Math.floor(pageW * ZOOMS[zoom])}px`);
    bookEl.style.setProperty('--h', `${Math.floor(pageH * ZOOMS[zoom])}px`);
    root.classList.toggle('flipbook--two', two);
    root.classList.toggle('flipbook--zoomed', zoom > 0);
  }

  function relayout() {
    const [a, b] = pagesAt(index, total, two);
    measure();
    settle(spreadOf(a || b, total, two));
  }

  // ---- drawing ----
  function draw(n, width) {
    const key = `${n}@${width}`;
    if (drawn.has(key)) { const hit = drawn.get(key); drawn.delete(key); drawn.set(key, hit); return hit; }
    const made = doc.getPage(n).then(async (page) => {
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      return canvas;
    });
    made.catch(() => drawn.delete(key));
    drawn.set(key, made);
    if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value);
    return made;
  }
  const pixels = () => Math.min(2200, Math.round(pageW * ZOOMS[zoom] * Math.min(window.devicePixelRatio || 1, 2)));

  // a canvas can only be in one place, so every slot gets its own copy of the drawn page
  async function put(slot, n, width = pixels()) {
    slot.classList.toggle('is-empty', !n);
    if (!n) { slot.replaceChildren(); return; }
    const source = await draw(n, width);
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    copy.getContext('2d').drawImage(source, 0, 0);
    slot.replaceChildren(copy);
  }

  // ---- turning ----
  async function settle(target) {
    const [a, b] = pagesAt(target, total, two);
    index = target;
    shift(a, b);
    say(a, b);
    await Promise.all([put(left, a), put(right, b)]);
    for (const next of [target + 1, target - 1]) {
      if (next >= 0 && next <= lastSpread(total, two)) pagesAt(next, total, two).forEach((n) => n && draw(n, pixels()));
    }
  }

  // the cover and a lone last page sit in the middle of the stage
  function shift(a, b) {
    bookEl.style.setProperty('--shift', two && zoom === 0 ? (!a ? '-25%' : !b ? '25%' : '0%') : '0%');
  }

  function say(a, b) {
    const shown = [a, b].filter(Boolean);
    number.value = shown[0];
    $('.flipbook__live').textContent = `Page ${shown.join(' and ')} of ${total}`;
    const chapter = chapters.filter((c) => c.page <= shown[shown.length - 1]).pop();
    $('.flipbook__chapter').textContent = chapter ? chapter.title : '';
    for (const action of ['first', 'prev']) button(action).disabled = index === 0;
    for (const action of ['next', 'last']) button(action).disabled = index === lastSpread(total, two);
    button('zoom-out').disabled = zoom === 0;
    button('zoom-in').disabled = zoom === ZOOMS.length - 1;
    thumbs.querySelectorAll('button').forEach((t) => {
      if (shown.includes(Number(t.dataset.page))) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
  }

  async function turnTo(target) {
    target = Math.min(lastSpread(total, two), Math.max(0, target));
    if (busy) { queued = target; return; }
    if (target === index) return;
    busy = true;
    try {
      const from = pagesAt(index, total, two);
      const to = pagesAt(target, total, two);
      const forward = target > index;
      await Promise.all(to.map((n) => n && draw(n, pixels())));
      if (!reduced() && zoom === 0) await animate(from, to, forward);
      await settle(target);
    } finally {
      leaf.hidden = true;
      busy = false;
    }
    if (queued !== null) { const next = queued; queued = null; turnTo(next); }
  }

  async function animate(from, to, forward) {
    if (!leaf.animate) return;
    leaf.className = `flipbook__leaf flipbook__leaf--${forward ? 'forward' : 'back'}`;
    let frames;
    if (two) {
      // the leaf carries the old page on its face and the new one on its back
      await Promise.all([put(front, forward ? from[1] : from[0]), put(back, forward ? to[0] : to[1])]);
      frames = [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${forward ? -180 : 180}deg)` }];
      leaf.hidden = false;
      await put(forward ? right : left, forward ? to[1] : to[0]);
    } else {
      await put(front, forward ? from[1] : to[1]);
      back.replaceChildren();
      frames = [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-105deg)', opacity: 0 }];
      if (!forward) frames.reverse();
      leaf.hidden = false;
      if (forward) await put(right, to[1]);
    }
    shift(...to);
    const turning = leaf.animate(frames, { duration: two ? 720 : 420, easing: 'cubic-bezier(.4, .1, .3, 1)', fill: 'forwards' });
    await turning.finished.catch(() => {});
    // hold the landed leaf until the pages under it are in place
    await Promise.all([put(left, to[0]), put(right, to[1])]);
    leaf.hidden = true;
    turning.cancel();
  }

  const go = (page) => turnTo(spreadOf(page, total, two));
  const step = (by) => turnTo((queued ?? index) + by);

  // ---- thumbnails ----
  function showThumbs(on) {
    if (on && !thumbs.children.length) makeThumbs();
    thumbs.hidden = !on;
    button('thumbs').setAttribute('aria-pressed', String(on));
    if (on) {
      say(...pagesAt(index, total, two));
      const current = thumbs.querySelector('[aria-current]');
      if (current) thumbs.scrollTop = current.offsetTop - 16;
    }
  }

  function makeThumbs() {
    const width = Math.round(120 * Math.min(window.devicePixelRatio || 1, 2));
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        seen.unobserve(entry.target);
        const n = Number(entry.target.dataset.page);
        draw(n, width).then((source) => {
          const copy = entry.target.querySelector('canvas');
          copy.width = source.width;
          copy.height = source.height;
          copy.getContext('2d').drawImage(source, 0, 0);
        });
      }
    }, { root: thumbs, rootMargin: '200px 0px' });
    for (let n = 1; n <= total; n++) {
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.dataset.page = n;
      thumb.setAttribute('aria-label', `Page ${n}`);
      const canvas = document.createElement('canvas');
      canvas.style.aspectRatio = ratio;
      const label = document.createElement('span');
      label.textContent = n;
      thumb.append(canvas, label);
      thumb.addEventListener('click', () => { showThumbs(false); go(n); });
      thumbs.append(thumb);
      seen.observe(thumb);
    }
  }

  // ---- controls ----
  function wire() {
    const actions = {
      first: () => turnTo(0),
      prev: () => step(-1),
      next: () => step(1),
      last: () => turnTo(lastSpread(total, two)),
      thumbs: () => showThumbs(thumbs.hidden),
      'zoom-in': () => setZoom(zoom + 1),
      'zoom-out': () => setZoom(zoom - 1),
      full: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen())
        .catch((err) => console.warn('[report] full screen was refused', err)),
    };
    for (const [action, run] of Object.entries(actions)) button(action).addEventListener('click', run);
    if (!document.fullscreenEnabled) button('full').hidden = true;
    number.addEventListener('change', () => go(Number(number.value)));

    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !thumbs.hidden) return void showThumbs(false);
      if (event.target === number || !thumbs.hidden) return;
      const key = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[event.key];
      if (!key) return;
      event.preventDefault();
      actions[key]();
    });

    // a swipe or a click on either side turns the page; while zoomed, the mouse drags the page about instead
    let start = null;
    view.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      start = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
    });
    view.addEventListener('pointermove', (event) => {
      if (!start || zoom === 0 || event.pointerType !== 'mouse') return;
      view.scrollLeft = start.left - (event.clientX - start.x);
      view.scrollTop = start.top - (event.clientY - start.y);
    });
    view.addEventListener('pointercancel', () => { start = null; });
    view.addEventListener('pointerup', (event) => {
      if (!start) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (zoom > 0) return;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) return void step(dx < 0 ? 1 : -1);
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && event.target.closest('.flipbook__book')) {
        const box = view.getBoundingClientRect();
        step(event.clientX < box.left + box.width / 2 ? -1 : 1);
      }
    });

    let width = window.innerWidth, later;
    window.addEventListener('resize', () => {
      clearTimeout(later);
      later = setTimeout(() => {
        // phones resize as their toolbars slide; only a new width (or full screen) changes the book
        if (window.innerWidth === width && document.fullscreenElement !== root) return;
        width = window.innerWidth;
        relayout();
      }, 150);
    });
    document.addEventListener('fullscreenchange', () => {
      button('full').setAttribute('aria-pressed', String(document.fullscreenElement === root));
      requestAnimationFrame(relayout);
    });
  }

  function setZoom(level) {
    zoom = Math.min(ZOOMS.length - 1, Math.max(0, level));
    size();
    settle(index).then(() => {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      if (zoom === 0) view.scrollTop = 0;
    });
  }

  return { open, go, failed: () => failed };
}
