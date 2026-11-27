// Mengen erkennen, skalieren, US-Maße umrechnen und hübsch formatieren.

const FRAC_CHARS = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const FC = '½¼¾⅓⅔⅛⅜⅝⅞';
const NUM = `(?:\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*\\/\\s*\\d+|\\d{1,3}(?:\\.\\d{3})+(?!\\d)|\\d+(?:[.,]\\d+)?\\s*[${FC}]?|[${FC}])`;
const QTY_RE = new RegExp(`^\\s*(?:ca\\.?|etwa|circa|about|approx\\.?)?\\s*(${NUM})(?:\\s*(?:-|–|bis|to)\\s*(${NUM}))?\\s*`, 'i');

// Einheiten: Schlüssel = kleingeschrieben, ohne Punkt. kind: mass (g), vol (ml), us (US-Maß), spoon, count
const UNITS = {};
function def(names, canon, kind, factor = 1) { for (const n of names) UNITS[n] = { canon, kind, factor }; }
def(['g', 'gr', 'gramm', 'gram', 'grams'], 'g', 'mass', 1);
def(['kg', 'kilo', 'kilogramm'], 'kg', 'mass', 1000);
def(['mg'], 'mg', 'mass', 0.001);
def(['ml', 'milliliter'], 'ml', 'vol', 1);
def(['l', 'liter', 'litre'], 'l', 'vol', 1000);
def(['cl'], 'cl', 'vol', 10);
def(['dl'], 'dl', 'vol', 100);
def(['el', 'essl', 'esslöffel', 'eßlöffel'], 'EL', 'spoon');
def(['tl', 'teel', 'teelöffel'], 'TL', 'spoon');
def(['msp', 'messerspitze', 'messerspitzen'], 'Msp.', 'count');
def(['prise', 'prisen'], 'Prise', 'count');
def(['pck', 'päckchen', 'pkg', 'packung', 'packungen', 'pk', 'pä', 'tüte', 'tüten', 'beutel'], 'Pck.', 'count');
def(['stk', 'stück', 'st'], 'Stück', 'count');
def(['becher'], 'Becher', 'count');
def(['dose', 'dosen'], 'Dose', 'count');
def(['glas', 'gläser'], 'Glas', 'count');
def(['bund'], 'Bund', 'count');
def(['zehe', 'zehen'], 'Zehe', 'count');
def(['scheibe', 'scheiben'], 'Scheibe', 'count');
def(['tropfen'], 'Tropfen', 'count');
def(['blatt', 'blätter'], 'Blatt', 'count');
def(['würfel'], 'Würfel', 'count');
def(['tasse', 'tassen'], 'Tasse', 'count');
def(['handvoll'], 'Handvoll', 'count');
def(['cup', 'cups', 'c'], 'cup', 'us', 236.6);
def(['tbsp', 'tbs', 'tbl', 'tablespoon', 'tablespoons'], 'tbsp', 'us', 14.8);
def(['tsp', 'teaspoon', 'teaspoons'], 'tsp', 'us', 4.9);
def(['oz', 'ounce', 'ounces'], 'oz', 'us', 28.35);
def(['lb', 'lbs', 'pound', 'pounds'], 'lb', 'us', 453.6);
def(['floz', 'fl oz', 'fl. oz', 'fluid ounce', 'fluid ounces'], 'fl oz', 'us', 29.57);
def(['pint', 'pints', 'pt'], 'pint', 'us', 473);
def(['quart', 'quarts', 'qt'], 'quart', 'us', 946);
def(['stick', 'sticks'], 'stick', 'us', 113);
// Groß-/Kleinschreibung zählt nur hier: T = Esslöffel, t = Teelöffel (US-Kurzform)
const CASE_UNITS = { T: UNITS.tbsp, t: UNITS.tsp, Tbsp: UNITS.tbsp };

function parseNum(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\s*\/\s*(\d+)$/))) return m[1] / m[2];
  if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) return +s.replace(/\./g, '');
  if ((m = s.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)?\\s*([${FC}])?$`)))) {
    return (m[1] ? +m[1].replace(',', '.') : 0) + (m[2] ? FRAC_CHARS[m[2]] : 0);
  }
  return NaN;
}

/** Zerlegt eine Zutatenzeile in Menge, Einheit und Name. */
export function parseIngredient(line) {
  const raw = line.trim();
  const m = raw.match(QTY_RE);
  if (!m) return { raw, name: raw };
  const qty = parseNum(m[1]);
  if (!isFinite(qty) || qty <= 0) return { raw, name: raw };
  const qty2 = m[2] ? parseNum(m[2]) : undefined;
  let rest = raw.slice(m[0].length);
  let unit = null;
  const um = rest.match(/^(fl\.?\s*oz|fluid ounces?|[A-Za-zÄÖÜäöüß]+)\.?(?=[\s,(]|$)\s*/);
  if (um) {
    const tok = um[1];
    const u = CASE_UNITS[tok] || UNITS[tok.toLowerCase().replace(/\.\s*/g, ' ').trim()] || (/^fl/i.test(tok) ? UNITS.floz : null);
    // "c" und "t" nur als Einheit, wenn danach noch etwas kommt
    if (u && !((tok === 'c' || tok === 't') && !rest.slice(um[0].length).trim())) { unit = u; rest = rest.slice(um[0].length); }
  }
  rest = rest.replace(/^\((n|e|s|en|er|r)\)\s*/i, '').replace(/^(of|von)\s+/i, '').trim(); // „Prise(n)" → „Prise"
  return { raw, qty, qty2, unit: unit ? unit.canon : '', name: rest };
}

export function unitInfo(canon) {
  for (const k in UNITS) if (UNITS[k].canon === canon) return UNITS[k];
  return null;
}

export function isUSUnit(canon) { const u = unitInfo(canon); return !!u && u.kind === 'us'; }

// Gramm pro US-Cup; liquid → in ml statt g anzeigen
const DENSITY = [
  [/brown sugar|brauner zucker|rohrzucker|muscovado/i, 220],
  [/powdered|confectioner|icing|puderzucker/i, 120],
  [/sugar|zucker/i, 200],
  [/almond flour|almond meal|gemahlene mandeln|mandelmehl/i, 96],
  [/bread flour/i, 127],
  [/whole wheat|vollkorn/i, 120],
  [/flour|mehl/i, 125],
  [/corn ?starch|speisestärke|stärke/i, 128],
  [/cocoa|kakao/i, 85],
  [/peanut butter|erdnussbutter/i, 258],
  [/cream cheese|frischkäse/i, 232],
  [/sour cream|schmand|saure sahne|crème fraîche|creme fraiche/i, 230],
  [/yogh?urt|joghurt|quark/i, 245],
  [/butter(?!milk|milch)/i, 227],
  [/oats|haferflocken/i, 90],
  [/chocolate chips|chocolate|schoko/i, 170],
  [/raisins|rosinen|cranberries/i, 150],
  [/coconut|kokos/i, 85],
  [/walnut|pecan|nuts|nüsse|almond|mandel|hazelnut|haselnuss|pistach/i, 120],
  [/honey|honig/i, 340, true],
  [/maple|syrup|sirup/i, 320, true],
  [/buttermilk|buttermilch/i, 245, true],
  [/milk|milch/i, 245, true],
  [/cream|sahne/i, 238, true],
  [/oil|öl/i, 218, true],
  [/water|wasser|juice|saft|coffee|kaffee/i, 237, true],
  [/rice|reis/i, 200],
  [/salt|salz/i, 290]
];

const FRACS = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, '']];

/** Zahl als Bruch (½, ¼ …), auf `step` gerundet (0.5 → halbe, 0.25 → viertel, 0 → beliebige Brüche). */
function fracText(v, step) {
  let r = v;
  if (step) r = Math.round(v / step) * step;
  let whole = Math.floor(r + 1e-9);
  let rest = r - whole;
  let best = FRACS[0];
  for (const f of FRACS) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  if (best[0] === 1) { whole += 1; best = FRACS[0]; }
  if (whole === 0 && !best[1]) {
    // sehr kleine Menge: lieber Dezimal als 0
    return { txt: fmtDec(v, 2), approx: false };
  }
  const val = whole + best[0];
  return { txt: (whole ? String(whole) : '') + best[1], approx: Math.abs(val - v) / Math.max(v, 0.001) > 0.06 };
}

function fmtDec(v, digits = 1) {
  const p = Math.pow(10, digits);
  return String(Math.round(v * p) / p).replace('.', ',');
}

function roundMetric(v) {
  if (v >= 100) return Math.round(v / 5) * 5;
  if (v >= 10) return Math.round(v);
  if (v >= 1) return Math.round(v * 2) / 2;
  return Math.round(v * 10) / 10;
}

function metricText(v, base) {
  // base: 'g' oder 'ml'
  if (v >= 1000 && base === 'g' && Math.round(v) % 1000 !== 0 && v >= 2000) return fmtDec(v / 1000, 2) + ' kg';
  if (v >= 1000 && base === 'ml') return fmtDec(v / 1000, 2) + ' l';
  return fmtDec(roundMetric(v)) + ' ' + base;
}

function rangeText(a, b, fn) { return b ? fn(a).txt + '–' + fn(b).txt : fn(a).txt; }

/**
 * Formatiert eine Zutat für die Anzeige.
 * @returns {{amount: string, name: string, approx: boolean, orig: string|null, scaled: boolean}}
 */
export function formatIngredient(ing, factor = 1, metric = true) {
  if (!ing.qty) return { amount: '', name: ing.name || ing.raw, approx: false, orig: null, scaled: false };
  const q = ing.qty * factor;
  const q2 = ing.qty2 ? ing.qty2 * factor : 0;
  const info = unitInfo(ing.unit);
  const scaled = factor !== 1;
  let amount; let approx = false; let orig = null;

  if (info && info.kind === 'us' && metric) {
    orig = rangeText(q, q2, (v) => fracText(v, 0)) + ' ' + (ing.unit === 'cup' && (q2 || q) > 1 ? 'cups' : ing.unit);
    approx = true;
    const name = ing.name || '';
    if (ing.unit === 'cup') {
      const d = DENSITY.find((x) => x[0].test(name));
      if (d && !d[2]) amount = conv(q, q2, (v) => v * d[1], 'g');
      else amount = conv(q, q2, (v) => v * 240, 'ml'); // Flüssigkeiten / Unbekanntes: 1 cup ≈ 240 ml
    } else if (ing.unit === 'tbsp' || ing.unit === 'tsp') {
      const de = ing.unit === 'tbsp' ? 'EL' : 'TL';
      amount = rangeText(q, q2, (v) => fracText(v, 0.25)) + ' ' + de;
      approx = false; orig = null;
    } else if (ing.unit === 'stick') {
      amount = conv(q, q2, (v) => v * 113, 'g');
    } else if (ing.unit === 'oz' || ing.unit === 'lb') {
      amount = conv(q, q2, (v) => v * info.factor, 'g');
    } else {
      amount = conv(q, q2, (v) => v * info.factor, 'ml');
    }
    return { amount, name: ing.name, approx, orig, scaled };
  }

  if (info && (info.kind === 'mass' || info.kind === 'vol')) {
    const base = info.kind === 'mass' ? 'g' : 'ml';
    if (!scaled) {
      amount = rangeText(q, q2, (v) => ({ txt: fmtDec(v, 2) })) + ' ' + ing.unit;
    } else if (info.factor >= 1000 && q >= 0.5) {
      amount = rangeText(q, q2, (v) => ({ txt: fmtDec(v, 2) })) + ' ' + ing.unit;
    } else {
      amount = conv(q * info.factor, q2 * info.factor, (v) => v, base, true);
    }
  } else if (info && info.kind === 'spoon') {
    amount = rangeText(q, q2, (v) => { const r = fracText(v, 0.25); approx = approx || (scaled && r.approx); return r; }) + ' ' + ing.unit;
  } else if (info && info.kind === 'us') {
    amount = rangeText(q, q2, (v) => fracText(v, 0)) + ' ' + ing.unit;
  } else {
    // Stückzahlen (Eier, Päckchen …): auf halbe runden
    const PLURAL = { Prise: 'Prisen', Zehe: 'Zehen', Scheibe: 'Scheiben', Dose: 'Dosen', Tasse: 'Tassen' };
    const unit = ing.unit && (q2 || q) > 1.01 && PLURAL[ing.unit] ? PLURAL[ing.unit] : ing.unit;
    amount = rangeText(q, q2, (v) => { const r = scaled ? fracText(v, 0.5) : fracText(v, 0); approx = approx || (scaled && r.approx); return r; }) + (unit ? ' ' + unit : '');
  }
  return { amount, name: ing.name, approx, orig, scaled };
}

function conv(a, b, fn, base) {
  const ta = metricText(fn(a), base);
  if (!b) return ta;
  const tb = metricText(fn(b), base);
  return ta.replace(' ' + base, '') + '–' + tb;
}

/** °F, Zoll usw. in Fließtext (Schritte) umrechnen. */
export function convertText(text) {
  return text
    .replace(/(\d{3})\s*(?:°\s*F\b|degrees?\s*F(?:ahrenheit)?\b|°\s*Fahrenheit|F\b(?=[\s.,;)]))/g, (all, f) => `${fToC(+f)} °C`)
    .replace(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)[- ]?(?:inch(?:es)?|in\.|")/gi, (all, a, b) => `${inchToCm(a)} × ${inchToCm(b)} cm`)
    .replace(/(\d+(?:\.\d+)?)[- ]?(?:inch(?:es)?|in\.|")/gi, (all, a) => `${inchToCm(a)} cm`);
}

export function fToC(f) { return Math.round(((f - 32) * 5) / 9 / 5) * 5; }
function inchToCm(v) { return Math.round(parseFloat(v) * 2.54); }

/** Kommt in einem Rezept irgendetwas Amerikanisches vor? */
export function hasUSUnits(recipe) {
  if ((recipe.ingredients || []).some((i) => isUSUnit(i.unit))) return true;
  const txt = (recipe.steps || []).join('\n') + ' ' + (recipe.oven?.temp || '');
  return /\d{3}\s*(?:°\s*F\b|degrees?\s*F)|\d\s*[- ]?inch/i.test(txt);
}

/** Einheiten für die Auswahl beim Bearbeiten (Wert = so, wie parseIngredient ihn wieder erkennt). */
export const UNIT_GROUPS = [
  ['Gewicht & Volumen', [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'l']]],
  ['Löffel & Prisen', [['TL', 'TL'], ['EL', 'EL'], ['Prise', 'Prise'], ['Msp.', 'Msp.']]],
  ['Stück & Packungen', [['Stück', 'Stück'], ['Pck.', 'Pck.'], ['Becher', 'Becher'], ['Dose', 'Dose'], ['Glas', 'Glas'], ['Würfel', 'Würfel'],
    ['Tropfen', 'Tropfen'], ['Bund', 'Bund'], ['Zehe', 'Zehe'], ['Scheibe', 'Scheibe'], ['Blatt', 'Blatt'], ['Tasse', 'Tasse'], ['Handvoll', 'Handvoll']]],
  ['US-Maße', [['cup', 'cup'], ['tbsp', 'tbsp'], ['tsp', 'tsp'], ['oz', 'oz'], ['lb', 'lb'], ['stick', 'stick']]]
];
export const UNIT_CHOICES = [['', '–'], ...UNIT_GROUPS.flatMap((g) => g[1])];

/** Nur die Zahl einer Zutat als Text („250", „½", „1,5", „2–3") – ohne Einheit. */
export function qtyText(ing) {
  if (!ing.qty) return '';
  const info = unitInfo(ing.unit);
  const f = (v) => (info && (info.kind === 'mass' || info.kind === 'vol') ? fmtDec(v, 2) : fracText(v, 0).txt);
  return ing.qty2 ? f(ing.qty) + '–' + f(ing.qty2) : f(ing.qty);
}

export function pctText(f) { return Math.round(f * 100) + ' %'; }
