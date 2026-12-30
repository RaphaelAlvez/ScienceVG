// Runs inside the browser, where letters can be measured and pictures made. browser.js calls these functions.
import { builtins } from '../src/generated/contents.js';
import { toPortableSVG, toPNG } from '../src/core/svgfile.js';
import { fromBase64, toBase64 } from '../src/core/images.js';
import { addAbbreviations, bounds, components, newDoc, normalize, removeIds } from './core.js';
import { buildFigure, describe } from './figure.js';

addAbbreviations(builtins.abbreviations);

const PREVIEW = 1400; // longest side of the picture Claude gets to see, in pixels
const base64 = async data => toBase64(typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data);

/** The picture to look at, the files to save and a few facts about a drawing. */
async function finish(doc, { files = [], title = 'Drawing', dpi = 300, background = '#ffffff' }) {
  const b = bounds(doc);
  if (!b) throw new Error('The drawing is empty.');
  const [w, h] = [b[2] - b[0] + 8, b[3] - b[1] + 8], out = [];
  for (const type of files) {
    if (type === 'svg') out.push(await base64(await toPortableSVG(doc, { title, background })));
    else if (type === 'png') out.push(await base64(await toPNG(doc, { dpi, background })));
    else {
      const format = builtins.importers.find(f => f.write && f.extension === type);
      if (!format) throw new Error(`ScienceVG cannot save .${type} files. It can save: svg, ${builtins.importers.filter(f => f.write).map(f => f.extension).join(', ')}.`);
      const options = Object.fromEntries((format.options || []).map(o => [o.id, o.value]));
      out.push(await base64(await format.write(doc, { ...options, title })));
    }
  }
  const preview = await base64(await toPNG(doc, { dpi: Math.min(300, PREVIEW / Math.max(w, h) * 72) }));
  return { preview, files: out, size: `${(w / 72 * 2.54).toFixed(1)} × ${(h / 72 * 2.54).toFixed(1)} cm` };
}

/** Structures of any drawing, with their formulas. */
const structuresOf = doc => describe(doc, components(doc).map(ids => ({ ids })));

/** The drawing in a file: { name, bytes } with the bytes as base64. `which` counts from 1 in files with several. */
async function read({ name, bytes }, which) {
  which ??= 1;
  const type = name.split('.').pop().toLowerCase(), format = builtins.importers.find(f => f.read && f.extensions.includes(type));
  if (!format) throw new Error(`ScienceVG cannot open .${type} files. It opens: ${builtins.importers.filter(f => f.read).flatMap(f => f.extensions).join(', ')}.`);
  const { doc: single, drawings = [single], notes = [] } = await format.read(fromBase64(bytes), { fileName: name });
  const doc = drawings[which - 1];
  if (!doc) throw new Error(drawings.length ? `The file has ${drawings.length} drawing(s); there is no number ${which}.` : 'There is no ScienceVG drawing in this file.');
  return { doc: normalize(doc), notes: [...notes, ...(drawings.length > 1 ? [`This is drawing ${which} of ${drawings.length} in the file.`] : [])] };
}

/** A drawing without the settings that have their usual value, and with rounded positions, to read and change by hand. */
function compact(doc) {
  const short = v => typeof v === 'number' ? +v.toFixed(2) : v;
  const part = list => Object.fromEntries(Object.values(list).map(({ id, ...o }) => [id, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== false && v !== 0 && v !== '').map(([k, v]) => [k, short(v)]))]));
  return { style: doc.style, atoms: part(doc.atoms), bonds: part(doc.bonds), objects: part(doc.objects), rings: part(doc.rings) };
}

window.scvg = {
  /** From a description of a figure. */
  async figure(spec, options) {
    const { doc, notes, structures } = buildFigure(spec);
    return { ...await finish(doc, options), notes, structures };
  },
  /** Open a file in any format ScienceVG reads, and tell what is in it. */
  async open(file, which) {
    const { doc, notes } = await read(file, which);
    return { ...await finish(doc, {}), notes, structures: structuresOf(doc), document: compact(doc) };
  },
  /** Change a drawing by its ids, or start an empty one when there is no file. An entry of null deletes. */
  async edit(file, which, changes, options) {
    const { doc, notes } = file ? await read(file, which) : { doc: newDoc(changes.style?.preset), notes: [] };
    for (const part of ['atoms', 'bonds', 'objects', 'rings']) for (const [id, change] of Object.entries(changes[part] || {})) {
      if (change === null) {
        if (!doc[part][id]) throw new Error(`There is nothing called ${id} in ${part} to delete.`);
        removeIds(doc, new Set([id]));
        delete doc[part][id];
      } else doc[part][id] = { ...doc[part][id], ...change, id };
    }
    for (const b of Object.values(doc.bonds)) if (!doc.atoms[b.a] || !doc.atoms[b.b]) throw new Error(`Bond ${b.id} needs a and b, the ids of its two atoms.`);
    const { preset, ...style } = changes.style || {};
    Object.assign(doc.style, style);
    const out = normalize(doc);
    return { ...await finish(out, options), notes, structures: structuresOf(out), document: compact(out) };
  },
};
