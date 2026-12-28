/* Chapter 6. The control room: every tile answers one question, and choosing a payment anywhere explains it. */
import {$, $$, Spring, clamp, clock, el, fit, KIND, mouse, onFrame, rupees, still, WORD} from './util.js';
import {gauge} from './gauge.js';

const COLOR = ['#5d8b93', '#f0a000', '#d3301f'];
const SETUPS = [['Rules only', 'Rules'], ['Behaviour model only', 'Habits'], ['Graph only', 'Links'], ['Ensemble (all three)', 'All three']];
const TYPES = {
  all: ['All fraud', r => `Together they flag 86% of fraud, with ${r.false_alerts_per_1000} false alerts for every 1,000 honest payments.`],
  mule_ring: ['Mule rings', () => 'The account graph makes the difference here. A go-between looks normal alone.'],
  account_takeover: ['Stolen phones', () => 'The habits model does the work. A single stolen phone has no group to find.'],
  velocity_burst: ['Rapid bursts', () => 'Rules catch two in three. The habits model catches more.'],
  large_amount: ['Large amounts', () => 'The easy one. ₹50,000 or more is always reviewed.'],
  round_trip: ['Round trips', () => 'Our weak spot. The models never trained on this kind, and combining them does worse than habits alone.'],
};

export function room(data, facts) {
  const section = $('#room'), HALF = 30 * 60e3;
  let recent, now, chosen, mine = false, listed = '';
  const refresh = () => {
    const span = Math.min(30, Math.round((Date.parse(data.status.updated_at + 'Z') - (data.payments[0]?.t || 0)) / 60e3));
    $('#sums-title').textContent = span < 30 ? `The last ${Math.max(1, span)} minutes` : 'The last 30 minutes';
    now = Date.parse(data.status.updated_at + 'Z'); recent = data.payments.filter(p => p.t >= now - HALF);
    const n = d => recent.filter(p => p.d === d).length;
    $('#n-all').textContent = recent.length.toLocaleString('en-IN'); $('#n-review').textContent = n(1); $('#n-block').textContent = n(2);
    $('#n-time').textContent = data.status.latency_p50 ? Math.round(data.status.latency_p50) + ' s' : '–';
    // The list is rebuilt only when it changes, so it does not move under the cursor.
    const latest = data.payments.filter(p => p.d).reverse().slice(0, 14), ids = latest.map(p => p.id).join();
    if (ids !== listed) { listed = ids; const held = $('#stopped').contains(document.activeElement) && document.activeElement.dataset.id;
    $('#stopped').replaceChildren(...latest.map(p => el('li', {}, el('button', {type: 'button', 'data-id': p.id, onclick: () => { mine = true; choose(p); }},
      el('time', {text: clock(p.t).slice(0, 5)}), el('b', {text: rupees(p.amount)}), el('span', {class: 'mark ' + KIND[p.d], text: WORD[p.d]})))));
    if (held) $(`#stopped [data-id="${CSS.escape(held)}"]`)?.focus({preventScroll: true}); }
    $('#speed-say').textContent = !data.status.latency_p50 ? 'No payments have been decided since the system started.' : `Half of all payments are decided within ${data.status.latency_p50?.toFixed(0)} seconds and 95% within ${data.status.latency_p95?.toFixed(0)}. Payments are scored in groups, one group every 10 seconds.`;
  };

  // What is happening now
  const chart = $('#now-chart'), tip = $('#now-tip'), HI = 6, LO = 1.3; let pointer = null, near = null, spots = [];
  const px = (p, w) => 46 + (p.t - (now - HALF)) / HALF * (w - 58), py = (a, h) => 14 + (HI - clamp(Math.log10(a), LO, HI)) / (HI - LO) * (h - 42);
  chart.addEventListener('pointermove', e => { const b = chart.getBoundingClientRect(); pointer = [e.clientX - b.left, e.clientY - b.top]; });
  chart.addEventListener('pointerleave', () => { pointer = null; });
  chart.addEventListener('click', e => { const b = chart.getBoundingClientRect(); pointer = [e.clientX - b.left, e.clientY - b.top]; look(); if (near) { mine = true; choose(near.p, true); } });
  const look = () => { near = null; if (!pointer) return; let best = 26; for (const s of spots) { const d = Math.hypot(s.x - pointer[0], s.y - pointer[1]) - (s.p.d ? 9 : 0); if (d < best) { best = d; near = s; } } };
  onFrame((dt, t) => {
    const [c, w, h] = fit(chart); c.font = '500 12px Mona, sans-serif'; c.lineWidth = 1;
    for (const [a, label] of [[100, '₹100'], [1000, '₹1,000'], [10000, '₹10,000'], [100000, '₹1 lakh']]) { const y = py(a, h); c.strokeStyle = 'rgba(6,45,54,.1)'; c.beginPath(); c.moveTo(46, y); c.lineTo(w - 10, y); c.stroke(); c.fillStyle = '#3d626a'; c.textAlign = 'right'; c.fillText(label, 42, y + 4); }
    const cut = py(50000, h); c.setLineDash([5, 5]); c.strokeStyle = '#8a5b00'; c.beginPath(); c.moveTo(46, cut); c.lineTo(w - 10, cut); c.stroke(); c.setLineDash([]); c.fillStyle = '#704a00'; c.textAlign = 'left'; c.fillText(w < 460 ? '₹50,000: always reviewed' : 'From ₹50,000 up, always reviewed', 52, cut - 6);
    c.fillStyle = '#3d626a'; c.textAlign = 'center'; for (let m = 0; m <= 30; m += 10) c.fillText(clock(now - HALF + m * 60e3).slice(0, 5), clamp(46 + m / 30 * (w - 58), 60, w - 26), h - 6);
    spots = recent.map(p => ({p, x: px(p, w), y: py(p.amount, h)}));
    look();
    for (const s of spots) {
      // The cursor pushes nearby specks aside, like a finger in water. Stopped payments hold still.
      let {x, y} = s; if (pointer && !still && !s.p.d) { const dx = x - pointer[0], dy = y - pointer[1], l = Math.hypot(dx, dy); if (l < 60 && s !== near) { const f = (1 - l / 60) ** 2 * 12; x += dx / (l + .1) * f; y += dy / (l + .1) * f; } }
      c.fillStyle = COLOR[s.p.d]; c.globalAlpha = s.p.d ? 1 : .42; c.beginPath();
      if (s.p.d === 1) { c.moveTo(x, y - 8); c.lineTo(x + 8, y); c.lineTo(x, y + 8); c.lineTo(x - 8, y); c.closePath(); } else if (s.p.d === 2) c.rect(x - 6, y - 6, 12, 12); else c.arc(x, y, 2.8, 0, 7);
      c.fill(); c.globalAlpha = 1;
      if (s.p.d) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); if (!still) { const k = (t * .6 + s.x * .01) % 1; c.globalAlpha = 1 - k; c.strokeStyle = COLOR[s.p.d]; c.beginPath(); c.arc(x, y, 9 + k * 12, 0, 7); c.stroke(); c.globalAlpha = 1; } }
      if (s === near || s.p === chosen) { c.strokeStyle = '#062d36'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, s.p.d ? 13 : 7, 0, 7); c.stroke(); }
    }
    tip.hidden = !near; if (near) { tip.textContent = `${rupees(near.p.amount)} at ${clock(near.p.t)}. ${WORD[near.p.d]}.`; tip.style.transform = `translate(${clamp(near.x - tip.offsetWidth / 2, 4, w - tip.offsetWidth - 4)}px,${near.y > 60 ? near.y - 46 : near.y + 20}px)`; }
  }, section);

  // Why was it stopped
  const glass = $$('#why .gauge').map(g => gauge(g, section));
  function choose(p, stay) {
    chosen = p; $$('#stopped button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === p.id));
    $('#why-title').replaceChildren(rupees(p.amount) + ' ', el('span', {class: 'mark ' + KIND[p.d], text: WORD[p.d]}));
    const w = p.why?.length ? p.why : [p.d ? 'Several small signals together look unusual for this account.' : 'Nothing about this payment stood out, so it went through.'];
    $('#why-list').replaceChildren(...w.map(x => el('li', {text: x})));
    p.s.forEach((x, i) => glass[i].set(x, i < 2 ? x > .5 ? 'block' : x > .15 ? 'review' : 'ok' : KIND[p.d]));
    const a = p.about, yes = x => x === null ? 'Not known' : x ? 'New' : 'Used before';
    const f = [['Account', `${p.from.slice(-4)} to ${p.to.slice(-4)}`], ['Time', clock(p.t)], ...(a ? [['Usual amount', a.usual ? rupees(a.usual) : 'No history yet'], ['Phone', yes(a.newDevice)], ['City', yes(a.newCity)], ['Group size', a.group > 2 ? `${a.group} accounts` : 'None'], ['Decided in', `${p.took.toFixed(0)} seconds`]] : [])];
    $('#why-facts').replaceChildren(...f.map(([k, v]) => el('div', {}, el('dt', {text: k}), el('dd', {text: v}))));
    if (stay && innerWidth < 900) $('#why').scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'center'});
  }

  // Does it work
  const bars = $('#bars'), pick = $('#types'); const rows = SETUPS.map(([key, name]) => {
    const fill = el('i'), num = el('b'), s = new Spring(0, 90, 13); bars.append(el('div', {class: 'bar' + (name === 'All three' ? ' best' : '')}, el('span', {text: name}), el('div', {class: 'track'}, fill), num)); return {key, fill, num, s};
  });
  function type(k) {
    const r = facts.results; $$('button', pick).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === k));
    for (const row of rows) { const from = (k === 'all' ? r.overall : r.caught_by_pattern).find(x => x.setup === row.key); row.s.to = k === 'all' ? from.caught : from[k]; row.num.textContent = Math.round(row.s.to * 100) + '%'; }
    $('#type-say').textContent = TYPES[k][1](r.overall.at(-1));
  }
  pick.append(...Object.entries(TYPES).map(([k, [name]]) => el('button', {type: 'button', 'data-type': k, text: name, onclick: () => type(k)}))); type('all');
  onFrame(dt => rows.forEach(r => { r.fill.style.transform = `scaleX(${clamp(r.s.step(dt))})`; }), $('#works'));
  $('#tested').textContent = `Measured on ${facts.results.test_payments.toLocaleString('en-IN')} made-up payments, ${facts.results.test_frauds} of them fraud, from two days the models never saw.`;

  // Is it keeping up
  const speed = $('#speed-chart'), stip = $('#speed-tip'); let sp = null;
  speed.addEventListener('pointermove', e => { sp = e.clientX - speed.getBoundingClientRect().left; }); speed.addEventListener('pointerleave', () => { sp = null; });
  onFrame(() => {
    const [c, w, h] = fit(speed), b = data.batches; if (b.length < 2) return;
    const top = Math.max(12, ...b.map(x => x.seconds)), X = i => 6 + i / (b.length - 1) * (w - 12), Y = s => h - 8 - s / top * (h - 26); c.font = '500 12px Mona, sans-serif';
    c.setLineDash([5, 5]); c.strokeStyle = '#8a5b00'; c.lineWidth = 1; c.beginPath(); c.moveTo(6, Y(10)); c.lineTo(w - 6, Y(10)); c.stroke(); c.setLineDash([]); c.fillStyle = '#704a00'; c.fillText('10 second limit', 8, Y(10) - 6);
    c.beginPath(); b.forEach((x, i) => i ? c.lineTo(X(i), Y(x.seconds)) : c.moveTo(X(i), Y(x.seconds))); c.strokeStyle = '#0b6370'; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); c.lineTo(w - 6, h - 8); c.lineTo(6, h - 8); c.closePath(); c.fillStyle = 'rgba(11,99,112,.13)'; c.fill();
    stip.hidden = sp === null; if (sp !== null) { const i = clamp(Math.round((sp - 6) / (w - 12) * (b.length - 1)), 0, b.length - 1); c.fillStyle = '#062d36'; c.beginPath(); c.arc(X(i), Y(b[i].seconds), 5, 0, 7); c.fill(); stip.textContent = `${b[i].payments} payments in ${b[i].seconds.toFixed(1)} s`; stip.style.transform = `translate(${clamp(X(i) - stip.offsetWidth / 2, 2, w - stip.offsetWidth - 2)}px,${Y(b[i].seconds) - 40}px)`; }
  }, section);

  // Tiles that can grow
  $$('[data-grow]', section).forEach(b => { b.onclick = () => { const tile = b.closest('.tile'), swap = () => { const on = tile.classList.toggle('big'); b.setAttribute('aria-expanded', on); b.textContent = on ? 'Make smaller' : 'Make bigger'; }; if (document.startViewTransition && !still) document.startViewTransition(swap); else swap(); }; });
  if (mouse && !still) for (const area of [section, $('#results')]) area.addEventListener('pointermove', e => { const t = e.target.closest('.tile'); if (t) { const b = t.getBoundingClientRect(); t.style.setProperty('--mx', e.clientX - b.left + 'px'); t.style.setProperty('--my', e.clientY - b.top + 'px'); } }, {passive: true});

  const first = () => { const p = data.payments.findLast(p => p.d) || data.payments.at(-1); if (p && p.id !== chosen?.id) choose(p); };
  refresh(); first();
  return {choose, update(d) {
    data = d; refresh();
    // Follow the newest stopped payment until the visitor chooses one. Then keep that one.
    if (!mine) first();
    const same = data.payments.find(p => p.id === chosen?.id); if (same) chosen = same;
    $$('#stopped button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === chosen?.id));
  }};
}
