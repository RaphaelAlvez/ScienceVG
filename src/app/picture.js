// Pictures: put them in a drawing, and edit them without losing the original.
// A picture keeps the key of its original bytes (`orig`) and a list of settings (`edits`); every edit makes the shown
// picture again from the original, so nothing is lost by cropping or darkening one step at a time.
import { addImage, imageData } from '../core/images.js';
import { NO_EDITS, editsOf, isPlain } from '../core/picture-edits.js';

export { NO_EDITS, editsOf };

/** What a picture is made from: its original and settings, or (without the original) itself, unedited. */
export function baseOf(o) {
  if (o.orig && imageData(o.orig)) return { key: o.orig, edits: editsOf(o) };
  return imageData(o.img) ? { key: o.img, edits: editsOf({}) } : null;
}

const loaded = new Map(); // data URL -> decoded picture, so sliders stay quick
async function load(url) {
  if (!loaded.has(url)) {
    const img = new Image();
    img.src = url;
    loaded.set(url, img.decode().then(() => img));
  }
  return loaded.get(url);
}

/**
 * Make the picture for some settings: turn and flip, crop, then the colour changes.
 * `most` limits the longer side in pixels, for previews. Returns { url, w, h } with the size in pixels.
 */
export async function renderPicture(source, e, most = Infinity) {
  const img = await load(source), turned = e.rot % 2 === 1;
  const W = turned ? img.naturalHeight : img.naturalWidth, H = turned ? img.naturalWidth : img.naturalHeight;
  const [l, t, r, b] = e.crop, cw = Math.max(1, Math.round(W * (1 - l - r))), ch = Math.max(1, Math.round(H * (1 - t - b)));
  const k = Math.min(1, most / Math.max(cw, ch)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cw * k));
  canvas.height = Math.max(1, Math.round(ch * k));
  const g = canvas.getContext('2d');
  g.scale(k, k);
  g.translate(-W * l, -H * t);
  // turn and flip the whole picture into a W × H frame
  g.translate(W / 2, H / 2);
  g.rotate(e.rot * Math.PI / 2);
  g.scale(e.flipH ? -1 : 1, e.flipV ? -1 : 1);
  g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const colours = e.bright || e.contrast || e.sat !== 100 || e.grey || e.clearWhite || e.alpha !== 100;
  if (colours) {
    const pixels = g.getImageData(0, 0, canvas.width, canvas.height), d = pixels.data;
    const c = e.contrast * 2.55, f = (259 * (c + 255)) / (255 * (259 - c)), s = e.grey ? 0 : e.sat / 100, add = e.bright * 2.55, alpha = e.alpha / 100;
    for (let i = 0; i < d.length; i += 4) {
      let R = d[i], G = d[i + 1], B = d[i + 2];
      const white = Math.min(R, G, B); // before any change: how close to white the original is
      R = f * (R + add - 128) + 128; G = f * (G + add - 128) + 128; B = f * (B + add - 128) + 128;
      const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      d[i] = y + (R - y) * s; d[i + 1] = y + (G - y) * s; d[i + 2] = y + (B - y) * s;
      let a = d[i + 3] * alpha;
      if (e.clearWhite && white > 225) a *= Math.max(0, (250 - white) / 25); // fade out white, softly at the edges
      d[i + 3] = a;
    }
    g.putImageData(pixels, 0, 0);
  }
  const jpeg = /^data:image\/jpeg/.test(source) && !e.clearWhite && e.alpha === 100;
  return { url: canvas.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.92), w: canvas.width, h: canvas.height };
}

/** The size in pixels of a stored picture. */
export async function pixelSize(key) {
  const img = await load(imageData(key));
  return { w: img.naturalWidth, h: img.naturalHeight };
}

/**
 * Change the settings of the selected pictures and make them again, as one undo step.
 * `change(edits, o)` returns the new settings; `place(o, before, after, size)` may return a new box { x1, y1, x2, y2 }.
 */
export async function editPictures(app, change, place = null) {
  const { editor } = app, pictures = editor.selected('objects').filter(o => o.kind === 'image' && baseOf(o));
  if (!pictures.length) return app.ui.toast('Select a picture first.');
  const made = [];
  for (const o of pictures) {
    // without its original (an older file), the picture as it is becomes the new original
    const { key: base, edits: before } = baseOf(o);
    const after = { ...before, ...change({ ...before, crop: [...before.crop] }, o) }, source = imageData(base);
    const plain = isPlain(after), result = plain ? null : await renderPicture(source, after);
    const size = plain ? await pixelSize(base) : { w: result.w, h: result.h };
    made.push({ id: o.id, key: plain ? base : addImage(result.url), orig: base, edits: plain ? null : after, box: place?.(o, before, after, size) });
  }
  editor.change(doc => {
    for (const m of made) {
      const o = doc.objects[m.id];
      if (!o) continue;
      o.img = m.key;
      if (m.edits) { o.orig = m.orig; o.edits = m.edits; } else { delete o.orig; delete o.edits; }
      if (m.box) Object.assign(o, m.box);
    }
  });
}

/** The box turned a quarter round its centre. */
export function turnedBox(o) {
  const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2, w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
  return { x1: cx - h / 2, y1: cy - w / 2, x2: cx + h / 2, y2: cy + w / 2 };
}

/** The box after a new crop, so the part that stays does not move or change size. */
export function croppedBox(o, before, after) {
  const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
  const [l0, t0, r0, b0] = before.crop, [l1, t1, r1, b1] = after.crop;
  const fullW = w / (1 - l0 - r0), fullH = h / (1 - t0 - b0), fx = x - l0 * fullW, fy = y - t0 * fullH;
  return { x1: fx + l1 * fullW, y1: fy + t1 * fullH, x2: fx + (1 - r1) * fullW, y2: fy + (1 - b1) * fullH };
}

/** Turn a crop with the picture: a quarter clockwise (+1) or anticlockwise (-1), or a flip. */
export function turnCrop([l, t, r, b], how) {
  if (how === 1) return [b, l, t, r];
  if (how === -1) return [t, r, b, l];
  if (how === 'h') return [r, t, l, b];
  return [l, b, r, t];
}

/** Insert a picture file or blob at the middle of the view, at its natural size (96 pixels to the inch), at most 360 pt. */
export async function insertPicture(app, blob) {
  let url = await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob); });
  if (!/^data:image\/(png|jpeg|gif);/.test(url)) { // other kinds, such as WebP or BMP, are stored as PNG
    const img = await load(url), c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    url = c.toDataURL('image/png');
  }
  const key = addImage(url);
  if (!key) return app.ui.toast('This picture could not be read.');
  const { w, h } = await pixelSize(key), k = Math.min(0.75, 360 / Math.max(w, h)), c = app.editor.viewCentre();
  const id = app.editor.change(doc => app.core.model.addObject(doc, { type: 'shape', kind: 'image', img: key, x1: c.x - w * k / 2, y1: c.y - h * k / 2, x2: c.x + w * k / 2, y2: c.y + h * k / 2, w: 0 }).id);
  app.editor.setTool({ t: 'select' });
  app.editor.select([id]);
}

/** Pick a picture file and insert it. */
export function choosePicture(app) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  input.onchange = () => input.files[0] && insertPicture(app, input.files[0]);
  input.click();
}
