/* Chapter 3. Pick a crime. On the recorded run the real decisions are replayed; on the live system it is really launched. */
import {$, $$, el, KIND, rupees, still, WORD} from './util.js';

const WAIT = ms => new Promise(r => setTimeout(r, ms));
const END = {
  takeover: () => 'Decided on its own evidence: a new phone, a new city and a strange amount.',
  burst: (n, m) => `${n} of ${m} were stopped. One small payment looks normal. The speed is what gives the thief away.`,
  ring: (n, m) => `${n} of ${m} were stopped. The first passes because there is no ring yet. Once the accounts connect, the graph starts to see it, though some can still get through.`,
  large: () => 'The first was held for review. The second pushed the total past ₹6,00,000 in two minutes, so it was blocked.',
};
const SPEED = {takeover: 1, burst: 6, ring: 24, large: 12};
export const launchId = p => p.id.replace(/-\d+$/, '');
/** The payments of the newest finished story of one kind. */
export function demo(payments, name) {
  const last = payments.filter(p => p.id.startsWith(`SIM-${name}-`)).at(-1), id = last && launchId(last);
  return id ? payments.filter(p => launchId(p) === id) : [];
}

export function attack(data, water, system) {
  const feed = $('#attack-feed'), said = $('#attack-said'), box = $('#attack-box'), buttons = $$('[data-attack]');
  let turn = 0, watching = null, ticking = 0;
  const big = data.payments.find(p => p.d === 2 && p.why.some(w => w.includes('6,00,000')));
  const stories = Object.fromEntries(['takeover', 'burst', 'ring'].map(n => [n, demo(data.payments, n)]));
  stories.large = big ? data.payments.filter(p => p.from === big.from && p.d) : [];
  function row(p) {
    const r = el('li', {class: 'pay ' + KIND[p.d]}, el('div', {class: 'who'}, el('b', {text: rupees(p.amount)}), el('span', {text: `${p.from.slice(-4)} to ${p.to.slice(-4)}`})),
      el('span', {class: 'mark ' + KIND[p.d], text: WORD[p.d]}), el('p', {text: p.why?.length ? p.why.join(' ') : 'No detector was worried enough to stop it.'}));
    feed.prepend(r);
    if (!still) r.animate([{transform: 'translateY(-46px) scale(.9)', opacity: 0}, {transform: 'translateY(7px) scale(1.015)', opacity: 1, offset: .55}, {transform: 'translateY(-2px)', offset: .8}, {transform: 'none'}], {duration: 620, easing: 'ease-out'});
    if (p.d) { const b = r.getBoundingClientRect(); water.ripple(b.left + b.width / 2, b.top + 30, p.d === 2 ? 15 : 8); }
  }
  function begin(name) {
    clearInterval(ticking); watching = null; feed.replaceChildren(); box.classList.add('busy');
    buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.attack === name));
    if (innerWidth <= 820) box.scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'center'});
    return ++turn;
  }
  const finish = (name, rows) => { box.classList.remove('busy'); said.textContent = END[name](rows.filter(p => p.d).length, rows.length); };
  async function replay(name) {
    const mine = begin(name), rows = stories[name], speed = SPEED[name];
    said.textContent = rows.length === 1 ? 'Replaying one payment from the recorded run.' : `Replaying ${rows.length} payments from the recorded run, ${speed} times faster than they happened.`;
    let before = rows[0].t;
    await WAIT(still ? 0 : 700);
    for (const p of rows) {
      if (!still) await WAIT(Math.min(2200, (p.t - before) / speed));
      if (mine !== turn) return;
      before = p.t; row(p);
    }
    if (!still) await WAIT(600);
    if (mine === turn) finish(name, rows);
  }
  /** Shows a story while the live system decides it. */
  function watch(run) {
    begin(run.name); watching = {run, shown: new Set(), total: run.total, began: Date.now()};
    const tell = () => {
      if (!watching) return;
      const n = watching.shown.size, s = Math.max(0, Math.round((Date.now() - watching.began) / 1000));
      if (watching.run.failed) { said.textContent = 'The payments could not be sent. Try again in two minutes.'; box.classList.remove('busy'); clearInterval(ticking); return; }
      if (s > 420) { said.textContent = `${n} of ${watching.total} decisions arrived. The rest are taking too long, so this has stopped waiting.`; box.classList.remove('busy'); clearInterval(ticking); return; }
      said.textContent = n ? `${n} of ${watching.total} decided so far, live.` : `Sent to the live system ${s} seconds ago. The first decision usually takes about ten seconds.`;
    };
    tell(); ticking = setInterval(tell, 1000);
  }
  async function launch(name) {
    if (watching && watching.shown.size < watching.total && Date.now() - watching.began < 420e3) { said.textContent = 'One attack is still running. Let it finish first.'; return; }
    const r = await system.launchNow(name);
    if (r?.code === 202) watch(r.current);
    else if (r?.code === 429 && r.current) { if (Date.now() - r.current.started * 1000 < 300e3) { watch(r.current); update(latest); } said.textContent = `Someone launched an attack less than two minutes ago. You can launch another in ${r.wait} seconds.`; clearInterval(ticking); }
    else said.textContent = 'The live system did not answer. Try again in a moment.';
  }
  let latest = data;
  function update(d) {
    latest = d;
    if (!watching) return;
    if (d.kind !== 'live') { clearInterval(ticking); watching = null; box.classList.remove('busy'); said.textContent = 'The live system stopped answering. You can replay the recorded attacks instead.'; return; }
    if (system.launch?.current?.id === watching.run.id) watching.run = system.launch.current;
    for (const p of d.payments) if (launchId(p) === watching.run.id && !watching.shown.has(p.id)) { watching.shown.add(p.id); row(p); }
    if (watching.shown.size >= watching.total) { clearInterval(ticking); const rows = d.payments.filter(p => launchId(p) === watching.run.id); finish(watching.run.name, rows); watching = null; }
  }
  function mode(on) {
    turn++; if (!watching) { feed.replaceChildren(); box.classList.remove('busy'); said.textContent = 'Choose a crime to begin.'; buttons.forEach(b => b.setAttribute('aria-pressed', false)); }
    $('#attack-lead').textContent = on ? 'Pick a crime. It is really sent to the live system, and you watch the decisions arrive. A mule ring takes about five minutes.' : 'Pick a crime. You will see the decisions the system really made, in the order it made them.';
    buttons.forEach(b => { const n = b.dataset.attack; b.hidden = on ? n === 'large' : !stories[n].length; });
  }
  const play = name => system.on && name !== 'large' ? launch(name) : replay(name);
  buttons.forEach(b => { b.onclick = () => play(b.dataset.attack); });
  mode(false);
  // The tour only ever replays, so a visitor taking it does not use up the live launch.
  return {play, replay, update, mode};
}
