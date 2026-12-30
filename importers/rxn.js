// MDL reaction files (.rxn): a header, then one Molfile for each structure, reactants first.
// Read, they come back as a drawing with the structures in a row and an arrow between the two sides;
// written, the reaction is read off the drawing the same way "Select reaction" reads it.
import { newDoc, addObject, normalize, adjacency } from '../src/core/model.js';
import { extract } from '../src/core/edit.js';
import { chemicalPart, toMolfile, toMolfileV3000 } from '../src/core/descriptors.js';
import { reactionOf } from '../src/core/reaction.js';
import { bounds } from '../src/core/render.js';
import { molTable, drawTable } from './molfile.js';

/** Is this text a reaction file? */
export const isRXN = text => /^\s*\$RXN/.test(text);

/** The pieces of a reaction file: its name and the Molfile text of each structure, reactants first. */
function split(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  if (!/^\$RXN/.test(lines[0])) throw new Error('This is not a reaction file.');
  const counts = (lines[4] || '').match(/\d+/g) || [];
  const nBefore = +counts[0] || 0, nAfter = +counts[1] || 0;
  const parts = [];
  for (let i = 5; i < lines.length; i++) {
    if (!/^\$MOL/.test(lines[i])) continue;
    const end = lines.findIndex((l, k) => k > i && /^\$MOL/.test(l));
    parts.push(lines.slice(i + 1, end < 0 ? lines.length : end).join('\n'));
    i = (end < 0 ? lines.length : end) - 1;
  }
  if (!parts.length) throw new Error('This reaction file holds no structures.');
  return { name: (lines[1] || '').trim(), nBefore: nBefore || parts.length, nAfter, parts };
}

export function readRXN(text) {
  const { nBefore, parts } = split(text);
  const doc = newDoc(), notes = [], L = doc.style.bondLength, gap = L * 1.2;
  let x = 72, arrowAt = null;
  parts.forEach((molfile, i) => {
    if (i === nBefore) { arrowAt = x; x += L * 2.6 + gap * 2; } // room for the arrow between the two sides
    let table;
    try { table = molTable(molfile); } catch (e) { notes.push(`structure ${i + 1} could not be read: ${e.message}`); return; }
    const drawn = drawTable(table, doc, { x: x + gap, y: 72 });
    notes.push(...drawn.notes);
    x += gap + drawn.width;
    if (i + 1 < parts.length && i + 1 !== nBefore) { // a "+" between two structures on the same side
      addObject(doc, { type: 'text', x: x + gap, y: 72 + L * 0.6, text: '+', size: doc.style.fontSize * 1.3, font: doc.style.font, align: 'left', chem: false, color: null });
      x += gap + L * 0.8;
    }
  });
  const mid = (bounds(doc) || [0, 0, 0, 144]);
  const y = (mid[1] + mid[3]) / 2;
  if (arrowAt !== null)
    addObject(doc, { type: 'arrow', x1: arrowAt + gap, y1: y, x2: arrowAt + gap + L * 2.6, y2: y, w: doc.style.lineWidth, head: 'full', tail: 'none', shaft: 'single', bend: 0, color: null });
  else notes.push('the file did not say where the arrow goes, so none was drawn');
  return { doc: normalize(doc), notes };
}

/** Each molecule of a reaction, in the order the arrow puts them, as Molfile text. */
function sides(doc) {
  const arrow = Object.values(doc.objects).find(o => o.type === 'arrow');
  if (!arrow) throw new Error('Draw a reaction arrow first: a reaction file needs one.');
  const r = reactionOf(doc, arrow.id);
  if (!r || (!r.before.length && !r.after.length)) throw new Error('There is nothing before or after the arrow.');
  const structures = side => side.map(item => [...item.ids].filter(id => doc.atoms[id])).filter(ids => ids.length);
  return { before: structures(r.before), after: structures(r.after) };
}

function molfileOf(doc, ids, version, title) {
  const { part, error } = chemicalPart(extract(doc, new Set(ids)));
  if (error) throw new Error(error);
  return (version === 'V3000' ? toMolfileV3000 : toMolfile)(part, title);
}

export function toRXN(doc, { title = '', version = 'V2000' } = {}) {
  const { before, after } = sides(doc);
  const pad = n => String(n).padStart(3);
  const now = new Date(), two = v => String(v).padStart(2, '0');
  const stamp = `${two(now.getMonth() + 1)}${two(now.getDate())}${two(now.getFullYear() % 100)}${two(now.getHours())}${two(now.getMinutes())}`;
  return ['$RXN', title, `  ScienceVG  ${stamp}`, '', `${pad(before.length)}${pad(after.length)}`,
    ...[...before, ...after].map(ids => '$MOL\n' + molfileOf(doc, ids, version, title)), ''].join('\n');
}

export default {
  id: 'rxn',
  name: 'Reaction file',
  description: 'The structures of a reaction, reactants and products in order (.rxn). Needs one reaction arrow in the drawing.',
  extensions: ['rxn'],
  read: bytes => readRXN(new TextDecoder().decode(bytes)),
  extension: 'rxn',
  type: 'chemical/x-mdl-rxnfile',
  options: [{ id: 'version', label: 'Version', value: 'V2000', choices: [['V2000', 'V2000 (most programs)'], ['V3000', 'V3000 (no size limit)']] }],
  write: (doc, options) => toRXN(doc, options),
};
