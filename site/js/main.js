import {$, $$, Spring, clamp, ease, mouse, onFrame, scrollTo, still} from './util.js';
import {createWater} from './water.js';
import {flood} from './flood.js';
import {detect} from './detect.js';
import {attack, demo, launchId} from './attack.js';
import {connect} from './live.js';
import {ring} from './ring.js';
import {outage} from './outage.js';
import {room} from './room.js';
import {paging} from './paging.js';
import {replay} from './replay.js';
import {tour} from './tour.js';

const root = document.documentElement;
async function load(name) { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); }

/* Headlines are split into letters so each one can move. Screen readers get the whole sentence. */
$$('[data-kinetic]').forEach(h => {
  const words = h.textContent.trim().split(/\s+/); h.setAttribute('aria-label', words.join(' ')); let i = 0;
  h.replaceChildren(...words.flatMap((w, k) => { const s = document.createElement('span'); s.className = 'w'; s.setAttribute('aria-hidden', 'true'); for (const ch of w) { const l = document.createElement('span'); l.className = 'l'; l.textContent = ch; l.style.setProperty('--i', i++); s.append(l); } return k ? [' ', s] : [s]; }));
});
if (!still) { const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), {threshold: .35}); $$('h2[data-kinetic]').forEach(h => seen.observe(h)); } else $$('h2[data-kinetic]').forEach(h => h.classList.add('in'));

const water = createWater($('#water')); if (!water.ok) root.classList.add('no-gl');

/* Depth: the page starts at the surface, sinks for the story and comes back up for the results. */
const top = q => $(q).getBoundingClientRect().top;
let lastY = scrollY, swell = 0;
onFrame(dt => {
  const h = innerHeight, down = ease(clamp(1 - (top('#detect') - h * .25) / (h * .7))), up = ease(clamp(1 - (top('#results') - h * .35) / (h * .6)));
  const depth = down * (1 - up); water.depth = depth; water.dots = 1 - down * .62 - up * .2;
  swell += (clamp((scrollY - lastY) * .16, -9, 9) - swell) * Math.min(1, dt * 7); lastY = scrollY; water.swell = still ? 0 : swell;
  root.classList.toggle('deep', depth > .5); root.classList.toggle('moved', scrollY > 40);
  if (!water.ok) root.style.setProperty('--depth', depth.toFixed(3));
  water.draw(dt);
});

/* Dock: always shows where you are. */
const dock = $('#dock'), items = $$('#dock a'), blob = $('#dock .blob'), bx = new Spring(0, 210, 21), bw = new Spring(60, 210, 21); let here = -1, badge = () => {};
const chapters = items.map(a => $(a.getAttribute('href')));
const locate = () => {
  let k = 0; chapters.forEach((c, i) => { if (!c.hidden && c.getBoundingClientRect().top < innerHeight * .5) k = i; });
  if (k !== here) { here = k; items.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); $('#dock-now').textContent = items[k].textContent; $('#dock-num').textContent = `${k + 1} of ${items.length}`; badge(); }
};
addEventListener('scroll', locate, {passive: true}); locate();
onFrame(dt => { const a = items[here]; bx.to = a.offsetLeft; bw.to = a.offsetWidth; bx.step(dt); bw.step(dt); blob.style.transform = `translateX(${bx.x}px)`; blob.style.width = bw.x + Math.min(26, Math.abs(bx.v) * .03) + 'px'; });
paging(chapters);
const menu = $('#dock-menu'), openMenu = on => { dock.classList.toggle('open', on); menu.setAttribute('aria-expanded', on); };
menu.onclick = () => openMenu(!dock.classList.contains('open'));
addEventListener('pointerdown', e => { if (!e.target.closest('#dock')) openMenu(false); });
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); const t = $(a.getAttribute('href')); if (!t) return; openMenu(false); scrollTo(t); t.querySelector('h1,h2').focus({preventScroll: true}); history.replaceState(null, '', a.getAttribute('href')); });

/* Magnetic buttons lean toward the cursor and spring back. */
if (mouse && !still) $$('[data-pull]').forEach(b => {
  const x = new Spring(0, 200, 13), y = new Spring(0, 200, 13); let stop = null;
  const run = dt => { x.step(dt); y.step(dt); b.style.transform = `translate(${x.x.toFixed(2)}px,${y.x.toFixed(2)}px)`; if (x.resting && y.resting && !x.to && !y.to) { b.style.transform = ''; stop(); stop = null; } };
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); x.to = clamp((e.clientX - r.left - r.width / 2 + x.x) * .28, -14, 14); y.to = clamp((e.clientY - r.top - r.height / 2 + y.x) * .36, -10, 10); stop ||= onFrame(run); });
  b.addEventListener('pointerleave', () => { x.to = y.to = 0; stop ||= onFrame(run); });
});

try {
  const [data, facts] = await Promise.all([load('run'), load('facts')]);
  const system = {on: false, launch: null, launchNow: async () => null};
  const lens = flood(water, data), crime = attack(data, water, system), cut = outage(facts, water), control = room(data, facts);
  const player = replay(data, control);
  detect(data, water); ring(demo(data.payments, 'ring'), water); let drawn = null, flooded = false;
  const day = new Date(data.status.updated_at + 'Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata'});
  /* The label tells the truth for the chapter on screen: three detectors and the failure tests are always recorded. */
  badge = () => {
    const place = chapters[here]?.id, now = system.on && !['detect', 'break', 'results'].includes(place) && (place !== 'ring' || drawn) && (place !== 'flood' || flooded);
    root.classList.toggle('live', now); const extra = document.createElement('span'); extra.textContent = now ? ', updating every few seconds' : ', ' + day;
    $('#source').replaceChildren(now ? 'Live' : 'Recorded run', extra);
  };
  badge();
  const guide = tour([
    {at: '#find', go: '#flood', place: [.67, 'low'], title: 'This is your lens.', text: 'Every speck is a payment. They look alike until the lens passes over a bad one. I will find one for you now.', run: () => setTimeout(lens.find, still ? 0 : 900)},
    {at: '#dock', title: 'This shows where you are.', text: 'Jump to any part from here. The up and down arrow keys also move one page at a time.'},
    {at: '#now', go: '#room', title: 'Ask it anything.', text: 'Each tile answers one question. Choose any payment and the reasons appear.'},
    {at: '#detect .stage', go: '#detect', place: [.19, 'low'], title: 'Follow one payment.', text: 'Keep scrolling here to see what each of the three detectors thinks of it.'},
    {at: '#attack-box', go: '#attack', place: [.84, 'top'], title: 'Try to commit a fraud.', text: 'Pick a crime and watch the decisions arrive. I have started one for you.', run: () => setTimeout(() => crime.replay('ring'), still ? 0 : 1100)},
    {at: '#machine', go: '#break', title: 'Break the system.', text: 'Switch off any part. You will see how long it paused in our test, and whether any result changed. That is the whole tour.', run: () => setTimeout(() => cut.cut('worker'), still ? 0 : 1300)},
  ].slice(water.ok ? 0 : 1));
  if (!water.ok) $('#flood .lead').textContent = `This system checked ${$('#flood-count').textContent} payments between made-up accounts and stopped ${$('#flood-hidden').textContent} of them. See how it found them.`;
  root.classList.add('ready');
  Object.defineProperties(system, {on: {get: () => link?.on ?? false}, launch: {get: () => link?.launch ?? null}, launchNow: {value: name => link.launchNow(name)}});
  let link = null;
  link = connect(data, (d, fresh, switched) => {
    // The first call can come before connect has returned.
    queueMicrotask(() => {
      // Just after a start there is too little to look through, so the flood stays recorded for the first minutes.
      flooded = d.kind === 'live' && d.payments.length >= 300; lens.update(flooded ? d : data); control.update(d); player.live(d.kind === 'live'); if (switched) crime.mode(d.kind === 'live'); crime.update(d);
      const done = d.payments.filter(p => p.id.startsWith('SIM-ring')).at(-1), pays = done ? demo(d.payments, 'ring') : [];
      if (d.kind === 'live' && pays.length === 14 && drawn !== launchId(done)) { drawn = launchId(done); ring(pays, water); }
      if (d.kind !== 'live' && drawn) { drawn = null; ring(demo(data.payments, 'ring'), water); }
      badge(); if (fresh.length && !switched) water.ripple(innerWidth * Math.random(), innerHeight * .3, 3);
    });
  });
  if (location.hash && $(location.hash)) $(location.hash).scrollIntoView();
  window.site = {water, system};
} catch (e) {
  console.error(e); $('#broken').hidden = false;
}
