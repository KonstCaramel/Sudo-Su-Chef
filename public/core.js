// Pure logic: reading Hebrew ingredient lines, nutrition, diet flags, timers. No DOM here.
const NUTR = [['אנרגיה','קק"ל',0],['חלבון','גרם',50],['פחמימות','גרם',275],['סיבים','גרם',28],['סוכרים','גרם',0],['שומן','גרם',78],['שומן רווי','גרם',20],['נתרן','מ"ג',2300],['סידן','מ"ג',1300],['ברזל','מ"ג',18],['אשלגן','מ"ג',4700],['ויטמין C','מ"ג',90],['ויטמין B12','מק"ג',2.4]];
const STAPLES = ['מים','מלח','פלפל שחור','שמן','שמן זית'];
const norm = s => String(s ?? '').replace(/[\u0591-\u05BD\u05BF-\u05C7\u200e\u200f]/g, '').replace(/[׳’‘`´]/g, "'").replace(/[״“”]|''/g, '"')
  .replace(/[–—־]/g, '-').replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/¾/g, ' 3/4 ').replace(/⅓/g, ' 1/3 ').replace(/⅔/g, ' 2/3 ')
  .replace(/(\d),(?=\d{3}(\D|$))/g, '$1').replace(/\s+/g, ' ').trim();

// Herbs, dry spices and fish share values but are separate things in a kitchen
const SPLIT = { 'עשבי תיבול': ['בזיליקום טרי', 'עלי בזיליקום'], 'תבלינים': ['אורגנו יבש', 'טימין יבש', 'עלה דפנה', 'צ\'ילי יבש', 'פתיתי צ\'ילי'], 'דג לבן': ['דגים', 'דג', 'פילה דג', 'פילה אמנון'] };
const SAME = { 'בזיליקום': ['בזיליקום טרי', 'עלי בזיליקום'], 'אורגנו': ['אורגנו יבש'], 'טימין': ['טימין יבש'], 'עלי דפנה': ['עלה דפנה'], 'צ\'ילי גרוס': ['צ\'ילי יבש', 'פתיתי צ\'ילי'], 'דג לבן': ['דגים', 'דג', 'פילה דג'], 'אמנון': ['פילה אמנון'] };
const FOODS = FOODS_RAW.trim().split('\n').flatMap(l => {
  const [key, al, diet, group, cup, unit, n] = l.split('|');
  const names = [key, ...al.split(',').filter(Boolean)].map(norm), base = { diet, group, cup: +cup, unit: +unit, n: n.split(',').map(Number) };
  if (!SPLIT[key]) return [{ key, names, ...base }];
  return names.filter(x => !SPLIT[key].includes(x)).map(x => ({ key: x, names: [x, ...(SAME[x] || [])], ...base }));
});
const ALIAS = new Map();
for (const f of FOODS) for (const a of f.names) if (!ALIAS.has(a)) ALIAS.set(a, f);

const NUMW = { חצי: .5, רבע: .25, שליש: 1/3, אחד: 1, אחת: 1, שני: 2, שתי: 2, שניים: 2, שתיים: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, שש: 6, שישה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10, עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50 };
const UNITS = {
  g: ['גרם', 'גר\'', 'ג\'', 'ג', 'גר', 'גרמים'], kg: ['ק"ג', 'קילו', 'קילוגרם', 'קג'], ml: ['מ"ל', 'מל', 'מיליליטר'], l: ['ליטר', 'ליטרים'],
  cup: ['כוס', 'כוסות'], tbsp: ['כף', 'כפות'], tsp: ['כפית', 'כפיות'], pinch: ['קורט', 'קמצוץ'], clove: ['שן', 'שיני', 'שיניים'],
  bunch: ['צרור', 'צרורות', 'חופן'], slice: ['פרוסה', 'פרוסות', 'פרוסת'], unit: ['יחידה', 'יחידות', 'יח\''],
  can: ['פחית', 'פחיות', 'קופסה', 'קופסא', 'קופסת', 'קופסאות', 'שימורי'], pack: ['חבילה', 'חבילת', 'חבילות', 'שקית', 'שקיות', 'גביע', 'גביעי', 'גביעים', 'מיכל', 'מיכלי', 'צנצנת']
};
const UNIT = {}; for (const u in UNITS) for (const w of UNITS[u]) UNIT[w] = u;
const FEW = { כוס: 'כוסות', כף: 'כפות', כפית: 'כפיות', שן: 'שיני', פרוסה: 'פרוסות', יחידה: 'יחידות', פחית: 'פחיות', קופסה: 'קופסאות', חבילה: 'חבילות', גביע: 'גביעי', שקית: 'שקיות', צרור: 'צרורות' };
const ONE = {}; for (const k in FEW) ONE[FEW[k]] = k;
// Words that come before the ingredient itself and do not change what it is
const SKIP = new Set('עלי עלים גרגרי גרגירי גבעולי גבעול ענפי ענף ענפים נתחי קוביות קוביה רצועות פרחי ראש ראשי של גדול גדולה גדולות גדולים בינוני בינונית בינוניות בינוניים קטן קטנה קטנות קטנים שטוחה שטוחות גדושה גדושות מלאה מלאות נדיבה נדיבות טרי טריה טרייה טריים טריות מעט קצת עוד בערך כ- - שימורים שימורי קפוא קפואה קפואים קפואות קצוץ קצוצה'.split(' '));

const num = t => {
  if (t in NUMW) return NUMW[t];
  if (/^\d+\/\d+$/.test(t)) { const [a, b] = t.split('/'); return +b ? a / b : null; }
  if (/^\d+([.,]\d+)?$/.test(t)) return +t.replace(',', '.');
  const r = t.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/); return r ? (+r[1] + +r[2]) / 2 : null;
};
const vav = t => t?.[0] === 'ו' && ['חצי', 'רבע', 'שליש'].includes(t.slice(1)) ? NUMW[t.slice(1)] : null;

// Longest name found at the head of the phrase. "רוטב X" must not count as X, so anything else before the name means unknown.
function findFood(name, learned) {
  const clean = norm(name).replace(/[.:;!?*]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  if (learned?.[clean]) return learned[clean];
  let t = clean.split(' ');
  const at = t => { for (let n = Math.min(4, t.length); n; n--) { const f = ALIAS.get(t.slice(0, n).join(' ').replace(/,$/, '')); if (f) return f; } };
  let f = at(t);
  while (!f && t.length > 1 && SKIP.has(t[0])) { t = t.slice(1); f = at(t); }
  if (f && f.diet !== 'v' && /(^| )(טבעוני|צמחי|מן הצומח)/.test(clean)) return null;
  return f || null;
}

function parseLine(raw, learned) {
  const text = norm(raw).replace(/^[-•*·▪]+\s*/, '');
  const optional = /לא חובה|אופציונלי|רשות/.test(text), taste = /לפי הטעם|לפי הצורך|לטעם/.test(text);
  const paren = (text.match(/\(([^)]*)\)/g) || []).join(' ');
  const main = text.replace(/\([^)]*\)/g, ' ').replace(/\d+(\.\d+)?\s?%/g, ' ').replace(/לא חובה|אופציונלי|רשות|לפי הטעם|לפי הצורך|לטעם/g, ' ')
    .replace(/(\d)\s*-\s*(\d)/g, '$1-$2').replace(/(\d)([א-ת])/g, '$1 $2').replace(/ - /g, ' ').replace(/[:]/g, ' ').replace(/\s+/g, ' ').trim();
  let t = main.split(' '), qty = null, unit = null, i = 0;
  for (; i < t.length; i++) if (num(t[i]) != null || t[i] === 'שלושת' || (t[i] in UNIT && t[i] !== 'ג')) break;
  if (i < t.length) {
    let j = i;
    if (t[j] === 'שלושת' && /^רבעי/.test(t[j + 1] || '')) { qty = .75; j += 2; }
    else if (num(t[j]) != null) {
      qty = num(t[j++]);
      if (/^\d+\/\d+$/.test(t[j] || '') && qty >= 1) qty += num(t[j++]);
      else if (vav(t[j]) != null) qty += vav(t[j++]);
    } else if (t[j] !== 'שלושת') qty = 1;
    if (t[j] in UNIT) { unit = UNIT[t[j++]]; if (vav(t[j]) != null) qty += vav(t[j++]); }
    t = [...t.slice(0, i), ...t.slice(j)];
  }
  // a second, explicit weight: "1 פחית 400 גרם ..." or "(400 גרם)"
  let explicit = null, rest = t.join(' ');
  const W = /(\d+(?:\.\d+)?) ?(גרם|גר'|ג'|ק"ג|קילו|מ"ל)(?= |$|\)|,)/;
  const box = unit === 'can' || unit === 'pack';
  let m = rest.match(W); if (m && box) rest = rest.replace(m[0], ' '); else m = paren.match(W);
  if (m) explicit = m[1] * (/ק"ג|קילו/.test(m[2]) ? 1000 : 1) * (box ? qty || 1 : 1);
  rest = rest.replace(/\s+/g, ' ').trim();
  const name = (rest.split(',')[0].trim() || rest).replace(/^של /, '');
  const food = findFood(name, learned);
  let grams = null;
  const cup = food?.cup || 150, q = qty;
  if (unit === 'g') grams = q; else if (unit === 'kg') grams = q * 1000;
  else if (explicit) grams = explicit;
  else if (taste || (q == null && food?.group === 'תבלינים')) grams = 0;
  else if (q != null && food) grams = {
    ml: q * cup / 240, l: q * 1000 * cup / 240, cup: q * cup, tbsp: q * cup / 16, tsp: q * cup / 48, pinch: q * .4, clove: q * (food.unit || 4), bunch: q * 45,
    slice: q * (food.group === 'דגנים' ? food.unit || 30 : 25), can: q * (food.unit >= 80 ? food.unit : 240), pack: q * (food.unit >= 5 ? food.unit : 200)
  }[unit] ?? (food.unit ? q * food.unit : null);
  return { raw: String(raw).trim(), qty, unit, name, food, grams, optional, key: food?.key || name };
}
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const isHead = l => /:\s*$/.test(l) && !/\d/.test(l);
const parseAll = (ing, learned) => lines(ing).filter(l => !isHead(l)).map(l => parseLine(l, learned)).filter(p => p.name);
const stepsOf = s => lines(s).map(x => x.replace(/^(שלב\s*)?\d+\s*[.):-]\s*/, '')).filter(Boolean);

// What the cook eats: plants and fish. Anything else is kept, but out of the main lists.
const PREF = 'vf';
const MEALS = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'נשנוש' };
// First meal is the main one. A choice saved on the recipe always wins.
function mealsOf(r, a) {
  const own = (Array.isArray(r.meals) ? r.meals : []).filter(m => MEALS[m]); if (own.length) return own;
  const t = norm(r.title), c = r.category, kcal = a.per[0];
  if (/חטיף|חטיפי|עוגיות|עוגיה|כדורי תמרים|כדורי אנרגיה|פופקורן|שייק|סמוזי|מאפינס|בראוניז/.test(t)) return /שייק|סמוזי|מאפינס/.test(t) ? ['snack', 'breakfast'] : ['snack'];
  if (c === 'ארוחות בוקר' || /דייסה|דייסת|גרנולה|מוזלי|פנקייק|חביתה|חביתת|שקשוק|טוסט|פרנץ|קוואקר|מקושקש/.test(t)) return /שקשוק|חבית|טוסט|מקושקש/.test(t) ? ['breakfast', 'dinner'] : ['breakfast'];
  if (c === 'קינוחים') return ['snack'];
  if (c === 'מאפים ולחמים') return ['breakfast', 'snack'];
  if (c === 'מרקים' || c === 'סלטים ותוספות') return kcal > 350 ? ['lunch', 'dinner'] : ['dinner', 'lunch'];
  return kcal >= 450 || !kcal ? ['lunch', 'dinner'] : ['dinner', 'lunch'];
}
function analyze(r, learned) {
  const items = parseAll(r.ing, learned), sum = NUTR.map(() => 0), serv = Math.max(1, +r.servings || 1);
  for (const p of items) if (p.food && p.grams) p.food.n.forEach((v, i) => sum[i] += v * p.grams / 100);
  const per = sum.map(v => v / serv);
  const unknown = items.filter(p => !p.food), noQty = items.filter(p => p.food && p.grams == null);
  const full = items.length > 0 && !unknown.length;
  const diets = items.map(p => p.food?.diet), meat = diets.some(d => d === 'm' || d === 'f'), animal = diets.some(d => d && d !== 'v');
  let vegan = full && !animal, veg = full && !meat;
  if (r.diet === 'vegan') vegan = veg = true;
  if (r.diet === 'veg') { vegan = false; veg = true; }
  if (r.diet === 'meat') vegan = veg = false;
  let fit = !diets.some(d => d && !PREF.includes(d)), fish = full && fit && diets.includes('f');
  if (r.diet === 'fish') { vegan = veg = false; fit = fish = true; }
  if (r.diet === 'vegan') { fit = true; fish = false; }
  if (r.diet === 'veg' || r.diet === 'meat') fit = fish = false;
  const energy = per[1] * 4 + (per[2] - per[3]) * 4 + per[3] * 2 + per[5] * 9;
  const share = energy ? per[1] * 4 / energy : 0;
  const out = { items, per, unknown, noQty, vegan, veg, fit, fish, share, protein: full && !noQty.length && share >= .2 && per[1] >= 15 };
  out.meals = mealsOf(r, out); return out;
}

const FR = [[.25, '¼'], [1/3, '⅓'], [.5, '½'], [2/3, '⅔'], [.75, '¾']];
function fmt(q) {
  if (q >= 20) return String(Math.round(q));
  const w = Math.floor(q + .04), d = q - w;
  if (Math.abs(d) < .05) return String(w);
  const f = FR.reduce((a, b) => Math.abs(b[0] - d) < Math.abs(a[0] - d) ? b : a);
  return Math.abs(f[0] - d) < .05 ? (w ? '\u2066' + w + f[1] + '\u2069' : f[1]) : String(Math.round(q * 10) / 10);
}
// Same line, different amount
function scaleLine(raw, f) {
  if (Math.abs(f - 1) < .001) return raw;
  const p = parseLine(raw); if (p.qty == null) return raw;
  const q = p.qty * f, t = norm(raw).replace(/^[-•*·▪]+\s*/, '').replace(/(\d)\s*-\s*(\d)/g, '$1-$2').replace(/(\d)([א-ת])/g, '$1 $2').split(' ');
  let i = t.findIndex(x => num(x) != null || x === 'שלושת' || (x in UNIT && x !== 'ג')), j = i;
  if (i < 0) return raw;
  if (t[j] === 'שלושת') j += 2;
  else if (num(t[j]) != null) { const a = num(t[j++]); if (/^\d+\/\d+$/.test(t[j] || '') && a >= 1) j++; else if (vav(t[j]) != null) j++; }
  let u = t[j] in UNIT ? t[j++] : ''; if (u && vav(t[j]) != null) j++;
  if (u) u = q > 1 ? FEW[u] || u : ONE[u] || u;
  let tail = t.slice(j).join(' ');
  if (p.unit !== 'can' && p.unit !== 'pack') tail = tail.replace(/(\d+(?:\.\d+)?)(?= ?(גרם|גר'|מ"ל))/g, (_, n) => fmt(n * f));
  return [...t.slice(0, i), fmt(q), u, tail].filter(Boolean).join(' ');
}

// "כ-20 דקות", "חצי שעה", "שעה וחצי", "שעתיים"
function timersIn(step) {
  const t = norm(step).replace(/(^|[ (])[לכבמו]{1,2}-?(?=\d)/g, '$1').replace(/(\d)\s*-\s*(\d)/g, '$1-$2').replace(/(\d)([א-ת])/g, '$1 $2').replace(/[,.;()]/g, ' ').split(/\s+/);
  const bare = w => { for (const k of [w, w?.replace(/^[לכבמו]{1,2}-?/, '')]) if (k) { const r = k.match(/^(\d+)-\d+$/); const n = r ? +r[1] : num(k); if (n != null) return n; } return null; };
  const out = [];
  t.forEach((w, i) => {
    let s = 0; const min = /^(דקות|דקה|דק'|דק)$/.test(w), sec = /^(שניות|שנייה|שניה)$/.test(w);
    let prev = bare(t[i - 1]); if (/^רבעי/.test(t[i - 1] || '')) prev = .75;
    if (min) s = (prev ?? (w === 'דקה' ? 1 : 0)) * 60; else if (sec) s = prev || 0;
    else if (/^[לכ]?שעתיים$/.test(w)) s = 7200;
    else if (/^[לכ]?(שעה|שעות)$/.test(w)) s = (prev ?? (/שעה$/.test(w) ? 1 : 0)) * 3600;
    if (!s) return;
    const x = vav(t[i + 1]); if (x != null) s += x * (sec ? 1 : min ? 60 : 3600);
    if (s >= 10 && !out.includes(s)) out.push(Math.round(s));
  });
  return out;
}
const durName = s => s < 60 ? s + ' שניות' : s % 3600 === 0 ? (s === 3600 ? 'שעה' : s === 7200 ? 'שעתיים' : s / 3600 + ' שעות') : s === 1800 ? 'חצי שעה' : s === 5400 ? 'שעה וחצי' : s === 60 ? 'דקה' : fmt(s / 60) + ' דקות';

// Which ingredients does this step mention?
function usedIn(step, items) {
  const words = norm(step).replace(/[,.;:()!]/g, ' ').split(/\s+/).flatMap(w => [w, w.replace(/^[והבלמכש]/, ''), w.replace(/^[והבלמכש]{2}/, '')]);
  const set = new Set(words);
  const bare = norm(step).replace(/[,.;:()!]/g, ' ').split(/\s+/), times = w => bare.filter(x => x === w || x.replace(/^[והבלמכש]{1,2}/, '') === w).length;
  const hits = items.map(p => {
    const heads = [p.name, ...(p.food?.names || [])].map(n => norm(n).split(' ').filter(w => !SKIP.has(w))).filter(h => h.length);
    const h = heads.filter(h => h.slice(0, 2).every(w => w.length > 1 && set.has(w))).sort((x, y) => y.length - x.length)[0];
    return h ? h.slice(0, 2) : heads[0]?.[0].length > 2 && set.has(heads[0][0]) ? [heads[0][0]] : null;
  });
  // "חלב שקדים" in the step is not also "שקדים"
  return items.filter((p, i) => hits[i] && !(hits[i].length === 1 && times(hits[i][0]) < 2 && hits.some((h, j) => j !== i && h?.length === 2 && h[1] === hits[i][0])));
}

// Plain-text recipe -> fields, without Claude
function splitRecipe(text) {
  const L = lines(text), clean = l => l.replace(/[:*#]/g, '').trim();
  const a = L.findIndex(l => /^(מצרכים|מרכיבים|חומרים|רכיבים)/.test(clean(l))), b = L.findIndex(l => /^(אופן ה|הכנה|הוראות|דרך ה|שלבי)/.test(clean(l)));
  const sv = text.match(/(\d+)\s*(מנות|סועדים|אנשים)/), mn = text.match(/(\d+)\s*דק/);
  const r = { title: clean(L[0] || ''), servings: sv ? +sv[1] : null, minutes: null, ing: '', steps: '' };
  if (a >= 0 && b > a) { if (a === 0) r.title = ''; r.ing = L.slice(a + 1, b).join('\n'); r.steps = L.slice(b + 1).join('\n'); }
  else { const rest = L.slice(1), k = rest.findIndex(l => l.length > 45); r.ing = (k < 0 ? rest : rest.slice(0, k)).join('\n'); r.steps = k < 0 ? '' : rest.slice(k).join('\n'); }
  if (mn && !r.steps.includes(mn[0])) r.minutes = +mn[1];
  return r;
}
if (typeof module !== 'undefined') module.exports = { parseLine, analyze, scaleLine, timersIn, durName, usedIn, splitRecipe, stepsOf, fmt, FOODS, mealsOf };
