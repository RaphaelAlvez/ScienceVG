// The document: plain JSON, so undo, files and the clipboard all share one shape.
//
// doc = {
//   version, next (number for the next id), preset (name of the drawing style),
//   style: { bondLength, lineWidth, boldWidth, bondSpacing, hashSpacing, margin, font, fontSize,
//            showTerminalC, linearC ('C' or 'dot': how carbons in C=C=C and ethane are shown), highlightStyle },
//   page: { w, h, count },  count pages of w × h, one below the other with PAGE_GAP between them
//   atoms:   { a1: { id, x, y, el, label, charge, circled, radical, lone, isotope, h, show, color, hl, smiles } },
//   bonds:   { b2: { id, a, b, order, type, pos, color, hl, pin } },
//   objects: { o3: { id, type: 'text' | 'arrow' | 'shape' | 'bracket', color, hl, back, ... } },
//   rings:   { r4: { id, atoms, color, circle, open } },      filled rings, aromatic circles and curves (open: along a path)
// }
//
// Lengths are in points (1/72 inch); x points right and y points down. Colours are '#rrggbb', or null for the default.
// Atoms:  el is the element, or '*' when the atom carries a group label such as CO2Me, which is then in `label`.
//         h is the number of hydrogens, or null for automatic. show writes out the C of a carbon. hl is the highlight.
//         circled draws the charge in a circle. smiles is the structure of a label that is not a standard abbreviation.
// Bonds:  a and b are atom ids; wedges start at a. type is one of BOND_TYPES. pos places the second line: 'c', 'l', 'r'
//         or null for automatic. pin: { atomId: letter } makes the bond leave a label at that letter (counted in the
//         label as written), as in a linker drawn as -Linker-.
// More on atoms: show may be 'dot' (a carbon drawn as a dot). ox is an oxidation number in Roman numerals, written raised.
//         brackets writes an isotope in brackets, [13C]. centre lists the atoms whose middle this atom marks: a bond to
//         it points at a ring or bond (η bonds, or a substituent at any position of a ring). It is not part of the formula.
// Atoms and objects with the same `group` are selected and moved together.
// Objects: back draws them behind the molecules. The settings of arrows are explained in arrow.js.
// Captions: x is the left edge, middle or right edge, depending on align. With a width the text is wrapped, otherwise it is null.
//         on is the id of an atom or arrow that the caption belongs to: it moves, is copied and is deleted with it.
//         Marks for formatting a part of the text are explained in caption.js.
import { elementColor, implicitH, overValent, parseLabel, masses, add, monoMass, readAtomText, GENERIC_NAMES, VALENCE } from './chem.js';
import { parseSmiles, smilesFormula } from './smiles.js';
import { completeArrow, SHAFTS, HEADS } from './arrow.js';
import { cleanEdits } from './picture-edits.js';
import { TABLE_RULES, ALIGNMENTS, CELL_LOOKS, SIDES, MAX_COLS, MAX_ROWS, fixBox } from './table.js';

/** Drawing styles. Lengths are in points; bondSpacing is a percentage of the bond length. */
export const PRESETS = {
  'ACS Document 1996': {
    bondLength: 14.4, lineWidth: 0.6, boldWidth: 2, bondSpacing: 18, hashSpacing: 2.5, margin: 1.6, font: 'Arial', fontSize: 10
  },
  'Report': { bondLength: 20, lineWidth: 0.9, boldWidth: 2.8, bondSpacing: 17, hashSpacing: 3, margin: 2, font: 'Arial', fontSize: 13 },
  'Presentation': { bondLength: 30, lineWidth: 1.6, boldWidth: 4.5, bondSpacing: 16, hashSpacing: 4.5, margin: 2.8, font: 'Arial', fontSize: 18 },
};

/** Space between pages, in points. */
export const PAGE_GAP = 24;
/** The top of a page (counted from 0), and the height of all pages together. */
export const pageTop = (doc, i) => i * (doc.page.h + PAGE_GAP);
export const pagesHeight = doc => doc.page.count * doc.page.h + (doc.page.count - 1) * PAGE_GAP;
/** Which page a height is on, counted from 0. */
export const pageAt = (doc, y) => Math.max(0, Math.min(doc.page.count - 1, Math.floor(y / (doc.page.h + PAGE_GAP))));

/** Page sizes in points. */
export const PAGES = { A4: [595.3, 841.9], Letter: [612, 792], A5: [419.5, 595.3], 'Slide 16:9': [960, 540] };
export const FONTS = ['Arial', 'Calibri', 'Cambria', 'Courier New', 'Georgia', 'Helvetica', 'Segoe UI', 'Times New Roman'];

/** An empty drawing. */
export const newDoc = (preset = 'ACS Document 1996', page = 'A4') => ({
  version: 1, next: 1, preset, style: { ...PRESETS[preset], showTerminalC: false, linearC: 'C', highlightStyle: 'outline' },
  page: { w: PAGES[page][0], h: PAGES[page][1], count: 1 }, atoms: {}, bonds: {}, objects: {}, rings: {},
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

/** The orbital shapes. Each is drawn along its own direction (`turn`, degrees clockwise), unlike the other shapes. */
export const ORBITALS = ['orb-s', 'orb-p', 'orb-sp3', 'orb-lobe', 'orb-d', 'orb-dz2'];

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
export const bondSum = nbrs => nbrs.reduce((s, n) => s + (n.b.type === 'dative' || n.b.type === 'dot' ? 0 : n.b.order), 0);

/** Hydrogens on an atom: the number the user fixed, or the automatic one. */
// A dot, lone pair or charge sits at an angle (degrees), or at an offset { x, y } from its atom when placed freely.
const okSpot = s => Number.isFinite(s) || (s && Number.isFinite(s.x) && Number.isFinite(s.y) && Math.hypot(s.x, s.y) < 500);
const cleanSpot = s => Number.isFinite(s) ? Math.round(s * 10) / 10 : { x: s.x, y: s.y };

export const hCount = (a, nbrs) => a.el === '*' || a.attach || a.centre ? 0 : a.h ?? implicitH(a.el, a.charge, a.radical, bondSum(nbrs));

/** Does the atom have too many bonds? */
export const isOver = (a, nbrs) => a.el !== '*' && !a.centre && overValent(a.el, a.charge, bondSum(nbrs) + (a.h || 0));

/**
 * Data a plugin keeps on an object, such as { tlc: { role: 'spot', rf: 0.4 } }: plain JSON of at most 4000 characters.
 * Objects may also have `link`, the id of the object they belong to, which stays right when ids are made new.
 */
function plainData(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  try { const s = JSON.stringify(v); return s.length <= 4000 ? JSON.parse(s) : null; } catch { return null; }
}

/** Apply typed text to an atom: an element, or a group label such as CO2Me. */
export function setAtomText(doc, id, text) {
  const a = doc.atoms[id], r = readAtomText(text);
  Object.assign(a, r, { smiles: null });
  delete a.attach; // typing an element or label ends an attachment point
  if (r.h !== null && r.h === implicitH(a.el, a.charge, a.radical, bondSum(adjacency(doc)[id]))) a.h = null;
}

/** The text a user would type to get this atom. */
export function atomText(a, nbrs) {
  if (a.label) return a.label;
  if (a.el === 'C' && !a.show && !a.charge && !a.isotope && !a.ox) return '';
  const h = hCount(a, nbrs), q = a.charge, mass = a.isotope ? (a.brackets ? `[${a.isotope}${a.el}]` : a.isotope + a.el) : a.el;
  return mass + (a.ox ? `^${a.ox}` : '') + (h ? 'H' + (h > 1 ? h : '') : '') + (q ? (q > 0 ? '+' : '-') + (Math.abs(q) > 1 ? Math.abs(q) : '') : '');
}

/** Every colour used in the drawing, most used first. */
export function documentColors(doc) {
  const count = new Map(), add = c => c && count.set(c.toLowerCase(), (count.get(c.toLowerCase()) || 0) + 1);
  for (const x of [...Object.values(doc.atoms), ...Object.values(doc.bonds), ...Object.values(doc.objects), ...Object.values(doc.rings)]) { add(x.color); add(x.hl); add(x.fill); }
  count.delete('#000000');
  return [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/* ---------- rings and ring fills ---------- */
/** Every ring without a shortcut across it (up to 23 atoms), smallest first, as atom ids in order. */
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
export function fillRing(doc, atoms, color) { markRing(doc, atoms, { color: color || null }); }

/**
 * Change what is drawn in a ring, or along an open path of atoms: { color, circle, open }.
 * The entry goes when it has nothing left to draw.
 */
export function markRing(doc, atoms, change) {
  let r = ringFill(doc, atoms);
  if (!r) {
    const id = 'r' + doc.next++;
    r = doc.rings[id] = { id, atoms: [...atoms], color: null };
  }
  Object.assign(r, change);
  if (!r.circle) delete r.circle;
  if (!r.open) delete r.open;
  if (!r.color && !r.circle) delete doc.rings[r.id];
  return doc.rings[r.id] || null;
}

/** Drop fills whose ring has been opened or deleted. */
/**
 * Keep each centre atom (see atom.centre) in the middle of the atoms it marks. One whose atoms are gone goes too,
 * with its bonds.
 */
export function placeCentres(doc) {
  for (const a of Object.values(doc.atoms)) {
    if (!a.centre) continue;
    const on = a.centre.map(i => doc.atoms[i]).filter(Boolean);
    if (on.length < 2) {
      delete doc.atoms[a.id];
      for (const b of Object.values(doc.bonds)) if (b.a === a.id || b.b === a.id) delete doc.bonds[b.id];
      continue;
    }
    a.x = on.reduce((s, p) => s + p.x, 0) / on.length;
    a.y = on.reduce((s, p) => s + p.y, 0) / on.length;
  }
}
/** Make an atom that marks the middle of these atoms (a ring, a bond or a delocalized row), or find the one there is. */
export function centreAtom(doc, atoms) {
  const key = [...atoms].sort().join();
  const old = Object.values(doc.atoms).find(a => a.centre && [...a.centre].sort().join() === key);
  if (old) return old;
  const a = addAtom(doc, 0, 0);
  a.centre = [...atoms];
  placeCentres(doc);
  return a;
}

export function pruneRings(doc, adj = adjacency(doc)) {
  for (const r of Object.values(doc.rings)) if (!ringClosed(r, adj)) delete doc.rings[r.id];
}

/** An orbital can be hooked onto an atom; it then follows the atom and goes when the atom goes. */
export const canCarryOrbital = (doc, id) => !!doc.atoms[id];
/** Captions can belong to atoms and arrows. */
export const canCarryText = (doc, id) => !!doc.atoms[id] || doc.objects[id]?.type === 'arrow';
/** The captions that belong to any of these ids. */
export const captionsOn = (doc, ids) => Object.values(doc.objects).filter(o => o.on && ids.has(o.on));
/** Delete captions whose atom or arrow is gone. */
export function pruneCaptions(doc) {
  for (const o of Object.values(doc.objects)) if (o.on && !canCarryText(doc, o.on)) delete doc.objects[o.id];
}

/** Are all bonds of a filled ring still there? */
export const ringClosed = (r, adj) => r.atoms.every((a, i) => (r.open && i === r.atoms.length - 1) || adj[a]?.some(n => n.o.id === r.atoms[(i + 1) % r.atoms.length]));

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
  for (let d = 0; d < 22 && q.length; d++) {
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
  let f = {}, charge = 0, shift = 0, lessH = 0;
  const unknown = [];
  for (const id of list) {
    const a = doc.atoms[id];
    if (a.centre) { // a substituent at any position takes the place of one hydrogen of the ring; an η bond to a metal does not
      const subs = adj[id].filter(n => n.o.el === '*' || VALENCE[n.o.el]).length;
      if (subs && a.centre.some(i => list.includes(i))) lessH += subs;
      continue;
    }
    if (a.attach) continue; // where the group is attached to something not drawn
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
  if (lessH && f.H) f.H = Math.max(0, f.H - lessH);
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
    if (['N', 'P', 'As', 'B'].includes(a.el) && !a.charge && adj[id].length > 2) return false; // all its bonds are in use, as at N-methyl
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
/** How single cells, whole rows ("3,*") and whole columns ("*,2") are to look, kept only where they still fit. */
function cellLooks(raw, rows, cols) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [key, one] of Object.entries(raw)) {
    const [r, c] = String(key).split(',');
    const fits = (v, n) => v === '*' || (Number(v) >= 0 && Number(v) < n);
    if (!fits(r, rows) || !fits(c, cols) || !one || typeof one !== 'object') continue;
    const kept = {};
    for (const what of CELL_LOOKS) {
      if (one[what] === undefined) continue;
      if (what === 'align') { if (ALIGNMENTS.includes(one[what])) kept.align = one[what]; }
      else if (what === 'edges') { const e = [...new Set(String(one[what]).split(''))].filter(s => SIDES.includes(s)).join(''); if (e) kept.edges = e; }
      else if (what === 'bold' || what === 'italic' || what === 'underline' || what === 'strike' || what === 'heavy') kept[what] = one[what] === true;
      else if (typeof one[what] === 'string' && /^#[0-9a-f]{3,8}$/i.test(one[what])) kept[what] = one[what];
    }
    if (Object.keys(kept).length) out[`${r},${c}`] = kept;
  }
  return out;
}

/** The drawings in a table's cells: each is a whole document, kept only where there is a cell to hold it. */
function cellParts(raw, rows, cols) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [key, part] of Object.entries(raw)) {
    const [r, c] = String(key).split(',').map(Number);
    if (!(r >= 0 && r < rows && c >= 0 && c < cols) || !part || typeof part !== 'object') continue;
    const doc = normalize(part);
    for (const o of Object.values(doc.objects)) if (o.type === 'table') delete doc.objects[o.id]; // no table inside a table
    if (Object.keys(doc.atoms).length || Object.keys(doc.objects).length) out[`${r},${c}`] = doc;
  }
  return out;
}

export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !raw.atoms || !raw.style) throw new Error('This file has no editable drawing in it.');
  if (raw.version > 1) throw new Error('This file was made with a newer version of ScienceVG.');
  // Readers that turn anything unexpected into a safe value.
  const num = (v, d = 0) => Number.isFinite(+v) && v !== null ? Math.max(-1e5, Math.min(1e5, +v)) : d;
  const pick = (v, l, d) => l.includes(v) ? v : d;
  const col = v => /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v : null; // the last two digits, if any, are the opacity
  const str = v => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 5000) : '';
  const d = newDoc();
  const base = d.style, map = {};
  d.preset = str(raw.preset) || 'Custom';
  for (const k in base) if (k === 'highlightStyle') base[k] = pick(raw.style[k], ['outline', 'solid'], 'outline');
  else if (k === 'font') base.font = pick(raw.style.font, FONTS, 'Arial');
  else if (k === 'showTerminalC') base[k] = !!raw.style[k];
  else if (k === 'linearC') base[k] = pick(raw.style[k], ['C', 'dot'], 'C');
  else base[k] = Math.max(0.1, num(raw.style[k], base[k]));
  d.page = { w: Math.max(72, Math.min(20000, num(raw.page?.w, 595.3))), h: Math.max(72, Math.min(20000, num(raw.page?.h, 841.9))), count: Math.max(1, Math.min(200, Math.round(num(raw.page?.count, 1)))) };
  // Group names are made new as well; any text naming a group is fine, as long as it is the same within a group.
  const groups = {}, groupName = g => typeof g === 'string' && g ? groups[g] ||= 'g' + d.next++ : null;
  for (const [k, a] of Object.entries(raw.atoms)) {
    const el = a.label ? '*' : implicitElement(a.el);
    map[k] = addAtom(d, num(a.x), num(a.y), {
      el, label: a.label ? str(a.label) : null, charge: Math.round(num(a.charge)), circled: !!a.circled,
      radical: Math.min(2, Math.max(0, Math.round(num(a.radical)))), lone: Math.min(4, Math.max(0, Math.round(num(a.lone)))),
      isotope: Math.max(0, Math.round(num(a.isotope))), h: a.h === null || a.h === undefined
        ? null
        : Math.max(0, Math.round(num(a.h))), show: a.show === 'dot' || a.show === 'hide' ? a.show : !!a.show, color: col(a.color), hl: col(a.hl),
        ...(/^[−-]?(0|[IVX]{1,6})$/.test(a.ox) && { ox: a.ox }), ...(a.brackets && { brackets: true }), ...(a.quiet && { quiet: true }), ...(a.qFree && { qFree: true }),
        ...(a.qAt && Number.isFinite(a.qAt.x) && Number.isFinite(a.qAt.y) && Math.hypot(a.qAt.x, a.qAt.y) < 500 && { qAt: { x: a.qAt.x, y: a.qAt.y } }),
        ...(Array.isArray(a.spots) && a.spots.length <= 12 && a.spots.every(okSpot) && { spots: a.spots.map(cleanSpot) }),
        smiles: a.label ? validSmiles(a.smiles) : null, ...(groupName(a.group) && { group: groupName(a.group) }), ...(a.attach && !a.label && { attach: true }), ...(a.hlRound && { hlRound: true })
    }).id;
  }
  if (raw.style.colorByElement) for (const a of Object.values(d.atoms)) a.color ||= elementColor(a); // this used to be a setting of the document
  for (const [k, a] of Object.entries(raw.atoms)) { // the middle of a ring or bond
    const on = Array.isArray(a.centre) ? a.centre.map(i => map[i]) : [];
    if (on.length >= 2 && on.every(i => i && i !== map[k])) Object.assign(d.atoms[map[k]], { centre: on, el: 'C', label: null });
  }
  for (const b of Object.values(raw.bonds || {})) if (map[b.a] && map[b.b]) {
    const made = addBond(d, map[b.a], map[b.b], {
      order: pick(b.order, [1, 2, 3], 1), type: pick(b.type, BOND_TYPES, 'plain'), pos: pick(b.pos, ['c', 'l', 'r'], null),
      color: col(b.color), hl: col(b.hl)
    });
    const pin = b.pin && typeof b.pin === 'object' ? Object.entries(b.pin).filter(([k, v]) => (k === b.a || k === b.b) && Number.isInteger(v) && v >= 0 && v < 200) : [];
    if (made && pin.length) made.pin = Object.fromEntries(pin.map(([k, v]) => [map[k], v]));
  }
  for (const r of Object.values(raw.rings || {})) {
    const atoms = Array.isArray(r.atoms) ? r.atoms.map(i => map[i]) : [];
    if (atoms.length > 2 && atoms.every(Boolean) && (col(r.color) || r.circle)) markRing(d, atoms, { color: col(r.color), circle: !!r.circle, open: !!r.open, ...(['dash', 'dot'].includes(r.line) && { line: r.line }), ...(r.circle && col(r.ink) && { ink: col(r.ink) }), ...(r.open && r.flip && { flip: true }) });
  }
  pruneRings(d);
  const objects = new Map();
  for (const o of Object.values(raw.objects || {})) {
    const c = { type: pick(o.type, ['text', 'arrow', 'shape', 'bracket', 'table'], null), color: col(o.color), hl: col(o.hl), back: !!o.back, ...(groupName(o.group) && { group: groupName(o.group) }) };
    if (!c.type) continue;
    const data = plainData(o.data);
    if (data) c.data = data;
    if (c.type === 'text' && o.compound && typeof o.compound.kind === 'string')
      c.compound = { kind: o.compound.kind.slice(0, 20), gap: Number.isFinite(o.compound.gap) ? o.compound.gap : null };
    if (o.quiet) c.quiet = true;
    if (c.type === 'text')
      Object.assign(c, {
        x: num(o.x), y: num(o.y), text: str(o.text), size: Math.max(1, num(o.size, 10)), font: pick(o.font, FONTS, 'Arial'),
        bold: !!o.bold, italic: !!o.italic, underline: !!o.underline, strike: !!o.strike, chem: !!o.chem, width: o.width ? Math.max(1, num(o.width)) : null, on: null, align: pick(o.align, ['left', 'center', 'right'], 'left')
      });
    else Object.assign(c, { x1: num(o.x1), y1: num(o.y1), x2: num(o.x2), y2: num(o.y2), w: Math.max(0.1, num(o.w, 0.6)), dash: !!o.dash });
    if (c.type === 'arrow') {
      const arrow = completeArrow(o); // turns the arrow kinds of older files into settings
      Object.assign(c, {
        shaft: pick(arrow.shaft, SHAFTS, 'single'), head: pick(arrow.head, HEADS, 'full'), tail: pick(arrow.tail, HEADS, 'none'),
        dash: !!arrow.dash, cross: !!arrow.cross, bend: num(arrow.bend)
      });
    }
    if (c.type === 'table') { // a grid of plain cells: the columns and rows decide the box, so it is rebuilt from them
      const cols = (Array.isArray(o.cols) ? o.cols : []).slice(0, MAX_COLS).map(w => Math.max(4, num(w, 54)));
      const rows = (Array.isArray(o.rows) ? o.rows : []).slice(0, MAX_ROWS).map(h => Math.max(4, num(h, 16)));
      if (!cols.length || !rows.length) continue;
      const cells = rows.map((_, r) => cols.map((__, k) => str(Array.isArray(o.cells?.[r]) ? o.cells[r][k] : '').slice(0, 200)));
      Object.assign(c, {
        cols, rows, cells, head: Math.min(rows.length, Math.max(0, Math.round(num(o.head, 0)))),
        align: cols.map((_, k) => pick(o.align?.[k], ALIGNMENTS, 'left')), rules: pick(o.rules, TABLE_RULES, 'book'),
        size: Math.max(1, num(o.size, 10)), font: pick(o.font, FONTS, 'Arial'), chem: o.chem !== false,
        pad: Math.max(0, num(o.pad, 4)), band: o.band === true, headFill: col(o.headFill),
        parts: cellParts(o.parts, rows.length, cols.length), look: cellLooks(o.look, rows.length, cols.length),
      });
      fixBox(c);
    }
    if (c.type === 'shape') {
      const kind = pick(o.kind, ['rect', 'round', 'ellipse', 'line', 'path', 'image', ...ORBITALS], 'rect');
      Object.assign(c, { kind, fill: col(o.fill), ...(ORBITALS.includes(kind) && { turn: ((num(o.turn) % 360) + 360) % 360 }),
        ...(kind === 'round' && Number.isFinite(o.round) && { round: Math.min(50, Math.max(0, num(o.round))) }) });
    }
    if (c.kind === 'path') {
      if (!Array.isArray(o.pts) || o.pts.length < 8 || o.pts.length > 20000 || o.pts.length % 6 !== 2) continue;
      Object.assign(c, { pts: o.pts.map(v => num(v)), closed: !!o.closed, head: pick(o.head, [1, 2], 0), tail: pick(o.tail, [1, 2], 0) });
    }
    if (c.kind === 'image') {
      if (!/^p[0-9a-z]+$/.test(o.img)) continue;
      c.img = o.img;
      const edits = cleanEdits(o.edits); // an edited picture keeps its original and the settings used
      if (edits && /^p[0-9a-z]+$/.test(o.orig)) Object.assign(c, { orig: o.orig, edits });
    }
    if (c.type === 'bracket') Object.assign(c, { kind: pick(o.kind, ['square', 'round', 'curly'], 'square'), sides: pick(o.sides, ['both', 'left', 'right'], 'both'), sub: str(o.sub), sup: str(o.sup) });
    const made = addObject(d, c);
    objects.set(o, made);
    if (o.id) map[o.id] = made.id;
  }
  for (const [o, made] of objects) { // captions belong to an atom or an arrow, orbitals only to an atom
    if (!o.on || o.on === o.id) continue;
    const host = map[o.on];
    if (made.type === 'text' ? canCarryText(d, host) : ORBITALS.includes(made.kind) && !!d.atoms[host]) made.on = host;
  }
  for (const [, made] of objects) if (made.compound && !d.atoms[made.on]) delete made.compound; // a compound label belongs to a structure
  for (const [o, made] of objects) if (o.link && o.link !== o.id && d.objects[map[o.link]]) made.link = map[o.link]; // what a plugin's part belongs to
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
export const BOND_TYPES = ['plain', 'wedge', 'hash', 'hollow', 'bold', 'dash', 'dot', 'wavy', 'dative', 'cross'];

/** Atoms the structure check should flag: too many bonds, or a label it cannot read. */
export function problems(doc) {
  const adj = adjacency(doc);
  return Object.values(doc.atoms).filter(a => !a.quiet && problemOf(a, adj[a.id]));
}

/**
 * Captions in another font, or another size, than most of the drawing (GR-0.3: one font, few sizes).
 * Atom labels count for the drawing's font; captions on atoms (numbers, δ+) and ignored captions are left out of sizes.
 * Gives { font, size } (the usual ones) and { odd: [ids] }.
 */
export function fontProblems(doc) {
  const texts = Object.values(doc.objects).filter(o => o.type === 'text' && o.text.trim());
  const most = list => { const n = new Map(); for (const v of list) n.set(v, (n.get(v) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const labels = Object.values(doc.atoms).filter(a => a.el !== 'C' || a.label).length;
  const font = most([...Array(labels).fill(doc.style.font), ...texts.map(o => o.font)]) || doc.style.font;
  const free = texts.filter(o => (!o.on || o.compound) && !o.quiet), size = most(free.map(o => o.size));
  const odd = texts.filter(o => !o.quiet && (o.font !== font || (free.includes(o) && Math.abs(o.size - size) > 0.01))).map(o => o.id);
  return { font, size, odd };
}

/**
 * What is wrong with an atom, or null: { text, fix } where fix, when there is one, is the label to use instead.
 * R1 is flagged (a numbered R is written R¹, IUPAC GR-2.1.4) but never changed without asking.
 */
export function problemOf(a, nbrs) {
  if (a.centre) return null;
  if (a.attach) return (nbrs || []).length > 1 ? { text: `An attachment point stands for one bond, but this one has ${nbrs.length}. Attach the group to a single bond.` } : null;
  if (!a.label) return isOver(a, nbrs || []) ? { text: `${a.el} has more bonds than it can make.` } : null;
  const p = parseLabel(a.label);
  if (!p.ok) return a.smiles ? null : { text: `ScienceVG cannot read "${a.label}", so it is left out of formulas.` };
  const numbered = p.units.find(u => u.text && GENERIC_NAMES.includes(u.text.replace(/['"′″]+$/, '')) && u.n && !u.sup);
  if (numbered) return { text: `${numbered.text}${numbered.n} has its number written low, which reads as a count. A numbered ${numbered.text} is written with a raised number: ${numbered.text}^${numbered.n}.`, fix: a.label.replace(numbered.text + numbered.n, `${numbered.text}^${numbered.n}`) };
  return null;
}
