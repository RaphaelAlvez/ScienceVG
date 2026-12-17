// Pictures inside drawings. A document only holds a short key, so undo history and saved JSON stay small;
// the bytes live here, in the SVG's <image> elements when saved, and in IndexedDB for crash recovery.
const data = new Map(), urls = new Map();
const SAFE = /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;

/** A short key for a long string. */
function hash(s) {
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) + c | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** Register a data URL; returns its key, or null if it is not a plain bitmap. */
export function addImage(url) {
  if (typeof url !== 'string' || !SAFE.test(url)) return null;
  const key = 'p' + url.length.toString(36) + hash(url);
  if (!data.has(key)) {
    data.set(key, url);
    db(s => s.put(url, key), 'readwrite');
  }
  return key;
}

/** The data URL behind a key. */
export const imageData = key => data.get(key);

/** A short-lived address for the screen, so redraws do not re-decode megabytes of base64. */
export function imageURL(key) {
  const d = data.get(key);
  if (!d) return null;
  if (!urls.has(key)) {
    const b = fromBase64(d.slice(d.indexOf(',') + 1));
    urls.set(key, URL.createObjectURL(new Blob([b], { type: d.slice(5, d.indexOf(';')) })));
  }
  return urls.get(key);
}

export const fromBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export function toBase64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}

const DATABASE = 'sciencevg', OLD_DATABASE = 'valence'; // the second is from before the project was renamed

/** Run one request on the browser's picture store. Resolves with null when there is none. */
function db(fn, mode = 'readonly', name = DATABASE) {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(done => {
    try {
      const o = indexedDB.open(name, 1);
      o.onupgradeneeded = () => o.result.createObjectStore('images');
      o.onerror = () => done(null);
      o.onsuccess = () => {
        const t = o.result.transaction('images', mode), r = fn(t.objectStore('images'));
        t.oncomplete = () => {
          o.result.close();
          done(r?.result);
        };
        t.onerror = t.onabort = () => {
          o.result.close();
          done(null);
        };
      };
    } catch { done(null); }
  });
}

/** Copy pictures over from the database the program used under its old name. */
async function restoreOldImages(used) {
  const names = typeof indexedDB === 'undefined' ? [] : await indexedDB.databases?.().catch(() => []) || [];
  if (!names.some(d => d.name === OLD_DATABASE)) return 0;
  let n = 0;
  for (const key of await db(s => s.getAllKeys(), 'readonly', OLD_DATABASE) || []) {
    if (!used.includes(`"${key}"`) || data.has(key)) continue;
    const url = await db(s => s.get(key), 'readonly', OLD_DATABASE);
    if (url && SAFE.test(url)) {
      data.set(key, url);
      db(s => s.put(url, key), 'readwrite');
      n++;
    }
  }
  return n;
}

/** Bring back pictures used by recovered drawings and forget the rest. `used` is text that mentions the live keys. */
export async function restoreImages(used) {
  const keys = await db(s => s.getAllKeys()) || [];
  let n = await restoreOldImages(used);
  for (const k of keys) {
    if (!used.includes(`"${k}"`)) {
      db(s => s.delete(k), 'readwrite');
      continue;
    }
    const v = data.has(k) ? null : await db(s => s.get(k));
    if (v && SAFE.test(v)) {
      data.set(k, v);
      n++;
    }
  }
  return n;
}
