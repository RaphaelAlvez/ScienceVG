// MDL Molfiles (.mol) and the first structure of SD files (.sdf), both V2000 and V3000.
// Most chemistry programs can copy a structure as Molfile text, which can then be pasted here.
import { newDoc, addAtom, addBond, normalize, setAtomText } from '../src/core/model.js';
import { ELEMENTS } from '../src/core/chem.js';
import { toMolfile, toMolfileV3000, chemicalPart } from '../src/core/descriptors.js';

const CHARGES = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 }; // the charge column of the V2000 atom block
const STEREO = { 1: 'wedge', 4: 'wavy', 6: 'hash' };
const CFG = { 1: 1, 2: 4, 3: 6 }; // V3000 bond CFG -> the V2000 stereo code

/** Is this text a Molfile? The counts line, fourth in the file, ends in V2000 or V3000. */
export const isMolfile = text => /^[^\n]*\n[^\n]*\n[^\n]*\n[ \d]{6}[^\n]*V[23]000[ \t]*\r?$/m.test(text) && /M {2}END/.test(text);

/* =================== the atom and bond tables =================== */

/** Atoms and bonds as the file gives them: positions in the file's own units, V2000 stereo codes. */
export function molTable(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  if (lines.findIndex((l, i) => i >= 3 && /V3000\s*$/.test(l)) >= 0) return tableV3000(lines);
  const at = lines.findIndex((l, i) => i >= 3 && /V2000\s*$/.test(l));
  if (at < 0) throw new Error('This is not a Molfile.');
  const nAtoms = +lines[at].slice(0, 3), nBonds = +lines[at].slice(3, 6);
  const raw = [], bonds = [];
  for (let i = 0; i < nAtoms; i++) {
    const l = lines[at + 1 + i] || '';
    raw.push({ x: +l.slice(0, 10), y: +l.slice(10, 20), el: l.slice(31, 34).trim(), mass: +l.slice(34, 36) || 0, q: CHARGES[+l.slice(36, 39)] || 0 });
  }
  for (let i = 0; i < nBonds; i++) {
    const l = lines[at + 1 + nAtoms + i] || '';
    bonds.push({ a: +l.slice(0, 3) - 1, b: +l.slice(3, 6) - 1, type: +l.slice(6, 9), stereo: +l.slice(9, 12) || 0 });
  }
  // properties after the bonds: charges, isotopes and labels ("aliases") replace what the atom block said
  for (let i = at + 1 + nAtoms + nBonds; i < lines.length && !/^M {2}END/.test(lines[i]); i++) {
    const l = lines[i], pairs = () => l.slice(9).trim().split(/\s+/).map(Number);
    if (/^M {2}(CHG|ISO)/.test(l)) {
      const v = pairs();
      for (let k = 0; k + 1 < v.length; k += 2) if (raw[v[k] - 1]) raw[v[k] - 1][l[3] === 'C' ? 'q' : 'iso'] = v[k + 1];
    } else if (/^A {2}/.test(l)) { const which = +l.slice(3, 6) - 1; if (raw[which]) raw[which].alias = (lines[++i] || '').trim(); }
  }
  return { raw, bonds };
}

/** The V3000 block form: named values on each line, and lines that end in "-" run on. */
function tableV3000(lines) {
  const body = [];
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i].replace(/^M {2}V30 ?/, '');
    while (/-\s*$/.test(l) && i + 1 < lines.length) l = l.replace(/-\s*$/, '') + lines[++i].replace(/^M {2}V30 ?/, '');
    body.push(l.trim());
  }
  const between = (from, to) => {
    const a = body.indexOf(from), b = body.indexOf(to);
    return a < 0 || b < a ? [] : body.slice(a + 1, b);
  };
  /** The words of a line, keeping "a b c" quoted groups whole. */
  const words = l => l.match(/"[^"]*"|\S+/g) || [];
  const raw = [], where = new Map();
  for (const line of between('BEGIN ATOM', 'END ATOM')) {
    const w = words(line);
    if (w.length < 6) continue;
    const a = { x: +w[2], y: +w[3], el: w[1].replace(/"/g, ''), mass: 0, q: 0 };
    for (const t of w.slice(6)) {
      const [k, v] = t.split('=');
      if (k === 'CHG') a.q = +v;
      else if (k === 'MASS') a.iso = +v;
      else if (k === 'RAD') a.radical = +v === 1 ? 2 : 1;
    }
    where.set(w[0], raw.length);
    raw.push(a);
  }
  const bonds = [];
  for (const line of between('BEGIN BOND', 'END BOND')) {
    const w = words(line);
    if (w.length < 4) continue;
    const cfg = w.slice(4).map(t => t.split('=')).find(([k]) => k === 'CFG');
    bonds.push({ a: where.get(w[2]), b: where.get(w[3]), type: +w[1], stereo: cfg ? CFG[+cfg[1]] || 0 : 0 });
  }
  if (!raw.length) throw new Error('This V3000 Molfile has no atoms.');
  return { raw, bonds };
}

/**
 * Draw a table into a document. Bonds get the document's usual length; `at` is where the top left corner goes.
 * Returns what was added and how wide it came out, so several structures can be laid out side by side.
 */
export function drawTable({ raw, bonds }, doc, at = { x: 72, y: 72 }) {
  const notes = [];
  const lengths = bonds.map(b => raw[b.a] && raw[b.b] ? Math.hypot(raw[b.a].x - raw[b.b].x, raw[b.a].y - raw[b.b].y) : 0).filter(Boolean).sort((p, q) => p - q);
  const k = lengths.length ? doc.style.bondLength / lengths[lengths.length >> 1] : doc.style.bondLength / 1.5;
  const x0 = Math.min(...raw.map(a => a.x)), x1 = Math.max(...raw.map(a => a.x)), y1 = Math.max(...raw.map(a => a.y)), y0 = Math.min(...raw.map(a => a.y));
  const ids = raw.map(a => {
    const atom = addAtom(doc, at.x + (a.x - x0) * k, at.y + (y1 - a.y) * k); // y points up in Molfiles
    if (a.alias) setAtomText(doc, atom.id, a.alias);
    else if (ELEMENTS[a.el]) {
      atom.el = a.el;
      atom.charge = a.q;
      if (a.radical) atom.radical = a.radical;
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
  return { ids, notes, width: (x1 - x0) * k, height: (y1 - y0) * k };
}

/** Turn Molfile text into a document. */
export function readMolfile(text) {
  const doc = newDoc(), { notes } = drawTable(molTable(text), doc);
  return { doc: normalize(doc), notes };
}

export default {
  id: 'molfile',
  name: 'Molfile',
  description: 'The structures only, as every chemistry program reads them (.mol). Arrows, text and colour are left out.',
  extensions: ['mol', 'sdf', 'sd'],
  read: bytes => readMolfile(new TextDecoder().decode(bytes)),
  extension: 'mol',
  type: 'chemical/x-mdl-molfile',
  options: [{ id: 'version', label: 'Version', value: 'V2000', choices: [['V2000', 'V2000 (most programs)'], ['V3000', 'V3000 (no size limit)']] }],
  write(doc, { title, version }) {
    const { part, error } = chemicalPart(doc);
    if (error) throw new Error(error);
    return (version === 'V3000' ? toMolfileV3000 : toMolfile)(part, title);
  },
};
