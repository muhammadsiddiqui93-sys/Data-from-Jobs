/* Calorie target, food estimates and how the rest of the day's food adapts. Pure functions.
   Resting energy uses the Mifflin-St Jeor equation. Food values are rough averages for a usual portion. */
const Food = (() => {
const JOB = { sit: 1.35, feet: 1.5, hard: 1.7 }, FLOOR = { f: 1200, m: 1500, x: 1350 };
const near = (v, n = 10) => Math.round(v / n) * n;
/* b: {age, sex:'f'|'m'|'x', cm, kg, goal:'lose'|'keep'|'gain', job, care}; move: workout minutes a day */
function target(b, move = 0) {
  if (!b || !(b.age > 0) || !(b.cm > 0) || !(b.kg > 0)) return null;
  if (b.age > 110 || b.cm < 120 || b.cm > 230 || b.kg < 30 || b.kg > 300) return { error: 'Check your age, height and weight.' };
  if (b.age < 18) return { none: 'Margin does not set calorie targets for under 18s. Meals, rest and movement still get planned.' };
  if (b.care) return { none: 'A general formula is not safe enough here, so ask your doctor or midwife for a target. Margin will still plan your meals and breaks.' };
  const bmr = 10 * b.kg + 6.25 * b.cm - 5 * b.age + ({ m: 5, f: -161, x: -78 })[b.sex || 'x'], bmi = Math.round(b.kg / (b.cm / 100) ** 2 * 10) / 10;
  const burn = bmr * JOB[b.job || 'sit'] + 4 * b.kg * move / 60; let goal = b.goal || 'keep', note = '';
  if (goal === 'lose' && bmi < 20) { goal = 'keep'; note = 'Your weight is already at the lower end for your height, so this target keeps it steady.'; }
  if (bmi < 18.5) note = 'Your BMI is below the usual healthy range. It is worth talking to a doctor before changing how you eat.';
  let kcal = goal === 'lose' ? burn - Math.min(500, burn * .2) : goal === 'gain' ? burn + 250 : burn;
  const low = Math.max(FLOOR[b.sex || 'x'], bmr); if (goal === 'lose' && kcal < low) { kcal = Math.min(low, burn); note = 'This is as low as Margin will go. Eating less than this needs medical advice.'; }
  const ref = Math.min(b.kg, 27 * (b.cm / 100) ** 2);
  return { bmr: near(bmr), bmi, band: bmi < 18.5 ? 'below the healthy range' : bmi < 25 ? 'in the healthy range' : bmi < 30 ? 'above the healthy range' : 'well above the healthy range', burn: near(burn), kcal: near(kcal), protein: near(ref * (goal === 'keep' ? 1.2 : 1.6), 5), goal, note }; }

const SHARE = { breakfast: .25, lunch: .33, dinner: .32 };
/* slots: planned food [{id,s}] in order. log: [{slot,t,kcal,p,skip}]. Returns what is eaten, and a size for each meal still to come.
   Earlier meals nobody logged are assumed to be usual. Later meals flex, but never to a token portion. */
function budget(slots, log, kcal, protein) {
  const last = log.length ? Math.max(...log.map(l => l.t)) : -1, snacks = slots.filter(s => !SHARE[s.id]).length;
  const meals = slots.filter(s => SHARE[s.id]), sum = [...new Set([...meals.map(s => s.id), ...log.map(l => l.slot)])].reduce((a, id) => a + (SHARE[id] || 0), 0) || 1, pool = Math.min(.15, snacks * .07);
  const usual = s => SHARE[s.id] ? kcal * (1 - pool) * SHARE[s.id] / sum : kcal * pool / snacks;
  const done = s => log.some(l => l.slot === s.id), out = [], ate = log.reduce((a, l) => a + (l.kcal || 0), 0), pr = log.reduce((a, l) => a + (l.p || 0), 0);
  const assumed = slots.filter(s => !done(s) && s.s < last && SHARE[s.id]), gone = assumed.reduce((a, s) => a + usual(s), 0), todo = slots.filter(s => !done(s) && s.s >= last);
  const plan = todo.reduce((a, s) => a + usual(s), 0), left = kcal - ate - gone, k = plan ? left / plan : 1;
  for (const s of todo) { const u = usual(s), v = u * (SHARE[s.id] ? Math.max(.7, Math.min(1.3, k)) : Math.max(.6, Math.min(1.5, k))); out.push({ id: s.id, s: s.s, usual: near(u), kcal: near(v) }); }
  const sn = out.filter(s => !SHARE[s.id]); let spare = left - out.reduce((a, s) => a + s.kcal, 0); for (const s of sn) { const add = near(Math.max(0, Math.min(spare / sn.length, 350 - s.kcal))); s.kcal += add; }
  const need = Math.max(0, protein - pr - protein * gone / kcal), tot = out.reduce((a, s) => a + s.kcal, 0) || 1; for (const s of out) s.p = Math.round(Math.min(need * s.kcal / tot, s.kcal * .4 / 4));
  return { ate: near(ate), protein: Math.round(pr), left: near(kcal) - near(ate) - near(gone), meals: out, assumed: assumed.map(s => s.id), end: near(ate + gone + out.reduce((a, s) => a + s.kcal, 0)) }; }

/* Meal ideas: [text, kcal, protein, kind, diet 0 vegan 1 vegetarian 2 fish or poultry 3 red meat] */
const IDEAS = [
 ['Porridge with banana and peanut butter', 430, 14, 'breakfast', 0], ['Greek yogurt, oats and berries', 380, 24, 'breakfast', 1], ['Two eggs on wholegrain toast', 360, 20, 'breakfast', 1], ['Tofu scramble on toast', 390, 24, 'breakfast', 0], ['Omelette with cheese and a slice of toast', 470, 30, 'breakfast', 1],
 ['Chicken, rice and salad bowl', 600, 42, 'main', 2], ['Lentil daal with rice and yogurt', 560, 24, 'main', 1], ['Chickpea and grain salad', 520, 20, 'main', 0], ['Salmon, potatoes and greens', 620, 40, 'main', 2], ['Tofu stir-fry with noodles', 580, 28, 'main', 0], ['Lean beef chilli with beans and rice', 650, 42, 'main', 3], ['Chicken wrap with salad', 520, 34, 'main', 2], ['Bean burrito bowl', 610, 24, 'main', 0], ['Paneer curry with one roti', 590, 28, 'main', 1], ['Tuna jacket potato', 540, 38, 'main', 2], ['Veggie omelette with bread', 480, 30, 'main', 1], ['Lentil soup with bread', 430, 22, 'main', 0],
 ['Greek yogurt and fruit', 170, 15, 'snack', 1], ['Apple and a small handful of nuts', 190, 5, 'snack', 0], ['Hummus with carrots', 160, 6, 'snack', 0], ['Banana', 105, 1, 'snack', 0], ['Boiled egg and a piece of fruit', 140, 7, 'snack', 1], ['Edamame', 130, 12, 'snack', 0]];
const DIET = { any: 3, white: 2, veg: 1, vegan: 0 };
function idea(slot, kcal, p, diet = 'any', turn = 0, used = []) {
  const kind = slot === 'breakfast' ? 'breakfast' : SHARE[slot] ? 'main' : 'snack', l = IDEAS.filter(x => x[3] === kind && x[4] <= DIET[diet]).map(x => { const q = Math.max(.75, Math.min(1.5, Math.round(kcal / x[1] * 4) / 4)); return { t: x[0], q, off: Math.abs(x[1] * q - kcal) + Math.max(0, p - x[2] * q) * 8 }; }).sort((a, b) => a.off - b.off).filter((x, i, a) => a.every(y => used.includes(y.t)) || !used.includes(x.t));
  const x = l[turn % Math.min(l.length, 4)]; used.push(x.t); return x.t + (x.q > 1.1 ? ', a larger portion' : x.q < .9 ? ', a smaller portion' : ''); }

/* Built-in list for when Claude is not available: [pattern, name, unit, kcal, protein] */
const LIST = [['(?:fried )?eggs?|omelette', 'Egg', 'egg', 80, 6], ['slices? of (?:toast|bread)|toast|bread', 'Bread', 'slice', 90, 4], ['porridge|oatmeal|oats', 'Porridge', 'bowl', 250, 9], ['cereal', 'Cereal with milk', 'bowl', 250, 8], ['paratha', 'Paratha', 'piece', 280, 6], ['rotis?|chapatis?', 'Roti', 'piece', 120, 4], ['naan', 'Naan', 'piece', 300, 9],
 ['biryani', 'Biryani', 'plate', 650, 28], ['fried rice', 'Fried rice', 'plate', 550, 14], ['rice', 'Rice', 'cup', 205, 4], ['daal|dal|lentils?', 'Lentils', 'bowl', 230, 14], ['chicken curry|karahi|butter chicken|tikka masala', 'Chicken curry', 'bowl', 420, 32], ['curry|korma', 'Curry', 'bowl', 380, 20], ['chicken', 'Chicken', 'portion', 230, 35],
 ['cheeseburger|burger', 'Burger', 'burger', 520, 27], ['fries|chips', 'Fries', 'portion', 340, 4], ['slices? of pizza|pizza slice', 'Pizza', 'slice', 285, 12], ['pizza', 'Pizza', 'medium pizza', 1100, 46], ['pasta|spaghetti|lasagne', 'Pasta dish', 'plate', 550, 20], ['noodles|ramen', 'Noodles', 'bowl', 480, 17], ['sandwich|sub', 'Sandwich', 'sandwich', 420, 20], ['wrap|burrito|shawarma|kebab', 'Wrap', 'wrap', 550, 28], ['sushi', 'Sushi', 'set of 8', 360, 14], ['salad', 'Salad', 'bowl', 220, 7], ['soup', 'Soup', 'bowl', 200, 9], ['steak|beef', 'Beef', 'portion', 330, 36], ['salmon|fish|tuna', 'Fish', 'portion', 250, 30], ['potato(?:es)?', 'Potato', 'potato', 160, 4], ['beans', 'Beans', 'bowl', 230, 13], ['tofu', 'Tofu', 'portion', 180, 18], ['samosas?', 'Samosa', 'piece', 260, 4],
 ['yogh?urt', 'Yogurt', 'pot', 130, 10], ['cheese', 'Cheese', 'slice', 110, 7], ['peanut butter', 'Peanut butter', 'spoon', 95, 4], ['butter', 'Butter', 'spoon', 50, 0], ['protein shake|shake', 'Protein shake', 'shake', 200, 25], ['nuts|almonds', 'Nuts', 'handful', 180, 6], ['bananas?', 'Banana', 'banana', 105, 1], ['apples?', 'Apple', 'apple', 95, 0], ['oranges?|fruit|berries', 'Fruit', 'piece', 70, 1],
 ['chocolate', 'Chocolate', 'bar', 230, 3], ['biscuits?|cookies?', 'Biscuit', 'biscuit', 80, 1], ['cake|muffin|brownie', 'Cake', 'slice', 380, 5], ['croissants?|pastr(?:y|ies)', 'Pastry', 'pastry', 270, 5], ['crisps', 'Crisps', 'bag', 160, 2], ['ice cream', 'Ice cream', 'scoop', 140, 2], ['latte|cappuccino|flat white', 'Milky coffee', 'cup', 150, 8], ['tea|chai', 'Tea with milk', 'cup', 40, 1], ['coffee|americano|espresso', 'Coffee', 'cup', 10, 0], ['cola|coke|soda|fizzy drink', 'Soft drink', 'can', 140, 0], ['juice', 'Juice', 'glass', 110, 1], ['milk', 'Milk', 'glass', 120, 8], ['beers?', 'Beer', 'pint', 200, 2], ['wine', 'Wine', 'glass', 130, 0]];
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: .5, couple: 2, some: 1, few: 3 };
const KIND = '(?:(?:chicken|beef|lamb|mutton|veg(?:gie|etable)?|tuna|eggs?|cheese|fish|tofu|bean|lentil|prawn|ham|mixed|greek|fruit)\\s+)?', DISH = /Biryani|rice|urry|Burger|Pizza|Pasta|Noodles|Sandwich|Wrap|Salad|Soup|Sushi|Samosa|Yogurt/;
function parse(text) {
  let t = ' ' + text.toLowerCase().replace(/½|1\/2/g, '0.5').replace(/[^a-z0-9.# ]+/g, ' , ').replace(/#/g, ' ') + ' '; const r = [];
  for (const [re, n, unit, kcal, p] of [...LIST.filter(x => DISH.test(x[1])), ...LIST.filter(x => !DISH.test(x[1]))]) t = t.replace(new RegExp(`\\b${DISH.test(n) ? KIND : ''}(?:${re})s?\\b`, 'g'), (all, at, str) => {
    const words = str.slice(0, at).trim().split(/\s+/).reverse(); let k = 1;
    for (const w of words.slice(0, 6)) { if (/^(and|with|on|then|plus|in|,|had|ate|#+)$/.test(w)) break; if (w in NUM || +w > 0) k *= NUM[w] ?? +w; if (/^(small|little)$/.test(w)) k *= .7; if (/^(big|large|huge|double)$/.test(w)) k *= 1.5; }
    r.push({ at, n, amt: unit, q: Math.max(.25, Math.min(Math.round(k * 4) / 4, 12)), kcal, p }); return '#'.repeat(all.length); });
  return r.sort((a, b) => a.at - b.at).map(({ at, ...x }) => x); }
/* Keep only sane values from a model's answer. */
function clean(v) { const num = (x, hi) => Math.max(0, Math.min(hi, Number(x) || 0)); return (Array.isArray(v?.items) ? v.items : []).slice(0, 12).map(x => ({ n: String(x.name || 'Food').slice(0, 50), amt: String(x.amount || '1 portion').slice(0, 40), q: 1, whole: 1, kcal: Math.round(num(x.kcal, 3000)), p: Math.round(num(x.protein, 200)) })); }
const total = items => items.reduce((a, x) => ({ kcal: a.kcal + x.kcal * x.q, p: a.p + x.p * x.q }), { kcal: 0, p: 0 });
return { target, budget, idea, parse, clean, total, SHARE, near };
})();
if (typeof module === 'object') module.exports = Food;
