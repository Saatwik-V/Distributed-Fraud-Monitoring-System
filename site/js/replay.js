/* When the live system is off, the control room plays the recording instead of standing still. */
import {$, still} from './util.js';

const SPEED = 20, SPAN = 45 * 60e3, HOLD = 10, STEP = 250;

export function replay(data, control) {
  const bar = $('#replay'), button = $('button', bar), label = $('span', bar), all = data.payments;
  const end = all.at(-1)?.t ?? 0, begin = Math.max(end - SPAN, (all[0]?.t ?? 0) + 30 * 60e3);
  let at = begin, held = 0, paused = still, live = false, seen = false, over = false;
  if (end - begin < 5 * 60e3) return {live() {}};  // too short to be worth playing
  const batches = data.batches.map(b => ({...b, t: Date.parse(b.at + 'Z')}));
  function draw() {
    // Only what had been decided by then, so payments appear the way they did.
    const payments = all.filter(p => p.at <= at), done = batches.filter(b => b.t <= at);
    control.update({...data, payments, batches: done.length > 20 ? done : data.batches, status: {...data.status, updated_at: new Date(at).toISOString().slice(0, -1)}});
  }
  const show = () => { bar.hidden = live; button.textContent = paused ? 'Play' : 'Pause'; label.textContent = paused ? 'Recording paused' : `Replaying ${SPEED} times faster`; };
  button.onclick = () => { paused = !paused; show(); };
  // Hold still while someone is reading a point or picking from the list.
  for (const area of ['#now .plot', '#stopped']) { $(area).addEventListener('pointerenter', () => { over = true; }); $(area).addEventListener('pointerleave', () => { over = false; }); }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe($('#room'));
  setInterval(() => {
    if (live || paused || over || !seen || document.hidden) return;
    if (at >= end) { held += STEP / 1000; if (held < HOLD) return; held = 0; at = begin; } else at = Math.min(end, at + STEP * SPEED);
    draw();
  }, STEP);
  show(); if (!still) draw();
  return {live(on) { live = on; show(); if (!on && !still) draw(); }};
}
