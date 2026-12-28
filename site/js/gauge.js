import {Spring, clamp, onFrame, still, svg} from './util.js';
let n = 0;
/** A round glass that fills with liquid to show a score from 0 to 1. */
export function gauge(host, section) {
  const id = 'g' + n++, level = new Spring(0, 60, 9), slosh = new Spring(0, 90, 5);
  let from = 0;
  const back = svg('path', {class: 'wave back'}), front = svg('path', {class: 'wave'}), num = svg('text', {x: 60, y: 70, 'text-anchor': 'middle', class: 'num'});
  host.append(svg('svg', {viewBox: '0 0 120 120', 'aria-hidden': 'true'}, svg('clipPath', {id}, svg('circle', {cx: 60, cy: 60, r: 53})),
    svg('circle', {cx: 60, cy: 60, r: 56, class: 'shell'}), svg('g', {'clip-path': `url(#${id})`}, back, front), svg('path', {d: 'M24 44A40 40 0 0 1 50 19', class: 'shine'}), num));
  const wave = (y, t, k, amp) => { let d = `M0 120V${y}`; for (let x = 0; x <= 120; x += 8) d += `L${x} ${(y + Math.sin(x * .055 + t * k) * amp).toFixed(2)}`; return d + 'V120Z'; };
  onFrame((dt, t) => {
    const x = Math.max(0, level.step(dt)); slosh.step(dt);
    const y = 113 - x * 106, amp = still ? 0 : x < .004 ? 0 : 2 + Math.min(9, Math.abs(level.v) * 9) + Math.abs(slosh.x);
    front.setAttribute('d', wave(y, t, 2.1, amp)); back.setAttribute('d', wave(y - 2, t, -1.6, amp * 1.2));
    // The liquid may bounce past its level. The number must not.
    num.textContent = host.dataset.text ?? Math.round(clamp(x, Math.min(from, level.to), Math.max(from, level.to)) * 100) + '%';
  }, section);
  return {set(x, kind, text) { if (level.to !== x) { slosh.v += 60; from = level.x; } level.to = x; host.dataset.kind = kind || ''; if (text === undefined) delete host.dataset.text; else host.dataset.text = text; }};
}
