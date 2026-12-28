/* Chapter 4. The ring as a set of springs you can pull. Unjoined, it is only a pile of ordinary payments. */
import {$, $$, KIND, clamp, onFrame, rupees, still, svg, WORD} from './util.js';

let stop = null;
/** Draws one ring. Called again when a ring has just finished on the live system. */
export function ring(pays, water) {
  if (stop) { stop(); stop = null; }
  const section = $('#ring'), host = $('#ring-graph'), note = $('#ring-note');
  if (!pays.length) { section.hidden = true; return; }
  const names = [...new Set(pays.flatMap(p => [p.from, p.to]))], start = pays[0].from, end = pays.filter(p => p.from !== start)[0].to;
  const mules = names.filter(n => n !== start && n !== end);
  const role = n => n === start ? 'Sender' : n === end ? 'Collector' : 'Go-between';
  const nodes = names.map((n, i) => ({n, x: 0, y: 0, vx: 0, vy: 0, r: n === start || n === end ? 30 : 22, i}));
  const by = Object.fromEntries(nodes.map(n => [n.n, n]));
  const links = pays.map(p => ({p, a: by[p.from], b: by[p.to], path: svg('path', {class: 'link ' + KIND[p.d]}), dot: svg('circle', {r: 5, class: 'coin ' + KIND[p.d]})}));
  const root = svg('svg', {role: 'group', 'aria-label': 'Accounts in the ring. Choose one to see what it received and sent.'}, svg('g', {class: 'links'}, ...links.map(l => l.path)), svg('g', {class: 'coins', 'aria-hidden': 'true'}, ...links.map(l => l.dot)));
  let W = 0, H = 0, joined = true, held = null, chosen = null, first = true;
  const home = n => {
    const tall = W < 560, m = mules.indexOf(n.n), k = m < 0 ? .5 : (m + .5) / mules.length;
    if (!joined) { const a = n.i * 2.4, r = .16 + .3 * ((n.i * 37 % 10) / 10); return [clamp(W * (.5 + Math.cos(a) * r * 1.35), 44, W - 44), clamp(H * (.5 + Math.sin(a) * r), 44, H - 44)]; }
    const along = n.n === start ? .1 : n.n === end ? .9 : .5, across = m < 0 ? .5 : .08 + k * .84;
    return tall ? [W * (.06 + .88 * (m < 0 ? .5 : k)), H * along] : [W * along, H * across];
  };
  const say = n => {
    chosen = n; nodes.forEach(k => k.g.classList.toggle('on', k === n));
    const got = pays.filter(p => p.to === n.n), sent = pays.filter(p => p.from === n.n), sum = a => rupees(a.reduce((s, p) => s + p.amount, 0));
    note.replaceChildren(Object.assign(document.createElement('b'), {textContent: `${role(n.n)}, account ${n.n.slice(-4)}. `}),
      n.n === start ? `Tried to send ${sum(sent)} to ${sent.length} accounts.` : n.n === end ? `Was sent ${sum(got)} by ${got.length} accounts.` : `Was sent ${sum(got)}, then tried to pass on ${sum(sent)} after ${Math.round((sent[0].t - got[0].t) / 1000)} seconds. ${WORD[got[0].d]} on the way in, ${WORD[sent[0].d].toLowerCase()} on the way out.`);
  };
  for (const n of nodes) {
    n.g = svg('g', {class: 'node', tabindex: 0, role: 'button', 'aria-label': `${role(n.n)}, account ${n.n.slice(-4)}`}, svg('circle', {r: n.r}), svg('path', {d: `M${-n.r * .6} ${-n.r * .35}A${n.r * .72} ${n.r * .72} 0 0 1 ${-n.r * .1} ${-n.r * .72}`, class: 'shine'}));
    const t = svg('text', {'text-anchor': 'middle', y: 5}); t.textContent = n.n.slice(-4); n.g.append(t); root.append(n.g);
    n.g.addEventListener('pointerdown', e => { held = n; n.g.setPointerCapture(e.pointerId); say(n); });
    n.g.addEventListener('pointermove', e => { if (held !== n) return; const b = host.getBoundingClientRect(); n.x = clamp(e.clientX - b.left, n.r, W - n.r); n.y = clamp(e.clientY - b.top, n.r, H - n.r); n.vx = n.vy = 0; });
    const drop = () => { if (held === n) { held = null; const b = host.getBoundingClientRect(); water.ripple(b.left + n.x, b.top + n.y, 12); } };
    n.g.addEventListener('pointerup', drop); n.g.addEventListener('pointercancel', drop);
    n.g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); say(n); } });
  }
  host.replaceChildren(root);
  const set = on => {
    joined = on; host.classList.toggle('apart', !on); $$('[data-join]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.join === '1') === on));
    if (!on) { chosen = null; nodes.forEach(k => k.g.classList.remove('on')); }
    note.textContent = on ? `Joined up, ${pays.length} payments become one shape: money leaves one account, passes through ${mules.length} others and lands in one place. Pull an account, or choose one.`
      : `${nodes.length} separate accounts making payments of ${rupees(Math.min(...pays.map(p => p.amount)))} to ${rupees(Math.max(...pays.map(p => p.amount)))}. All of them are far below the ₹50,000 limit.`;
  };
  $$('[data-join]').forEach(b => { b.onclick = () => set(b.dataset.join === '1'); }); set(true);
  stop = onFrame((dt, t) => {
    const w = host.clientWidth, h = host.clientHeight;
    if (w !== W || h !== H) { W = w; H = h; root.setAttribute('viewBox', `0 0 ${w} ${h}`); }
    for (const n of nodes) {
      const [hx, hy] = home(n);
      if (first || still) { if (n !== held) { n.x = hx; n.y = hy; } continue; }
      if (n === held) continue;
      let ax = (hx - n.x) * 34 - n.vx * 5.5, ay = (hy - n.y) * 34 - n.vy * 5.5;
      if (joined) for (const l of links) { const o = l.a === n ? l.b : l.b === n ? l.a : null; if (o) { const [ox, oy] = home(o); ax += ((o.x - ox) - (n.x - hx)) * 7; ay += ((o.y - oy) - (n.y - hy)) * 7; } }
      else { ax += Math.sin(t * .9 + n.i * 2) * 30; ay += Math.cos(t * .7 + n.i) * 30; }
      n.vx += ax * dt; n.vy += ay * dt; n.x = clamp(n.x + n.vx * dt, n.r, W - n.r); n.y = clamp(n.y + n.vy * dt, n.r, H - n.r);
    }
    first = false;
    for (const n of nodes) n.g.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)}) scale(${W < 560 ? .78 : 1})`);
    links.forEach((l, i) => {
      const mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2; l.path.setAttribute('d', `M${l.a.x.toFixed(1)} ${l.a.y.toFixed(1)}Q${mx.toFixed(1)} ${(my + 6).toFixed(1)} ${l.b.x.toFixed(1)} ${l.b.y.toFixed(1)}`);
      const k = still ? .5 : (t * .28 + i * .071) % 1; l.dot.setAttribute('cx', l.a.x + (l.b.x - l.a.x) * k); l.dot.setAttribute('cy', l.a.y + (l.b.y - l.a.y) * k + 12 * k * (1 - k));
    });
  }, section);
}
