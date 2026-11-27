// Rezepte – App-Logik: Ansichten, Navigation, Fotos, Teilen, Backup.
import * as db from './db.js';
import { parseRecipeText, linesToRecipe, TYPES, CYCLE } from './parser.js';
import { formatIngredient, convertText, hasUSUnits, pctText, fToC, parseIngredient, UNIT_CHOICES, UNIT_GROUPS, qtyText } from './units.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

const CATEGORIES = ['Kuchen', 'Torten', 'Brot', 'Brötchen', 'Plätzchen', 'Hefegebäck', 'Desserts', 'Herzhaftes', 'Sonstiges'];

const ICON = {
  back: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  clip: '<rect x="8" y="3" width="12" height="15" rx="2"/><path d="M16 18v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 17v3h16v-3"/>'
};
const icon = (n, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

// ---------- Zustand (nur für diese Sitzung) ----------
const S = { cat: 'Alle', q: '', factor: {}, metric: {}, done: {}, draft: null, noteOpen: false };
let urls = [];              // Objekt-URLs der aktuellen Ansicht (werden beim Wechsel freigegeben)
let current = null;         // aktuelles Rezept in der Detailansicht
let wake = null;

// ---------- Theme ----------
function themePref() { try { return localStorage.getItem('theme') || 'system'; } catch { return 'system'; } }
function isDark() { return document.documentElement.dataset.theme === 'dark'; }
function applyTheme(pref = themePref()) {
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#1A1614' : '#FBF8F3');
}
function setTheme(pref) { try { localStorage.setItem('theme', pref); } catch {} applyTheme(pref); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref() === 'system') { applyTheme(); refreshThemeButtons(); } });
const themeBtn = () => `<button class="icon-btn ring" data-act="toggleTheme" aria-label="${isDark() ? 'Helles Design' : 'Dunkles Design'}">${icon(isDark() ? 'sun' : 'moon')}</button>`;
function refreshThemeButtons() { document.querySelectorAll('[data-act="toggleTheme"]').forEach((b) => { b.outerHTML = themeBtn(); }); }

// ---------- Hilfen ----------
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
function objUrl(blob) { const u = URL.createObjectURL(blob); urls.push(u); return u; }
function freeUrls() { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; }
async function fillImages(root = app) {
  for (const el of root.querySelectorAll('img[data-photo]')) {
    const p = await db.getPhoto(el.dataset.photo);
    if (p) el.src = objUrl(el.dataset.size === 'full' ? p.blob : p.thumb);
  }
}
function domain(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } }
function sourceLabel(r) {
  const s = r.source || {};
  if (s.kind === 'privat') return 'Privat' + (s.from ? ' · von ' + s.from : '');
  return s.url ? domain(s.url) || 'aus dem Web' : 'aus dem Web';
}
function ovenText(r, metric) {
  let t = (r.oven?.temp || '').trim();
  if (metric) t = t.replace(/(\d{3})\s*°?\s*F\b/i, (a, f) => fToC(+f) + ' °C');
  return t;
}
function fmtDate(ts) { return new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); }
function initial(t) { return (t || '?').trim().charAt(0).toUpperCase(); }

async function pickFiles(input) {
  return new Promise((resolve) => {
    const el = $(input);
    el.value = '';
    el.onchange = () => resolve([...el.files]);
    el.click();
  });
}

async function clipboardImages() {
  if (!navigator.clipboard?.read) throw new Error('Dein Browser kann keine Bilder aus der Zwischenablage lesen.');
  const items = await navigator.clipboard.read();
  const blobs = [];
  for (const it of items) for (const type of it.types) if (type.startsWith('image/')) blobs.push(await it.getType(type));
  return blobs;
}

// ---------- Bildschirm anlassen ----------
async function keepAwake() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); } } catch { wake = null; }
}
function releaseWake() { try { wake?.release(); } catch {} wake = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && current && location.hash.startsWith('#/r/')) keepAwake(); });

// ---------- Navigation ----------
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
window.addEventListener('hashchange', route);

async function route() {
  releaseWake(); freeUrls(); current = null; S.noteOpen = false;
  const h = location.hash.slice(1) || '/';
  const [, a, b] = h.split('/');
  window.scrollTo(0, 0);
  if (!a) return viewList();
  if (a === 'neu') return viewImport();
  if (a === 'r' && b) return viewRecipe(b);
  if (a === 'e' && b) return viewEdit(b);
  if (a === 'einstellungen') return viewSettings();
  return viewList();
}

// ================= Liste =================
async function viewList() {
  const all = (await db.allRecipes()).sort((x, y) => x.title.localeCompare(y.title, 'de'));
  const cats = ['Alle', ...CATEGORIES.filter((c) => all.some((r) => r.category === c)), ...[...new Set(all.map((r) => r.category).filter((c) => c && !CATEGORIES.includes(c)))]];
  if (!cats.includes(S.cat)) S.cat = 'Alle';
  app.innerHTML = `
    <div class="top" style="padding-bottom:0">
      <span></span>
      <div class="top-actions">
        <a class="icon-btn" href="#/einstellungen" aria-label="Einstellungen und Backup">${icon('gear')}</a>
        ${themeBtn()}
      </div>
    </div>
    <div class="page-title"><h1>Meine Rezepte</h1></div>
    ${all.length ? `
    <label class="search">${icon('search')}<span class="sr">Suche</span>
      <input type="search" id="q" placeholder="Rezept oder Zutat suchen …" value="${esc(S.q)}" autocomplete="off">
    </label>
    <div class="chips" role="toolbar" aria-label="Kategorien">
      ${cats.map((c) => `<button class="chip" data-act="cat" data-cat="${esc(c)}" aria-pressed="${c === S.cat}">${esc(c)}</button>`).join('')}
    </div>
    <div class="list" id="list"></div>` : `
    <div class="empty">
      <h2>Noch keine Rezepte</h2>
      <p>Markiere im Browser den Text eines Rezepts, kopiere ihn und tippe dann unten auf „Rezept einfügen". Private Rezepte kannst du auch von Hand eintippen.</p>
    </div>`}
    <a class="fab" href="#/neu">${icon('plus', 2)}Rezept einfügen</a>`;
  const renderList = () => {
    const q = S.q.trim().toLowerCase();
    const list = all.filter((r) => (S.cat === 'Alle' || r.category === S.cat) &&
      (!q || r.title.toLowerCase().includes(q) || (r.ingredients || []).some((i) => (i.name || '').toLowerCase().includes(q)) || (r.category || '').toLowerCase().includes(q)));
    const el = $('#list'); if (!el) return;
    el.innerHTML = list.length ? list.map((r) => {
      const meta = [r.time, ovenText(r, true)].filter(Boolean).join(' · ');
      return `<a class="card" href="#/r/${esc(r.id)}">
        <div class="thumb">${r.photoIds?.[0] ? `<img data-photo="${esc(r.photoIds[0])}" alt="">` : esc(initial(r.title))}</div>
        <div class="card-body">
          <div class="card-title">${esc(r.title)}</div>
          ${meta ? `<div class="card-meta">${esc(meta)}</div>` : ''}
          <div class="tags">${r.category ? `<span class="tag">${esc(r.category)}</span>` : ''}<span class="tag">${esc(sourceLabel(r))}</span></div>
        </div>${icon('chevron')}</a>`;
    }).join('') : '<p class="empty">Nichts gefunden.</p>';
    fillImages(el);
  };
  renderList();
  $('#q')?.addEventListener('input', (e) => { S.q = e.target.value; renderList(); });
  app.renderList = renderList;
}

// ================= Einfügen / Import =================
function newDraft(text = '', url = '') {
  return { step: 1, text, url, title: '', category: '', sourceKind: url ? 'web' : 'web', from: '', ovenTemp: '', ovenMode: '', time: '', yield: '', lines: [], photos: [] };
}

function viewImport() {
  if (!S.draft) S.draft = newDraft();
  const d = S.draft;
  freeUrls();
  if (d.step === 1) {
    app.innerHTML = `
      <div class="top">
        <a class="icon-btn" href="#/" data-act="cancelDraft" aria-label="Abbrechen">${icon('close', 1.9)}</a>
        <div class="grow">Rezept einfügen</div>
        ${themeBtn()}
      </div>
      <div class="form">
        <div class="info-box"><b>So geht's</b><span>Im Browser den Rezepttext markieren (ruhig großzügig, mit Zutaten und Zubereitung), kopieren und hier einfügen. Werbung, Links und Kommentare sortiert die App danach aus, und du kannst alles prüfen.</span></div>
        <button class="btn" data-act="pasteClipboard">${icon('clip')}Aus Zwischenablage einfügen</button>
        <label class="field"><span>Rezepttext</span>
          <textarea class="textarea" id="rawText" rows="12" placeholder="Hier einfügen …">${esc(d.text)}</textarea>
        </label>
        <label class="field"><span>Link zur Seite (optional)</span>
          <input class="input" id="srcUrl" type="url" inputmode="url" placeholder="https://…" value="${esc(d.url)}">
        </label>
      </div>
      <div class="btn-row">
        <button class="btn" data-act="manualRecipe">Von Hand anlegen</button>
        <button class="btn primary" data-act="parseDraft">Weiter</button>
      </div>`;
    $('#rawText').addEventListener('input', (e) => { d.text = e.target.value; });
    $('#srcUrl').addEventListener('input', (e) => { d.url = e.target.value.trim(); });
    $('#rawText').addEventListener('paste', async (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      for (const f of files) d.photos.push(await db.makePhoto(f, null));
      if (files.length) toast(files.length === 1 ? 'Foto übernommen' : files.length + ' Fotos übernommen');
    });
    return;
  }
  // Schritt 2: Prüfen
  const n = (t) => d.lines.filter((l) => l.type === t).length;
  app.innerHTML = `
    <div class="top">
      <button class="icon-btn" data-act="draftBack" aria-label="Zurück zum Text">${icon('back', 1.9)}</button>
      <div class="grow">Rezept prüfen</div>
      ${themeBtn()}
    </div>
    <div class="form">
      <div class="info-box">
        <b id="summary">${n('z')} Zutaten · ${n('s')} Schritte · ${n('x')} Zeilen entfernt</b>
        <span>Unten siehst du, was übernommen wird. Stimmt eine Zuordnung nicht, tippe auf das Etikett: Zutat → Schritt → Überschrift → Entfernt. Fehlt etwas, schau bei den entfernten Zeilen nach.</span>
      </div>
      <label class="field"><span>Name</span><input class="input big" data-d="title" value="${esc(d.title)}" placeholder="Name des Rezepts"></label>
      <div class="grid2">
        <label class="field"><span>Kategorie</span><input class="input" data-d="category" list="catlist" value="${esc(d.category)}" placeholder="z. B. Kuchen"></label>
        <label class="field"><span>Ergibt</span><input class="input" data-d="yield" value="${esc(d.yield)}" placeholder="z. B. 1 Springform"></label>
        <label class="field"><span>Ofen</span><input class="input" data-d="ovenTemp" value="${esc(d.ovenTemp)}" placeholder="175 °C"></label>
        <label class="field"><span>Backzeit</span><input class="input" data-d="time" value="${esc(d.time)}" placeholder="55 Min."></label>
      </div>
      <label class="field"><span>Heizart</span>
        <select class="select" data-d="ovenMode">${['', 'Ober/Unter', 'Umluft'].map((m) => `<option value="${m}"${m === d.ovenMode ? ' selected' : ''}>${m || '–'}</option>`).join('')}</select>
      </label>
      ${sourceFields(d.sourceKind, d.url, d.from)}
      <div class="field"><span>Fotos</span>${photoStrip(d.photos.map((p, i) => ({ key: i, url: objUrl(p.thumb) })), 'draft')}</div>
    </div>
    <datalist id="catlist">${CATEGORIES.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="legend" aria-hidden="true">${Object.entries(TYPES).map(([k, v]) => `<span class="line-tag ${k}">${v}</span>`).join('')}</div>
    <div class="lines" style="padding-bottom:0"><button class="btn small" data-act="toggleRemoved">${d.showRemoved ? 'Entfernte Zeilen ausblenden' : `Entfernte Zeilen anzeigen (${n('x')})`}</button></div>
    <div class="lines" id="lines">${d.lines.map((l, i) => (l.type !== 'x' || d.showRemoved ? lineRow(l, i) : '')).join('')}</div>
    <div class="btn-row">
      <button class="btn" data-act="draftBack">Zurück</button>
      <button class="btn primary" data-act="saveDraft">Rezept speichern</button>
    </div>`;
  app.querySelectorAll('[data-d]').forEach((el) => el.addEventListener('input', () => { d[el.dataset.d] = el.value; }));
}

function lineRow(l, i) {
  return `<div class="line ${l.type}">
    <button class="line-tag ${l.type}" data-act="cycleLine" data-i="${i}" aria-label="Zeile ist ${TYPES[l.type]}, antippen zum Ändern">${TYPES[l.type]}</button>
    <span class="line-text">${esc(l.text)}${l.type === 'x' && l.why ? `<span class="line-why">${esc(l.why)}</span>` : ''}</span>
  </div>`;
}

function sourceFields(kind, url, from) {
  return `<div class="field"><span>Herkunft</span>
    <div class="seg" role="group" aria-label="Herkunft">
      <button type="button" data-act="srcKind" data-kind="web" aria-pressed="${kind !== 'privat'}">Aus dem Web</button>
      <button type="button" data-act="srcKind" data-kind="privat" aria-pressed="${kind === 'privat'}">Privat</button>
    </div></div>
    ${kind === 'privat'
      ? `<label class="field"><span>Von wem? (optional)</span><input class="input" data-d="from" data-src="from" value="${esc(from)}" placeholder="z. B. Oma"></label>`
      : `<label class="field"><span>Link (optional)</span><input class="input" type="url" inputmode="url" data-d="url" data-src="url" value="${esc(url)}" placeholder="https://…"></label>`}`;
}

function photoStrip(items, ctx) {
  return `<div class="photo-strip">
    ${items.map((p, i) => `<div><img src="${p.url || ''}" ${p.id ? `data-photo="${esc(p.id)}"` : ''} alt="Foto ${i + 1}">
      ${ctx === 'edit' && i > 0 ? `<button class="mk" data-act="makeCover" data-key="${esc(p.key)}" aria-label="Als Titelbild verwenden"></button>` : ''}
      ${i === 0 ? '<span class="cover">Titelbild</span>' : ''}
      <button class="del" data-act="delPhoto" data-ctx="${ctx}" data-key="${esc(p.key)}" aria-label="Foto entfernen">${icon('close', 2.4)}</button></div>`).join('')}
    <button class="add-photo" data-act="addPhoto" data-ctx="${ctx}" aria-label="Foto hinzufügen">${icon('camera')}</button>
    <button class="add-photo" data-act="pastePhoto" data-ctx="${ctx}" aria-label="Foto aus Zwischenablage einfügen">${icon('clip')}</button>
  </div>`;
}

async function saveDraft() {
  const d = S.draft;
  const { ingredients, steps } = linesToRecipe(d.lines);
  if (!d.title.trim()) { toast('Bitte gib dem Rezept einen Namen.'); $('[data-d="title"]')?.focus(); return; }
  const r = {
    id: db.uid(), title: d.title.trim(), category: d.category.trim(),
    source: { kind: d.sourceKind, url: d.sourceKind === 'web' ? d.url : '', from: d.sourceKind === 'privat' ? d.from : '' },
    oven: { temp: d.ovenTemp.trim(), mode: d.ovenMode }, time: d.time.trim(), yield: d.yield.trim(),
    ingredients, steps, notes: [], photoIds: []
  };
  for (const p of d.photos) { p.recipeId = r.id; await db.savePhoto(p); r.photoIds.push(p.id); }
  await db.saveRecipe(r);
  db.askPersist();
  S.draft = null;
  toast('Gespeichert');
  go('#/r/' + r.id);
}

// ================= Rezept =================
async function viewRecipe(id) {
  const r = await db.getRecipe(id);
  if (!r) { app.innerHTML = '<div class="empty"><h2>Rezept nicht gefunden</h2><p><a href="#/">Zur Liste</a></p></div>'; return; }
  current = r;
  renderRecipe();
  keepAwake();
}

function renderRecipe() {
  const r = current;
  const f = S.factor[r.id] ?? 1;
  const us = hasUSUnits(r);
  const metric = us ? (S.metric[r.id] ?? true) : false;
  const done = S.done[r.id] || {};
  const oven = ovenText(r, metric);
  const ops = [['½', 0.5], ['−10 %', -0.1], ['1×', 1], ['+10 %', 0.1], ['2×', 2]];
  const opLabel = { '−10 %': '10 Prozent weniger', '+10 %': '10 Prozent mehr', '½': 'Halbe Menge', '1×': 'Originalmenge', '2×': 'Doppelte Menge' };
  let stepNo = 0;
  const y = window.scrollY;
  app.innerHTML = `
    <div class="top">
      <a class="icon-btn" href="#/" aria-label="Zurück zur Liste">${icon('back', 1.9)}</a>
      <div class="top-actions">
        <button class="icon-btn" data-act="share" aria-label="Rezept teilen">${icon('share')}</button>
        <a class="icon-btn" href="#/e/${esc(r.id)}" aria-label="Bearbeiten">${icon('edit')}</a>
        ${themeBtn()}
      </div>
    </div>
    ${r.photoIds?.length ? `<div class="hero"><button data-act="openPhoto" data-id="${esc(r.photoIds[0])}" aria-label="Foto groß anzeigen"><img data-photo="${esc(r.photoIds[0])}" data-size="full" alt="Foto: ${esc(r.title)}"></button></div>` : ''}
    <div class="gallery">
      ${(r.photoIds || []).slice(1).map((pid) => `<div><button data-act="openPhoto" data-id="${esc(pid)}" aria-label="Foto groß anzeigen"><img data-photo="${esc(pid)}" alt=""></button></div>`).join('')}
      <button class="add-photo" data-act="addRecipePhoto" aria-label="Foto hinzufügen, z. B. vom selbst Gebackenen">${icon('camera')}</button>
    </div>
    <div class="r-head">
      <div class="r-kicker">${esc([r.category, sourceLabel(r)].filter(Boolean).join(' · '))}</div>
      <h1 class="r-title">${esc(r.title)}</h1>
      ${(() => {
        const facts = [
          oven && `<div class="fact"><small>Ofen</small><b>${esc(oven)}</b><small>${esc(r.oven?.mode || '')}</small></div>`,
          r.time && `<div class="fact"><small>Backzeit</small><b>${esc(r.time)}</b></div>`,
          r.yield && `<div class="fact"><small>Ergibt</small><b>${esc(r.yield)}</b>${f !== 1 ? `<small>× ${String(Math.round(f * 100) / 100).replace('.', ',')}</small>` : ''}</div>`
        ].filter(Boolean);
        return facts.length
          ? `<button class="facts-btn" data-act="qFacts" aria-label="Ofen, Backzeit und Menge ändern"><div class="facts" style="grid-template-columns:repeat(${facts.length},minmax(0,1fr))">${facts.join('')}</div></button>`
          : `<button class="btn small" data-act="qFacts" style="margin-top:14px">${icon('plus', 2)}Ofen, Backzeit &amp; Menge eintragen</button>`;
      })()}
    </div>

    <section class="amount" aria-label="Menge anpassen">
      <div class="amount-row"><h2>Menge</h2><div class="amount-pct">${pctText(f)}</div></div>
      <div class="ops">${ops.map(([l, v]) => {
        const on = (l === '½' && f === 0.5) || (l === '1×' && f === 1) || (l === '2×' && f === 2);
        return `<button class="op" data-act="factor" data-v="${v}" data-rel="${l.includes('%')}" aria-pressed="${on}" aria-label="${opLabel[l]}">${l}</button>`;
      }).join('')}</div>
      ${f !== 1 ? '<p>Alle Zutaten sind umgerechnet. Bei mehr Teig in derselben Form verlängert sich die Backzeit, also Stäbchenprobe machen.</p>' : ''}
      ${us ? `<label class="switch"><span>US-Maße (cups, oz, °F) metrisch anzeigen</span><input type="checkbox" data-act="metric" ${metric ? 'checked' : ''}></label>` : ''}
    </section>

    <section class="sec">
      <div class="sec-head"><h2>Zutaten</h2><button class="btn small" data-act="editSection" data-sec="ings">${icon('edit')}Bearbeiten</button></div>
      <p class="hint">Zutat antippen zum Ändern</p>
      ${(r.ingredients || []).map((i, idx) => {
        if (i.section) return `<div class="ing-sec">${esc(i.name)}</div>`;
        const x = formatIngredient(i, f, metric);
        return `<button class="ing" data-act="qIng" data-i="${idx}" aria-label="${esc((x.amount + ' ' + x.name).trim())} – ändern"><span class="ing-amt${(x.scaled || x.orig) && i.qty ? ' scaled' : ''}">${x.approx ? '≈ ' : ''}${esc(x.amount)}${x.orig ? `<span class="ing-orig">${esc(x.orig)}</span>` : ''}</span><span class="ing-name">${esc(x.name)}</span></button>`;
      }).join('') || '<p class="muted">Keine Zutaten eingetragen.</p>'}
      <button class="add-line" data-act="qIng" data-i="new">${icon('plus', 2)}Zutat hinzufügen</button>
    </section>

    <section class="sec">
      <div class="sec-head" style="margin-bottom:4px"><h2>Zubereitung</h2><button class="btn small" data-act="editSection" data-sec="steps">${icon('edit')}Bearbeiten</button></div>
      <p class="hint" style="margin-top:4px">Antippen zum Abhaken${'wakeLock' in navigator ? ' · Bildschirm bleibt an' : ''}</p>
      <div class="steps">${(r.steps || []).map((s, idx) => {
        if (s.startsWith('## ')) return `<div class="step-sec">${esc(s.slice(3))}</div>`;
        stepNo++;
        const d = !!done[idx];
        const txt = metric ? convertText(s) : s;
        return `<button class="step${d ? ' done' : ''}" data-act="step" data-i="${idx}" aria-pressed="${d}"><span class="step-num">${d ? '✓' : stepNo}</span><span class="step-text">${esc(txt)}</span></button>`;
      }).join('') || '<p class="muted">Keine Schritte eingetragen.</p>'}</div>
    </section>

    <section class="sec">
      <div class="sec-head"><h2>Notizen</h2><button class="btn small" data-act="noteOpen">${icon('plus', 2)}Notiz</button></div>
      ${S.noteOpen ? `<div class="note-form">
        <textarea class="textarea" id="noteText" rows="3" placeholder="z. B. Nächstes Mal 30 g weniger Zucker"></textarea>
        <div style="display:flex;gap:8px"><button class="btn" data-act="noteCancel" style="flex:1">Abbrechen</button><button class="btn primary" data-act="noteSave" style="flex:2">Speichern</button></div>
      </div>` : ''}
      <div class="notes">${(r.notes || []).slice().sort((a, b) => b.date - a.date).map((n) => `
        <div class="note"><div><small>${fmtDate(n.date)}</small><p>${esc(n.text)}</p></div>
        <button class="icon-btn" data-act="noteDel" data-id="${esc(n.id)}" aria-label="Notiz löschen">${icon('trash')}</button></div>`).join('') || (S.noteOpen ? '' : '<p class="muted" style="margin:0;font-size:14px">Noch keine Notizen. Hier kannst du festhalten, was du beim nächsten Mal anders machst.</p>')}</div>
    </section>
    ${r.source?.url ? `<p class="source">Quelle: <a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.url)}</a></p>` : ''}`;
  fillImages();
  window.scrollTo(0, y);
  if (S.noteOpen) $('#noteText')?.focus();
}

// ---------- Teilen als Text ----------
function recipeText(r, { factor = 1, metric = false, notes = false, plain = false } = {}) {
  // plain: normaler Text (E-Mail), sonst Chat-Format mit *fett* und _kursiv_ (WhatsApp, Signal, Telegram)
  const b = (s) => (plain ? s.toUpperCase() : `*${s}*`);
  const it = (s) => (plain ? s + ':' : `_${s}_`);
  const L = [plain ? r.title : `*${r.title}*`];
  const facts = [ovenText(r, metric) + (r.oven?.mode ? ' ' + r.oven.mode : ''), r.time ? 'Backzeit ' + r.time : '', r.yield ? 'Ergibt ' + r.yield + (factor !== 1 ? ` (× ${String(Math.round(factor * 100) / 100).replace('.', ',')})` : '') : ''].map((s) => s.trim()).filter(Boolean);
  if (facts.length) L.push(facts.join(' · '));
  if (factor !== 1) L.push(`Menge: ${pctText(factor)} des Originalrezepts`);
  L.push('', b('Zutaten'));
  for (const i of r.ingredients || []) {
    if (i.section) { L.push('', it(i.name)); continue; }
    const x = formatIngredient(i, factor, metric);
    L.push('- ' + [(x.approx ? 'ca. ' : '') + x.amount, x.name].filter(Boolean).join(' '));
  }
  L.push('', b('Zubereitung'));
  let n = 0;
  for (const s of r.steps || []) {
    if (s.startsWith('## ')) { L.push('', it(s.slice(3))); continue; }
    L.push(`${++n}. ${metric ? convertText(s) : s}`);
  }
  if (notes && r.notes?.length) { L.push('', b('Notizen')); for (const x of r.notes) L.push('- ' + x.text); }
  if (r.source?.url) L.push('', 'Quelle: ' + r.source.url);
  return L.join('\n');
}

function openShare() {
  const r = current;
  const f = S.factor[r.id] ?? 1;
  const metric = hasUSUnits(r) ? (S.metric[r.id] ?? true) : false;
  const opt = { scaled: f !== 1, notes: false, photo: false, plain: false };
  const sheet = $('#sheet');
  const render = () => {
    const text = recipeText(r, { factor: opt.scaled ? f : 1, metric, notes: opt.notes, plain: opt.plain });
    sheet.innerHTML = `<div class="sheet-inner">
      <div class="sheet-head"><h2 id="sheet-title">Rezept teilen</h2><button class="icon-btn" data-act="closeSheet" aria-label="Schließen">${icon('close', 1.9)}</button></div>
      <div class="seg" role="group" aria-label="Textformat">
        <button type="button" data-act="shareFmt" data-plain="false" aria-pressed="${!opt.plain}">Für Chats</button>
        <button type="button" data-act="shareFmt" data-plain="true" aria-pressed="${opt.plain}">Für E-Mail</button>
      </div>
      ${f !== 1 ? `<label class="check"><input type="checkbox" data-opt="scaled" ${opt.scaled ? 'checked' : ''}>Mit angepasster Menge (${pctText(f)})</label>` : ''}
      ${r.notes?.length ? `<label class="check"><input type="checkbox" data-opt="notes" ${opt.notes ? 'checked' : ''}>Meine Notizen mitschicken</label>` : ''}
      ${r.photoIds?.length ? `<label class="check"><input type="checkbox" data-opt="photo" ${opt.photo ? 'checked' : ''}>Titelbild mitschicken</label>` : ''}
      <textarea class="preview" readonly aria-label="Vorschau">${esc(text)}</textarea>
      <div style="display:flex;gap:10px">
        <button class="btn" data-act="copyText" style="flex:1">${icon('copy')}Kopieren</button>
        ${navigator.share ? `<button class="btn primary" data-act="shareText" style="flex:2">${icon('share')}Teilen mit …</button>` : ''}
      </div>
      ${navigator.share ? '<p class="muted" style="margin:0;font-size:13px">„Teilen mit …“ öffnet die Auswahl deines Handys: WhatsApp, E-Mail, Signal, Nachrichten usw.</p>' : ''}
      </div>`;
    sheet.querySelectorAll('[data-opt]').forEach((el) => el.addEventListener('change', () => { opt[el.dataset.opt] = el.checked; render(); }));
    sheet.shareData = { text, opt, render };
  };
  render();
  sheet.showModal();
}

async function doShare() {
  const sheet = $('#sheet');
  const { text, opt } = sheet.shareData;
  const data = { title: current.title, text }; // title wird bei E-Mail-Apps zum Betreff
  if (opt.photo && current.photoIds?.[0]) {
    const p = await db.getPhoto(current.photoIds[0]);
    const file = new File([p.blob], current.title.replace(/[^\wäöüÄÖÜß -]/g, '') + '.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) data.files = [file];
  }
  try { await navigator.share(data); sheet.close(); } catch (e) { if (e.name !== 'AbortError') toast('Teilen ging nicht – nimm „Kopieren".'); }
}

// ---------- Schnell ändern direkt im Rezept ----------
function sheetShell(title, body, buttons) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-inner" id="qForm">
    <div class="sheet-head"><h2 id="sheet-title">${title}</h2><button type="button" class="icon-btn" data-act="closeSheet" aria-label="Schließen">${icon('close', 1.9)}</button></div>
    ${body}
    <div style="display:flex;gap:10px">${buttons}</div></form>`;
  sheet.showModal();
  return sheet;
}

function openIngSheet(idx) {
  const r = current;
  const isNew = idx === 'new';
  const ing = isNew ? null : r.ingredients[+idx];
  const f = S.factor[r.id] ?? 1;
  const v = ing ? ingToFields(ing) : { qty: '', unit: '', name: '' };
  fillIngredientNames();
  const sheet = sheetShell(isNew ? 'Zutat hinzufügen' : 'Zutat ändern', `
    <div class="erow">
      <label class="field" style="width:96px;flex:none"><span>Menge</span><input class="input" id="qQty" value="${esc(v.qty)}" inputmode="decimal" placeholder="250"></label>
      <label class="field grow"><span>Einheit</span>${unitSelect(v.unit, 'id="qUnit"')}</label>
    </div>
    <label class="field"><span>Zutat</span><input class="input" id="qName" value="${esc(v.name)}" list="ingNames" autocomplete="off" placeholder="z. B. Butter – oder eigene Eingabe"></label>
    ${f !== 1 ? `<p class="muted" style="margin:0;font-size:13px">Gib die Menge für das Originalrezept (100 %) ein – umgerechnet auf ${pctText(f)} wird automatisch.</p>` : ''}
    <p class="muted" style="margin:0;font-size:13px">Menge z. B. „250“, „½“, „1,5“ oder „2–3“. Ohne Menge (z. B. „etwas Salz“) einfach leer lassen.</p>`,
    `${isNew ? '' : `<button type="button" class="btn danger" data-act="qIngDel" data-i="${idx}" style="flex:1">${icon('trash')}Löschen</button>`}
     <button type="submit" class="btn primary" style="flex:2">${isNew ? 'Hinzufügen' : 'Speichern'}</button>`);
  $('#qForm').onsubmit = async (e) => {
    e.preventDefault();
    const qty = $('#qQty').value; const name = $('#qName').value;
    if (!qty.trim() && !name.trim()) return;
    const neu = ingFromParts(qty, $('#qUnit').value, name);
    if (isNew) (r.ingredients ||= []).push(neu); else r.ingredients[+idx] = neu;
    await db.saveRecipe(r); sheet.close(); renderRecipe(); toast(isNew ? 'Zutat hinzugefügt' : 'Geändert');
  };
  $('#qQty').focus();
}

function openFactsSheet() {
  const r = current;
  const sheet = sheetShell('Ofen, Zeit & Menge', `
    <div class="grid2">
      <label class="field"><span>Ofen</span><input class="input" id="qTemp" value="${esc(r.oven?.temp)}" placeholder="175 °C"></label>
      <label class="field"><span>Heizart</span><select class="select" id="qMode">${['', 'Ober/Unter', 'Umluft'].map((m) => `<option value="${m}"${m === (r.oven?.mode || '') ? ' selected' : ''}>${m || '–'}</option>`).join('')}</select></label>
      <label class="field"><span>Backzeit</span><input class="input" id="qTime" value="${esc(r.time)}" placeholder="55 Min."></label>
      <label class="field"><span>Ergibt</span><input class="input" id="qYield" value="${esc(r.yield)}" placeholder="1 Springform"></label>
    </div>`,
    `<button type="submit" class="btn primary" style="flex:1">Speichern</button>`);
  $('#qForm').onsubmit = async (e) => {
    e.preventDefault();
    r.oven = { temp: $('#qTemp').value.trim(), mode: $('#qMode').value };
    r.time = $('#qTime').value.trim(); r.yield = $('#qYield').value.trim();
    await db.saveRecipe(r); sheet.close(); renderRecipe(); toast('Geändert');
  };
}

// ================= Bearbeiten =================
let editPhotos = []; // [{id, isNew, photo?}]

async function viewEdit(id) {
  const isNew = id === 'neu';
  const r = isNew ? { id: db.uid(), title: '', category: '', source: { kind: 'privat', url: '', from: '' }, oven: { temp: '', mode: '' }, time: '', yield: '', ingredients: [], steps: [], notes: [], photoIds: [] } : await db.getRecipe(id);
  if (!r) return go('#/');
  current = r;
  editPhotos = (r.photoIds || []).map((pid) => ({ id: pid }));
  const src = r.source || { kind: 'web' };
  app.innerHTML = `
    <div class="top">
      <a class="icon-btn" href="${isNew ? '#/' : '#/r/' + esc(r.id)}" aria-label="Abbrechen">${icon('close', 1.9)}</a>
      <div class="grow">${isNew ? 'Neues Rezept' : 'Bearbeiten'}</div>
      ${themeBtn()}
    </div>
    <form class="form" id="editForm" data-new="${isNew}">
      <label class="field"><span>Name</span><input class="input big" name="title" value="${esc(r.title)}" required placeholder="Name des Rezepts"></label>
      <div class="grid2">
        <label class="field"><span>Kategorie</span><input class="input" name="category" list="catlist" value="${esc(r.category)}" placeholder="z. B. Kuchen"></label>
        <label class="field"><span>Ergibt</span><input class="input" name="yield" value="${esc(r.yield)}" placeholder="z. B. 1 Springform"></label>
        <label class="field"><span>Ofen</span><input class="input" name="ovenTemp" value="${esc(r.oven?.temp)}" placeholder="175 °C"></label>
        <label class="field"><span>Backzeit</span><input class="input" name="time" value="${esc(r.time)}" placeholder="55 Min."></label>
      </div>
      <label class="field"><span>Heizart</span>
        <select class="select" name="ovenMode">${['', 'Ober/Unter', 'Umluft'].map((m) => `<option value="${m}"${m === (r.oven?.mode || '') ? ' selected' : ''}>${m || '–'}</option>`).join('')}</select>
      </label>
      <div id="srcBox">${sourceFields(src.kind, src.url || '', src.from || '')}</div>
      <div class="field" id="ingSection"><span>Zutaten</span>
        <div class="edit-list" id="ingList"></div>
        <div class="edit-add">
          <button type="button" class="btn small" data-act="ingAdd">${icon('plus', 2)}Zutat</button>
          <button type="button" class="btn small" data-act="ingAddSec">${icon('plus', 2)}Abschnitt</button>
        </div>
      </div>
      <div class="field" id="stepSection"><span>Zubereitung</span>
        <div class="edit-list" id="stepList"></div>
        <div class="edit-add">
          <button type="button" class="btn small" data-act="stepAdd">${icon('plus', 2)}Schritt</button>
          <button type="button" class="btn small" data-act="stepAddSec">${icon('plus', 2)}Abschnitt</button>
        </div>
      </div>
      <div class="field"><span>Fotos – erstes Foto ist das Titelbild, antippen macht ein Foto zum Titelbild</span><div id="editPhotos"></div></div>
    </form>
    <datalist id="catlist">${CATEGORIES.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="btn-row">
      ${isNew ? '' : `<button class="btn danger" data-act="deleteRecipe">${icon('trash')}Löschen</button>`}
      <button class="btn primary" data-act="saveEdit">Speichern</button>
    </div>`;
  current._src = { ...src };
  $('#editForm').addEventListener('submit', (e) => e.preventDefault()); // Enter in einem Feld soll nichts neu laden
  editIngs = (r.ingredients || []).map((i) => (i.section ? { section: true, name: i.name } : ingToFields(i)));
  fillIngredientNames();
  editSteps = (r.steps || []).map((s) => (s.startsWith('## ') ? { section: true, text: s.slice(3) } : { text: s }));
  if (isNew) { editIngs.push({ qty: '', unit: '', name: '' }); editSteps.push({ text: '' }); }
  renderIngList(); renderStepList();
  renderEditPhotos();
  if (S.editFocus) { $(S.editFocus === 'steps' ? '#stepSection' : '#ingSection')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); S.editFocus = null; }
}

// ---------- Zutaten/Schritte als Einzelzeilen ----------
let editIngs = [];  // [{amount, name} | {section:true, name}]
let editSteps = []; // [{text} | {section:true, text}]

/** Zutat → Felder fürs Bearbeiten: Zahl, Einheit, Name. */
function ingToFields(i) {
  return i.qty ? { qty: qtyText(i), unit: i.unit || '', name: i.name } : { qty: '', unit: '', name: i.name || i.raw };
}
/** Felder → Zutat. Ohne Zahl (z. B. „etwas Salz") bleibt alles als Text erhalten. */
function ingFromParts(qty, unit, name) {
  return parseIngredient([qty, unit, name].map((s) => (s || '').trim()).filter(Boolean).join(' '));
}

function unitSelect(value, attrs) {
  const opt = ([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`;
  const known = UNIT_CHOICES.some(([v]) => v === value);
  const opts = opt(['', 'ohne Einheit']) + UNIT_GROUPS.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(opt).join('')}</optgroup>`).join('')
    + (known ? '' : `<optgroup label="Aus dem Rezept">${opt([value, value])}</optgroup>`);
  return `<select class="select unit" ${attrs} aria-label="Einheit">${opts}</select>`;
}

// Vorschläge für Zutaten: gängige Backzutaten + alles aus den eigenen Rezepten (freie Eingabe bleibt möglich)
const BASE_INGREDIENTS = ['Mehl', 'Weizenmehl Type 405', 'Weizenmehl Type 550', 'Dinkelmehl Type 630', 'Vollkornmehl', 'Roggenmehl', 'Speisestärke',
  'Zucker', 'brauner Zucker', 'Puderzucker', 'Vanillezucker', 'Hagelzucker', 'Honig', 'Ahornsirup', 'Butter', 'Margarine', 'Öl', 'Sonnenblumenöl',
  'Eier', 'Eigelb', 'Eiweiß', 'Milch', 'Buttermilch', 'Sahne', 'Schmand', 'saure Sahne', 'Crème fraîche', 'Quark', 'Magerquark', 'Frischkäse', 'Joghurt', 'Mascarpone',
  'Backpulver', 'Natron', 'Trockenhefe', 'Frischhefe', 'Salz', 'Zimt', 'Vanilleschote', 'Vanilleextrakt', 'Kakaopulver', 'Zartbitterschokolade',
  'Vollmilchschokolade', 'weiße Schokolade', 'Schokotropfen', 'Kuvertüre', 'gemahlene Mandeln', 'gehobelte Mandeln', 'gemahlene Haselnüsse', 'Walnüsse',
  'Kokosraspeln', 'Rosinen', 'Haferflocken', 'Zitrone', 'Zitronenabrieb', 'Zitronensaft', 'Orange', 'Äpfel', 'Kirschen', 'Himbeeren', 'Blaubeeren', 'Erdbeeren',
  'Bananen', 'Karotten', 'Marmelade', 'Gelatine', 'Sahnesteif', 'Puddingpulver', 'Oblaten', 'Rum', 'Wasser', 'Mineralwasser', 'Kaffee', 'Lebkuchengewürz',
  'Kardamom', 'Muskatnuss', 'Mohn', 'Sesam', 'Leinsamen', 'Sonnenblumenkerne'];
async function fillIngredientNames() {
  let dl = $('#ingNames');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'ingNames'; document.body.appendChild(dl); }
  const names = new Set(BASE_INGREDIENTS);
  for (const r of await db.allRecipes()) for (const i of r.ingredients || []) {
    if (i.section || !i.name) continue;
    const n = i.name.split(/[,(]/)[0].trim(); // „Butter, weiche" → „Butter"
    if (n.length >= 2 && n.length <= 40) names.add(n);
  }
  dl.innerHTML = [...names].sort((a, b) => a.localeCompare(b, 'de')).map((n) => `<option value="${esc(n)}">`).join('');
}

const moveBtns = (kind, i, len, horizontal) => `<div class="erow-move${horizontal ? ' h' : ''}">
  <button type="button" data-act="${kind}Move" data-i="${i}" data-d="-1" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${icon('up', 2.2)}</button>
  <button type="button" data-act="${kind}Move" data-i="${i}" data-d="1" aria-label="Nach unten" ${i === len - 1 ? 'disabled' : ''}>${icon('down', 2.2)}</button>
</div>`;
const delBtn = (kind, i) => `<button type="button" class="erow-del" data-act="${kind}Del" data-i="${i}" aria-label="Entfernen">${icon('close', 2)}</button>`;

function renderIngList() {
  const el = $('#ingList'); if (!el) return;
  el.innerHTML = editIngs.map((x, i) => x.section
    ? `<div class="erow"><input class="input sec" data-ing="${i}" data-f="name" value="${esc(x.name)}" placeholder="Abschnitt, z. B. Für den Teig" aria-label="Abschnitt">${moveBtns('ing', i, editIngs.length)}${delBtn('ing', i)}</div>`
    : `<div class="ecard">
        <div class="erow">
          <input class="input qty" data-ing="${i}" data-f="qty" value="${esc(x.qty)}" inputmode="decimal" placeholder="Menge" aria-label="Menge">
          ${unitSelect(x.unit || '', `data-ing="${i}" data-f="unit"`)}
          ${moveBtns('ing', i, editIngs.length, true)}${delBtn('ing', i)}
        </div>
        <input class="input" data-ing="${i}" data-f="name" value="${esc(x.name)}" list="ingNames" autocomplete="off" placeholder="Zutat, z. B. Mehl" aria-label="Zutat">
      </div>`).join('')
    || '<p class="muted" style="margin:0;font-size:14px">Noch keine Zutaten.</p>';
}

function renderStepList() {
  const el = $('#stepList'); if (!el) return;
  let n = 0;
  el.innerHTML = editSteps.map((x, i) => x.section
    ? `<div class="erow"><input class="input sec" data-step="${i}" value="${esc(x.text)}" placeholder="Abschnitt, z. B. Füllung" aria-label="Abschnitt">${moveBtns('step', i, editSteps.length)}${delBtn('step', i)}</div>`
    : `<div class="erow"><span class="step-num" style="margin-top:10px">${++n}</span><textarea class="textarea grow" data-step="${i}" rows="3" placeholder="Was ist zu tun?" aria-label="Schritt ${n}">${esc(x.text)}</textarea>${moveBtns('step', i, editSteps.length)}${delBtn('step', i)}</div>`).join('')
    || '<p class="muted" style="margin:0;font-size:14px">Noch keine Schritte.</p>';
  el.querySelectorAll('textarea').forEach(autoGrow);
}
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(76, ta.scrollHeight + 2) + 'px'; }

function listAction(list, render, i, op) {
  if (op === 'del') list.splice(i, 1);
  else { const j = i + op; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }
  render();
}
function addRow(list, render, item, sel) {
  list.push(item); render();
  const inputs = document.querySelectorAll(sel);
  inputs[inputs.length - 1]?.focus();
}

function renderEditPhotos() {
  const items = editPhotos.map((p) => ({ key: p.id, id: p.isNew ? null : p.id, url: p.isNew ? objUrl(p.photo.thumb) : '' }));
  $('#editPhotos').innerHTML = photoStrip(items, 'edit');
  fillImages($('#editPhotos'));
}

async function saveEdit() {
  const form = $('#editForm');
  const fd = new FormData(form);
  const r = current;
  const title = (fd.get('title') || '').trim();
  if (!title) { toast('Bitte gib dem Rezept einen Namen.'); form.elements.title.focus(); return; }
  r.title = title;
  r.category = (fd.get('category') || '').trim();
  r.yield = (fd.get('yield') || '').trim();
  r.time = (fd.get('time') || '').trim();
  r.oven = { temp: (fd.get('ovenTemp') || '').trim(), mode: fd.get('ovenMode') || '' };
  const src = current._src;
  r.source = { kind: src.kind, url: src.kind === 'web' ? (src.url || '').trim() : '', from: src.kind === 'privat' ? (src.from || '').trim() : '' };
  r.ingredients = editIngs
    .filter((x) => (x.name || '').trim() || (x.qty || '').trim())
    .map((x) => (x.section ? { raw: x.name.trim(), name: x.name.trim(), section: true } : ingFromParts(x.qty, x.unit, x.name)));
  r.steps = editSteps.filter((x) => (x.text || '').trim()).map((x) => (x.section ? '## ' : '') + x.text.trim());
  // Fotos: entfernte löschen, neue speichern
  const keep = new Set(editPhotos.map((p) => p.id));
  for (const pid of r.photoIds || []) if (!keep.has(pid)) await db.deletePhoto(pid);
  for (const p of editPhotos) if (p.isNew) { p.photo.recipeId = r.id; await db.savePhoto(p.photo); }
  r.photoIds = editPhotos.map((p) => p.id);
  delete r._src;
  await db.saveRecipe(r);
  db.askPersist();
  toast('Gespeichert');
  go('#/r/' + r.id);
}

// ================= Einstellungen =================
async function viewSettings() {
  const info = await db.storageInfo();
  const count = (await db.allRecipes()).length;
  const pref = themePref();
  const mb = (b) => (b / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
  app.innerHTML = `
    <div class="top">
      <a class="icon-btn" href="#/" aria-label="Zurück">${icon('back', 1.9)}</a>
      <div class="grow">Einstellungen</div>
      <span class="icon-btn"></span>
    </div>
    <section class="set-sec">
      <h2>Darstellung</h2>
      <div class="radio-row" role="radiogroup" aria-label="Design">
        ${[['system', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) => `<label><input type="radio" name="theme" value="${v}" ${pref === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}
      </div>
      <p>„Automatisch“ folgt der Einstellung deines Handys.</p>
    </section>
    <section class="set-sec">
      <h2>Sicherung</h2>
      <p>${count} ${count === 1 ? 'Rezept' : 'Rezepte'}, ${mb(info.usage)} belegt. Alles liegt nur auf diesem Gerät. Wenn du den Browser-Speicher löschst oder das Handy wechselst, brauchst du eine Sicherung.</p>
      <p>${info.persisted ? 'Der Speicher ist vor automatischem Aufräumen geschützt.' : 'Der Speicher ist noch nicht dauerhaft geschützt.'}</p>
      ${info.persisted ? '' : `<button class="btn" data-act="persist">Speicher dauerhaft schützen</button>`}
      <button class="btn primary" data-act="backupExport">${icon('download')}Sicherung speichern</button>
      <button class="btn" data-act="backupImport">${icon('upload')}Sicherung einspielen</button>
    </section>
    <section class="set-sec">
      <h2>Umrechnung US-Maße</h2>
      <p>1 cup ≈ 240 ml. Für Mehl, Zucker, Butter usw. rechnet die App mit typischen Gewichten (z. B. 1 cup Mehl ≈ 125 g, Zucker ≈ 200 g, Butter ≈ 227 g, 1 stick Butter = 113 g). 1 oz = 28 g, 1 lb = 454 g, tbsp = EL, tsp = TL, °F wird in °C umgerechnet. Umgerechnete Werte sind mit ≈ markiert, der Originalwert steht klein darunter.</p>
    </section>
    <section class="set-sec">
      <h2>Datenschutz</h2>
      <p>Deine Rezepte, Fotos und Notizen werden nur auf diesem Gerät gespeichert und nie an einen Server übertragen. Die App nutzt keine Cookies, keine Werbung und keine Statistik-Dienste und lädt nichts von fremden Servern nach.</p>
      <p>Beim Laden der App selbst verarbeitet der Webhoster (GitHub Pages) technisch bedingt deine IP-Adresse, wie bei jedem Webseitenaufruf.</p>
    </section>
    <section class="set-sec">
      <h2>Rezepte aus dem Internet</h2>
      <p>Für den privaten Gebrauch darfst du Rezepte von Webseiten speichern. Beim Weitergeben an Freunde nennt die App automatisch die Quelle. Veröffentliche fremde Rezepttexte und Fotos bitte nicht ohne Erlaubnis, zum Beispiel in sozialen Medien.</p>
    </section>
    <section class="set-sec">
      <h2>Über</h2>
      <p>Rezepte · Version 1.0 · Programmcode unter MIT-Lizenz.</p>
      <p>Schriften Inter und Fraunces (SIL Open Font License 1.1), Symbole teils nach Feather Icons (MIT).</p>
      <p><a href="LICENSE.txt" target="_blank" rel="noopener">Lizenz</a> · <a href="THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener">Fremde Bestandteile</a> · <a href="vendor/fonts/LICENSE-Inter-OFL.txt" target="_blank" rel="noopener">OFL Inter</a> · <a href="vendor/fonts/LICENSE-Fraunces-OFL.txt" target="_blank" rel="noopener">OFL Fraunces</a></p>
    </section>`;
  app.querySelectorAll('input[name="theme"]').forEach((el) => el.addEventListener('change', () => setTheme(el.value)));
}

async function backupExport() {
  const data = await db.exportBackup();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const name = `rezepte-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Rezepte-Sicherung' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function backupImport() {
  const [file] = await pickFiles('#fileBackup');
  if (!file) return;
  try {
    const res = await db.importBackup(JSON.parse(await file.text()));
    toast(`${res.added} neu, ${res.updated} aktualisiert`);
    viewSettings();
  } catch (e) { toast(e.message || 'Sicherung konnte nicht gelesen werden.'); }
}

// ================= Aktionen =================
const actions = {
  toggleTheme: () => { setTheme(isDark() ? 'light' : 'dark'); refreshThemeButtons(); },
  cat: (el) => { S.cat = el.dataset.cat; app.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.cat === S.cat)); app.renderList?.(); },

  cancelDraft: () => { S.draft = null; },
  pasteClipboard: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t) return toast('Die Zwischenablage ist leer.');
      S.draft.text = t; $('#rawText').value = t;
    } catch { toast('Kein Zugriff – halte lange ins Textfeld und wähle „Einfügen".'); $('#rawText').focus(); }
  },
  manualRecipe: () => { S.draft = null; go('#/e/neu'); },
  parseDraft: () => {
    const d = S.draft;
    if (!d.text.trim()) { toast('Bitte zuerst Text einfügen.'); return; }
    const p = parseRecipeText(d.text, { url: d.url });
    Object.assign(d, { step: 2, lines: p.lines, title: d.title || p.title, ovenTemp: d.ovenTemp || p.oven.temp, ovenMode: d.ovenMode || p.oven.mode, time: d.time || p.time, yield: d.yield || p.yield, url: d.url || p.url });
    if (d.url) d.sourceKind = 'web';
    viewImport(); window.scrollTo(0, 0);
  },
  draftBack: () => { S.draft.step = 1; viewImport(); },
  toggleRemoved: () => { S.draft.showRemoved = !S.draft.showRemoved; viewImportKeepScroll(); },
  cycleLine: (el) => {
    const d = S.draft; const i = +el.dataset.i;
    d.lines[i].type = CYCLE[d.lines[i].type];
    el.closest('.line').outerHTML = lineRow(d.lines[i], i);
    const n = (t) => d.lines.filter((l) => l.type === t).length;
    $('#summary').textContent = `${n('z')} Zutaten · ${n('s')} Schritte · ${n('x')} Zeilen entfernt`;
  },
  srcKind: (el) => {
    const kind = el.dataset.kind;
    if (S.draft && location.hash === '#/neu') { S.draft.sourceKind = kind; viewImportKeepScroll(); return; }
    current._src.kind = kind;
    $('#srcBox').innerHTML = sourceFields(kind, current._src.url || '', current._src.from || '');
  },
  saveDraft,

  factor: (el) => {
    const r = current; const v = +el.dataset.v;
    const f = S.factor[r.id] ?? 1;
    S.factor[r.id] = Math.max(0.1, Math.round((el.dataset.rel === 'true' ? f + v : v) * 100) / 100);
    renderRecipe();
  },
  step: (el) => {
    const r = current; const i = +el.dataset.i;
    const d = (S.done[r.id] ||= {}); d[i] = !d[i];
    el.classList.toggle('done', d[i]); el.setAttribute('aria-pressed', d[i]);
    let no = 0; (r.steps || []).slice(0, i + 1).forEach((s) => { if (!s.startsWith('## ')) no++; });
    el.querySelector('.step-num').textContent = d[i] ? '✓' : no;
  },
  noteOpen: () => { S.noteOpen = true; renderRecipe(); },
  noteCancel: () => { S.noteOpen = false; renderRecipe(); },
  noteSave: async () => {
    const t = $('#noteText').value.trim();
    if (!t) return;
    (current.notes ||= []).push({ id: db.uid(), date: Date.now(), text: t });
    await db.saveRecipe(current); S.noteOpen = false; renderRecipe(); toast('Notiz gespeichert');
  },
  noteDel: async (el) => {
    if (!confirm('Diese Notiz löschen?')) return;
    current.notes = current.notes.filter((n) => n.id !== el.dataset.id);
    await db.saveRecipe(current); renderRecipe();
  },
  share: openShare,
  shareText: doShare,
  copyText: async () => {
    const text = $('#sheet').shareData.text;
    try { await navigator.clipboard.writeText(text); toast('Kopiert – jetzt in Chat oder E-Mail einfügen'); } catch {
      const ta = $('#sheet .preview'); ta.removeAttribute('readonly'); ta.select(); document.execCommand('copy'); ta.setAttribute('readonly', ''); toast('Kopiert');
    }
  },
  closeSheet: () => $('#sheet').close(),
  qIng: (el) => openIngSheet(el.dataset.i),
  qIngDel: async (el) => {
    const r = current; const i = +el.dataset.i;
    r.ingredients.splice(i, 1);
    await db.saveRecipe(r); $('#sheet').close(); renderRecipe(); toast('Zutat gelöscht');
  },
  qFacts: openFactsSheet,
  editSection: (el) => { S.editFocus = el.dataset.sec; go('#/e/' + current.id); },
  ingMove: (el) => listAction(editIngs, renderIngList, +el.dataset.i, +el.dataset.d),
  ingDel: (el) => listAction(editIngs, renderIngList, +el.dataset.i, 'del'),
  ingAdd: () => addRow(editIngs, renderIngList, { qty: '', unit: '', name: '' }, '#ingList .qty'),
  ingAddSec: () => addRow(editIngs, renderIngList, { section: true, name: '' }, '#ingList .sec'),
  stepMove: (el) => listAction(editSteps, renderStepList, +el.dataset.i, +el.dataset.d),
  stepDel: (el) => listAction(editSteps, renderStepList, +el.dataset.i, 'del'),
  stepAdd: () => addRow(editSteps, renderStepList, { text: '' }, '#stepList textarea'),
  stepAddSec: () => addRow(editSteps, renderStepList, { section: true, text: '' }, '#stepList .sec'),
  shareFmt: (el) => { const d = $('#sheet').shareData; d.opt.plain = el.dataset.plain === 'true'; d.render(); },
  openPhoto: async (el) => {
    const p = await db.getPhoto(el.dataset.id); if (!p) return;
    const lb = $('#lightbox'); const img = $('img', lb);
    img.src = objUrl(p.blob); img.alt = current?.title || 'Foto'; lb.showModal();
  },
  closeLightbox: () => $('#lightbox').close(),
  addRecipePhoto: async () => {
    const files = await pickFiles('#filePhoto');
    if (!files.length) return;
    for (const f of files) { const p = await db.makePhoto(f, current.id); await db.savePhoto(p); (current.photoIds ||= []).push(p.id); }
    await db.saveRecipe(current); freeUrls(); renderRecipe(); toast(files.length === 1 ? 'Foto hinzugefügt' : 'Fotos hinzugefügt');
  },
  addPhoto: async (el) => addPhotos(el.dataset.ctx, await pickFiles('#filePhoto')),
  pastePhoto: async (el) => {
    try {
      const blobs = await clipboardImages();
      if (!blobs.length) return toast('Kein Bild in der Zwischenablage. Tipp: Im Browser lange aufs Bild tippen → „Bild kopieren".');
      addPhotos(el.dataset.ctx, blobs);
    } catch (e) { toast(e.message || 'Zwischenablage nicht lesbar.'); }
  },
  delPhoto: (el) => {
    const key = el.dataset.key;
    if (el.dataset.ctx === 'draft') { S.draft.photos.splice(+key, 1); viewImportKeepScroll(); }
    else { editPhotos = editPhotos.filter((p) => p.id !== key); renderEditPhotos(); }
  },
  makeCover: (el) => {
    const i = editPhotos.findIndex((p) => p.id === el.dataset.key);
    if (i > 0) { const [p] = editPhotos.splice(i, 1); editPhotos.unshift(p); renderEditPhotos(); }
  },
  saveEdit,
  deleteRecipe: async () => {
    if (!confirm(`„${current.title}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
    await db.deleteRecipe(current.id); toast('Gelöscht'); go('#/');
  },
  persist: async () => { const ok = await db.askPersist(); toast(ok ? 'Speicher ist jetzt geschützt' : 'Der Browser hat abgelehnt – installiere die App auf dem Startbildschirm und versuch es erneut.'); viewSettings(); },
  backupExport,
  backupImport
};

async function addPhotos(ctx, files) {
  if (!files?.length) return;
  for (const f of files) {
    const p = await db.makePhoto(f, null);
    if (ctx === 'draft') S.draft.photos.push(p);
    else editPhotos.push({ id: p.id, isNew: true, photo: p });
  }
  if (ctx === 'draft') viewImportKeepScroll(); else renderEditPhotos();
}

function viewImportKeepScroll() { const y = window.scrollY; viewImport(); window.scrollTo(0, y); }

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'BUTTON' || el.dataset.act !== 'cancelDraft') e.preventDefault();
  if (el.dataset.act === 'cancelDraft') { S.draft = null; return; }
  fn(el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset?.act === 'metric') { S.metric[current.id] = el.checked; renderRecipe(); }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset?.src && current?._src) current._src[el.dataset.src] = el.value;
  if (el.dataset?.ing !== undefined && editIngs[+el.dataset.ing]) editIngs[+el.dataset.ing][el.dataset.f] = el.value;
  if (el.dataset?.step !== undefined && editSteps[+el.dataset.step]) { editSteps[+el.dataset.step].text = el.value; if (el.tagName === 'TEXTAREA') autoGrow(el); }
});
// Klick auf den Hintergrund schließt das Teilen-Fenster
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });
$('#lightbox').addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON' && !e.target.closest('button')) $('#lightbox').close(); });

// ---------- Start ----------
(function start() {
  applyTheme();
  // Android „Teilen → Rezepte": Text/Link kommt als URL-Parameter an
  const p = new URLSearchParams(location.search);
  if (p.has('text') || p.has('url') || p.has('title')) {
    const text = [p.get('title'), p.get('text')].filter(Boolean).join('\n');
    const urlInText = (p.get('text') || '').match(/https?:\/\/\S+/);
    S.draft = newDraft(text, p.get('url') || (urlInText ? urlInText[0] : ''));
    history.replaceState(null, '', location.pathname + '#/neu');
  }
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
