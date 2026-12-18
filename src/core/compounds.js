// Compound labels (IUPAC GR-11.3): captions that belong to a structure. Each is centred under its structure, half a
// bond length to two bond lengths below it, and its text follows the structure: a compound number, a name typed by
// the user, or something worked out from the structure (formula, weight, exact mass, SMILES, IUPAC name).
//
// A compound label is a text object with `on` (any atom of its structure) and `compound: { kind, gap }`. Several
// labels of one structure stand one under the other, in the order they were made.
import { adjacency, components, analyse } from './model.js';
import { bounds } from './render.js';
import { hillText } from './chem.js';
import { chemicalPart, toSmiles } from './descriptors.js';

export const COMPOUND_KINDS = {
  number: 'Compound number', name: 'Custom name', iupac: 'IUPAC name (from PubChem)', formula: 'Formula',
  weight: 'Molar weight', exact: 'Exact mass', smiles: 'SMILES',
};
/** Kinds whose text the user writes; the others are worked out again after every change. */
export const typedKinds = new Set(['number', 'name']);

/** The text of a worked-out label, or null when it cannot be worked out here (an IUPAC name needs PubChem). */
export function compoundText(doc, ids, kind) {
  if (kind === 'formula' || kind === 'weight' || kind === 'exact') {
    const r = analyse(doc, ids);
    if (!r.atoms) return '';
    if (kind === 'formula') return hillText(r.f) + (r.charge ? (Math.abs(r.charge) > 1 ? Math.abs(r.charge) : '') + (r.charge > 0 ? '+' : '−') : '');
    if (r.unknown.length) return 'MW not known';
    return kind === 'weight' ? `MW ${r.mw.toFixed(2)} g/mol` : `Exact mass ${r.exact.toFixed(4)}`;
  }
  if (kind === 'smiles') {
    const { part, error } = chemicalPart(doc, ids);
    return error ? 'No SMILES' : toSmiles(part);
  }
  return null;
}

/** The next free compound number in a drawing. */
export function nextCompoundNumber(doc) {
  const used = Object.values(doc.objects).filter(o => o.compound?.kind === 'number').map(o => parseInt(o.text, 10)).filter(Number.isFinite);
  return String(used.length ? Math.max(...used) + 1 : 1);
}

/** The atoms of the structure a label belongs to. */
export function labelledAtoms(doc, o, adj = adjacency(doc)) {
  return components(doc, adj).find(c => c.includes(o.on)) || [];
}

/**
 * Put every compound label where it belongs and bring its text up to date. `before` is the drawing before the change:
 * a label the user moved up or down, while its structure stayed, keeps the new distance (between ½ and 2 bond
 * lengths). `textOf(doc, ids, kind)` may work out more kinds than compoundText does.
 */
export function placeCompounds(doc, before = null, textOf = compoundText) {
  const labels = Object.values(doc.objects).filter(o => o.compound && doc.atoms[o.on]);
  if (!labels.length) return;
  const adj = adjacency(doc), L = doc.style.bondLength, clamp = g => Math.max(L * 0.5, Math.min(L * 2, g));
  const comps = components(doc, adj), molOf = {};
  comps.forEach((c, i) => c.forEach(id => { molOf[id] = i; }));
  const byMol = new Map();
  for (const o of labels) (byMol.get(molOf[o.on]) || byMol.set(molOf[o.on], []).get(molOf[o.on])).push(o);
  for (const [i, list] of byMol) {
    const ids = comps[i], box = bounds(doc, new Set(ids));
    if (!box) continue;
    const still = before && ids.every(id => before.atoms[id] && before.atoms[id].x === doc.atoms[id].x && before.atoms[id].y === doc.atoms[id].y);
    let y = null;
    list.forEach((o, k) => {
      if (!typedKinds.has(o.compound.kind)) {
        const t = textOf(doc, ids, o.compound.kind);
        if (t !== null && t !== undefined) o.text = t;
      }
      const old = before?.objects[o.id];
      if (k === 0) {
        if (still && old && old.y !== o.y) o.compound.gap = clamp(o.y - box[3]);
        y = box[3] + clamp(o.compound.gap ?? L);
      }
      o.align = 'center';
      o.x = (box[0] + box[2]) / 2;
      o.y = y;
      y += o.size * 1.2 * Math.max(1, o.text.split('\n').length) + o.size * 0.15;
    });
  }
}
