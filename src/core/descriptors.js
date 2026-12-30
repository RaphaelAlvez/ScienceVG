// Text descriptions of drawn structures for other programs: SMILES (with stereo from wedges and double bonds),
// Molfile V2000, molecular formula and masses.
import { adjacency, components, hCount, bondSum, analyse } from './model.js';
import { implicitH, hillText } from './chem.js';
import { extract } from './edit.js';
import { expandAtom } from './abbreviations.js';

/** A copy of the selection (all atoms when `ids` is null) with every group label drawn out, or { error }. */
export function chemicalPart(doc, ids = null) {
  const atoms = ids ? [...ids].filter(i => doc.atoms[i]) : Object.keys(doc.atoms);
  if (!atoms.length) return { error: 'Draw or select a structure first.' };
  const part = extract(doc, new Set(atoms));
  for (const b of Object.values(part.bonds)) if (b.type === 'dot') delete part.bonds[b.id]; // hydrogen and partial bonds are not bonds here
  for (const a of Object.values(part.atoms)) if (a.centre) { // a bond to the middle of a ring is not a real bond
    delete part.atoms[a.id];
    for (const b of Object.values(part.bonds)) if (b.a === a.id || b.b === a.id) delete part.bonds[b.id];
  }
  for (const a of Object.values(part.atoms)) {
    if (a.el !== '*' || a.attach || !a.label) continue;
    if (!expandAtom(part, a.id)) return { error: `ScienceVG cannot read the group "${a.label}". Draw it out first.` };
  }
  return { part };
}

// Bonds as SMILES writes them. Dative and special bonds count as single bonds; a bond with order 1.5 as aromatic.
const orderOf = b => (['plain', 'wedge', 'hash', 'bold', 'hollow', 'wavy', 'cross'].includes(b.type) ? b.order : 1);
const SYMBOL = { 1: '', 1.5: ':', 2: '=', 3: '#', 4: '$' };
const ORGANIC = /^(B|C|N|O|P|S|F|Cl|Br|I)$/;

/** Is this atom written plainly (C, N, Cl...) or does it need brackets ([NH4+], [13C], [Na])? */
function bracketed(a, h, nbrs) {
  if (a.el === '*') return false;
  if (!ORGANIC.test(a.el) || a.charge || a.isotope || a.radical) return true;
  return h !== implicitH(a.el, 0, 0, bondSum(nbrs.map(n => ({ b: { type: 'plain', order: orderOf(n.b) } }))));
}

/** The 3D-ish direction from an atom to a neighbour: wedges come out of the page, hashes go behind it. */
function direction(c, n, b) {
  const dx = n.x - c.x, dy = c.y - n.y, d = Math.hypot(dx, dy) || 1;
  const z = b.a === c.id ? (b.type === 'wedge' ? 1 : b.type === 'hash' ? -1 : 0) : 0;
  return [dx / d, dy / d, z];
}
const minus = (p, q) => p.map((v, i) => v - q[i]);
const crossV = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/**
 * '@' or '@@' for a stereocentre whose neighbours are written in `order` (ids, 'H' for its hydrogen), or ''.
 * '@': seen from the first neighbour, the others go anticlockwise.
 */
function chirality(doc, c, order, links) {
  if (!links.some(l => l.b.a === c.id && (l.b.type === 'wedge' || l.b.type === 'hash'))) return '';
  if (order.length !== 4 || links.some(l => orderOf(l.b) !== 1)) return '';
  return handedness(c, order, links);
}
/** Which way round the four neighbours of an atom go as drawn: '@', '@@', or '' when the drawing does not say. 'H' may also be a lone pair. */
export function handedness(c, order, links) {
  const v = {};
  for (const l of links) v[l.o.id] = direction(c, l.o, l.b);
  if (order.includes('H')) { // the hydrogen points away from the others
    const s = links.map(l => v[l.o.id]).reduce((p, q) => p.map((x, i) => x + q[i]), [0, 0, 0]);
    v.H = [-s[0], -s[1], -s[2]];
    if (Math.hypot(...v.H) < 1e-6) return '';
  }
  const [p0, p1, p2, p3] = order.map(k => v[k]);
  // volume of the neighbours: its sign says which way round they go
  const t = dot(minus(p1, p0), crossV(minus(p2, p0), minus(p3, p0)));
  if (Math.abs(t) < 1e-6) return '';
  return t > 0 ? '@@' : '@';
}

/** For double bonds with a defined geometry: which single bonds next to them get / or \, as up (+1) or down (-1) from their lower id to the higher. */
function doubleBondMarks(doc, adj, ringBonds) {
  const constraints = []; // [bond1, sign1, bond2, sign2, cis]: s1·dir(b1) and s2·dir(b2) must be equal for cis
  for (const b of Object.values(doc.bonds)) {
    if (orderOf(b) !== 2 || b.type === 'cross' || ringBonds.has(b.id)) continue;
    const A = doc.atoms[b.a], B = doc.atoms[b.b];
    const xs = adj[A.id].filter(n => n.b !== b && orderOf(n.b) === 1 && !ringBonds.has(n.b.id)), ys = adj[B.id].filter(n => n.b !== b && orderOf(n.b) === 1 && !ringBonds.has(n.b.id));
    if (!xs.length || !ys.length || adj[A.id].length > 3 || adj[B.id].length > 3) continue;
    if (xs.some(n => n.b.type === 'wavy') || ys.some(n => n.b.type === 'wavy')) continue; // either geometry
    const ux = B.x - A.x, uy = B.y - A.y, side = (p, o) => Math.sign(ux * (o.y - p.y) - uy * (o.x - p.x));
    const sx = side(A, xs[0].o), sy = side(B, ys[0].o);
    if (!sx || !sy) continue; // drawn in a line: no geometry to read
    if (xs.length === 2 && side(A, xs[1].o) === sx) continue;
    if (ys.length === 2 && side(B, ys[1].o) === sy) continue;
    // s(A→X): +1 when the bond goes up from A to X
    const sign = (from, to) => (from < to ? 1 : -1);
    constraints.push([xs[0].b.id, sign(A.id, xs[0].o.id), ys[0].b.id, sign(B.id, ys[0].o.id), sx === sy]);
    if (xs[1]) constraints.push([xs[0].b.id, sign(A.id, xs[0].o.id), xs[1].b.id, sign(A.id, xs[1].o.id), false]);
    if (ys[1]) constraints.push([ys[0].b.id, sign(B.id, ys[0].o.id), ys[1].b.id, sign(B.id, ys[1].o.id), false]);
  }
  // Give each bond a direction so that every rule holds; where they disagree, the later double bond loses its marks.
  const value = new Map();
  const edges = new Map();
  for (const [b1, s1, b2, s2, same] of constraints) {
    const rel = s1 * s2 * (same ? 1 : -1); // dir(b2) = rel · dir(b1)
    (edges.get(b1) || edges.set(b1, []).get(b1)).push([b2, rel]);
    (edges.get(b2) || edges.set(b2, []).get(b2)).push([b1, rel]);
  }
  for (const start of edges.keys()) {
    if (value.has(start)) continue;
    value.set(start, 1);
    const queue = [start];
    while (queue.length) {
      const b = queue.shift();
      for (const [o, rel] of edges.get(b)) {
        const want = value.get(b) * rel;
        if (!value.has(o)) { value.set(o, want); queue.push(o); }
        else if (value.get(o) !== want) value.set(o, 0); // contradicts: leave this one unmarked
      }
    }
  }
  return value;
}

/** SMILES of the drawn structure: one per molecule, joined by dots. `part` comes from chemicalPart. */
export function toSmiles(part) {
  const adj = adjacency(part), rings = new Set();
  // bonds in rings: those whose removal leaves both ends connected
  for (const b of Object.values(part.bonds)) {
    const seen = new Set([b.a]), queue = [b.a];
    while (queue.length) for (const n of adj[queue.shift()]) if (n.b !== b && !seen.has(n.o.id)) { seen.add(n.o.id); queue.push(n.o.id); }
    if (seen.has(b.b)) rings.add(b.id);
  }
  const marks = doubleBondMarks(part, adj, rings);
  const out = [];
  for (const molecule of components(part, adj)) {
    // start at an atom with few neighbours, so the SMILES reads along the main chain
    const start = [...molecule].sort((p, q) => adj[p].length - adj[q].length || (part.atoms[p].el === 'C' ? -1 : 0) - (part.atoms[q].el === 'C' ? -1 : 0))[0];
    const parent = {}, children = {}, closures = {}, seen = new Set(), used = new Set();
    let next = 1;
    const explore = i => {
      seen.add(i);
      children[i] = [];
      closures[i] ||= [];
      for (const n of adj[i]) {
        if (used.has(n.b.id)) continue;
        used.add(n.b.id);
        if (!seen.has(n.o.id)) { parent[n.o.id] = { id: i, b: n.b }; children[i].push(n); explore(n.o.id); }
        else { // a ring closes here
          const digit = next++;
          closures[n.o.id].push({ digit, b: n.b, to: i, open: true });
          closures[i].push({ digit, b: n.b, to: n.o.id, open: false });
        }
      }
    };
    explore(start);
    // Ring numbers are written where the ring opens (first visited atom) and where it closes.
    const bondText = (b, from, to) => {
      const m = marks.get(b.id);
      if (m && orderOf(b) === 1) return (m * (from < to ? 1 : -1)) > 0 ? '/' : '\\';
      return SYMBOL[orderOf(b)] ?? '';
    };
    const digitText = d => (d > 9 ? '%' + d : String(d));
    const write = i => {
      const a = part.atoms[i], h = a.el === '*' ? 0 : hCount(a, adj[i]), kids = children[i];
      const opening = closures[i]; // in the order they are written
      const order = [...(parent[i] ? [parent[i].id] : []), ...(h === 1 ? ['H'] : []), ...opening.map(c => c.to), ...kids.map(k => k.o.id)];
      const chiral = h <= 1 ? chirality(part, a, order, adj[i]) : '';
      let text;
      if (a.el === '*') text = '*';
      else if (chiral || bracketed(a, h, adj[i])) {
        const q = a.charge;
        text = `[${a.isotope || ''}${a.el}${chiral}${h ? 'H' + (h > 1 ? h : '') : ''}${q ? (q > 0 ? '+' : '-') + (Math.abs(q) > 1 ? Math.abs(q) : '') : ''}]`;
      } else text = a.el;
      text += opening.map(c => (c.open ? bondText(c.b, i, c.to) : '') + digitText(c.digit)).join('');
      const branches = kids.map(k => bondText(k.b, i, k.o.id) + write(k.o.id));
      return text + branches.map((s, k) => (k < branches.length - 1 ? `(${s})` : s)).join('');
    };
    // closures are found while exploring; the atom visited first opens the ring: put opening ones in the order they are met
    for (const i of Object.keys(closures)) closures[i].sort((p, q) => p.digit - q.digit);
    out.push(write(start));
  }
  return out.join('.');
}

/** A V2000 Molfile, with stereo bonds, charges, isotopes and radicals. `part` comes from chemicalPart. */
export function toMolfile(part, title = '') {
  const atoms = Object.values(part.atoms), index = new Map(atoms.map((a, i) => [a.id, i + 1]));
  const bonds = Object.values(part.bonds), L = part.style.bondLength || 14.4;
  const pad = (v, n) => String(v).padStart(n);
  const props = [];
  const charges = atoms.filter(a => a.charge).map(a => pad(index.get(a.id), 4) + pad(a.charge, 4));
  const isotopes = atoms.filter(a => a.isotope).map(a => pad(index.get(a.id), 4) + pad(a.isotope, 4));
  const radicals = atoms.filter(a => a.radical).map(a => pad(index.get(a.id), 4) + pad(a.radical === 2 ? 1 : 2, 4)); // 2 = doublet
  for (const [tag, list] of [['CHG', charges], ['ISO', isotopes], ['RAD', radicals]])
    for (let i = 0; i < list.length; i += 8) props.push(`M  ${tag}${pad(list.slice(i, i + 8).length, 3)}${list.slice(i, i + 8).join('')}`);
  const stereo = b => ({ wedge: 1, hash: 6, wavy: 4, cross: 3 }[b.type] || 0);
  return [title, '  ScienceVG', '', `${pad(atoms.length, 3)}${pad(bonds.length, 3)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map(a => `${(a.x / L * 1.5).toFixed(4).padStart(10)}${(-a.y / L * 1.5).toFixed(4).padStart(10)}    0.0000 ${(a.el === '*' ? 'R#' : a.el).padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(b => `${pad(index.get(b.a), 3)}${pad(index.get(b.b), 3)}${pad(orderOf(b) === 1.5 ? 4 : Math.min(3, orderOf(b)), 3)}${pad(stereo(b), 3)}`),
    ...props, 'M  END'].join('\n');
}

/**
 * A V3000 Molfile. The same chemistry as toMolfile, in the newer block form, which has no 999-atom limit
 * and writes charges, isotopes and radicals on the atom line instead of in a property block.
 */
export function toMolfileV3000(part, title = '') {
  const atoms = Object.values(part.atoms), index = new Map(atoms.map((a, i) => [a.id, i + 1]));
  const bonds = Object.values(part.bonds), L = part.style.bondLength || 14.4;
  const cfg = b => ({ wedge: 1, wavy: 2, hash: 3 }[b.type] || 0);
  const atomLine = a => `M  V30 ${index.get(a.id)} ${a.el === '*' ? 'R#' : a.el}`
    + ` ${(a.x / L * 1.5).toFixed(4)} ${(-a.y / L * 1.5).toFixed(4)} 0 0`
    + (a.charge ? ` CHG=${a.charge}` : '') + (a.isotope ? ` MASS=${a.isotope}` : '')
    + (a.radical ? ` RAD=${a.radical === 2 ? 1 : 2}` : '');
  const bondLine = (b, i) => `M  V30 ${i + 1} ${orderOf(b) === 1.5 ? 4 : Math.min(3, orderOf(b))} ${index.get(b.a)} ${index.get(b.b)}`
    + (cfg(b) ? ` CFG=${cfg(b)}` : '');
  return [title, '  ScienceVG', '', '  0  0  0  0  0  0  0  0  0  0999 V3000',
    'M  V30 BEGIN CTAB', `M  V30 COUNTS ${atoms.length} ${bonds.length} 0 0 0`,
    'M  V30 BEGIN ATOM', ...atoms.map(atomLine), 'M  V30 END ATOM',
    ...(bonds.length ? ['M  V30 BEGIN BOND', ...bonds.map(bondLine), 'M  V30 END BOND'] : []),
    'M  V30 END CTAB', 'M  END'].join('\n');
}

/** Formula and masses of the drawn structure: { formula, weight, exact }. */
export function formulaOf(doc, ids = null) {
  const r = analyse(doc, ids ? [...ids] : null);
  if (r.unknown.length) return { error: `ScienceVG cannot read the group "${r.unknown[0]}".` };
  const q = r.charge;
  return { formula: hillText(r.f) + (q ? (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−') : ''), weight: r.mw, exact: r.exact };
}
