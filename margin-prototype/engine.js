/* Margin engine. Times are minutes after midnight. Pure functions, no page access.
   A meeting: {id,s,e,t,cal,who,flex:'fixed'|'trim'|'move'|'optional',go:[before,after] travel,win:[from,to],food:'dinner'} */
const Engine = (() => {
const H = (h, m = 0) => h * 60 + m;
const COST = { noLunch: 900, noDinner: 500, noWorkout: 90, clash: 1000, travelClash: 400, hungry: 3, run: 4, sleep: 12 };

const out = (x) => [x.s - (x.go?.[0] || 0), x.e + (x.go?.[1] || 0)];
function merge(ms, join = 0) {                                 // busy time including travel
  const r = []; for (const [a, b] of ms.map(out).sort((p, q) => p[0] - q[0])) { const l = r[r.length - 1]; if (l && a - l[1] <= join) l[1] = Math.max(l[1], b); else r.push([a, b]); } return r; }
function gaps(busy, lo, hi) { const r = []; let p = lo; for (const [a, b] of busy) { if (a > p) r.push([p, Math.min(a, hi)]); p = Math.max(p, b); if (p >= hi) break; } if (p < hi) r.push([p, hi]); return r.filter(g => g[1] > g[0]); }
function spot(free, lens, lo, hi, pref, pen, buf = 0, dist = .3) {
  let best = null; for (const l of lens) for (const [a, b] of free) { const x = Math.max(a + buf, lo), y = Math.min(b - buf, hi) - l; if (y < x) continue;
    const s = Math.min(y, Math.max(x, Math.round(pref / 5) * 5)), c = Math.abs(s - pref) * dist + (lens[0] - l) * pen; if (!best || c < best.c) best = { s, e: s + l, c }; } return best; }
const cut = (free, x) => free.flatMap(([a, b]) => x.e <= a || x.s >= b ? [[a, b]] : [[a, x.s], [x.e, b]].filter(g => g[1] > g[0]));

/* Fit food, rest, movement and sleep around a set of meetings and score the result. */
function body(ms, c) {
  const { set, now = 0, prev = 0, bad } = c, busy = merge(ms), last = busy.length ? busy[busy.length - 1][1] : 0;
  const bed = Math.max(set.bed - (bad ? 30 : 0), last + 45), wind = Math.max(bed - 45, last);
  let free = gaps(busy, Math.max(now, H(6, 15)), wind), cost = 0; const items = [], put = (id, x, o) => { items.push({ id, s: x.s, e: x.e, ...o }); free = cut(free, x); };
  const foods = [];
  if (now >= H(7, 35)) { items.push({ id: 'breakfast', s: H(7, 10), e: H(7, 35) }); foods.push([H(7, 10), H(7, 35)]); }
  else { const x = spot(free, [25, 15], H(6, 15), H(10), H(7, 10), 1); if (x) { put('breakfast', x); foods.push([x.s, x.e]); } else cost += 150; }
  const given = ms.filter(m => m.food); given.forEach(m => foods.push([m.s, m.e]));
  const L = given.some(m => m.food === 'lunch') ? 0 : spot(free, [30, 25, 20, 15], H(11, 30), H(15), H(12, 30), 6);
  if (L) { put('lunch', L); foods.push([L.s, L.e]); cost += L.c; } else if (L === null) cost += COST.noLunch;
  const D = given.some(m => m.food === 'dinner') ? 0 : spot(free, [40, 30, 20], H(17, 30), Math.min(H(21, 30), wind), H(19, 15), 2);
  if (D) { put('dinner', D); foods.push([D.s, D.e]); cost += D.c; } else if (D === null) cost += COST.noDinner;
  const len = bad ? Math.min(25, set.len) : set.len; let fw = free;
  for (const f of foods) fw = cut(fw, { s: f[0] - 5, e: f[1] + 45 });
  const W = spot(fw, [len, 30, 20, 15].filter((l, i, a) => l <= len && a.indexOf(l) === i), H(6, 30), Math.min(H(20, 15), bed - 120), set.pref, 1.2, 10, .12);
  if (W) { put('workout', W); cost += Math.min(W.c, COST.noWorkout - 5); } else cost += COST.noWorkout;
  foods.sort((a, b) => a[0] - b[0]);
  const limit = set.food * 60; let hunger = 0;
  for (let i = 1, n = foods.length; i < n; i++) { const a = foods[i - 1][1], b = foods[i][0];
    if (b - a > limit) { const x = spot(free, [10], Math.max(a + 60, b - limit), Math.min(b - 30, a + limit + 10), (a + b) / 2, 0);
      if (x) { put('snack' + i, x); foods.push([x.s, x.e]); } } }
  foods.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < foods.length; i++) { const g = foods[i][0] - foods[i - 1][1]; hunger = Math.max(hunger, g); if (g > limit) cost += (g - limit) * COST.hungry; }
  const runs = merge(ms, 9), long = runs.reduce((m, r) => Math.max(m, r[1] - r[0]), 0);
  runs.forEach((r, i) => { const l = r[1] - r[0]; if (l > set.run) cost += (l - set.run) * COST.run;
    const nx = runs[i + 1]; if (l >= 60 && nx && nx[0] > now && nx[0] - r[1] <= 150 && !items.some(x => x.s < nx[0] && x.e > r[1])) { const x = spot(free, [15, 10], r[1], nx[0], r[1], 0); if (x) put('rest' + i, x); } });
  const clashes = []; for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) { const a = ms[i], b = ms[j];
    if (a.e <= now && b.e <= now) continue;
    if (a.s < b.e && b.s < a.e) { cost += COST.clash; clashes.push([a, b, 0]); } else { const p = out(a), q = out(b); if (p[0] < q[1] && q[0] < p[1]) { cost += COST.travelClash; clashes.push([a, b, 1]); } } }
  const first = busy.length ? busy[0][0] : H(9), sleep = prev ? 1440 - Math.max(set.bed, prev + 45) + first - 60 : 480;
  if (sleep < 420) cost += (420 - sleep) * COST.sleep;
  items.push({ id: 'wind', s: wind, e: bed });
  return { cost, items: items.sort((a, b) => a.s - b.s), stats: { hunger, run: long, clashes, sleep, lunch: L === 0 || !!L, dinner: D === 0 || !!D, bed, last, first } };
}

/* One change to one meeting. */
function apply(ms, acts) {
  return ms.flatMap(m => { const a = acts[m.id]; if (!a) return [m];
    if (a.k === 'early') return [{ ...m, e: m.e - a.m, was: m, act: a }]; if (a.k === 'late') return [{ ...m, s: m.s + a.m, was: m, act: a }];
    if (a.k === 'move') return [{ ...m, s: a.s, e: a.s + m.e - m.s, was: m, act: a }]; return []; }); }
const people = n => Math.min(n || 1, 12);
function price(m, a) {
  if (a.k === 'early' || a.k === 'late') return 30 + 3 * a.m + 2 * people(m.who);
  if (a.k === 'skip') return m.soft ? 70 : 90;
  return (a.k === 'day' ? 190 : 110) + 8 * people(m.who) + (a.k === 'move' ? Math.abs(a.s - m.s) * .1 : 0); }
function options(ms, m, c, later) {
  const r = []; if (m.flex === 'fixed' || m.s <= c.now + 10) return r; const l = m.e - m.s;
  for (const k of [5, 10, 15]) if (k <= l / 4 && l - k >= 15) r.push({ k: 'early', m: k }, { k: 'late', m: k });
  if (m.flex === 'optional') r.push({ k: 'skip' });
  if (m.flex === 'move') {
    const [a, b] = m.win || [H(8, 30), H(17, 30)], g = m.go || [0, 0], free = gaps(merge(ms.filter(x => x !== m)), Math.max(a, c.now + 30), b), s = [];
    for (const [x, y] of free) for (let t = Math.ceil((x + g[0]) / 15) * 15; t + l + g[1] <= y; t += 15) if (t !== m.s) s.push(t);
    s.sort((x, y) => Math.abs(x - m.s) - Math.abs(y - m.s)); const near = s.slice(0, 3), far = s.filter((_, i) => i >= 3 && i % 4 === 0).slice(0, 4);
    for (const t of [...near, ...far]) r.push({ k: 'move', s: t });
    for (const d of later) { const f = gaps(merge(d.ms), Math.max(a, H(9)), b).filter(q => q[1] - q[0] >= l + 30)[0]; if (f) { r.push({ k: 'day', d: d.k, s: Math.ceil((f[0] + 10) / 15) * 15 }); break; } }
  }
  return r; }

/* Beam search for the cheapest set of changes that makes the day livable. */
function solve(ms, c, { locked = [], agreed = {}, later = [] } = {}) {
  const same = (a, b) => b && a.k === b.k && a.m === b.m && a.s === b.s && a.d === b.d;
  const score = acts => { let p = 0; for (const m of ms) if (acts[m.id]) p += price(m, acts[m.id]) * (same(acts[m.id], agreed[m.id]) ? .3 : 1); return p + body(apply(ms, acts), c).cost; };
  let best = { acts: {}, c: score({}) }, beam = [best]; const seen = new Set();
  for (let depth = 0, idle = 0; depth < 7 && idle < 2; depth++) {
    const next = []; for (const b of beam) { const cur = apply(ms, b.acts);
      for (const m of ms) { if (b.acts[m.id] || locked.includes(m.id)) continue; const at = cur.find(x => x.id === m.id);
        for (const a of options(cur, at, c, later)) { const acts = { ...b.acts, [m.id]: a }, k = Object.keys(acts).sort().map(i => i + JSON.stringify(acts[i])).join(); if (seen.has(k)) continue; seen.add(k); next.push({ acts, c: score(acts) }); } } }
    if (!next.length) break; next.sort((x, y) => x.c - y.c); beam = next.slice(0, 4); if (beam[0].c < best.c - 1) { best = beam[0]; idle = 0; } else idle++; }
  // Second pass: reconsider every meeting given all the other choices, and drop changes that earn nothing.
  for (let pass = 0, go = true; go && pass < 6; pass++) { go = false;
    for (const m of ms) { if (locked.includes(m.id)) continue; const t = { ...best.acts }; delete t[m.id]; const cur = apply(ms, t); let pick = best;
      const s0 = score(t); if (best.acts[m.id] && s0 <= best.c) pick = { acts: t, c: s0 };
      for (const a of options(cur, cur.find(x => x.id === m.id), c, later)) { const acts = { ...t, [m.id]: a }, s = score(acts); if (s < pick.c - .5) pick = { acts, c: s }; }
      if (pick !== best) { best = pick; go = true; } } }
  return best.acts; }

/* What gets worse if one change is dropped. */
function reason(ms, acts, id, c) {
  const t = { ...acts }; delete t[id]; const a = body(apply(ms, acts), c).stats, b = body(apply(ms, t), c).stats, g = x => body(apply(ms, x), c).items.find(i => i.id === 'lunch');
  const mine = b.clashes.find(x => x[0].id === id || x[1].id === id);
  if (b.clashes.length > a.clashes.length && mine) return { k: 'clash', with: mine[0].id === id ? mine[1] : mine[0], travel: mine[2] };
  if (b.clashes.length > a.clashes.length) return { k: 'room' };
  if (a.lunch && !b.lunch) return { k: 'lunch' }; if (a.dinner && !b.dinner) return { k: 'dinner' };
  if (b.run > a.run + 5) return { k: 'run', v: b.run }; if (b.sleep < 420 && a.sleep > b.sleep) return { k: 'sleep', v: b.sleep };
  if (b.hunger > a.hunger + 20) return { k: 'hunger', v: b.hunger };
  const x = g(acts), y = g(t); if (x && y && x.e - x.s > y.e - y.s) return { k: 'longer', v: [y.e - y.s, x.e - x.s] }; return { k: 'rest' }; }
return { H, body, apply, solve, reason, merge, gaps, out };
})();
if (typeof module === 'object') module.exports = Engine;
