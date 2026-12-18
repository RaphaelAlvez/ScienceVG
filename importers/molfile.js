// MDL Molfiles (.mol) and the first structure of SD files (.sdf), version V2000.
// ChemDraw and most chemistry programs can copy a structure as Molfile text, which can then be pasted here.
import { newDoc, addAtom, addBond, normalize, setAtomText } from '../src/core/model.js';
import { ELEMENTS } from '../src/core/chem.js';

const CHARGES = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 }; // the charge column of the atom block
const STEREO = { 1: 'wedge', 4: 'wavy', 6: 'hash' };

/** Is this text a V2000 Molfile? The counts line, fourth in the file, ends in V2000. */
export const isMolfile = text => /^[^\n]*\n[^\n]*\n[^\n]*\n[ \d]{6}[^\n]*V2000[ \t]*\r?$/m.test(text) && /M {2}END/.test(text);

/** Turn Molfile text into a document. Bonds get the document's usual length, and the drawing is placed near the top left. */
export function readMolfile(text) {
  const lines = text.replace(/\r/g, '').split('\n'), at = lines.findIndex((l, i) => i >= 3 && /V2000\s*$/.test(l));
  if (at < 0) throw new Error(/V3000/.test(text) ? 'Molfiles of version V3000 are not supported yet; save as V2000.' : 'This is not a Molfile.');
  const nAtoms = +lines[at].slice(0, 3), nBonds = +lines[at].slice(3, 6), notes = [];
  const doc = newDoc(), raw = [];
  for (let i = 0; i < nAtoms; i++) {
    const l = lines[at + 1 + i] || '';
    raw.push({ x: +l.slice(0, 10), y: +l.slice(10, 20), el: l.slice(31, 34).trim(), mass: +l.slice(34, 36) || 0, q: CHARGES[+l.slice(36, 39)] || 0 });
  }
  const bonds = [];
  for (let i = 0; i < nBonds; i++) {
    const l = lines[at + 1 + nAtoms + i] || '';
    bonds.push({ a: +l.slice(0, 3) - 1, b: +l.slice(3, 6) - 1, type: +l.slice(6, 9), stereo: +l.slice(9, 12) || 0 });
  }
  // properties after the bonds: charges, isotopes and labels ("aliases") replace what the atom block said
  const alias = {};
  for (let i = at + 1 + nAtoms + nBonds; i < lines.length && !/^M {2}END/.test(lines[i]); i++) {
    const l = lines[i], pairs = () => l.slice(9).trim().split(/\s+/).map(Number);
    if (/^M {2}(CHG|ISO)/.test(l)) {
      const v = pairs();
      for (let k = 0; k + 1 < v.length; k += 2) if (raw[v[k] - 1]) raw[v[k] - 1][l[3] === 'C' ? 'q' : 'iso'] = v[k + 1];
    } else if (/^A {2}/.test(l)) alias[+l.slice(3, 6) - 1] = lines[++i];
  }
  // scale: the usual bond length of the document, measured on the median bond
  const lengths = bonds.map(b => raw[b.a] && raw[b.b] ? Math.hypot(raw[b.a].x - raw[b.b].x, raw[b.a].y - raw[b.b].y) : 0).filter(Boolean).sort((p, q) => p - q);
  const k = lengths.length ? doc.style.bondLength / lengths[lengths.length >> 1] : doc.style.bondLength / 1.5;
  const x0 = Math.min(...raw.map(a => a.x)), y1 = Math.max(...raw.map(a => a.y));
  const ids = raw.map((a, i) => {
    const atom = addAtom(doc, 72 + (a.x - x0) * k, 72 + (y1 - a.y) * k); // y points up in Molfiles
    if (alias[i]) setAtomText(doc, atom.id, alias[i].trim());
    else if (ELEMENTS[a.el]) {
      atom.el = a.el;
      atom.charge = a.q;
      if (a.iso) atom.isotope = a.iso;
      else if (a.mass) atom.isotope = Math.round(ELEMENTS[a.el].mass) + a.mass;
    } else setAtomText(doc, atom.id, a.el === 'R#' ? 'R' : a.el || '*');
    return atom.id;
  });
  let aromatic = 0;
  for (const b of bonds) {
    if (!ids[b.a] || !ids[b.b]) continue;
    if (b.type === 4) aromatic++;
    const order = [1, 2, 3].includes(b.type) ? b.type : 1;
    addBond(doc, ids[b.a], ids[b.b], { order, type: order === 1 ? STEREO[b.stereo] || (b.type === 8 ? 'dash' : 'plain') : 'plain' });
  }
  if (aromatic) notes.push(`${aromatic} aromatic bonds were drawn as single bonds`);
  return { doc: normalize(doc), notes };
}

export default {
  id: 'molfile',
  name: 'Molfile',
  extensions: ['mol', 'sdf', 'sd'],
  read: bytes => readMolfile(new TextDecoder().decode(bytes)),
};
