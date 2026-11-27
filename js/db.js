// Lokale Datenbank (IndexedDB): Rezepte und Fotos bleiben auf dem Gerät.
const DB_NAME = 'rezepte';
const DB_VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('recipes')) db.createObjectStore('recipes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) {
        const s = db.createObjectStore('photos', { keyPath: 'id' });
        s.createIndex('recipeId', 'recipeId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    let result;
    const r = fn(t.objectStore(Array.isArray(store) ? store[0] : store), t);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export const allRecipes = () => tx('recipes', 'readonly', (s) => s.getAll());
export const getRecipe = (id) => tx('recipes', 'readonly', (s) => s.get(id));
export function saveRecipe(r) {
  r.updated = Date.now();
  if (!r.created) r.created = r.updated;
  return tx('recipes', 'readwrite', (s) => s.put(r)).then(() => r);
}
export async function deleteRecipe(id) {
  const photos = await photosOf(id);
  await tx(['recipes', 'photos'], 'readwrite', (s, t) => {
    t.objectStore('recipes').delete(id);
    for (const p of photos) t.objectStore('photos').delete(p.id);
  });
}

export const getPhoto = (id) => tx('photos', 'readonly', (s) => s.get(id));
export const savePhoto = (p) => tx('photos', 'readwrite', (s) => s.put(p));
export const deletePhoto = (id) => tx('photos', 'readwrite', (s) => s.delete(id));
export const photosOf = (recipeId) => tx('photos', 'readonly', (s) => s.index('recipeId').getAll(recipeId));
const allPhotos = () => tx('photos', 'readonly', (s) => s.getAll());

/** Bild verkleinern (spart Speicher): großes Bild max. 1600 px, Vorschaubild 400 px. */
export async function makePhoto(fileOrBlob, recipeId) {
  const bmp = await createImageBitmap(fileOrBlob);
  const scaleTo = async (max, q) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  };
  const photo = { id: uid(), recipeId, blob: await scaleTo(1600, 0.85), thumb: await scaleTo(400, 0.8), added: Date.now() };
  bmp.close?.();
  return photo;
}

// ---------- Backup ----------
const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const dataURLToBlob = (u) => fetch(u).then((r) => r.blob());

export async function exportBackup() {
  const recipes = await allRecipes();
  const photos = [];
  for (const p of await allPhotos()) photos.push({ id: p.id, recipeId: p.recipeId, added: p.added, blob: await blobToDataURL(p.blob), thumb: await blobToDataURL(p.thumb) });
  return { app: 'rezepte', version: 1, exported: new Date().toISOString(), recipes, photos };
}

/** Backup einspielen: neue Rezepte dazu, vorhandene nur ersetzen, wenn das Backup neuer ist. */
export async function importBackup(data) {
  if (!data || data.app !== 'rezepte' || !Array.isArray(data.recipes)) throw new Error('Das ist keine Rezepte-Sicherung.');
  let added = 0; let updated = 0;
  const imported = new Set();
  for (const r of data.recipes) {
    const old = await getRecipe(r.id);
    if (!old) added++;
    else if ((r.updated || 0) > (old.updated || 0)) updated++;
    else continue;
    await tx('recipes', 'readwrite', (s) => s.put(r));
    imported.add(r.id);
  }
  for (const p of data.photos || []) {
    if (!imported.has(p.recipeId)) continue;
    await savePhoto({ id: p.id, recipeId: p.recipeId, added: p.added, blob: await dataURLToBlob(p.blob), thumb: await dataURLToBlob(p.thumb) });
  }
  return { added, updated };
}

export async function storageInfo() {
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  return { usage: est?.usage || 0, quota: est?.quota || 0, persisted };
}

export async function askPersist() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
