/* The up and down arrow keys (and Page Up, Page Down) move one page: a chapter, a step of the three detectors,
   or one screen of a chapter that is taller than the window. */
import {$, clamp, still} from './util.js';

export function paging(chapters) {
  let goal = null, settle = 0;
  function stops() {
    const h = innerHeight, end = document.documentElement.scrollHeight - h, out = [];
    for (const c of chapters) {
      if (c.hidden) continue;
      const box = c.getBoundingClientRect(), top = Math.round(box.top + scrollY);
      if (c.id === 'detect') { const room = box.height - h; for (let i = 0; i < 5; i++) out.push(Math.round(top + room * (i ? (i + .4) / 5 : 0))); continue; }
      out.push(top);
      // Leave a strip of the last screen in view, because the header and the dock cover the edges.
      // Where the content ends counts, not the empty space below it.
      const screen = h - 190, last = Math.round([...c.children].findLast(x => getComputedStyle(x).position !== 'fixed').getBoundingClientRect().bottom + scrollY - h + 84);
      if (last - top > 12) for (let y = top + screen; ; y += screen) { out.push(Math.round(Math.min(y, last))); if (y >= last) break; }
    }
    return [...new Set(out.map(y => clamp(y, 0, end)))].sort((a, b) => a - b);
  }
  addEventListener('keydown', e => {
    const way = {ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1}[e.key];
    if (!way || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target.closest?.('input,select,textarea') || document.activeElement === $('#attack-feed')) return;
    e.preventDefault();
    if (e.repeat && goal !== null) return;  // holding the key turns one page at a time
    const from = goal ?? scrollY, all = stops(), next = way > 0 ? all.find(y => y > from + 12) : all.findLast(y => y < from - 12);
    if (next === undefined) return;
    goal = next; scrollTo({top: next, behavior: still ? 'auto' : 'smooth'});
    clearTimeout(settle); settle = setTimeout(() => { goal = null; }, 1500);
  });
  addEventListener('scrollend', () => { if (goal !== null && Math.abs(scrollY - goal) < 3) { goal = null; clearTimeout(settle); } });
  for (const t of ['wheel', 'touchstart']) addEventListener(t, () => { goal = null; }, {passive: true});
  return {stops};
}
