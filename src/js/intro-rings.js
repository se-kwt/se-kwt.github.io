// The woven rings around the intro crest: four bands of thin wavy lines that spread outwards in a 3 s loop.
// Each band is one wavy ring repeated several times, every copy turned and enlarged a little more than the last.
// The motion values (frames at 24 fps) follow the design study; the ring shape is drawn here.
const FPS = 23.976;
const LOOP_START = 204;
const LOOP_LENGTH = 72;

const RADIUS = 214;
const WAVES = 12;
const DEPTH = 4.5;

// [from frame, to frame, from value, to value]
const SPREAD = [210, 252, 0.9, 1.73]; // all four bands together
const BANDS = [
  { copies: 11, from: LOOP_START, fadeIn: [204, 214, 0, 1], size: [204, 204, 0.922, 0.922], turn: [210, 240, 0, 3], grow: [210, 240, 1, 1.009] },
  { copies: 9, from: 227, size: [214, 244, 0.924, 0.974], turn: [218, 248, 0, -4], grow: [218, 248, 1, 1.03] },
  { copies: 11, from: 235, size: [218, 248, 0.922, 1.222], turn: [226, 256, 0, 3], grow: [226, 256, 1, 1.009] },
  { copies: 11, from: 243, size: [222, 252, 0.923, 1.333], turn: [234, 264, 0, -2], grow: [234, 264, 1, 1.02] },
];

// cubic-bezier(.56, 0, 0, 1): a slow start and a long, soft finish
function ease(x) {
  const at = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (at(mid, 0.56, 0) < x) low = mid;
    else high = mid;
  }
  return at((low + high) / 2, 0, 1);
}

function tween([start, end, a, b], frame) {
  if (frame <= start) return a;
  if (frame >= end) return b;
  return a + (b - a) * ease((frame - start) / (end - start));
}

function wavyRing() {
  const points = [];
  for (let i = 0; i < 240; i++) {
    const angle = (i / 240) * Math.PI * 2;
    const r = RADIUS + DEPTH * Math.sin(angle * WAVES);
    points.push(`${(r * Math.cos(angle)).toFixed(2)} ${(r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

// Draws into the given <svg viewBox="0 0 1920 1473"> and returns a function that stops the loop.
export function startRings(svg) {
  if (!svg) return () => {};
  const NS = 'http://www.w3.org/2000/svg';
  const d = wavyRing();
  const centre = document.createElementNS(NS, 'g');
  centre.setAttribute('transform', 'translate(960 736.5)');
  const bands = BANDS.map((band) => {
    const group = document.createElementNS(NS, 'g');
    const paths = Array.from({ length: band.copies }, () => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      group.appendChild(path);
      return path;
    });
    centre.appendChild(group);
    return { ...band, group, paths };
  });
  svg.replaceChildren(centre);

  let began = null;
  let request = 0;
  const draw = (now) => {
    began ??= now;
    const frame = LOOP_START + ((((now - began) / 1000) * FPS) % LOOP_LENGTH);
    const spread = tween(SPREAD, frame);
    for (const band of bands) {
      band.group.style.display = frame >= band.from ? '' : 'none';
      band.group.style.opacity = band.fadeIn ? tween(band.fadeIn, frame) : 1;
      band.group.setAttribute('transform', `scale(${spread * tween(band.size, frame)})`);
      const turn = tween(band.turn, frame);
      const grow = tween(band.grow, frame);
      band.paths.forEach((path, i) => path.setAttribute('transform', `rotate(${turn * i}) scale(${grow ** i})`));
    }
    request = requestAnimationFrame(draw);
  };
  request = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(request);
}
