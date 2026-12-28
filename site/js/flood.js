/* Chapter 1. The cursor carries a lens. Inside it, stopped payments show their real colour. */
import {$, $$, Spring, clamp, el, mouse, onFrame, rupees, still, WORD, KIND} from './util.js';
import {place, speck} from './water.js';

export function flood(water, data) {
  const section = $('#flood'), tag = $('#catch'), tally = $('#tally');
  let hidden = [];
  const x = new Spring(innerWidth * .68, 120, 18), y = new Spring(innerHeight * .5, 120, 18), r = new Spring(0, 140, 17);
  const full = () => clamp(innerWidth * .085, 62, 118);
  let guided = null, touched = 0, shown = null, until = 0, inside = true;
  const count = () => { const n = hidden.filter(h => h.found).length; tally.textContent = n === hidden.length ? `All ${n} found.` : `${n} of ${hidden.length} found`; };
  /** New payments join the water. Those already found stay found. */
  function update(d) {
    const all = d.payments.filter(p => !p.id.startsWith('SIM-')), found = new Set(hidden.filter(h => h.found).map(h => h.p.id));
    hidden = all.filter(p => p.d).map(p => ({p, a: speck(p), found: found.has(p.id)}));
    water.load(all); $('#flood-count').textContent = all.length.toLocaleString('en-IN'); $('#flood-hidden').textContent = hidden.length;
    $('#flood-when').textContent = d.kind === 'live' ? 'payments this system decided in the last two hours' : 'payments from a real run of this system';
    count(); $('#find').hidden = !hidden.length;
  }
  update(data);
  const show = h => {
    h.found = true; shown = h; until = performance.now() + 5200; count();
    tag.replaceChildren(el('b', {text: rupees(h.p.amount)}), el('span', {class: 'mark ' + KIND[h.p.d], text: WORD[h.p.d]}), el('p', {text: h.p.why[0]}));
    tag.hidden = false;
  };
  const at = h => place(h.a, water.time, innerWidth, innerHeight);
  const move = e => { if (guided) return; x.to = e.clientX; y.to = e.clientY; touched = performance.now(); };
  if (mouse) addEventListener('pointermove', move, {passive: true});
  section.addEventListener('pointerdown', e => { if (e.target.closest('button,a')) return; move(e); water.ripple(e.clientX, e.clientY, 14); });
  /** Takes the lens to a payment that has not been found yet. */
  function find() {
    // On a wide screen, prefer one beside the words, so that the lens and its card do not cover them.
    const words = innerWidth < 720 ? 0 : $('.glass', section).getBoundingClientRect().right + full();
    const far = h => { const [px, py] = at(h); return Math.hypot(px - x.x, py - y.x) + (px < words ? 1e4 : 0) + (py < 90 || py > innerHeight - 130 ? 1e4 : 0); };
    const next = hidden.filter(h => !h.found && at(h)[0] > 40 && at(h)[0] < innerWidth - 40).sort((a, b) => far(a) - far(b))[0] || hidden[0];
    if (!next) return;
    guided = next; touched = performance.now();
    if (still) { [x.x, y.x] = [x.to, y.to] = at(next); show(next); guided = null; water.lens = [x.x, y.x, full()]; water.draw(0); position(); }
  }
  $('#find').onclick = find;
  function position() {
    if (!shown) return;
    if (innerWidth < 720) { tag.style.transform = `translate(${(innerWidth - tag.offsetWidth) / 2}px,${document.documentElement.classList.contains('touring') ? innerHeight - tag.offsetHeight - 88 : 66}px)`; return; }
    const [px, py] = at(shown), w = tag.offsetWidth, h = tag.offsetHeight, gap = full() + 14;
    const beside = px + gap + w < innerWidth - 12, left = beside ? px + gap : clamp(px - w / 2, 12, innerWidth - w - 12);
    const top = beside ? py - h / 2 : py + gap + h < innerHeight - 90 ? py + gap : py - gap - h;
    tag.style.transform = `translate(${left}px,${clamp(top, 70, innerHeight - h - 90)}px)`;
  }
  new IntersectionObserver(([e]) => { inside = e.intersectionRatio > .35; if (!inside) { tag.hidden = true; shown = null; } }, {threshold: [0, .35, .6]}).observe(section);
  // Kinetic headline: letters near the cursor swell, as if seen through the lens.
  const letters = $$('#flood h1 .l'), size = letters.map(() => new Spring(0, 130, 15));
  let boxes = [];
  const measure = () => { boxes = letters.map(l => { const b = l.getBoundingClientRect(); return [b.left + b.width / 2, b.top + scrollY + b.height / 2]; }); };
  addEventListener('resize', measure); document.fonts.ready.then(measure);
  if (still) { water.lens = [x.x, y.x, full()]; r.x = r.to = full(); }
  onFrame((dt, t) => {
    if (!inside && r.x < .5) { water.lens = [0, 0, 0]; return; }
    const now = performance.now(), idle = now - touched > (mouse ? 6000 : 4000);
    if (guided) { [x.to, y.to] = at(guided); if (Math.hypot(x.x - x.to, y.x - y.to) < 14) { show(guided); guided = null; touched = now + 2500; } }
    else if (idle && !still) { const small = innerWidth < 720; x.to = innerWidth * (small ? .5 + .32 * Math.sin(t * .31) : .72 + .18 * Math.sin(t * .31)); y.to = innerHeight * (small ? .77 + .05 * Math.sin(t * .47) : .5 + .26 * Math.sin(t * .47)); }
    r.to = inside ? full() : 0;
    water.lens = [x.step(dt), y.step(dt), Math.max(0, r.step(dt))];
    if (!inside) return;
    if (!guided) for (const h of hidden) if (!h.found) { const [px, py] = at(h); if (Math.hypot(px - x.x, py - y.x) < full() * .55) { show(h); break; } }
    if (shown) { position(); if (now > until) { tag.hidden = true; shown = null; } }
    if (mouse && !still) letters.forEach((l, i) => {
      const b = boxes[i]; if (!b) return;
      size[i].to = clamp(1 - Math.hypot(b[0] - x.x, b[1] - scrollY - y.x) / 260);
      const was = size[i].x, s = size[i].step(dt);
      if (Math.abs(s - was) > .002) l.style.fontVariationSettings = `"wght" ${Math.round(620 + s * 280)}, "wdth" ${Math.round(112 - s * 26)}`;
    });
  });
  return {find, update};
}
