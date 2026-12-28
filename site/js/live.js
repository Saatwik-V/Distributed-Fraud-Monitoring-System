/* The live system, when it is switched on. The page starts from the recording and moves to live data once it answers. */
const KEEP = 2 * 3600e3, FAST = 2000, SLOW = 5000, LOOK = 60000;

export function connect(recorded, tell) {
  const base = document.querySelector('meta[name=live]').content;
  const live = {on: false, launch: null, launchNow}, seen = new Map();
  let cursor = 0, misses = 0, timer = 0, busy = false, hurry = 0;
  async function ask(path, options) {
    const r = await fetch(base + path, {...options, signal: AbortSignal.timeout(8000)});
    return [r.status, await r.json()];
  }
  function take(d) {
    // A restarted server can be behind what we have already seen. Then start again from its full answer.
    if (d.cursor < cursor) { cursor = 0; seen.clear(); return false; }
    const fresh = d.payments.filter(p => !seen.has(p.id));
    for (const p of fresh) seen.set(p.id, p);
    cursor = d.cursor;
    const from = Math.max(d.oldest, Date.parse(d.status.updated_at + 'Z') - KEEP);
    for (const [id, p] of seen) if (p.t < from) seen.delete(id);
    const payments = [...seen.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)), first = !live.on;
    live.on = true; live.launch = d.launch || null;
    tell({kind: 'live', status: d.status, batches: d.batches, payments}, fresh, first);
    return true;
  }
  function lose() {
    if (!live.on) return;
    live.on = false; live.launch = null; cursor = 0; seen.clear(); tell(recorded, [], true);
  }
  async function look() {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    try {
      const [code, d] = await ask('/api/run' + (cursor ? '?after=' + cursor : ''));
      if (code === 200 && d.kind === 'live') { misses = 0; if (!take(d)) hurry = 1; } else if (++misses > 2 || code === 200) lose();
    } catch { if (++misses > 2) lose(); }
    busy = false;
    const current = live.launch?.current, watching = current && Date.now() - current.started * 1000 < 6 * 60e3;
    timer = setTimeout(look, hurry ? 0 : document.hidden ? LOOK : live.on ? (watching ? FAST : SLOW) : LOOK); hurry = 0;
  }
  /** Starts a story on the live system. Gives back what the server said, or null if it did not answer. */
  async function launchNow(name) {
    try { const [code, d] = await ask('/api/launch/' + name, {method: 'POST'}); if (d.current) live.launch = {wait: d.wait, current: d.current}; look(); return {code, ...d}; } catch { return null; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  look();
  return live;
}
