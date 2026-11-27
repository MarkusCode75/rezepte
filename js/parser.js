// Eingefügten Webseiten-Text aufräumen und in Zutaten / Schritte zerlegen.
import { parseIngredient } from './units.js';

// Zeilentypen: z = Zutat, h = Zwischenüberschrift, s = Schritt, x = entfernt
export const TYPES = {
  z: 'Zutat',
  h: 'Überschrift',
  s: 'Schritt',
  x: 'Entfernt'
};
export const CYCLE = { z: 's', s: 'h', h: 'x', x: 'z' };

const JUNK_SHORT = [
  /^(anzeige|werbung|advertisement|ad|sponsored|gesponsert|promoted)$/i,
  /newsletter|abonnier|subscribe|sign up|anmelden|registrier|einloggen|log ?in/i,
  /pinterest|facebook|instagram|whatsapp|twitter|telegram|e-?mail senden|\bteilen\b|\bshare\b|\btweet\b|merken|\bpin it\b|drucken|ausdrucken|\bprint\b|rezept speichern|save recipe|jump to (the )?recipe|zum rezept springen|zum rezept|zur einkaufsliste|einkaufsliste|zum kochbuch/i,
  /bewertung|bewerten|rating|rate this|reviews?\b|[★☆⭐]|\bsterne\b|\bstars?\b/i,
  /kommentar|comments?\b|antworten|\breply\b|gefällt mir|\blikes?\b/i,
  /das könnte (dir|ihnen|euch) auch|auch lecker|ähnliche rezepte|you may also like|related|mehr rezepte|weitere rezepte|beliebte rezepte|neueste rezepte|empfehlungen|more recipes/i,
  /cookie-?(einstellungen|richtlinie|hinweis|banner|settings|policy|consent)|cookies? (akzeptieren|zulassen|ablehnen|accept)|datenschutz|impressum|privacy|einwilligung|akzeptieren|\baccept\b|nutzungsbedingungen|agb\b/i,
  /^(startseite|home)\b/i,
  /schwierigkeit|difficulty|\b(simpel|normal|pfiffig)\b$|kcal|kalorien|calories|nährwerte|brennwert|kohlenhydrate|ballaststoffe|nutrition/i,
  /veröffentlicht|aktualisiert|zuletzt|published|updated|lesezeit|read time|min\.? lesen|autor:|author:|^von [A-ZÄÖÜ][\wäöü]+(\s[A-ZÄÖÜ][\wäöü]+)?$|^by [A-Z]/i,
  /^(video|foto|bild|photo|image)\b|©|copyright|alle rechte/i,
  /^(zurück|weiter|weniger|mehr|next|previous|mehr anzeigen|show more|alle anzeigen|mehr lesen|read more|hier klicken|click here|speichern|planen|slide \d+)$/i,
  /hinzufügen|kopie erstellen|kochmodus|hochladen|galerie öffnen|bevorzugen|bevorzugte quellen|zur umfrage|feedback/i,
  /^(portionen|servings|personen|stück)\s*[-+]?\s*$/i,
  /^\s*[-+–]\s*$|^\s*\d+\s*$/
];
const JUNK_ANY = [/https?:\/\/|www\.[a-z]/i, /\s[›»>]\s/];

const HEAD_ING = /^(zutaten|ingredients|du brauchst|ihr braucht|das brauchst du|einkaufsliste)\b[\s:]*/i;
const HEAD_STEP = /^(zubereitung|anleitung|so geht'?s|so wird'?s gemacht|instructions|directions|method|preparation|schritt für schritt|step by step|rezept-?zubereitung)\b[\s:]*$/i;
const OPTIONAL = /^(evtl\.?|eventuell|etwas|n\.\s?b\.?|nach belieben|optional|ggf\.?)$/i;
const GALLERY = /^\d+\s*\/\s*\d{2,}\b/;
const SKIP_MARK = /^(nährwerte|nährwertangaben|nährwertinfo|ernährungsinfo|nutrition( facts| info)?|erkannte allergene|allergene)\b/i;
const END_MARK = /^(tipps? (der|aus der|von der) (community|redaktion)|kommentare\b|top-kommentare|alle kommentare|weitere rezepte|ähnliche rezepte|das könnte (dir|ihnen|euch)|you may also|more recipes|related recipes|reviews?\b|chefkoch check)/i;
const INFO_TIME = /^(arbeitszeit|zubereitungszeit|vorbereitungszeit|backzeit|koch-?\/?\s*back-?zeit|koch-?zeit|ruhezeit|gehzeit|gesamtzeit|wartezeit|prep(aration)? time|cook(ing)? time|bake time|baking time|total time|rest time)\b/i;
const YIELD = /^(zutaten\s+)?für\s+(\d.*|ein.*)$|^(portionen|servings|yield|ergibt|menge)\s*:?\s*(.+)$/i;

// Dauer wie „55 Min.", „1 Std. 10 Min.", „45-50 Minuten", „1 hour"
const DUR = '(?:ca\\.?\\s*|etwa\\s*)?(\\d+(?:[,.]\\d+)?(?:\\s*(?:-|–|bis)\\s*\\d+)?\\s*(?:std\\.?|stunden?|h\\b|hours?|hrs?\\.?|min\\.?|minuten|minutes|mins?\\.?)(?:\\s*(?:und\\s*)?\\d+\\s*(?:min\\.?|minuten|minutes|mins?))?)';

function words(s) { return s.split(/\s+/).filter(Boolean).length; }

const JUNK_STRONG = [JUNK_SHORT[1], JUNK_SHORT[5], JUNK_SHORT[6], JUNK_SHORT[10],
  /anzeigen entfernen|werbefrei|backmodus|kochmodus|feedback|umfrage|kocherlebnis|(fehlt|fehlen) (euch|dir|ihnen) noch|(euch|dir|ihnen) (fehlt|fehlen) noch|in unserem [\w-]*test|[\w-]+-test stellen|produkttest|werbelink|affiliate|provision|\bgutschein|rabattcode/i,
  /leave a (comment|review|rating)|did you (make|try) this|tag us|hast du (das|dieses) rezept|schreib (uns|mir) einen kommentar|lass (uns|mir) einen kommentar/i];

function isJunk(line) {
  if (JUNK_ANY.some((r) => r.test(line))) return 'Link/Navigation';
  if (/^\s*[-+–]?\s*\d*\.?\s*$/.test(line) || /^(schritt|step)\s*\d*\.?$/i.test(line)) return 'Nummer/Zeichen';
  if (GALLERY.test(line)) return 'Bildergalerie';
  if (/^[a-z]+(_[a-z]+)+$/.test(line) || /^(awarded|info|play|share|print|time|create|cooking|done|warning|lightbulb|tileview|profil|beta|oder|von|und|or|by)$/i.test(line)) return 'Symbol/Füllwort';
  // Zutaten und richtige Sätze nur mit „starken" Mustern prüfen („Teig in 12 Stücke teilen." ist keine Werbung)
  const sentence = parseIngredient(line).qty || (looksLikeStep(line) && words(line) >= 4);
  // eindeutige Werbe-/Navigationsmuster auch in langen Zeilen, die übrigen nur in kurzen
  if (line.length <= 300 && JUNK_STRONG.some((r) => r.test(line))) return 'Werbung/Navigation';
  if (!sentence && line.length <= 90 && JUNK_SHORT.some((r) => r.test(line))) return 'Werbung/Navigation';
  if (line.length < 2) return 'leer';
  return null;
}

/** Zeile ist nur eine Einheit („g", „Packung", „EL")? */
function isUnitOnly(s) {
  if (!s || words(s) > 2) return false;
  const p = parseIngredient('1 ' + s);
  return !!p.unit && !p.name;
}

function looksLikeStep(line) {
  return words(line) >= 7 || /[.!]$/.test(line) && words(line) >= 3;
}

/**
 * @returns {{title:string, lines:{text:string,type:string,why?:string}[], oven:{temp:string,mode:string}, time:string, yield:string}}
 */
export function parseRecipeText(text, opts = {}) {
  // Symbol-Schriften (Icons) liefern Zeichen aus dem „Private Use"-Bereich → weg damit
  let raw = text.replace(/[-]/g, '').replace(/\r/g, '').replace(/\t+/g, ' ').replace(/ /g, ' ').split('\n').map((l) => l.replace(/\s+/g, ' ').trim());

  // Chefkoch & Co.: „1 kg" / „Weizenmehl" / „Type 405" stehen in getrennten Zeilen → zusammenfügen
  const okPart = (n) => n && words(n) <= 6 && !/[.!:]$/.test(n) && !parseIngredient(n).qty && !isJunk(n) && !OPTIONAL.test(n) && !HEAD_ING.test(n) && !HEAD_STEP.test(n) && !SKIP_MARK.test(n) && !END_MARK.test(n);
  const merged = [];
  for (let i = 0; i < raw.length; i++) {
    let l = raw[i];
    if (!l) { merged.push(''); continue; }
    // Nachbarzeile, dabei höchstens eine Leerzeile überspringen (Chefkoch: Tabulator-Zeile dazwischen)
    const nextIdx = raw[i + 1] ? i + 1 : (raw[i + 1] === '' && raw[i + 2] ? i + 2 : -1);
    const nxt = nextIdx > 0 ? raw[nextIdx] : '';
    const p = parseIngredient(l);
    const blockStart = i === 0 || raw[i - 1] === ''; // Chefkoch: jede Zutat ist ein eigener Block mit Leerzeilen
    if (p.qty && !p.name && !p.unit && !GALLERY.test(l) && isUnitOnly(nxt) && okPart(raw[nextIdx + 1])) {
      // Einfach Backen & Co.: „150" / „g" / „Zucker" in drei Zeilen
      l += ' ' + nxt + ' ' + raw[nextIdx + 1]; i = nextIdx + 1;
    } else if ((OPTIONAL.test(l) || (p.qty && !p.name && !GALLERY.test(l))) && okPart(nxt)) { // „250 g" + „Butter" / „evtl." + „Fett"
      l += ' ' + nxt; i = nextIdx;
      if (blockStart) while (okPart(raw[i + 1])) l += ', ' + raw[++i]; // Zusätze direkt darunter („Type 405")
    }
    merged.push(l);
  }
  const hasIngHead = merged.some((l) => (HEAD_ING.test(l) && l.length < 50) || /^zutaten\b/i.test(l));
  const durOnly = new RegExp(`^${DUR}$`, 'i');
  // Steht die Bezeichnung vor („Backen" / „12 Min.") oder nach („45 Min." / „Koch-/Backzeit") der Zeit?
  const TIME_LABEL = /^(gesamtzeit|arbeitszeit|backzeit|backen|ruhezeit|kochzeit|koch-?\/?\s*backzeit|vorbereitung|vorbereitungszeit|wartezeit|total time|prep time|bake time|cook time)\b/i;
  const prevNonEmpty = (k) => { for (let j = k - 1; j >= 0; j--) if (merged[j]) return merged[j]; return ''; };
  const nextNonEmpty = (k) => merged.slice(k + 1).find(Boolean) || '';
  const firstDur = merged.findIndex((l) => l && durOnly.test(l));
  const labelBefore = firstDur > 0 && TIME_LABEL.test(prevNonEmpty(firstDur));

  const out = [];
  const seen = new Set();
  let mode = null; // null | 'ing' | 'step' | 'skip' (Nährwerte, Allergene) | 'end' (Tipps/Kommentare danach)
  let oven = { temp: '', mode: '' };
  let time = '';
  let yld = '';

  for (let idx = 0; idx < merged.length; idx++) {
    const line = merged[idx];
    if (!line) continue;
    if (mode === 'end') { out.push({ text: line, type: 'x', why: 'nach dem Rezept' }); continue; }
    // nur Schritte NACH den Zutaten zählen (Einleitungs-/Einwilligungstext davor sieht auch aus wie Schritte)
    const firstZ = out.findIndex((l) => l.type === 'z');
    const hasSteps = firstZ >= 0 && out.some((l, k) => k > firstZ && l.type === 's');
    const afterSteps = (mode === 'step' || mode === 'skip') && hasSteps;
    if ((END_MARK.test(line) && line.length < 60 && (mode === 'step' || hasSteps)) || (afterSteps && /^(speichern|drucken|pdf drucken|planen|teilen|share|print|save)$/i.test(line))) { mode = 'end'; out.push({ text: line, type: 'x', why: 'nach dem Rezept' }); continue; }
    if (SKIP_MARK.test(line) && line.length < 40) { mode = 'skip'; out.push({ text: line, type: 'x', why: 'Nährwerte/Allergene' }); continue; }
    // reine Zeitangabe („12 Min."): Bezeichnung steht davor oder danach
    if (durOnly.test(line)) {
      const label = labelBefore ? prevNonEmpty(idx) : nextNonEmpty(idx);
      if (/back|bake|koch/i.test(label)) time = line;
      out.push({ text: line, type: 'x', why: 'Info übernommen' });
      continue;
    }
    // zweite „Zubereitung"-Zeile nach den Schritten ist nur eine Zeitbezeichnung
    if (HEAD_STEP.test(line) && hasSteps) { out.push({ text: line, type: 'x', why: 'Info' }); continue; }
    if (mode === 'skip' && !(HEAD_ING.test(line) || HEAD_STEP.test(line) || /^zutaten\b/i.test(line))) { out.push({ text: line, type: 'x', why: hasSteps ? 'nach dem Rezept' : 'Nährwerte/Allergene' }); continue; }
    const key = line.toLowerCase();
    if (seen.has(key) && line.length > 3) { out.push({ text: line, type: 'x', why: 'doppelt' }); continue; }
    seen.add(key);

    // Infos (Temperatur, Backzeit, Menge) mitnehmen
    const tm = line.match(/(\d{2,3})\s*(?:°\s*([CF])?|grad\b|degrees?\s*([CF])?)/i) || line.match(/(\d{3})\s*F\b/);
    if (tm && !oven.temp) {
      const v = +tm[1];
      const isF = /F/i.test(tm[2] || tm[3] || '') || (!tm[2] && !tm[3] && /F\b/.test(tm[0])) || (!/C/i.test(tm[2] || tm[3] || '') && v > 260);
      if (v >= 100 && v <= 550) oven.temp = tm[1] + (isF ? ' °F' : ' °C');
    }
    if (!oven.mode) {
      const mm = line.match(/ober-?\s*(?:\/|und)?\s*unterhitze|umluft|heißluft|heissluft|\bfan\b|convection/i);
      if (mm) oven.mode = /umluft|heiß|heiss|fan|convection/i.test(mm[0]) ? 'Umluft' : 'Ober/Unter';
    }
    if (INFO_TIME.test(line) || /(backzeit|bake time|baking time)\s*:?\s*\d/i.test(line)) {
      const bm = line.match(new RegExp(`(?:backzeit|bake time|baking time|cook(?:ing)? time|koch-?zeit)[\\s:]*${DUR}`, 'i'));
      if (bm) time = bm[1].trim();
      out.push({ text: line, type: 'x', why: 'Info übernommen' });
      continue;
    }
    const ym = line.match(YIELD);
    if (ym && line.length < 60 && !/[.!]$/.test(line) && !/€|\$|monat|jahr|abo/i.test(line)) {
      // Angabe direkt bei den Zutaten hat Vorrang vor einer früheren
      if (!yld || mode === 'ing' || /^zutaten/i.test(line)) yld = (ym[2] || ym[4] || '').replace(/:$/, '').trim();
      if (/^zutaten/i.test(line)) mode = 'ing';
      out.push({ text: line, type: 'x', why: 'Info übernommen' });
      continue;
    }

    if (HEAD_ING.test(line) && line.length < 50) { mode = 'ing'; out.push({ text: line, type: 'x', why: 'Überschrift' }); continue; }
    if (HEAD_STEP.test(line)) { mode = 'step'; out.push({ text: line, type: 'x', why: 'Überschrift' }); continue; }

    const junk = isJunk(line);
    if (junk) { out.push({ text: line, type: 'x', why: junk }); continue; }

    // Zwischenüberschriften wie „Für den Teig:"
    if ((/:$/.test(line) && words(line) <= 6) || (/^für (den|die|das)\b/i.test(line) && words(line) <= 5 && !/[.!]$/.test(line))) {
      out.push({ text: line.replace(/:$/, ''), type: 'h' });
      continue;
    }

    // nummerierte Schritte „1. …" / „Schritt 2"
    const num = line.match(/^(?:schritt|step)?\s*(\d{1,2})\s*[.):]\s+(.{12,})$/i);
    if (num && !parseIngredient(num[2]).unit) { out.push({ text: num[2], type: 's' }); if (mode !== 'ing') mode = 'step'; continue; }

    const p = parseIngredient(line);
    // „40 Stücke" direkt unter „Zutaten" = Rezeptmenge
    if (mode === 'ing' && !out.some((l) => l.type === 'z') && /^\d+([,.]\d+)?\s*(stücke?|stk\.?|portionen?|personen|scheiben|kekse|plätzchen|muffins|waffeln|brötchen|servings|pieces|cookies)\b/i.test(line) && words(line) <= 3) {
      if (!yld) yld = line;
      out.push({ text: line, type: 'x', why: 'Info übernommen' }); continue;
    }
    // In den Schritten wiederholte Zutaten („150 gZucker,") – stehen schon oben
    if (mode === 'step' && p.qty && words(line) <= 6 && !/[.!]$/.test(line)) { out.push({ text: line, type: 'x', why: 'Zutat im Schritt wiederholt' }); continue; }
    // Seite mit „Zutaten"-Überschrift: Mengen davor sind Galerie, Bewertung, Nährwerte … – keine Zutaten
    if (hasIngHead && mode === null && p.qty) { out.push({ text: line, type: 'x', why: 'vor den Zutaten' }); continue; }
    const sentenceEnd = /[.!]$/.test(line) && !/\b(ca|evtl|ggf|bzw|gestr|geh|pck|msp|el|tl|stk|st|gr|min)\.$/i.test(line);
    if (p.qty && words(line) <= 10 && (!sentenceEnd || (mode === 'ing' && words(line) <= 6))) { out.push({ text: line, type: 'z' }); continue; }
    if (mode === 'ing' && !sentenceEnd && words(line) <= 7) { out.push({ text: line, type: 'z' }); continue; }
    if (looksLikeStep(line)) { out.push({ text: line, type: 's' }); continue; }
    // kurze Zeile ohne Menge, außerhalb der Zutaten → wahrscheinlich Titel/Navigation
    out.push({ text: line, type: 'x', why: 'kurz/unklar' });
  }

  // Einleitungstext vor der ersten Zutat aussortieren
  const firstIng = out.findIndex((l) => l.type === 'z');
  for (let i = 0; i < firstIng; i++) {
    const l = out[i];
    if (l.type === 's') { l.type = 'x'; l.why = 'Einleitung'; }
    if (l.type === 'h' && !out.slice(i + 1, firstIng + 1).some((n) => n.type === 'z')) { l.type = 'x'; l.why = 'Einleitung'; }
  }
  // Titel: kurze Zeile vor den Zutaten. Gibt es eine Bewertungszeile, steht der Titel meist direkt darüber
  // (evtl. gefolgt von einer Unterzeile, die ein Wort mit dem Titel teilt).
  const isCand = (l) => l.type === 'x' && l.why === 'kurz/unklar' && words(l.text) >= 1 && words(l.text) <= 8 && /^[A-ZÄÖÜ0-9]/.test(l.text) && l.text !== l.text.toUpperCase();
  const limit = firstIng > 0 ? firstIng : out.length;
  const rating = out.slice(0, limit).findIndex((l) => /bewertung|sterne\b|rating|reviews?\b|[★☆]/i.test(l.text));
  let t = null;
  // 1. Link bekannt? Die Wörter im Link (…/Belgische-Waffeln.html) verraten den Titel
  const slug = decodeURIComponent((opts.url || '').split(/[?#]/)[0].split('/').filter(Boolean).pop() || '').replace(/\.\w+$/, '').toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length >= 4);
  if (slug.length) {
    let best = 0;
    for (const l of out.slice(0, limit)) {
      if (!isCand(l)) continue;
      const ws = l.text.toLowerCase().split(/[^a-zäöüß]+/);
      const score = slug.filter((w) => ws.includes(w)).length;
      if (score > best) { best = score; t = l; }
    }
  }
  // 2. Bewertungszeile: Titel steht darüber, evtl. gefolgt von einer Unterzeile
  if (!t && rating > 0) {
    const c = out.slice(0, rating).filter(isCand);
    const L = c[c.length - 1]; const P = c[c.length - 2];
    const share = (a, b) => a.text.toLowerCase().split(/\W+/).some((w) => w.length >= 5 && b.text.toLowerCase().split(/\W+/).includes(w));
    const subtitle = L && /\s[-–]\s|^(grundrezept|einfach|schnell|super|saftig|fluffig|lecker|klassisch|wie bei|mit |ohne )|schnell (und|&) einfach/i.test(L.text);
    t = P && L && (share(P, L) || subtitle) ? P : L;
  }
  if (!t) t = out.slice(0, limit).find(isCand) || out.find(isCand);
  let title = '';
  if (t) { title = t.text; t.why = 'Titel übernommen'; }
  // keine Backzeit in den Infos? Dann im Schritt mit „backen" suchen
  if (!time) {
    const bake = out.find((l) => l.type === 's' && /back|bake/i.test(l.text) && new RegExp(DUR, 'i').test(l.text));
    if (bake) time = bake.text.match(new RegExp(DUR, 'i'))[1].trim();
  }
  const link = text.match(/https?:\/\/[^\s"'<>]+/);
  return { title, lines: out, oven, time, yield: yld, url: link ? link[0] : '' };
}

/** Aus den (ggf. vom Nutzer korrigierten) Zeilen Zutaten und Schritte bauen. */
export function linesToRecipe(lines) {
  const ingredients = [];
  const steps = [];
  let lastStepSection = null;
  // Überschrift gehört zu Zutaten, wenn danach (vor dem nächsten Schritt) eine Zutat kommt
  lines.forEach((l, i) => {
    if (l.type === 'z') ingredients.push(parseIngredient(l.text));
    else if (l.type === 's') steps.push(l.text);
    else if (l.type === 'h') {
      const next = lines.slice(i + 1).find((n) => n.type === 'z' || n.type === 's');
      if (next && next.type === 'z') ingredients.push({ raw: l.text, name: l.text, section: true });
      else { steps.push('## ' + l.text); lastStepSection = l.text; }
    }
  });
  return { ingredients, steps };
}

/** Textfeld „eine Zutat pro Zeile" → Zutatenliste (Zeilen mit „:" am Ende = Abschnitt). */
export function ingredientsFromText(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) =>
    /:$/.test(l) ? { raw: l.replace(/:$/, ''), name: l.replace(/:$/, ''), section: true } : parseIngredient(l.replace(/^[-•*·]\s*/, ''))
  );
}

export function ingredientsToText(list) {
  return (list || []).map((i) => (i.section ? i.name + ':' : i.raw)).join('\n');
}

export function stepsFromText(text) {
  return text.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.replace(/^(\d{1,2}[.)]|[-•*·])\s+/, '')).map((l) => (/:$/.test(l) && l.split(' ').length <= 6 ? '## ' + l.replace(/:$/, '') : l));
}

export function stepsToText(list) {
  return (list || []).map((s) => (s.startsWith('## ') ? s.slice(3) + ':' : s)).join('\n');
}
