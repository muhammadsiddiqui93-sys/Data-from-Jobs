/* Turns setup answers into seven days the engine can plan. Each day runs from waking to sleeping, so times can pass 1440.
   r: {type:'fixed'|'shift', s,e, days:[..], sh:{Mon:'day'..}, com, brk, at, bed, wake, busy:[hours], no:[hours], mv:{when,len}} */
const Routine = (() => {
const H = (h, m = 0) => h * 60 + m, D = 1440, KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHIFTS = { off: null, early: [H(6), H(14)], day: [H(9), H(17)], late: [H(14), H(22)], night: [H(22), H(30)], longday: [H(7), H(19)], longnight: [H(19), H(31)] };
const span = r => [r.s, r.e > r.s ? r.e : r.e + D];
const upBy = (w, com) => w ? w[0] - com - 60 : Infinity;                 // latest sensible wake-up
function night(w, next, com, wake = 0) {                                   // sleep between one day and the next
  const late = upBy(next, com) + D, bed = Math.max(w ? w[1] + com + 60 : 0, wake ? Math.min(wake + 600, late - 300) : 0, Math.min(H(23), late - 480));
  return [bed, Math.max(bed + 60, Math.min(bed + 480, late))]; }
function suggest(r) { const w = span(r), [b, u] = night(w, w, r.com); return { bed: b % D, wake: u % D }; }
const shiftOf = (r, i) => r.type === 'shift' ? SHIFTS[r.sh[KEYS[i]]] : r.days.includes(KEYS[i]) ? span(r) : null;
const axis = (w, wake) => w && (w[0] >= wake ? w : [w[0] + D, w[1] + D]);
function hours(list, a, b) { const r = []; for (const h of list) for (const k of [0, D, 2 * D]) { const s = Math.max(a, h * 60 + k), e = Math.min(b, h * 60 + 60 + k); if (e > s) r.push([s, e]); } return r.sort((x, y) => x[0] - y[0]); }

/* Returns a plain sentence when an answer cannot work, otherwise ''. */
function check(r) {
  if (r.type === 'fixed') { const w = span(r), l = w[1] - w[0];
    if (r.s === r.e) return 'Start and finish are the same time.'; if (l > 960) return 'That is longer than 16 hours. Check the start and finish.';
    if (!r.days.length) return 'Pick at least one work day.'; if (r.brk && r.brk >= l) return 'Your break is longer than your work day.'; return ''; }
  for (let i = 0; i < 7; i++) { const a = shiftOf(r, i), b = shiftOf(r, (i + 1) % 7); if (a && b && b[0] + D - a[1] < 480) return `${NAMES[(i + 1) % 7]} starts less than 8 hours after ${NAMES[i]}'s shift ends. Pick a later shift or a day off.`; }
  return KEYS.some((_, i) => shiftOf(r, i)) ? '' : 'Pick at least one shift.'; }
function checkSleep(r) { const len = ((r.wake - r.bed) % D + D) % D, bed = r.bed > r.wake ? r.bed : r.bed + D, w = axis(span(r), r.wake);
  if (len < 180 || len > 780) return 'Pick between 3 and 13 hours of sleep.';
  return w[0] - r.com < r.wake || w[1] + r.com > bed ? 'That overlaps with work or your journey.' : ''; }

function days(r) {
  const n = KEYS.map((_, i) => shiftOf(r, i)), wake = [], bed = [], slept = [];
  if (r.type === 'fixed') KEYS.forEach((_, i) => { wake[i] = r.wake; bed[i] = r.bed > r.wake ? r.bed : r.bed + D; slept[i] = r.wake + D - bed[i]; });
  else { wake[0] = H(7); for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 7; i++) { const j = (i + 1) % 7, [b, u] = night(n[i], n[j], r.com, wake[i]); bed[i] = b; wake[j] = u - D; slept[j] = u - b; } }
  return KEYS.map((k, i) => { const w = r.type === 'fixed' ? axis(n[i], wake[i]) : n[i];
    return { k, n: NAMES[i], now: 0, ms: [], frame: { wake: wake[i], bed: bed[i], sleep: slept[i], work: w, com: r.com, brk: r.brk, at: w && r.type === 'fixed' && r.at != null ? (r.at >= w[0] ? r.at : r.at + D) : null,
      busy: hours(r.busy, wake[i], bed[i]).flatMap(x => w ? [[x[0], Math.min(x[1], w[0])], [Math.max(x[0], w[1]), x[1]]].filter(q => q[1] > q[0]) : [x]), no: hours(r.no, wake[i], bed[i]), mv: r.mv } }; }); }
return { KEYS, NAMES, SHIFTS, span, suggest, check, checkSleep, days, axis };
})();
if (typeof module === 'object') module.exports = Routine;
