// The document: plain JSON, so undo, files and the clipboard all share one shape.
//
// doc = {
//   version, next (number for the next id), preset (name of the drawing style),
//   style: { bondLength, lineWidth, boldWidth, bondSpacing, hashSpacing, margin, font, fontSize,
//            showTerminalC, colorByElement, highlightStyle },
//   page: { w, h },
//   atoms:   { a1: { id, x, y, el, label, charge, circled, radical, lone, isotope, h, show, color, hl, smiles } },
//   bonds:   { b2: { id, a, b, order, type, pos, color, hl } },
//   objects: { o3: { id, type: 'text' | 'arrow' | 'shape' | 'bracket', color, hl, back, ... } },
//   rings:   { r4: { id, atoms, color } },                    filled rings
// }
//
// Lengths are in points (1/72 inch); x points right and y points down. Colours are '#rrggbb', or null for the default.
// Atoms:  el is the element, or '*' when the atom carries a group label such as CO2Me, which is then in `label`.
//         h is the number of hydrogens, or null for automatic. show writes out the C of a carbon. hl is the highlight.
//         circled draws the charge in a circle. smiles is the structure of a label that is not a standard abbreviation.
// Bonds:  a and b are atom ids; wedges start at a. type is one of BOND_TYPES. pos places the second line: 'c', 'l', 'r'
//         or null for automatic.
// Objects: back draws them behind the molecules. The settings of arrows are explained in arrow.js.
import { implicitH, overValent, parseLabel, masses, add, monoMass, readAtomText } from './chem.js';
import { parseSmiles, smilesFormula } from './smiles.js';
import { completeArrow, SHAFTS, HEADS } from './arrow.js';

/** Drawing styles. Lengths are in points; bondSpacing is a percentage of the bond length. */
export const PRESETS = {
  'ACS Document 1996': {
    bondLength: 14.4, lineWidth: 0.6, boldWidth: 2, bondSpacing: 18, hashSpacing: 2.5, margin: 1.6, font: 'Arial', fontSize: 10
  },
  'Report': { bondLength: 20, lineWidth: 0.9, boldWidth: 2.8, bondSpacing: 17, hashSpacing: 3, margin: 2, font: 'Arial', fontSize: 13 },
  'Presentation': { bondLength: 30, lineWidth: 1.6, boldWidth: 4.5, bondSpacing: 16, hashSpacing: 4.5, margin: 2.8, font: 'Arial', fontSize: 18 },
};

/** Page sizes in points. */
export const PAGES = { A4: [595.3, 841.9], Letter: [612, 792], A5: [419.5, 595.3], 'Slide 16:9': [960, 540] };
export const FONTS = ['Arial', 'Calibri', 'Cambria', 'Courier New', 'Georgia', 'Helvetica', 'Segoe UI', 'Times New Roman'];

/** An empty drawing. */
export const newDoc = (preset = 'ACS Document 1996', page = 'A4') => ({
  version: 1, next: 1, preset, style: { ...PRESETS[preset], showTerminalC: false, colorByElement: false, highlightStyle: 'outline' },
  page: { w: PAGES[page][0], h: PAGES[page][1] }, atoms: {}, bonds: {}, objects: {}, rings: {},
});

/** Add an atom and return it. `props` overrides any of the fields described above. */
export function addAtom(doc, x, y, props = {}) {
  const id = 'a' + doc.next++;
  return doc.atoms[id] = {
    x, y, el: 'C', label: null, charge: 0, circled: false, radical: 0, lone: 0, isotope: 0, h: null, show: false, color: null, hl: null, smiles: null,
    ...props, id
  };
}

/** Add a bond between two atom ids and return it. An existing bond is changed instead. */
export function addBond(doc, a, b, props = {}) {
  const old = findBond(doc, a, b);
  if (a === b) return null;
  if (old) {
    if (props.order || props.type) setBond(old, props, a);
    return old;
  }
  const id = 'b' + doc.next++;
  return doc.bonds[id] = { a, b, order: 1, type: 'plain', pos: null, color: null, hl: null, ...props, id };
}

/** Change the order or type. `from` is the atom id where a wedge should start. */
export function setBond(b, props, from) {
  Object.assign(b, { order: 1, type: 'plain', pos: null }, props);
  if (from && b.a !== from) {
    b.b = b.a;
    b.a = from;
  }
}

/** Add a caption, arrow, shape or bracket and return it. Missing arrow settings are filled in. */
export function addObject(doc, o) {
  if (o.type === 'shape' && o.kind === 'line') o = { ...o, type: 'arrow', head: 'none' }; // a line is an arrow without heads
  if (o.type === 'arrow') o = completeArrow(o);
  const id = 'o' + doc.next++;
  return doc.objects[id] = { color: null, hl: null, ...o, id };
}

export const findBond = (doc, a, b) => Object.values(doc.bonds).find(k => (k.a === a && k.b === b) || (k.a === b && k.b === a));

/** atom id -> [{ b: bond, o: other atom }] */
export function adjacency(doc) {
  const m = {};
  for (const id in doc.atoms) m[id] = [];
  for (const b of Object.values(doc.bonds)) {
    m[b.a].push({ b, o: doc.atoms[b.b] });
    m[b.b].push({ b, o: doc.atoms[b.a] });
  }
  return m;
}

/** Total bond order at an atom, given its entry from adjacency(). */
export const bondSum = nbrs => nbrs.reduce((s, n) => s + (n.b.type === 'dative' ? 0 : n.b.order), 0);

/** Hydrogens on an atom: the number the user fixed, or the automatic one. */
export const hCount = (a, nbrs) => a.el === '*' ? 0 : a.h ?? implicitH(a.el, a.charge, a.radical, bondSum(nbrs));

/** Does the atom have too many bonds? */
export const isOver = (a, nbrs) => a.el !== '*' && overValent(a.el, a.charge, bondSum(nbrs) + (a.h || 0));

/** Apply typed text to an atom: an element, or a group label such as CO2Me. */
export function setAtomText(doc, id, text) {
  const a = doc.atoms[id], r = readAtomText(text);
  Object.assign(a, r, { smiles: null });
  if (r.h !== null && r.h === implicitH(a.el, a.charge, a.radical, bondSum(adjacency(doc)[id]))) a.h = null;
}

/** The text a user would type to get this atom. */
export function atomText(a, nbrs) {
  if (a.label) return a.label;
  if (a.el === 'C' && !a.show && !a.charge) return '';
  const h = hCount(a, nbrs), q = a.charge;
  return a.el + (h ? 'H' + (h > 1 ? h : '') : '') + (q ? (q > 0 ? '+' : '-') + (Math.abs(q) > 1 ? Math.abs(q) : '') : '');
}

/* ---------- rings and ring fills ---------- */
/** Every ring without a shortcut across it (up to 11 atoms), smallest first, as atom ids in order. */
export function findRings(doc, adj = adjacency(doc)) {
  const seen = new Set(), out = [];
  for (const id in doc.atoms) {
    const nb = adj[id];
    for (let i = 0; i < nb.length; i++) for (let j = i + 1; j < nb.length; j++) {
      const path = shortestPath(adj, nb[i].o.id, nb[j].o.id, null, id);
      if (!path) continue;
      const ring = [id, ...path], key = [...ring].sort().join(), inRing = new Set(ring);
      if (seen.has(key) || ring.some(a => adj[a].filter(n => inRing.has(n.o.id)).length > 2)) continue;
      seen.add(key);
      out.push(ring);
    }
  }
  return out.sort((a, b) => a.length - b.length);
}

/** Rings lying wholly inside a set of ids. A bond borders at most two rings, which drops outer perimeters. */
export function ringsWithin(doc, ids) {
  const cover = {};
  return findRings(doc).filter(r => {
    if (!r.every(a => ids.has(a))) return false;
    const edges = r.map((a, i) => [a, r[(i + 1) % r.length]].sort().join());
    if (edges.some(e => cover[e] >= 2)) return false;
    edges.forEach(e => { cover[e] = (cover[e] || 0) + 1; });
    return true;
  });
}

/** The same ring gives the same key, wherever its list of atoms starts. */
const ringKey = atoms => [...atoms].sort().join();

/** The fill of a ring, or null. */
export const ringFill = (doc, atoms) => {
  const k = ringKey(atoms);
  return Object.values(doc.rings).find(r => ringKey(r.atoms) === k) || null;
};

/** Fill a ring with a colour; null removes the fill. */
export function fillRing(doc, atoms, color) {
  const old = ringFill(doc, atoms);
  if (!color) { if (old) delete doc.rings[old.id]; }
  else if (old) old.color = color;
  else {
    const id = 'r' + doc.next++;
    doc.rings[id] = { id, atoms: [...atoms], color };
  }
}

/** Drop fills whose ring has been opened or deleted. */
export function pruneRings(doc, adj = adjacency(doc)) {
  for (const r of Object.values(doc.rings)) if (!ringClosed(r, adj)) delete doc.rings[r.id];
}

/** Are all bonds of a filled ring still there? */
export const ringClosed = (r, adj) => r.atoms.every((a, i) => adj[a]?.some(n => n.o.id === r.atoms[(i + 1) % r.atoms.length]));

/** Connected molecules as arrays of atom ids. */
export function components(doc, adj = adjacency(doc)) {
  const seen = new Set(), out = [];
  for (const id in doc.atoms) {
    if (seen.has(id)) continue;
    const c = [id];
    seen.add(id);
    for (let i = 0; i < c.length; i++) for (const n of adj[c[i]]) if (!seen.has(n.o.id)) {
      seen.add(n.o.id);
      c.push(n.o.id);
    }
    out.push(c);
  }
  return out;
}

/** Shortest path between two atoms avoiding a bond and/or an atom (max 10 atoms). */
export function shortestPath(adj, from, to, skipBond, skipAtom) {
  const prev = { [from]: null };
  let q = [from];
  for (let d = 0; d < 10 && q.length; d++) {
    const nx = [];
    for (const v of q) for (const n of adj[v]) {
      const o = n.o.id;
      if (n.b.id === skipBond || o === skipAtom || o in prev) continue;
      prev[o] = v;
      if (o === to) {
        const p = [o];
        let c = o;
        while (prev[c]) p.push(c = prev[c]);
        return p;
      }
      nx.push(o);
    }
    q = nx;
  }
  return null;
}

/** Formula, charge and masses of the given atoms, or of the whole drawing. `unknown` lists labels without a composition. */
export function analyse(doc, ids) {
  const adj = adjacency(doc);
  const list = ids ? ids.filter(i => doc.atoms[i]) : Object.keys(doc.atoms);
  let f = {}, charge = 0, shift = 0;
  const unknown = [];
  for (const id of list) {
    const a = doc.atoms[id];
    if (a.label) {
      const p = a.smiles ? { f: smilesFormula(a.smiles, bondSum(adj[id])), charge: 0 } : parseLabel(a.label);
      if (p.f) {
        f = add(f, p.f);
        charge += p.charge;
      } else unknown.push(a.label);
    } else {
      const h = hCount(a, adj[id]);
      f = add(f, h ? add({ [a.el]: 1 }, { H: h }) : { [a.el]: 1 });
      charge += a.charge;
      if (a.isotope) shift += a.isotope - monoMass(a.el);
    }
  }
  return { f, charge, unknown, atoms: list.length, ...masses(f, charge, shift) };
}

/** Turn order-1.5 bonds into alternating double bonds (augmenting-path matching). */
export function kekulize(doc) {
  const half = Object.values(doc.bonds).filter(b => b.half);
  if (!half.length) return;
  const adj = adjacency(doc), next = {}, mate = {};
  for (const b of half) {
    (next[b.a] ||= []).push(b);
    (next[b.b] ||= []).push(b);
    delete b.half;
  }
  // Can this atom still take part in a double bond?
  const free = id => {
    const a = doc.atoms[id];
    return !adj[id].some(n => n.b.order > 1) && !(a.h > 0 && a.el !== 'C') && !(['O', 'S', 'Se'].includes(a.el) && !a.charge);
  };
  // Find a partner for this atom, moving earlier pairs along if needed.
  const grow = (id, seen) => {
    for (const b of next[id]) {
      const o = b.a === id ? b.b : b.a;
      if (seen.has(o) || !free(o)) continue;
      seen.add(o);
      if (!mate[o] || grow(mate[o][0], seen)) {
        mate[o] = [id, b];
        mate[id] = [o, b];
        return true;
      }
    }
    return false;
  };
  for (const id in next) if (!mate[id] && free(id)) grow(id, new Set([id]));
  for (const id in mate) if (mate[mate[id][0]]?.[0] === id) mate[id][1].order = 2;
}

/** Coerce anything read from a file or clipboard into a well-formed document. */
export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !raw.atoms || !raw.style) throw new Error('This file has no editable drawing in it.');
  if (raw.version > 1) throw new Error('This file was made with a newer version of ScienceVG.');
  // Readers that turn anything unexpected into a safe value.
  const num = (v, d = 0) => Number.isFinite(+v) && v !== null ? Math.max(-1e5, Math.min(1e5, +v)) : d;
  const pick = (v, l, d) => l.includes(v) ? v : d;
  const col = v => /^#[0-9a-f]{6}$/i.test(v) ? v : null;
  const str = v => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 5000) : '';
  const d = newDoc();
  const base = d.style, map = {};
  d.preset = str(raw.preset) || 'Custom';
  for (const k in base) if (k === 'highlightStyle') base[k] = pick(raw.style[k], ['outline', 'solid'], 'outline');
  else if (k === 'font') base.font = pick(raw.style.font, FONTS, 'Arial');
  else if (k === 'showTerminalC' || k === 'colorByElement') base[k] = !!raw.style[k];
  else base[k] = Math.max(0.1, num(raw.style[k], base[k]));
  d.page = { w: Math.max(72, Math.min(20000, num(raw.page?.w, 595.3))), h: Math.max(72, Math.min(20000, num(raw.page?.h, 841.9))) };
  for (const [k, a] of Object.entries(raw.atoms)) {
    const el = a.label ? '*' : implicitElement(a.el);
    map[k] = addAtom(d, num(a.x), num(a.y), {
      el, label: a.label ? str(a.label) : null, charge: Math.round(num(a.charge)), circled: !!a.circled,
      radical: Math.min(2, Math.max(0, Math.round(num(a.radical)))), lone: Math.min(4, Math.max(0, Math.round(num(a.lone)))),
      isotope: Math.max(0, Math.round(num(a.isotope))), h: a.h === null || a.h === undefined
        ? null
        : Math.max(0, Math.round(num(a.h))), show: !!a.show, color: col(a.color), hl: col(a.hl),
        smiles: a.label ? validSmiles(a.smiles) : null
    }).id;
  }
  for (const b of Object.values(raw.bonds || {})) if (map[b.a] && map[b.b])
    addBond(d, map[b.a], map[b.b], {
      order: pick(b.order, [1, 2, 3], 1), type: pick(b.type, BOND_TYPES, 'plain'), pos: pick(b.pos, ['c', 'l', 'r'], null),
      color: col(b.color), hl: col(b.hl)
    });
  for (const r of Object.values(raw.rings || {})) {
    const atoms = Array.isArray(r.atoms) ? r.atoms.map(i => map[i]) : [];
    if (atoms.length > 2 && atoms.every(Boolean) && col(r.color)) fillRing(d, atoms, col(r.color));
  }
  pruneRings(d);
  for (const o of Object.values(raw.objects || {})) {
    const c = { type: pick(o.type, ['text', 'arrow', 'shape', 'bracket'], null), color: col(o.color), hl: col(o.hl), back: !!o.back };
    if (!c.type) continue;
    if (c.type === 'text')
      Object.assign(c, {
        x: num(o.x), y: num(o.y), text: str(o.text), size: Math.max(1, num(o.size, 10)), font: pick(o.font, FONTS, 'Arial'),
        bold: !!o.bold, italic: !!o.italic, chem: !!o.chem, align: pick(o.align, ['left', 'center', 'right'], 'left')
      });
    else Object.assign(c, { x1: num(o.x1), y1: num(o.y1), x2: num(o.x2), y2: num(o.y2), w: Math.max(0.1, num(o.w, 0.6)), dash: !!o.dash });
    if (c.type === 'arrow') {
      const arrow = completeArrow(o); // turns the arrow kinds of older files into settings
      Object.assign(c, {
        shaft: pick(arrow.shaft, SHAFTS, 'single'), head: pick(arrow.head, HEADS, 'full'), tail: pick(arrow.tail, HEADS, 'none'),
        dash: !!arrow.dash, cross: !!arrow.cross, bend: num(arrow.bend)
      });
    }
    if (c.type === 'shape')
      Object.assign(c, { kind: pick(o.kind, ['rect', 'round', 'ellipse', 'line', 'path', 'image'], 'rect'), fill: col(o.fill) });
    if (c.kind === 'path') {
      if (!Array.isArray(o.pts) || o.pts.length < 8 || o.pts.length > 20000 || o.pts.length % 6 !== 2) continue;
      Object.assign(c, { pts: o.pts.map(v => num(v)), closed: !!o.closed, head: pick(o.head, [1, 2], 0), tail: pick(o.tail, [1, 2], 0) });
    }
    if (c.kind === 'image') {
      if (!/^p[0-9a-z]+$/.test(o.img)) continue;
      c.img = o.img;
    }
    if (c.type === 'bracket') Object.assign(c, { kind: pick(o.kind, ['square', 'round', 'curly'], 'square'), sub: str(o.sub), sup: str(o.sup) });
    addObject(d, c);
  }
  return d;
}

/** A custom abbreviation carries its own structure; keep it only if it can be read. */
function validSmiles(s) {
  if (typeof s !== 'string' || s.length > 1000) return null;
  try {
    parseSmiles(s);
    return s;
  } catch { return null; }
}

/** A known element symbol; anything else becomes carbon. */
const implicitElement = el => readAtomText(String(el || 'C')).el.replace('*', 'C');
export const BOND_TYPES = ['plain', 'wedge', 'hash', 'hollow', 'bold', 'dash', 'wavy', 'dative', 'cross'];

/** Atoms the structure check should flag: too many bonds, or a label it cannot read. */
export function problems(doc) {
  const adj = adjacency(doc);
  return Object.values(doc.atoms).filter(a => a.label ? !a.smiles && !parseLabel(a.label).ok : isOver(a, adj[a.id]));
}
