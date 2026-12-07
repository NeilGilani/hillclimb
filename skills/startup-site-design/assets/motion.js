/* The few kinds of motion the reference sites use. Copy what you need into the page.
   See the "Motion" part of your direction file for which of these it uses, and when.
   Everything here does nothing under prefers-reduced-motion except show the final state. */

const CALM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';   // fast start, long soft landing

/* Things settle into place once, on load, one after another.
   arrive(document.querySelectorAll('.hero > *')) */
function arrive(els, o = {}) {
  if (CALM()) return;
  [...els].forEach((el, i) => el.animate(
    [{ opacity: 0, transform: `translateY(${o.rise ?? 10}px)` }, { opacity: 1, transform: 'none' }],
    { duration: o.duration ?? 900, delay: (o.delay ?? 0) + i * (o.gap ?? 80), easing: EASE_OUT, fill: 'backwards' }));
}

/* A hero picture fades in and eases down from slightly too large. settle(canvas) */
function settle(el, o = {}) {
  if (CALM()) return;
  el.animate([{ opacity: 0, transform: `scale(${o.from ?? 1.06})` }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none' }],
    { duration: o.duration ?? 2400, easing: EASE_OUT, fill: 'backwards' });
}

/* Run something once, the first time an element is properly on screen: start a chart, add rows.
   inView(chart, () => grow(chart)) */
function inView(el, fn, o = {}) {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); fn(el); } }, { threshold: o.threshold ?? 0.35 });
  io.observe(el);
}

/* A placeholder that types real examples, holds, clears and moves to the next.
   typeInto(textarea, ['Check the weather in Tokyo and save it as a file', '...']) stops for good once the visitor types. */
function typeInto(input, lines, o = {}) {
  if (CALM()) { input.placeholder = lines[0]; return; }
  let line = 0, n = 0, dir = 1, stopped = false;
  input.addEventListener('input', () => { stopped = true; });
  (function tick() {
    if (stopped) return;
    input.placeholder = lines[line].slice(0, n) || ' ';
    let wait = dir > 0 ? (o.speed ?? 34) + Math.random() * 30 : 12;
    if (dir > 0 && n === lines[line].length) { dir = -1; wait = o.hold ?? 2200; }
    else if (dir < 0 && n === 0) { dir = 1; line = (line + 1) % lines.length; wait = 400; }
    else n += dir;
    setTimeout(tick, wait);
  })();
}

/* One word in a headline changes every few seconds: the old one tips out, the new one tips in.
   cycle(document.querySelector('h1 .swap'), ['product', 'support agent', 'search']) */
function cycle(el, words, o = {}) {
  if (CALM()) return;
  let i = 0; el.style.display = 'inline-block';
  setInterval(() => {
    const out = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-0.35em)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    out.onfinish = () => { i = (i + 1) % words.length; el.textContent = words[i];
      el.animate([{ opacity: 0, transform: 'translateY(0.35em)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE_OUT, fill: 'forwards' }); };
  }, o.every ?? 3200);
}

/* A table that is alive: a new row arrives at the top every so often and the oldest leaves.
   liveRows(tbody, () => rowElement(), { every: 1800, keep: 8 }) */
function liveRows(body, make, o = {}) {
  if (CALM()) return;
  setInterval(() => {
    if (document.hidden) return;
    const row = make(); body.prepend(row);
    row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    while (body.children.length > (o.keep ?? 8)) body.lastElementChild.remove();
  }, o.every ?? 1800);
}
