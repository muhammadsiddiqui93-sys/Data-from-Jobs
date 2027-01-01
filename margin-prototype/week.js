/* Invented sample week for an operations lead in New York with teams in London, Frankfurt and Singapore. */
const Week = (() => {
const H = (h, m = 0) => h * 60 + m, x = (s, e, t, cal, flex, who, o) => ({ s, e, t, cal, flex, who, ...o });
const days = [
 { k: 'Tue', n: 'Tuesday', now: H(8, 10), ms: [
  x(H(8,30),H(9),'Europe stand-up','Work','trim',6,{zone:'1:30 pm in London'}), x(H(9),H(10),'Leadership','Work','fixed',8), x(H(10),H(11),'Pipeline review','Work','move',5),
  x(H(10,30),H(11),'Vendor demo','Team','optional',12), x(H(11),H(12),'Budget review','Work','trim',4), x(H(12),H(13),'Workshop prep','Client','trim',3),
  x(H(13),H(14,30),'Client workshop','Client','fixed',9,{go:[15,15]}), x(H(14,45),H(15,30),'Hiring panel','Work','trim',4), x(H(15,30),H(16),'One-to-one with Priya','Work','move',1),
  x(H(16),H(17),'Launch check','Work','trim',7), x(H(17,30),H(18),'School pickup','Family','fixed',1,{go:[15,15]}), x(H(22),H(23),'Singapore sync','Work','fixed',5,{zone:'11 am in Singapore'}) ] },
 { k: 'Wed', n: 'Wednesday', ms: [
  x(H(7,30),H(8,15),'Frankfurt review','Work','move',3,{zone:'1:30 pm in Frankfurt',win:[H(7),H(11)]}), x(H(9),H(9,30),'Stand-up','Work','trim',6), x(H(10,30),H(11,30),'Customer interview','Client','fixed',2),
  x(H(11,30),H(12,30),'Pricing','Work','move',4), x(H(12,30),H(13,30),'Design critique','Team','trim',6), x(H(13,30),H(15),'Sprint planning','Work','trim',9), x(H(15),H(16),'Hold for legal','Work','optional',2,{soft:1}),
  x(H(18,30),H(19,30),"Parents' evening",'Family','fixed',1,{go:[20,20]}) ] },
 { k: 'Thu', n: 'Thursday', ms: [
  x(H(8),H(9),'Europe sync','Work','trim',5,{zone:'1 pm in London'}), x(H(9),H(12),'Board meeting','Board','fixed',10), x(H(12),H(13),'Legal review','Work','move',4), x(H(13),H(14),'Investor call','Client','fixed',3),
  x(H(14),H(15),'Press training','Team','optional',6), x(H(14,30),H(15,30),'Quarterly numbers','Work','move',4), x(H(15,30),H(16,30),'Final interview','Work','trim',3), x(H(16,30),H(17,30),'All-hands','Work','fixed',40),
  x(H(18,30),H(20,30),'Client dinner','Client','fixed',6,{go:[20,20],food:'dinner'}) ] },
 { k: 'Fri', n: 'Friday', ms: [
  x(H(9),H(9,30),'Stand-up','Work','trim',6), x(H(10),H(11),'Demo','Team','trim',14), x(H(11,30),H(12,15),'Dentist','Family','fixed',1,{go:[20,20]}), x(H(13),H(14),'Retro','Work','move',6), x(H(14),H(15),'Hold for auditors','Board','optional',3,{soft:1}) ] },
 { k: 'Mon', n: 'Monday', ms: [
  x(H(9),H(10),'Roadmap','Work','move',5), x(H(10),H(12),'Quarter planning','Work','trim',9), x(H(12),H(13),'Town hall','Team','optional',60), x(H(13),H(14,30),'Design review','Work','trim',6),
  x(H(14,30),H(15,30),'Forecast','Board','move',3), x(H(16),H(16,30),'One-to-one with Sam','Work','move',1) ] } ];
days.forEach(d => d.ms.forEach((m, i) => m.id = d.k + i));
/* A messy but believable day from a number. */
function scramble(k, seed, now = 0) {
  let r = seed * 7919 % 2147483647 || 1; const R = n => { r = r * 16807 % 2147483647; return r % n; }, T = ['Status call','Contract review','Interview','Client check-in','Budget','Launch plan','Escalation','Training','Partner call','Planning','Design review','Team update','Supplier call','Board prep','Forecast'];
  const ms = [], n = 9 + R(5); let t = Math.max(now + 20, H(8)); t = Math.ceil(t / 30) * 30;
  for (let i = 0; i < n && t < H(18); i++) { const l = [30, 30, 45, 60, 60, 90][R(6)], f = ['fixed','trim','trim','move','move','optional'][R(6)], c = f === 'fixed' ? ['Client','Board','Family'][R(3)] : ['Work','Work','Team'][R(3)];
    ms.push(x(t, t + l, c === 'Family' ? ['School run','Doctor','Family call'][R(3)] : T[(R(15) + i) % 15], c, f, 1 + R(10), { id: `z${k}${seed}-${i}`, ...(R(7) === 0 ? { go: [15, 15] } : {}) })); t += [l, l, l, l, l - 15, l + 15, l + 30][R(7)]; }
  return ms; }
return { days, scramble };
})();
if (typeof module === 'object') module.exports = Week;
