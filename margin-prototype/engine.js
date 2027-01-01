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

function clash(ms, now) { const r = []; for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) { const a = ms[i], b = ms[j], p = out(a), q = out(b);
  if (a.e <= now && b.e <= now) continue; if (a.s < b.e && b.s < a.e) r.push([a, b, 0]); else if (p[0] < q[1] && q[0] < p[1]) r.push([a, b, 1]); } return r; }
const join = l => { const r = []; for (const [a, b] of l.filter(x => x[1] > x[0]).sort((p, q) => p[0] - q[0])) { const z = r[r.length - 1]; if (z && a <= z[1]) z[1] = Math.max(z[1], b); else r.push([a, b]); } return r; };
const less = (l, cuts) => cuts.reduce((f, [s, e]) => cut(f, { s, e }), l);

/* Same idea for a fixed routine: work hours with a break, hours that are always busy, and hours without food.
   Meals and workouts stay out of work. Snacks and stretches may sit inside it, unless food is ruled out then. */
function routine(ms, c) {
  const { set, now = 0, bad, frame: f } = c, W = f.work, com = W ? f.com : 0, outs = ms.map(out);
  const end = Math.max(W ? W[1] + com : 0, ...outs.map(x => x[1])), bed = Math.max(f.bed - (bad ? 30 : 0), end + 45), wind = Math.min(bed, Math.max(bed - 45, end, ...f.busy.map(x => x[1]))), from = Math.max(now, f.wake), size = bed - f.wake;
  const solid = join([...outs, ...f.busy]), limit = set.food * 60, clashes = clash(ms, now), mid0 = f.wake + size * .36, last0 = f.wake + size * .77;
  const lay = b => {
    let cost = 0; const items = [], foods = [], ate = c.ate || [], told = id => ate.find(a => a.slot === id), upto = ate.reduce((m, a) => Math.max(m, a.t), 0), big = [], work = W ? b ? [[W[0], b[0]], [b[1], W[1]]] : [W] : [];
    let free = gaps(join([...solid, ...(W ? b ? [[W[0] - com, b[0]], [b[1], W[1] + com]] : [[W[0] - com, W[1] + com]] : [])]), from, wind), desk = less(work, [...solid, ...f.no]);
    const put = (id, x) => { items.push({ id, s: x.s, e: x.e }); free = cut(free, x); desk = cut(desk, x); };
    for (const a of ate) if (!a.skip) { const x = { s: a.t, e: a.t + 15 }; put(a.slot, x); foods.push([x.s, x.e]); if (a.kcal > 800) big.push(x); }
    const eat = (id, lens, lo, hi, pref, ideal, miss) => { const t = told(id); if (t) return { s: t.t, e: t.t + 15 }; const x = spot(less(free, f.no), lens, Math.max(lo, id === 'breakfast' ? 0 : upto), hi, pref, 4); if (x) { put(id, x); foods.push([x.s, x.e]); cost += Math.abs(x.s - ideal) * .3 + (lens[0] - x.e + x.s) * 4; } else cost += miss; return x; };
    const early = f.mv.when === 'before', inBreak = f.mv.when === 'break' && b, len = Math.min(f.mv.len, bad ? 25 : 99), at = b && b[0] + (inBreak && b[1] - b[0] >= 50 ? 30 : 0);
    const lastInBreak = b && Math.abs(b[0] - last0) < Math.abs(b[0] - mid0), first = f.wake + (early ? len + 20 : 40);
    const A = eat('breakfast', [25, 15], f.wake + 10, f.wake + 200, first, first, 150);
    const Z = eat('dinner', [40, 30, 20, 15], bed - 360, Math.min(bed - 75, wind), lastInBreak ? at : last0, last0, COST.noDinner);
    const two = size < 720, M = two || eat('lunch', [30, 25, 20, 15], (A ? A.e : f.wake) + 120, (Z ? Z.s : bed - 180) - 120, b && !lastInBreak ? at : mid0, mid0, COST.noLunch);
    if (f.mv.when !== 'none') { let fw = free; for (const x of foods) fw = cut(fw, { s: x[0] - 5, e: x[1] + 45 }); for (const x of big) fw = cut(fw, { s: x.s, e: x.e + 90 }); if (upto) fw = cut(fw, { s: 0, e: upto });
      const lens = [len, 30, 25, 20, 15].filter((l, i, a) => l <= len && a.indexOf(l) === i), hi = bed - 120, pref = early ? f.wake + 10 : inBreak ? b[0] : W ? W[1] + com + 15 : f.wake + size * .6;
      const w = (inBreak && spot(fw, lens, b[0], b[1], pref, 1.2)) || (early && W && spot(fw, lens, f.wake + 5, W[0] - com, pref, 1.2)) || spot(fw, lens, f.wake + 10, hi, pref, 1.2, 5, .12);
      if (w) { put('workout', w); cost += Math.min(w.c, 85); } else cost += COST.noWorkout; }
    for (let n = 0; n < 4; n++) { foods.sort((p, q) => p[0] - q[0]); const i = foods.findIndex((x, k) => k && x[0] > upto && x[0] - foods[k - 1][1] > limit); if (i < 0) break;
      const a = foods[i - 1][1], z = foods[i][0], wk = items.find(q => q.id === 'workout'), x = spot(less(join([...less(free, f.no), ...desk]), wk ? [[wk.s - 20, wk.e + 10]] : []), [10], Math.max(a + 60, upto + 15), z - 30, a + (z - a) / Math.ceil((z - a) / limit), 0); if (!x) break; put('snack' + n, x); foods.push([x.s, x.e]); }
    foods.sort((p, q) => p[0] - q[0]); let hunger = 0, gap = null; for (let i = 1; i < foods.length; i++) { const g = foods[i][0] - foods[i - 1][1]; if (g > hunger) { hunger = g; gap = [foods[i - 1][1], foods[i][0]]; } if (g > limit) cost += (g - limit) * COST.hungry; }
    if (b) { const x = spot(free.map(([p, q]) => [Math.max(p, b[0]), Math.min(q, b[1])]).filter(q => q[1] > q[0]), [20, 15, 10], b[0], b[1], b[0], 0); if (x) put('rest0', x); }
    const on = () => less(join([...work, ...ms.map(m => [m.s, m.e])]), items.map(x => [x.s, x.e]));
    for (let n = 0, skip = []; n < 12; n++) { const g = on().find(q => q[1] - q[0] > set.run && !skip.includes(q[0])); if (!g) break;
      const x = spot(desk, [5], g[0] + 45, g[1] - 45, g[0] + Math.min(set.run - 5, (g[1] - g[0]) / 2), 0); if (x) put('stretch' + n, x); else skip.push(g[0]); }
    const run = on().reduce((m, q) => Math.max(m, q[1] - q[0]), 0); if (run > set.run) cost += (run - set.run) * COST.run;
    if (bed > wind) items.push({ id: 'wind', s: wind, e: bed }); const wo = items.find(x => x.id === 'workout');
    return { cost, brk: b, items: items.sort((p, q) => p.s - q.s), stats: { hunger, gap, run, lunch: !!M, dinner: !!Z, two, move: wo ? wo.e - wo.s : 0 } }; };
  const opts = []; if (!W || !f.brk) opts.push(null); else if (f.at != null) opts.push([Math.min(f.at, W[1] - f.brk), Math.min(f.at, W[1] - f.brk) + f.brk]);
  else { for (let t = Math.ceil((W[0] + 60) / 30) * 30; t + f.brk <= W[1] - 60; t += 30) opts.push([t, t + f.brk]); if (!opts.length) { const t = Math.round((W[0] + W[1] - f.brk) / 2); opts.push([t, t + f.brk]); } }
  const r = opts.map(lay).reduce((a, b) => b.cost < a.cost ? b : a), sleep = f.sleep;
  for (const x of clashes) r.cost += x[2] ? COST.travelClash : COST.clash; if (sleep < 420) r.cost += (420 - sleep) * COST.sleep;
  Object.assign(r.stats, { clashes, sleep, bed, last: end, first: W ? W[0] : f.wake }); return r; }

/* Fit food, rest, movement and sleep around a set of meetings and score the result. */
function body(ms, c) {
  if (c.frame) return routine(ms, c);
  const { set, now = 0, prev = 0, bad } = c, busy = merge(ms), last = busy.length ? busy[busy.length - 1][1] : 0;
  const bed = Math.max(set.bed - (bad ? 30 : 0), last + 45), wind = Math.max(bed - 45, last);
  let free = gaps(busy, Math.max(now, H(6, 15)), wind), cost = 0; const items = [], put = (id, x, o) => { items.push({ id, s: x.s, e: x.e, ...o }); free = cut(free, x); };
  const foods = [], ate = c.ate || [], told = id => ate.find(a => a.slot === id), upto = ate.reduce((m, a) => Math.max(m, a.t), 0), big = [];
  for (const a of ate) if (!a.skip) { const x = { s: a.t, e: a.t + 15 }; put(a.slot, x); foods.push([x.s, x.e]); if (a.kcal > 800) big.push(x); }
  if (told('breakfast')); else if (now >= H(7, 35)) { items.push({ id: 'breakfast', s: H(7, 10), e: H(7, 35) }); foods.push([H(7, 10), H(7, 35)]); }
  else { const x = spot(free, [25, 15], H(6, 15), H(10), H(7, 10), 1); if (x) { put('breakfast', x); foods.push([x.s, x.e]); } else cost += 150; }
  const given = ms.filter(m => m.food); given.forEach(m => foods.push([m.s, m.e]));
  const L = told('lunch') || given.some(m => m.food === 'lunch') ? 0 : spot(free, [30, 25, 20, 15], Math.max(upto, H(11, 30)), H(15), H(12, 30), 6);
  if (L) { put('lunch', L); foods.push([L.s, L.e]); cost += L.c; } else if (L === null) cost += COST.noLunch;
  const D = told('dinner') || given.some(m => m.food === 'dinner') ? 0 : spot(free, [40, 30, 20], Math.max(upto, H(17, 30)), Math.min(H(21, 30), wind), H(19, 15), 2);
  if (D) { put('dinner', D); foods.push([D.s, D.e]); cost += D.c; } else if (D === null) cost += COST.noDinner;
  const len = bad ? Math.min(25, set.len) : set.len; let fw = free;
  for (const f of foods) fw = cut(fw, { s: f[0] - 5, e: f[1] + 45 }); for (const x of big) fw = cut(fw, { s: x.s, e: x.e + 90 });
  const W = spot(fw, [len, 30, 20, 15].filter((l, i, a) => l <= len && a.indexOf(l) === i), Math.max(upto, H(6, 30)), Math.min(H(20, 15), bed - 120), set.pref, 1.2, 10, .12);
  if (W) { put('workout', W); cost += Math.min(W.c, COST.noWorkout - 5); } else cost += COST.noWorkout;
  foods.sort((a, b) => a[0] - b[0]);
  const limit = set.food * 60; let hunger = 0;
  for (let i = 1, n = foods.length; i < n; i++) { const a = foods[i - 1][1], b = foods[i][0];
    if (b - a > limit && b > upto) { const x = spot(free, [10], Math.max(a + 60, b - limit, upto), Math.min(b - 30, a + limit + 10), (a + b) / 2, 0);
      if (x) { put('snack' + i, x); foods.push([x.s, x.e]); } } }
  foods.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < foods.length; i++) { const g = foods[i][0] - foods[i - 1][1]; hunger = Math.max(hunger, g); if (g > limit) cost += (g - limit) * COST.hungry; }
  const runs = merge(ms, 9), long = runs.reduce((m, r) => Math.max(m, r[1] - r[0]), 0);
  runs.forEach((r, i) => { const l = r[1] - r[0]; if (l > set.run) cost += (l - set.run) * COST.run;
    const nx = runs[i + 1]; if (l >= 60 && nx && nx[0] > now && nx[0] - r[1] <= 150 && !items.some(x => x.s < nx[0] && x.e > r[1])) { const x = spot(free, [15, 10], r[1], nx[0], r[1], 0); if (x) put('rest' + i, x); } });
  const clashes = clash(ms, now); for (const x of clashes) cost += x[2] ? COST.travelClash : COST.clash;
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
    const [a, b] = m.win || c.frame?.work || [H(8, 30), H(17, 30)], g = m.go || [0, 0], free = gaps(merge(ms.filter(x => x !== m)), Math.max(a, c.now + 30), b), s = [];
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
