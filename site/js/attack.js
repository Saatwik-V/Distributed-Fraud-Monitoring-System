/* Chapter 3. Pick a crime. On the recorded run the real decisions are replayed; on the live system it is really launched. */
import {$, $$, el, KIND, rupees, still, WORD} from './util.js';

const WAIT = ms => new Promise(r => setTimeout(r, ms));
export function attack(data, water, live) {
  const feed = $('#attack-feed'), said = $('#attack-said'), stories = {};
  const demo = name => { const id = data.payments.filter(p => p.id.startsWith('SIM-' + name)).at(-1)?.id.replace(/-\d+$/, ''); return data.payments.filter(p => id && p.id.startsWith(id)); };
  stories.takeover = {rows: demo('takeover'), speed: 6, end: () => 'Stopped on its own evidence: a new phone, a new city and a strange amount.'};
  stories.ring = {rows: demo('ring'), speed: 24, end: (n, m) => `${n} of ${m} were stopped. The first passes because there is no ring yet. Once the accounts connect, the graph starts to see it, though some still get through.${others.length ? ` Earlier rings in this run: ${others.join(' and ')} stopped.` : ''}`};
  const rings = new Map();
  for (const p of data.payments) if (p.id.startsWith('SIM-ring')) { const id = p.id.replace(/-\d+$/, ''), r = rings.get(id) || [0, 0]; r[0] += p.d > 0; r[1]++; rings.set(id, r); }
  const others = [...rings.values()].slice(0, -1).map(([n, m]) => `${n} of ${m}`);
  const big = data.payments.find(p => p.d === 2 && p.why.some(w => w.includes('6,00,000')));
  stories.large = {rows: big ? data.payments.filter(p => p.from === big.from && p.d) : [], speed: 12, end: () => 'The first was held for review. The second pushed the total past ₹6,00,000 in two minutes, so it was blocked.'};
  let turn = 0;
  function row(p) {
    const r = el('li', {class: 'pay ' + KIND[p.d]}, el('div', {class: 'who'}, el('b', {text: rupees(p.amount)}), el('span', {text: `${p.from.slice(-4)} to ${p.to.slice(-4)}`})),
      el('span', {class: 'mark ' + KIND[p.d], text: WORD[p.d]}), el('p', {text: p.why?.length ? p.why.at(-1) : 'No detector was worried enough to stop it.'}));
    feed.prepend(r);
    if (!still) r.animate([{transform: 'translateY(-46px) scale(.9)', opacity: 0}, {transform: 'translateY(7px) scale(1.015)', opacity: 1, offset: .55}, {transform: 'translateY(-2px)', offset: .8}, {transform: 'none'}], {duration: 620, easing: 'ease-out'});
    if (p.d) { const b = r.getBoundingClientRect(); water.ripple(b.left + b.width / 2, b.top + 30, p.d === 2 ? 15 : 8); }
  }
  async function play(name) {
    const mine = ++turn, s = stories[name];
    $$('[data-attack]').forEach(b => b.setAttribute('aria-pressed', b.dataset.attack === name));
    feed.replaceChildren(); $('#attack-box').classList.add('busy');
    if (innerWidth <= 820) $('#attack-box').scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'center'});
    said.textContent = s.rows.length === 1 ? 'One payment is on its way.' : `${s.rows.length} payments are on their way, ${s.speed} times faster than they happened.`;
    let before = s.rows[0]?.t;
    await WAIT(still ? 0 : 700);
    for (const p of s.rows) {
      if (!still) await WAIT(Math.min(2200, (p.t - before) / s.speed));
      if (mine !== turn) return;
      before = p.t; row(p);
    }
    if (!still) await WAIT(600);
    if (mine !== turn) return;
    $('#attack-box').classList.remove('busy');
    said.textContent = s.end(s.rows.filter(p => p.d).length, s.rows.length);
  }
  $$('[data-attack]').forEach(b => { if (!stories[b.dataset.attack]?.rows.length) b.hidden = true; b.onclick = () => play(b.dataset.attack); });
  return {play};
}
