export const $ = (q, from = document) => from.querySelector(q);
export const $$ = (q, from = document) => [...from.querySelectorAll(q)];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const rupees = x => '₹' + Math.round(x).toLocaleString('en-IN');
export const clock = t => new Date(t).toLocaleTimeString('en-GB', {timeZone: 'Asia/Kolkata'});
export const WORD = ['Approved', 'Sent for review', 'Blocked'];
export const KIND = ['ok', 'review', 'block'];

/** Builds an element. Text is always set as text, so data can never become markup. */
export function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...children.filter(c => c !== null && c !== undefined));
  return e;
}
export function svg(tag, props = {}, ...children) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}

/** One animation loop for the whole page. A job runs only while its section is on screen. */
const jobs = new Set();
let last = performance.now();
export function onFrame(run, section) {
  const job = {run, on: !section};
  if (section) new IntersectionObserver(([e]) => { job.on = e.isIntersecting; }, {rootMargin: '10%'}).observe(section);
  jobs.add(job);
  return () => jobs.delete(job);
}
(function loop(now) {
  const dt = clamp((now - last) / 1000, 0, .05);
  last = now;
  for (const j of jobs) if (j.on) j.run(dt, now / 1000);
  requestAnimationFrame(loop);
})(last);

/** A damped spring. Steps in small slices so it stays stable when frames are slow. */
export class Spring {
  constructor(x = 0, stiffness = 170, damping = 20) { Object.assign(this, {x, to: x, v: 0, k: stiffness, c: damping}); }
  step(dt) {
    if (still) { this.x = this.to; this.v = 0; return this.x; }
    for (let t = dt; t > 0; t -= .008) { const h = Math.min(t, .008); this.v += ((this.to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
  get resting() { return Math.abs(this.to - this.x) < .001 && Math.abs(this.v) < .001; }
}

/** Sizes a canvas to its box and returns a context in CSS pixels. */
export function fit(canvas) {
  const r = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  const c = canvas.getContext('2d');
  c.setTransform(r, 0, 0, r, 0, 0);
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}
export const scrollTo = target => target.scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'});
