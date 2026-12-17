// SMILES: a compact text notation for molecules, used by the abbreviations/ folder.
// Example: "*C(=O)OC(C)(C)C" is Boc, where * marks where it attaches to the rest of the molecule.
// Supported: elements, [brackets], charges, branches, rings and lowercase aromatic atoms.
// Not supported: stereochemistry (marks are ignored) and several molecules in one string.
import { ELEMENTS, implicitH, add } from './chem.js';

const BOND_ORDER = { '-': 1, '=': 2, '#': 3, ':': 1.5, '/': 1, '\\': 1 };
const BRACKET = /^\[(\d*)([A-Z][a-z]?|[cnops]|\*)@{0,2}(?:H(\d*))?([+-]\d*|\++|-+)?\]/;
const ORGANIC = /^(Cl|Br|[BCNOPSFI]|[cnops]|\*)/; // atoms that may be written without brackets

/**
 * Read a SMILES string into a plain graph:
 *   atoms: [{ el, charge, isotope, h, aromatic }]   h is null when hydrogens are implied
 *   bonds: [{ a, b, order }]                        a and b are positions in `atoms`; order 1.5 is aromatic
 */
export function parseSmiles(text) {
  const atoms = [], bonds = [], branches = [], openRings = {};
  let previous = null, order = null, i = 0;
  const fail = why => { throw new Error(`Cannot read the SMILES "${text}": ${why}.`); };
  const join = (a, b, given) => {
    const aromatic = atoms[a].aromatic && atoms[b].aromatic;
    bonds.push({ a, b, order: given ?? (aromatic ? 1.5 : 1) });
  };
  const addAtom = (symbol, extra = {}) => {
    const aromatic = /^[a-z]/.test(symbol), el = aromatic ? symbol.toUpperCase() : symbol;
    if (el !== '*' && !ELEMENTS[el]) fail(`unknown element ${el}`);
    atoms.push({ el, charge: 0, isotope: 0, h: null, aromatic, ...extra });
    if (previous !== null) join(previous, atoms.length - 1, order);
    previous = atoms.length - 1;
    order = null;
  };
  const ringMark = label => {
    const open = openRings[label];
    if (previous === null) fail('a ring number has no atom');
    if (open) { join(open.atom, previous, order ?? open.order); delete openRings[label]; }
    else openRings[label] = { atom: previous, order };
    order = null;
  };

  while (i < text.length) {
    const rest = text.slice(i), c = rest[0];
    let m;
    if (c === '(') { branches.push(previous); i++; }
    else if (c === ')') { if (!branches.length) fail('unbalanced brackets'); previous = branches.pop(); i++; }
    else if (c in BOND_ORDER) { order = BOND_ORDER[c]; i++; }
    else if ((m = rest.match(/^%(\d\d)/)) || (m = rest.match(/^(\d)/))) { ringMark(m[1]); i += m[0].length; }
    else if ((m = rest.match(BRACKET))) {
      const [all, isotope, symbol, h, sign = ''] = m;
      const size = /\d/.test(sign) ? +sign.slice(1) : sign.length;
      addAtom(symbol, { isotope: +isotope || 0, h: h === undefined ? 0 : +(h || 1), charge: sign[0] === '-' ? -size : size });
      i += all.length;
    }
    else if ((m = rest.match(ORGANIC))) { addAtom(m[0]); i += m[0].length; }
    else fail(`unexpected "${c}"`);
  }
  if (branches.length) fail('unbalanced brackets');
  if (Object.keys(openRings).length) fail('a ring is not closed');
  if (!atoms.length) fail('it is empty');
  return { atoms, bonds };
}

/** Split off the attachment point: { atoms, bonds, root } where `root` is the atom next to the *. */
export function parseFragment(text) {
  const g = parseSmiles(text), star = g.atoms.findIndex(a => a.el === '*');
  const links = g.bonds.filter(b => b.a === star || b.b === star);
  if (star < 0 || g.atoms.filter(a => a.el === '*').length > 1 || links.length !== 1) throw new Error(`"${text}" needs exactly one attachment point, written as *.`);
  const shift = i => i > star ? i - 1 : i;
  return {
    atoms: g.atoms.filter((_, i) => i !== star),
    bonds: g.bonds.filter(b => b !== links[0]).map(b => ({ ...b, a: shift(b.a), b: shift(b.b) })),
    root: shift(links[0].a === star ? links[0].b : links[0].a),
  };
}

/** Composition of a fragment. `outside` is how many bonds its first atom makes to the rest of the molecule. */
export function smilesFormula(text, outside = 1) {
  const { atoms, bonds, root } = parseFragment(text);
  return atoms.reduce((total, atom, i) => {
    // Aromatic atoms count 3 for two ring bonds, 4.5 -> 4 for three.
    const ring = bonds.filter(b => b.order === 1.5 && (b.a === i || b.b === i)).length;
    const other = bonds.filter(b => b.order !== 1.5 && (b.a === i || b.b === i)).reduce((s, b) => s + b.order, 0);
    const aromatic = !ring ? 0 : ['O', 'S'].includes(atom.el) || atom.h > 0 ? ring : ring + 1;
    const h = atom.h ?? implicitH(atom.el, atom.charge, 0, other + aromatic + (i === root ? outside : 0));
    return add(add(total, { [atom.el]: 1 }), h ? { H: h } : {});
  }, {});
}

/** Write a graph as SMILES, starting with the attachment point. Bonds must be single, double or triple. */
export function writeSmiles({ atoms, bonds, root }) {
  const links = atoms.map((_, i) => bonds.filter(b => b.a === i || b.b === i).map(b => ({ to: b.a === i ? b.b : b.a, b })));
  const SYMBOL = { 1: '', 2: '=', 3: '#' }, seen = new Set(), used = new Set(), closures = atoms.map(() => []);
  let rings = 0;
  // First pass: find the bonds that close a ring and number them.
  const explore = i => {
    seen.add(i);
    for (const { to, b } of links[i]) {
      if (used.has(b)) continue;
      used.add(b);
      if (!seen.has(to)) { b.tree = i; explore(to); continue; }
      const n = ++rings, mark = n > 9 ? '%' + n : String(n);
      closures[i].push(SYMBOL[b.order] + mark); closures[to].push(SYMBOL[b.order] + mark);
    }
  };
  // Second pass: write the atoms, with every branch but the last in brackets.
  const name = a => a.charge || a.isotope || a.h !== null || !/^(Cl|Br|[BCNOPSFI])$/.test(a.el)
    ? `[${a.isotope || ''}${a.el}${a.h ? 'H' + (a.h > 1 ? a.h : '') : ''}${a.charge ? (a.charge > 0 ? '+' : '-') + (Math.abs(a.charge) > 1 ? Math.abs(a.charge) : '') : ''}]` : a.el;
  const write = i => {
    const next = links[i].filter(l => l.b.tree === i).map(l => SYMBOL[l.b.order] + write(l.to));
    return name(atoms[i]) + closures[i].join('') + next.map((s, k) => k < next.length - 1 ? `(${s})` : s).join('');
  };
  explore(root);
  const out = '*' + write(root);
  for (const b of bonds) delete b.tree;
  return out;
}
