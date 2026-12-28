/* Chapter 2. One real payment goes through the three detectors as you scroll. */
import {$, $$, Spring, clamp, clock, onFrame, rupees} from './util.js';
import {gauge} from './gauge.js';

export function detect(data, water) {
  const section = $('#detect'), stage = $('.stage', section), steps = $$('.step', section), drop = $('#drop'), stations = $$('.station', section);
  const isStory = p => p.d === 2 && p.why && p.s[0] < .1 && p.s[1] > .9 && p.about.group > 2 && p.amount < 50000;
  const p = data.payments.filter(isStory).at(-1);
  if (!p) { section.hidden = true; return; }
  const usual = Math.round(p.amount / p.about.usual), fill = {amount: rupees(p.amount), from: p.from.slice(-4), to: p.to.slice(-4), time: clock(p.t), usual,
    habits: Math.round(p.s[0] * 100) + '%', links: Math.round(p.s[1] * 100) + '%', final: Math.round(p.s[2] * 100) + '%', group: p.about.group, took: p.took.toFixed(1)};
  $$('[data-fill]', section).forEach(e => { e.textContent = fill[e.dataset.fill]; });
  const glass = stations.map(s => gauge($('.gauge', s), section));
  const x = new Spring(0, 70, 13), y = new Spring(0, 70, 13);
  let step = -1;
  const go = n => {
    if (n === step) return;
    const forward = n > step; step = n;
    steps.forEach((s, i) => { s.classList.toggle('on', i === n); s.setAttribute('aria-current', i === n ? 'step' : 'false'); });
    stations.forEach((s, i) => { s.classList.toggle('on', i === n - 1); s.classList.toggle('done', i < n - 1); });
    glass[0].set(0, '', n >= 1 ? '0 of 4' : '');
    glass[1].set(n >= 2 ? p.s[0] : 0, 'ok', n >= 2 ? undefined : '');
    glass[2].set(n >= 3 ? p.s[1] : 0, 'block', n >= 3 ? undefined : '');
    drop.classList.toggle('stopped', n === 4);
    if (forward && n > 0 && section.getBoundingClientRect().top < 1) { const b = (n < 4 ? stations[n - 1] : stage).getBoundingClientRect(); water.ripple(b.left + b.width / 2, b.top + b.height / 2, n === 4 ? 20 : 9); }
  };
  const aim = () => {
    const box = stage.getBoundingClientRect(), spot = step === 0 ? $('.start', stage) : step === 4 ? $('.end', stage) : stations[step - 1], b = spot.getBoundingClientRect();
    x.to = b.left - box.left + b.width / 2; y.to = b.top - box.top + (step > 0 && step < 4 ? -8 : b.height / 2);
  };
  const read = () => {
    const b = section.getBoundingClientRect(), t = clamp(-b.top / Math.max(1, b.height - innerHeight));
    go(Math.min(4, Math.floor(t * 5)));
  };
  addEventListener('scroll', read, {passive: true}); addEventListener('resize', read); read(); aim(); x.x = x.to; y.x = y.to;
  onFrame(dt => {
    aim(); x.step(dt); y.step(dt);
    const squash = clamp(Math.abs(x.v) / 2600, 0, .22);
    drop.style.transform = `translate(${x.x}px,${y.x}px) translate(-50%,-50%) scale(${1 + squash},${1 - squash})`;
  }, section);
}
