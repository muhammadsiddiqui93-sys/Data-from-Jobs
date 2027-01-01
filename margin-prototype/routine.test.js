// node routine.test.js
const E = require('./engine.js'), R = require('./routine.js'), H = E.H, f = t => `${Math.floor(t / 60) % 24}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const set = { food: 5, run: 120, bed: H(23), len: 45, pref: H(18, 15) }; let fail = 0; const ok = (c, m) => { if (!c) { fail++; if (fail < 15) console.log('FAIL', m); } };
const base = { type: 'fixed', s: H(9), e: H(17), days: R.KEYS.slice(0, 5), com: 30, brk: 60, at: null, busy: [], no: [], mv: { when: 'after', len: 30 } };
const mk = o => { const r = { ...base, ...o }; return { ...r, ...(r.type === 'fixed' && o.bed == null ? R.suggest(r) : {}) }; };
const show = (t, d) => { const b = E.body(d.ms, { set, frame: d.frame }), s = b.stats; console.log(`${t}: wake ${f(d.frame.wake)} bed ${f(s.bed)} sleep ${f(d.frame.sleep)} break ${b.brk ? f(b.brk[0]) : '-'} hunger ${f(s.hunger)} run ${f(s.run)}\n   ${b.items.map(x => `${x.id} ${f(x.s)}-${f(x.e)}`).join(', ')}`); };
show('9 to 5, break 12', R.days(mk({ at: H(12) }))[1]); show('9 to 5, day off', R.days(mk({}))[6]); show('9 to 6, flexible, move in break', R.days(mk({ e: H(18), mv: { when: 'break', len: 45 } }))[0]);
show('9 to 5, move before', R.days(mk({ mv: { when: 'before', len: 45 }, brk: 30 }))[0]); show('evening 2 to 10', R.days(mk({ s: H(14), e: H(22) }))[0]); show('night 10 to 6', R.days(mk({ s: H(22), e: H(6), brk: 45 }))[0]);
show('9 to 5, no break, no food at work', R.days(mk({ brk: 0, no: [9, 10, 11, 12, 13, 14, 15, 16] }))[0]);
R.days(mk({ type: 'shift', sh: { Mon: 'early', Tue: 'day', Wed: 'late', Thu: 'night', Fri: 'off', Sat: 'longday', Sun: 'off' } })).forEach(d => show('shift ' + d.k, d));
{ const d = R.days(mk({ at: H(12) }))[1], m = { id: 'x', s: H(12), e: H(13), t: 'Meeting', cal: 'Work', flex: 'move', who: 4 }, c = { set, frame: d.frame }, a = E.solve([m], c); console.log('meeting on break →', JSON.stringify(a), E.reason([m], a, 'x', c).k); }
let sd = 5; const rnd = n => { sd = sd * 16807 % 2147483647; return sd % n; }, t0 = Date.now(); let N = 0, lunch = 0, all = 0;
while (N < 1500) { const pick = () => R.KEYS.map(() => Object.keys(R.SHIFTS)[rnd(7)]), sh = Object.fromEntries(R.KEYS.map((k, i, a) => [k, pick()[i]]));
  const r = mk({ type: rnd(3) ? 'fixed' : 'shift', s: rnd(48) * 30, e: 0, sh, com: [0, 15, 30, 60][rnd(4)], brk: [0, 30, 45, 60][rnd(4)], mv: { when: ['before', 'break', 'after', 'none'][rnd(4)], len: [20, 30, 45, 60][rnd(4)] }, busy: Array.from({ length: rnd(4) }, () => rnd(24)), no: Array.from({ length: rnd(7) }, () => rnd(24)) });
  if (r.type === 'fixed') { r.e = (r.s + 240 + rnd(19) * 30) % 1440; Object.assign(r, R.suggest(r)); if (r.brk && rnd(2)) r.at = (r.s + 60 + rnd(4) * 30) % 1440; }
  if (R.check(r) || (r.type === 'fixed' && R.checkSleep(r))) { sd++; N += .01; continue; } N++;
  for (const d of R.days(r)) { const F = d.frame, b = E.body([], { set, frame: F }), W = F.work, tag = JSON.stringify(r) + d.k; all++; lunch += b.stats.lunch;
    ok(F.bed > F.wake && F.sleep > 0, 'sleep ' + tag); ok(!W || (W[0] - F.com >= F.wake && W[1] + F.com <= b.stats.bed), 'work outside waking ' + tag);
    for (const x of b.items) { if (x.id === 'wind' && x.e - x.s < 1) continue; ok(x.s >= F.wake - .01 && x.e <= b.stats.bed + .01, x.id + ' while asleep ' + tag); const hit = l => l.some(q => x.s < q[1] && x.e > q[0]);
      ok(!hit(F.busy), x.id + ' in busy ' + tag); if (/^(breakfast|lunch|dinner|snack)/.test(x.id)) ok(!hit(F.no), x.id + ' in no-food ' + tag);
      if (W && /^(breakfast|lunch|dinner|workout|wind|rest)/.test(x.id)) ok(!hit(b.brk ? [[W[0] - F.com, b.brk[0]], [b.brk[1], W[1] + F.com]] : [[W[0] - F.com, W[1] + F.com]]), x.id + ' in work ' + tag);
      for (const y of b.items) ok(x === y || x.e <= y.s || y.e <= x.s, x.id + ' overlaps ' + y.id + tag); } } }
console.log(`${all} routine days in ${Date.now() - t0}ms, middle meal on ${lunch}; ${fail} failures`); process.exit(fail ? 1 : 0);
