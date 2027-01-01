/* Reads Apple Health and calendar exports in the browser and compares days. No network calls, no storage. */
const Core = (() => {
const DAY = 864e5, pad = n => String(n).padStart(2, '0');
const key = ms => new Date(ms).toISOString().slice(0, 10);            // for wall-clock times held as UTC
const localKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const wd = k => new Date(k + 'T00:00:00Z').getUTCDay();
const addDays = (k, n) => key(Date.parse(k + 'T00:00:00Z') + n * DAY);
const pause = () => new Promise(r => setTimeout(r));

/* ---------- zip, read from the file without loading it all into memory ---------- */
async function unzip(file) {
  const view = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
  const from = Math.max(0, file.size - 66000), t = await view(from, file.size);
  let p = t.byteLength - 22;
  while (p >= 0 && t.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw Error('This zip file looks incomplete. Try exporting it again.');
  let size = t.getUint32(p + 12, true), off = t.getUint32(p + 16, true);
  if (off === 0xffffffff || size === 0xffffffff || t.getUint16(p + 10, true) === 0xffff) {
    const l = await view(from + p - 20, from + p), e = Number(l.getBigUint64(8, true)), z = await view(e, e + 56);
    size = Number(z.getBigUint64(40, true)); off = Number(z.getBigUint64(48, true));
  }
  const c = await view(off, off + size), out = [];
  for (let i = 0; i + 46 <= c.byteLength && c.getUint32(i, true) === 0x02014b50;) {
    const n = c.getUint16(i + 28, true), x = c.getUint16(i + 30, true), m = c.getUint16(i + 32, true);
    const e = { method: c.getUint16(i + 10, true), csize: c.getUint32(i + 20, true), size: c.getUint32(i + 24, true), at: c.getUint32(i + 42, true),
      name: new TextDecoder().decode(new Uint8Array(c.buffer, i + 46, n)) };
    for (let q = i + 46 + n, end = q + x; q + 4 <= end;) {
      const id = c.getUint16(q, true), len = c.getUint16(q + 2, true);
      if (id === 1) { let r = q + 4; for (const k of ['size', 'csize', 'at']) if (e[k] === 0xffffffff) { e[k] = Number(c.getBigUint64(r, true)); r += 8; } }
      q += 4 + len;
    }
    out.push(e); i += 46 + n + x + m;
  }
  return out.map(e => ({ name: e.name, size: e.size, stream: async () => {
    const h = await view(e.at, e.at + 30), s = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(s, s + e.csize).stream();
    if (e.method === 0) return raw;
    if (e.method !== 8) throw Error('This zip uses a format the page cannot read. Unzip it first, then choose the file inside.');
    try { return raw.pipeThrough(new DecompressionStream('deflate-raw')); }
    catch { throw Error('This browser cannot open zip files. Update it, or unzip the file first and choose the file inside.'); }
  } }));
}
const isZip = async f => { const b = new Uint8Array(await f.slice(0, 2).arrayBuffer()); return b[0] === 0x50 && b[1] === 0x4b; };

/* ---------- Apple Health ---------- */
const REC = /<Record type="HK(QuantityTypeIdentifierStepCount|CategoryTypeIdentifierSleepAnalysis)"(?:[^>"]|"[^"]*")*>/g;
const att = (t, k) => { const i = t.indexOf(` ${k}="`); if (i < 0) return ''; const s = i + k.length + 3; return t.slice(s, t.indexOf('"', s)); };
const when = s => {                                                    // "2026-01-31 23:10:00 -0500"
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d) ([+-])(\d\d)(\d\d)/.exec(s); if (!m) return null;
  const wall = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]);
  return { wall, utc: wall - (m[7] === '-' ? -1 : 1) * (m[8] * 60 + +m[9]) * 6e4 };
};
async function readHealth(file, onProgress = () => {}, since = key(Date.now() - 400 * DAY)) {
  let src = { size: file.size, stream: async () => file.stream() };
  if (await isZip(file)) {
    src = (await unzip(file)).filter(e => /\.xml$/i.test(e.name) && !/cda/i.test(e.name) && !/__MACOSX/.test(e.name)).sort((a, b) => b.size - a.size)[0];
    if (!src) throw Error('There is no Apple Health data in this zip. Choose the file called export.zip.');
  }
  const steps = new Map(), sleep = [], dec = new TextDecoder(), rd = (await src.stream()).getReader();
  let buf = '', done = 0, seen = false, tick = performance.now();
  const take = text => { for (const m of text.matchAll(REC)) {
    const t = m[0], a = when(att(t, 'startDate')); if (!a) continue; const d = key(a.wall); if (d < since) continue;
    if (m[1][0] === 'Q') {
      const v = +att(t, 'value'), h = d + new Date(a.wall).getUTCHours(), s = att(t, 'sourceName'); if (!(v > 0)) continue;
      let o = steps.get(h); if (!o) steps.set(h, o = { d, by: {} }); o.by[s] = (o.by[s] || 0) + v;
    } else {
      const v = att(t, 'value'), b = when(att(t, 'endDate')); if (!b || b.utc <= a.utc) continue;
      const kind = v.includes('Asleep') ? 'a' : v.includes('InBed') ? 'b' : ''; if (kind) sleep.push({ kind, s: a.utc, e: b.utc, wall: a.wall, src: att(t, 'sourceName') });
    } } };
  for (;;) {
    const { value, done: end } = await rd.read();
    buf += end ? dec.decode() : dec.decode(value, { stream: true });
    if (!seen && buf.length > 2e5 || end && !seen) { if (!buf.includes('<HealthData')) { rd.cancel().catch(() => {}); throw Error('This is not an Apple Health export. Choose export.zip, or export.xml from inside it.'); } seen = true; }
    if (end) { take(buf); break; }
    if (buf.length > 5e5) { const cut = buf.lastIndexOf('<Record '); if (cut > 0) { take(buf.slice(0, cut)); buf = buf.slice(cut); } else if (cut < 0) buf = buf.slice(-20); }
    done += value.length;
    if (performance.now() - tick > 80) { onProgress(src.size ? Math.min(1, done / src.size) : 0); await pause(); tick = performance.now(); }
  }
  const out = {}, day = d => out[d] ??= {};
  // phone and watch both count the same steps, so take the larger source in each hour
  for (const { d, by } of steps.values()) day(d).steps = (day(d).steps || 0) + Math.max(...Object.values(by));
  const A = nights(sleep.filter(x => x.kind === 'a')), B = nights(sleep.filter(x => x.kind === 'b'));
  const inBed = A.size < 20 && B.size > A.size, N = inBed ? B : A;
  for (const [d, n] of N) Object.assign(day(d), n);
  if (!N.size && !steps.size) throw Error('No sleep or steps from the last year were found in this file.');
  return { days: out, nights: N.size, stepDays: Object.values(out).filter(x => x.steps).length, inBed };
}
/* A night belongs to the day it began: 6 pm until noon the next day. Afternoon naps are ignored. */
function nights(list) {
  const by = new Map();
  for (const x of list) { const h = new Date(x.wall).getUTCHours(); if (h >= 12 && h < 18) continue;
    const d = key(x.wall - DAY / 2); if (!by.has(d)) by.set(d, {}); (by.get(d)[x.src] ??= []).push(x); }
  const rank = {}; for (const o of by.values()) for (const s in o) rank[s] = (rank[s] || 0) + 1;
  const out = new Map();
  for (const [d, o] of by) {
    const s = Object.keys(o).sort((a, b) => rank[b] - rank[a] || (a < b ? -1 : 1))[0], v = o[s].sort((a, b) => a.s - b.s), blocks = [];
    let total = 0, end = -Infinity;
    for (const x of v) {
      const add = Math.max(0, x.e - Math.max(x.s, end)); total += add;
      const b = blocks.at(-1); if (b && x.s - end < 90 * 6e4) b.len += add; else blocks.push({ wall: x.wall, len: add });
      end = Math.max(end, x.e);
    }
    const min = total / 6e4; if (min < 180 || min > 840) continue;       // a flat battery or a forgotten tracker
    const main = blocks.sort((a, b) => b.len - a.len)[0];
    out.set(d, { sleep: min, bed: (main.wall - Date.parse(d + 'T00:00:00Z')) / 6e4 });
  }
  return out;
}

/* ---------- calendars ---------- */
async function readCalendars(files, now = new Date()) {
  const texts = [];
  for (const f of files) {
    if (await isZip(f)) for (const e of await unzip(f)) { if (/\.ics$/i.test(e.name) && !/__MACOSX/.test(e.name)) texts.push([e.name, await new Response(await e.stream()).text()]); }
    else texts.push([f.name, await f.text()]);
  }
  if (!texts.length) throw Error('There is no calendar in this zip. Choose a zip or .ics file exported from your calendar.');
  const cals = []; for (const [n, t] of texts) { await pause(); cals.push(readIcs(n, t, now)); } return cals;
}
function readIcs(file, text, now) {
  let roots; try { const j = ICAL.parse(text); roots = (typeof j[0] === 'string' ? [j] : j).map(x => new ICAL.Component(x)); }
  catch { throw Error(`${file} could not be read as a calendar.`); }
  const from = new Date(now - 400 * DAY), ev = []; let name = '', skipped = 0;
  for (const root of roots) {
    name ||= String(root.getFirstPropertyValue('x-wr-calname') || '');
    for (const z of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(z);
    const me = (/[^\s<>]+@[^\s<>]+/.exec(name) || [''])[0].toLowerCase(), groups = new Map();
    for (const c of root.getAllSubcomponents('vevent')) { const u = c.getFirstPropertyValue('uid') || Math.random(); if (!groups.has(u)) groups.set(u, { base: [], ex: [] }); groups.get(u)[c.hasProperty('recurrence-id') ? 'ex' : 'base'].push(c); }
    const add = (c, s, e) => {
      if (s.isDate) return; const a = s.toJSDate(), b = e.toJSDate(), len = (b - a) / 6e4; if (a < from || a > now) return;
      const g = k => String(c.getFirstPropertyValue(k) || '').toUpperCase(), who = c.getAllProperties('attendee');
      if (g('status') === 'CANCELLED' || g('transp') === 'TRANSPARENT' || ['FREE', 'OOF'].includes(g('x-microsoft-cdo-busystatus'))) return;
      if (me && who.some(p => String(p.getFirstValue()).toLowerCase() === 'mailto:' + me && String(p.getParameter('partstat')).toUpperCase() === 'DECLINED')) return;
      if (len < 5 || len > 300 || a.getHours() < 6 || a.getHours() > 21) return;
      ev.push({ d: localKey(a), id: `${c.getFirstPropertyValue('uid')}|${+a}`, people: who.length > 0 });
    };
    for (const { base, ex } of groups.values()) {
      try {
        if (!base.length) { for (const c of ex) { const e = new ICAL.Event(c); add(c, e.startDate, e.endDate); } continue; }
        for (const c of base) {
          const e = new ICAL.Event(c); ex.forEach(x => e.relateException(x));
          if (!e.isRecurring()) { add(c, e.startDate, e.endDate); continue; }
          const it = e.iterator(); let n, guard = 0;
          while ((n = it.next()) && guard++ < 2e4) { const j = n.toJSDate(); if (j > +now + 30 * DAY) break; if (j < from - 30 * DAY) continue;
            const o = e.getOccurrenceDetails(n); add(o.item.component, o.startDate, o.endDate); }
        }
      } catch { skipped++; }
    }
  }
  return { name: name || file.replace(/^.*\//, '').replace(/\.ics$/i, ''), ev, skipped, on: true };
}
function countMeetings(cals, peopleOnly) {
  const seen = new Set(), n = {};
  for (const c of cals) if (c.on) for (const e of c.ev) { if (seen.has(e.id) || peopleOnly && !e.people) continue; seen.add(e.id); n[e.d] = (n[e.d] || 0) + 1; }
  const ks = Object.keys(n).sort(); if (!ks.length) return n;
  for (let d = ks[0]; d <= ks.at(-1); d = addDays(d, 1)) n[d] ??= 0;
  return n;
}

/* ---------- pasted rows: date, hours slept, steps ---------- */
function readRows(text) {
  const days = {}, bad = [];
  text.split(/\r?\n/).forEach((l, i) => { if (!l.trim()) return; const [d, h, s] = l.split(/[,;\t]/).map(x => x.trim());
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(Date.parse(d)) || h && !(+h >= 0 && +h <= 24) || s && !(+s >= 0)) { if (i) bad.push(i + 1); return; }
    days[d] = {}; if (+h >= 3 && +h <= 14) days[d].sleep = h * 60; if (+s > 0) days[d].steps = +s; });
  return { days, bad, nights: Object.values(days).filter(x => x.sleep).length, stepDays: Object.values(days).filter(x => x.steps).length };
}

/* ---------- comparison ---------- */
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, vari = (a, m = mean(a)) => a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
function compare(rows, k, t, z) {
  const hi = rows.filter(r => r.n >= t && r[k] != null).map(r => r[k]), lo = rows.filter(r => r.n < t && r[k] != null).map(r => r[k]);
  const o = { heavy: hi.length, light: lo.length }; if (hi.length < 12 || lo.length < 12) return { ...o, verdict: 'few' };
  const a = vari(hi) / hi.length, b = vari(lo) / lo.length, se = Math.sqrt(a + b), df = (a + b) ** 2 / (a * a / (hi.length - 1) + b * b / (lo.length - 1));
  const diff = mean(hi) - mean(lo), w = (z + (z ** 3 + z) / (4 * df)) * se;
  return { ...o, diff, from: diff - w, to: diff + w, mh: mean(hi), ml: mean(lo), verdict: diff - w > 0 || diff + w < 0 ? 'clear' : 'unclear' };
}
function analyse(health, meetings, { days = 182, skipEmpty = true, today = localKey(new Date()) } = {}) {
  const from = addDays(today, -days), rows = [];
  for (const d in meetings) { const w = wd(d); if (d < from || d >= today || w === 0 || w === 6 || skipEmpty && !meetings[d]) continue;
    const h = health[d] || {}, fri = w === 5;                            // Friday nights run into the weekend
    rows.push({ d, n: meetings[d], sleep: fri ? null : h.sleep ?? null, bed: fri ? null : h.bed ?? null, steps: h.steps ?? null }); }
  // The cut-off is chosen from meeting counts alone, never from the result.
  const c = rows.filter(r => r.sleep != null).map(r => r.n); let t = 2, best = -1;
  for (let i = 1; i <= Math.max(1, ...c); i++) { const h = c.filter(n => n >= i).length, s = Math.min(h, c.length - h); if (s > best) { best = s; t = i; } }
  return { rows, t, sleep: compare(rows, 'sleep', t, 1.96), steps: compare(rows, 'steps', t, 2.576), bed: compare(rows, 'bed', t, 2.576) };
}
return { readHealth, readCalendars, countMeetings, readRows, analyse, localKey, addDays, wd };
})();
