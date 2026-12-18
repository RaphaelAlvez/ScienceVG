// The settings of an edited picture. The pixels are made in src/app/picture.js; documents only keep these numbers.

/** The settings of an unedited picture. Crop is a fraction of each side of the turned picture: [left, top, right, bottom]. */
export const NO_EDITS = { rot: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0], bright: 0, contrast: 0, sat: 100, grey: false, clearWhite: false, alpha: 100 };
export const editsOf = o => ({ ...NO_EDITS, ...o.edits, crop: [...(o.edits?.crop || NO_EDITS.crop)] });
export const isPlain = e => JSON.stringify({ ...NO_EDITS, ...e }) === JSON.stringify(NO_EDITS);

/** Keep only sensible settings, for drawings read from files. */
export function cleanEdits(e) {
  if (!e || typeof e !== 'object') return null;
  const n = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  const out = {
    rot: Math.round(n(e.rot, 0, 3, 0)), flipH: !!e.flipH, flipV: !!e.flipV,
    crop: Array.isArray(e.crop) && e.crop.length === 4 ? e.crop.map(v => n(v, 0, 0.95, 0)) : [0, 0, 0, 0],
    bright: n(e.bright, -100, 100, 0), contrast: n(e.contrast, -100, 100, 0), sat: n(e.sat, 0, 200, 100),
    grey: !!e.grey, clearWhite: !!e.clearWhite, alpha: n(e.alpha, 5, 100, 100),
  };
  if (out.crop[0] + out.crop[2] > 0.95) out.crop[0] = out.crop[2] = 0;
  if (out.crop[1] + out.crop[3] > 0.95) out.crop[1] = out.crop[3] = 0;
  return isPlain(out) ? null : out;
}
