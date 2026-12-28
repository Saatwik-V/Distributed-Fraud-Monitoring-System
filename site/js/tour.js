/* The guide: a drop of water that swims to each feature, says what it is for and lets you try it. */
import {$, Spring, clamp, el, onFrame, scrollTo, still} from './util.js';

export function tour(steps) {
  const guide = $('#guide'), bubble = $('#guide-says'), ringBox = $('#guide-ring'), pupils = $('#guide .pupils'), face = $('#guide svg'), KEY = 'fraud-tour';
  const x = new Spring(innerWidth / 2, 60, 12), y = new Spring(innerHeight + 90, 60, 12); let n = -1, back = null, wait = 0;
  const text = $('#guide-text'), count = $('#guide-count'), next = $('#guide-next'), prev = $('#guide-back');
  const remember = () => { try { localStorage.setItem(KEY, 'seen'); } catch { /* private browsing */ } };
  const seen = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  function show(i) {
    n = i; const s = steps[i];
    guide.hidden = false; document.documentElement.classList.add('touring'); wait = performance.now() + (still ? 0 : 500);
    if (s.go) scrollTo($(s.go));
    text.replaceChildren(el('b', {text: s.title}), el('p', {text: s.text}));
    count.textContent = i < 0 ? '' : `${i + 1} of ${steps.length}`; prev.hidden = i === 0; next.textContent = i === steps.length - 1 ? 'Finish' : 'Next';
    s.run?.(); bubble.focus({preventScroll: true});
  }
  function end() { remember(); n = -1; ringBox.hidden = true; guide.hidden = true; document.documentElement.classList.remove('touring'); back?.focus?.({preventScroll: true}); }
  function start(from) { back = from || document.activeElement; $('#hello').hidden = true; x.x = innerWidth / 2; y.x = innerHeight + 90; show(0); }
  next.onclick = () => n === steps.length - 1 ? end() : show(n + 1); prev.onclick = () => show(n - 1); $('#guide-end').onclick = end;
  addEventListener('keydown', e => { if (n < 0) return; if (e.key === 'Escape') end(); if (e.target.closest('input,select')) return; if (e.key === 'ArrowRight') next.click(); if (e.key === 'ArrowLeft' && n > 0) show(n - 1); });
  onFrame((dt, t) => {
    if (n < 0) return;
    const target = $(steps[n].at), b = target.getBoundingClientRect(), small = innerWidth < 720, bw = bubble.offsetWidth, bh = bubble.offsetHeight, on = performance.now() > wait && b.bottom > 0 && b.top < innerHeight;
    ringBox.hidden = !on || steps[n].bare; if (on) Object.assign(ringBox.style, {left: b.left - 8 + 'px', top: b.top - 8 + 'px', width: b.width + 16 + 'px', height: b.height + 16 + 'px'});
    let gx, gy;
    if (small) { gx = innerWidth / 2; const low = b.top + b.height / 2 > innerHeight * .55; gy = low ? 78 : innerHeight - bh - 70; }
    else {
      const right = innerWidth - b.right, left = b.left; gy = clamp(b.top + b.height / 2 - bh / 2, 90, innerHeight - bh - 100);
      if (right > bw + 60) gx = b.right + 36 + bw / 2; else if (left > bw + 60) gx = b.left - 36 - bw / 2;
      else { gx = innerWidth - bw / 2 - 28; gy = b.top + b.height / 2 > innerHeight / 2 ? 96 : innerHeight - bh - 100; }
      if (steps[n].place) { gx = innerWidth * steps[n].place[0]; gy = steps[n].place[1] === 'top' ? 84 : innerHeight - bh - 100; }
      if (steps[n].at === '#dock') { gx = innerWidth / 2; gy = innerHeight - bh - 120; }
    }
    x.to = clamp(gx, bw / 2 + 10, innerWidth - bw / 2 - 10); y.to = gy; x.step(dt); y.step(dt);
    if (x.resting && y.resting) { x.x = x.to; y.x = y.to; }
    guide.style.transform = `translate(${x.x.toFixed(1)}px,${y.x.toFixed(1)}px)`;
    if (!still) face.style.transform = `translateY(${(Math.sin(t * 1.6) * 3).toFixed(1)}px)`;
    const a = Math.atan2(b.top + b.height / 2 - y.x, b.left + b.width / 2 - x.x); pupils.setAttribute('transform', `translate(${Math.cos(a) * 3} ${Math.sin(a) * 3})`);
  });
  $('#hello-yes').onclick = () => start($('#guide-open')); $('#hello-no').onclick = () => { remember(); $('#hello').hidden = true; };
  $('#guide-open').onclick = e => start(e.currentTarget);
  addEventListener('scroll', () => { if (scrollY > innerHeight * .6) $('#hello').hidden = true; }, {passive: true});
  if (!seen() && !location.hash) setTimeout(() => { if (n < 0 && scrollY < innerHeight / 2) $('#hello').hidden = false; }, still ? 0 : 1600);
  return {start, end};
}
