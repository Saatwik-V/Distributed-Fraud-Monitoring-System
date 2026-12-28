/* Chapter 5. Switch off a part and see what our own failure test measured. */
import {$, $$, Spring, fit, onFrame, still} from './util.js';

export function outage(facts, water) {
  const section = $('#break'), canvas = $('#pipe'), parts = $$('[data-part]', section), title = $('#out-title'), text = $('#out-text'), pause = $('#out-pause'), wrong = $('#out-wrong');
  const flow = new Spring(1, 40, 11), clock = new Spring(0, 30, 11);
  let off = null, until = 0;
  const dots = Array.from({length: 90}, (_, i) => ({x: i / 90, y: Math.sin(i * 12.9) * .5, v: .7 + (i * 37 % 10) / 16}));
  const tests = facts.failures;
  function cut(name) {
    const t = tests[name]; off = name; until = performance.now() + 900 + t.pause * 28;
    parts.forEach(p => { p.classList.toggle('off', p.dataset.part === name && name !== 'duplicates'); p.setAttribute('aria-pressed', p.dataset.part === name); });
    flow.to = name === 'duplicates' ? 1 : .03; clock.x = 0; clock.to = t.pause; section.dataset.state = 'down';
    title.textContent = t.what + '.'; text.textContent = t.happened + '.'; wrong.textContent = 'Checking every result';
    const b = parts.find(p => p.dataset.part === name).getBoundingClientRect(); water.ripple(b.left + b.width / 2, b.top + b.height / 2, 30);
    if (still) { until = 0; }
  }
  parts.forEach(p => { p.onclick = () => cut(p.dataset.part); });
  onFrame((dt, t) => {
    const f = flow.step(dt), [c, w, h] = fit(canvas), now = performance.now(), tall = h > w;
    if (off) {
      pause.textContent = Math.round(Math.max(0, clock.step(dt))) + ' s';
      if (now > until && section.dataset.state === 'down') { section.dataset.state = 'back'; flow.to = 1; clock.x = clock.to; const r = tests[off]; wrong.textContent = `${r.wrong} of ${r.rows.toLocaleString('en-IN')}`; }
    }
    for (const d of dots) {
      if (!still) d.x = (d.x + dt * .16 * d.v * f) % 1;
      const y = d.y * (1 + .3 * Math.sin(t + d.x * 9)) * (tall ? w : h) * .34 * (.35 + Math.abs(d.x - .5));
      c.fillStyle = `rgba(150,226,220,${.25 + .5 * f})`; c.beginPath(); c.arc(tall ? w / 2 + y : d.x * w, tall ? d.x * h : h / 2 + y, 2.6, 0, 7); c.fill();
    }
  }, section);
  return {cut};
}
