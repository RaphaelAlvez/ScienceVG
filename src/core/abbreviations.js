// Abbreviations: short labels (Boc, Cbz, TMS) that stand for a molecule fragment.
// `expandAtom` replaces a label by its full structure; `contractAtoms` does the reverse.
// The list itself lives in the abbreviations/ folder, one JSON file per fragment.
import { addGroup, implicitH, parseLabel, orientUnits, ELEMENTS } from './chem.js';
import { newDoc, addAtom, addBond, adjacency, bondSum, hCount, findRings, kekulize } from './model.js';
import { parseFragment, smilesFormula, writeSmiles } from './smiles.js';

const byName = new Map(); // every name and alias -> abbreviation
const same = (f, g) => [...new Set([...Object.keys(f), ...Object.keys(g)])].every(k => (f[k] || 0) === (g[k] || 0));
const NAME = /^[A-Za-z][A-Za-z0-9-]{0,14}$/;

/* =================== the list =================== */
/** Register one abbreviation: { name, smiles, title?, category?, aliases? }. Throws if it cannot be used. */
export function addAbbreviation(entry, source = 'built-in') {
  const item = { aliases: [], title: entry.name, category: 'Other', ...entry, source };
  if (typeof item.name !== 'string') throw new Error('An abbreviation needs a name.');
  item.formula = smilesFormula(item.smiles); // also checks that the SMILES can be read
  for (const name of [item.name, ...item.aliases]) {
    if (!NAME.test(name)) throw new Error(`"${name}" cannot be used as an abbreviation. Use letters, digits and hyphens.`);
    byName.set(name, item);
    // Names like CN or CF3 already read correctly as plain formulas, so labels keep their subscripts.
    const plain = parseLabel(name);
    if (!plain.f || !same(plain.f, item.formula)) addGroup(name, item.formula);
  }
  return item;
}
/** Register many. Short names go first, so "OMe" can be understood through "Me". */
export function addAbbreviations(list, source) {
  for (const a of [...list].sort((p, q) => p.name.length - q.name.length)) addAbbreviation(a, source);
}
export const getAbbreviation = name => byName.get(name) || null;
export const listAbbreviations = () => [...new Set(byName.values())];

/* =================== label -> structure =================== */
/** "MeO2C" and "CO2Me" are the same label typed from either side; read both from the attached end. */
const forwards = label => orientUnits(parseLabel(label).units).map(u => (u.text ?? '()') + (u.n || '')).join('');

/**
 * SMILES for a label, or null when its structure is not known.
 * Besides listed abbreviations this understands simple combinations such as OTBS, NHBoc, CH2OMe and CONH2.
 */
export function labelToSmiles(label) {
  const known = getAbbreviation(label);
  if (known) return known.smiles;
  const p = parseLabel(label);
  if (!p.ok || !p.f || p.charge) return null;
  const turned = getAbbreviation(forwards(label));
  if (turned) return turned.smiles;

  const units = orientUnits(p.units), branch = name => `(${getAbbreviation(name).smiles.replace('*', '')})`;
  let out = '*', last = null; // `last` is the chain atom that following units attach to
  const chain = el => { out += el.length > 1 && !['Cl', 'Br'].includes(el) ? `[${el}]` : el; last = { el, h: 0 }; };
  for (let i = 0; i < units.length; i++) {
    const { text, inner, n = '1', sup } = units[i], count = +n, next = units[i + 1];
    if (inner || sup || (count > 1 && !last)) return null;
    if (text === 'H') { if (!last) return null; last.h += count; }
    else if (getAbbreviation(text) && !ELEMENTS[text]) { if (!last) return null; out += branch(text).repeat(count); }
    else if (['F', 'Cl', 'Br', 'I'].includes(text)) { if (!last) return null; out += `(${text})`.repeat(count); }
    else if (text === 'O' && last?.el === 'S' && count > 1) { out += '(=O)(=O)'; if (count === 3) chain('O'); }
    else if (text === 'O' && last?.el === 'C' && !last.h && !last.oxo) {
      out += '(=O)'; last.oxo = true;
      if (count === 2) chain('O'); // an ester or acid: C(=O)O...
    }
    else if (getAbbreviation(text)) { if (!last) return null; out += branch(text).repeat(count); } // Pr, Ac... are also elements
    else if (ELEMENTS[text] && count === 1) { if (last && !next && text !== 'O' && text !== 'N' && text !== 'S') return null; chain(text); }
    else return null;
  }
  // [Si] and friends are written in brackets, which fixes their hydrogens at none; the check below catches misreadings.
  try { return same(smilesFormula(out), p.f) ? out : null; } catch { return null; }
}

/** Replace a label by its structure. Returns the ids of the atoms, or null when the label is not understood. */
export function expandAtom(doc, id) {
  const atom = doc.atoms[id];
  if (!atom?.label) return null;
  const smiles = atom.smiles || labelToSmiles(atom.label);
  if (!smiles) return null;
  const links = adjacency(doc)[id];
  if (bondSum(links) > 1) return null; // an abbreviation has one attachment point
  const from = links[0]?.o;
  const heading = from ? Math.atan2(atom.y - from.y, atom.x - from.x) : 0;
  return drawFragment(doc, parseFragment(smiles), atom, heading);
}

/* =================== drawing a fragment =================== */
/**
 * Draw a fragment so that its first atom takes the place of `atom`.
 * `heading` is the direction (radians) in which the incoming bond points.
 */
export function drawFragment(doc, graph, atom, heading) {
  // A zig-zag can start either way; keep the one with more room around it.
  const others = Object.values(doc.atoms).filter(a => a.id !== atom.id);
  const room = spots => Math.min(...spots.map(p => Math.min(1e9, ...others.map(o => Math.hypot(o.x - p.x, o.y - p.y)))));
  const L = doc.style.bondLength;
  const [spots] = [1, -1].map(turn => layout(graph, atom, heading, L, turn)).map(s => [s, Math.min(room(s.filter((_, i) => i !== graph.root)), L * 1.4)]).sort((p, q) => q[1] - p[1])[0];

  const ids = graph.atoms.map((g, i) => {
    const look = { el: g.el, charge: g.charge, isotope: g.isotope, h: g.h, label: null, smiles: null, show: false };
    if (i === graph.root) return Object.assign(atom, look).id;
    return addAtom(doc, spots[i].x, spots[i].y, { ...look, color: atom.color }).id;
  });
  for (const b of graph.bonds) {
    const made = addBond(doc, ids[b.a], ids[b.b], { order: b.order === 1.5 ? 1 : b.order, color: atom.color });
    if (b.order === 1.5) made.half = true; // turned into alternating double bonds below
  }
  kekulize(doc);
  const adj = adjacency(doc);
  for (const i of ids) { // hydrogens that match the normal valence stay automatic, so later edits behave
    const a = doc.atoms[i];
    if (a.h !== null && a.h === implicitH(a.el, a.charge, a.radical, bondSum(adj[i]))) a.h = null;
  }
  return ids;
}

/** Positions for every atom of a fragment: chains zig-zag, rings are regular polygons that fuse along shared bonds. */
function layout({ atoms, bonds, root }, start, heading, L, firstTurn) {
  const spots = [], near = atoms.map((_, i) => bonds.filter(b => b.a === i || b.b === i).map(b => ({ i: b.a === i ? b.b : b.a, order: b.order })));
  const step = (p, angle, r = L) => ({ x: p.x + Math.cos(angle) * r, y: p.y + Math.sin(angle) * r });
  const angleTo = (p, q) => Math.atan2(q.y - p.y, q.x - p.x), DEG = Math.PI / 180;

  // Find the rings with the same routine the editor uses, then join rings that share a bond into systems.
  const temp = newDoc(), ids = atoms.map(() => addAtom(temp, 0, 0).id);
  bonds.forEach(b => addBond(temp, ids[b.a], ids[b.b]));
  const systems = [];
  for (const ring of findRings(temp).map(r => r.map(id => ids.indexOf(id)))) {
    const touching = systems.filter(s => ring.filter(i => s.atoms.has(i)).length > 1);
    const merged = { rings: [...touching.flatMap(s => s.rings), ring], atoms: new Set([...touching.flatMap(s => [...s.atoms]), ...ring]) };
    systems.splice(0, systems.length, ...systems.filter(s => !touching.includes(s)), merged);
  }

  /** Place a regular polygon through atoms that already have a position (one, or two neighbours). */
  const placeRing = (ring, centre, firstIndex, direction) => {
    const n = ring.length, R = L / (2 * Math.sin(Math.PI / n)), t0 = angleTo(centre, spots[ring[firstIndex]]);
    for (let k = 1; k < n; k++) spots[ring[(firstIndex + k) % n]] ||= step(centre, t0 + direction * k * 2 * Math.PI / n, R);
  };
  const placeSystem = (system, i, angle) => {
    const todo = [...system.rings], first = todo.splice(todo.findIndex(r => r.includes(i)), 1)[0], done = [first];
    placeRing(first, step(spots[i], angle, L / (2 * Math.sin(Math.PI / first.length))), first.indexOf(i), 1);
    while (todo.length) {
      // Next ring that shares a drawn bond: put it on the other side of that bond.
      let found = null;
      for (const ring of todo) for (let k = 0; k < ring.length && !found; k++) {
        const a = ring[k], b = ring[(k + 1) % ring.length], host = done.find(r => r.includes(a) && r.includes(b));
        if (host) found = { ring, k, a, b, host };
      }
      const { ring, k, a, b, host } = found, n = ring.length;
      const A = spots[a], B = spots[b], mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      const inside = host.reduce((s, j) => ({ x: s.x + spots[j].x / host.length, y: s.y + spots[j].y / host.length }), { x: 0, y: 0 });
      const centre = step(mid, angleTo(inside, mid), L / (2 * Math.tan(Math.PI / n)));
      const turn = Math.sin(angleTo(centre, B) - angleTo(centre, A)) > 0 ? 1 : -1;
      placeRing(ring, centre, k, turn);
      todo.splice(todo.indexOf(ring), 1); done.push(ring);
    }
    system.placed = true;
    for (const j of system.atoms) if (j !== i) grow(j, null, 1);
  };

  /** Place everything that hangs off atom i. `angle` is the direction we arrived in; null for ring atoms. */
  const grow = (i, angle, turn) => {
    const outward = () => { // away from the neighbours that are already drawn
      const v = near[i].filter(n => spots[n.i]).map(n => angleTo(spots[i], spots[n.i]));
      if (angle !== null && i === root) v.push(angle + Math.PI);
      return Math.atan2(-v.reduce((s, t) => s + Math.sin(t), 0), -v.reduce((s, t) => s + Math.cos(t), 0));
    };
    for (const s of systems) if (s.atoms.has(i) && !s.placed) placeSystem(s, i, angle ?? outward());
    const kids = near[i].filter(n => !spots[n.i]); if (!kids.length) return;
    const onRing = systems.some(s => s.atoms.has(i));
    const arrived = near[i].find(n => spots[n.i]), straight = kids.length === 1 && (kids[0].order === 3 || arrived?.order === 3 || (kids[0].order === 2 && arrived?.order === 2));
    const base = onRing ? outward() : angle;
    const side = k => systems.some(s => s.atoms.has(kids[k]?.i)) ? 110 : 90; // rings need a little more room
    const fan = onRing ? (kids.length === 1 ? [0] : [35, -35]) : straight ? [0] : { 1: [60 * turn], 2: [60 * turn, -60 * turn], 3: [0, side(1), -side(2)] }[kids.length]
      || kids.map((_, k) => (k + 1) * 360 / (kids.length + 1) - 180); // PF6 and the like: spread evenly
    kids.forEach((n, k) => { spots[n.i] = step(spots[i], base + fan[k] * DEG); });
    kids.forEach((n, k) => grow(n.i, base + fan[k] * DEG, fan[k] ? -Math.sign(fan[k]) : 1));
  };
  spots[root] = { x: start.x, y: start.y };
  grow(root, heading, firstTurn);
  return spots;
}

/* =================== structure -> label =================== */
/**
 * Describe the selected atoms as a fragment, ready to be shortened.
 * Returns { graph, root } or { error } with a message for the user.
 */
export function selectedFragment(doc, ids) {
  const set = new Set([...ids].filter(i => doc.atoms[i])), list = [...set], adj = adjacency(doc);
  if (!list.length) return { error: 'Select the atoms you want to shorten first.' };
  const leaving = list.flatMap(i => adj[i].filter(n => !set.has(n.o.id)).map(n => ({ i, b: n.b })));
  if (leaving.length !== 1 || leaving[0].b.order !== 1) return { error: 'Select a part of a molecule that is attached to the rest by one single bond.' };
  const reached = new Set([leaving[0].i]);
  for (const i of reached) for (const n of adj[i]) if (set.has(n.o.id)) reached.add(n.o.id);
  if (reached.size !== list.length) return { error: 'Select one connected piece at a time.' };
  if (list.some(i => doc.atoms[i].label)) return { error: 'This part already contains a short label. Expand it first.' };
  const inner = Object.values(doc.bonds).filter(b => set.has(b.a) && set.has(b.b));
  if (inner.some(b => b.type !== 'plain') || list.some(i => doc.atoms[i].radical || doc.atoms[i].lone)) return { error: 'This part has stereo bonds, special bonds or marked electrons, which a short label would lose.' };
  const atoms = list.map(i => {
    const a = doc.atoms[i], h = hCount(a, adj[i]), normal = implicitH(a.el, a.charge, 0, bondSum(adj[i]));
    return { el: a.el, charge: a.charge, isotope: a.isotope, h: h === normal ? null : h, hydrogens: h };
  });
  return { root: leaving[0].i, graph: { atoms, bonds: inner.map(b => ({ a: list.indexOf(b.a), b: list.indexOf(b.b), order: b.order })), root: list.indexOf(leaving[0].i) } };
}

/** The abbreviation with exactly this structure, or null. Also finds one behind an O, S or NH, such as OTBS and NHBoc. */
export function findAbbreviation(graph) {
  return exactAbbreviation(graph) || linkedAbbreviation(graph);
}
function linkedAbbreviation({ atoms, bonds, root }) {
  const first = atoms[root], links = bonds.filter(b => b.a === root || b.b === root);
  const prefix = first.charge || first.isotope ? null : { O0: 'O', S0: 'S', N1: 'NH' }[first.el + first.hydrogens];
  if (!prefix || links.length !== 1 || links[0].order !== 1) return null;
  const shift = i => i > root ? i - 1 : i, next = links[0].a === root ? links[0].b : links[0].a;
  const rest = exactAbbreviation({
    atoms: atoms.filter((_, i) => i !== root),
    bonds: bonds.filter(b => b !== links[0]).map(b => ({ ...b, a: shift(b.a), b: shift(b.b) })),
    root: shift(next),
  });
  if (!rest) return null;
  const name = prefix + rest.name, smiles = rest.smiles.replace('*', '*' + first.el);
  return labelToSmiles(name) ? { name, title: name, smiles, source: rest.source } : null;
}
function exactAbbreviation(graph) {
  const target = comparable(graph);
  return listAbbreviations().find(a => {
    if (parseFragment(a.smiles).atoms.length !== graph.atoms.length) return false;
    const doc = newDoc(), from = addAtom(doc, 0, 0), to = addAtom(doc, 14, 0, { el: '*', label: a.name, smiles: a.smiles });
    addBond(doc, from.id, to.id);
    const { graph: g } = selectedFragment(doc, expandAtom(doc, to.id));
    return g && matches(comparable(g), target);
  }) || null;
}
/** Neighbour lists in which an aromatic ring looks the same whichever way its double bonds are drawn. */
function comparable({ atoms, bonds, root }) {
  const temp = newDoc(), ids = atoms.map(() => addAtom(temp, 0, 0).id);
  bonds.forEach(b => addBond(temp, ids[b.a], ids[b.b]));
  const rings = findRings(temp).map(r => r.map(i => ids.indexOf(i))), inRing = new Set(rings.flat());
  const double = new Set(bonds.filter(b => b.order === 2 && inRing.has(b.a) && inRing.has(b.b)).flatMap(b => [b.a, b.b]));
  const aromatic = rings.filter(r => r.length === 6 && r.every(i => double.has(i)));
  const order = b => aromatic.some(r => r.includes(b.a) && r.includes(b.b)) ? 1.5 : b.order;
  return { root, kinds: atoms.map(a => [a.el, a.charge, a.isotope, a.hydrogens].join()), near: atoms.map((_, i) => bonds.filter(b => b.a === i || b.b === i).map(b => ({ to: b.a === i ? b.b : b.a, order: order(b) }))) };
}
/** Are two graphs the same molecule? Walks both from the attachment point, trying every pairing of neighbours. */
function matches(p, q) {
  const map = new Map([[p.root, q.root]]), taken = new Set([q.root]);
  const pairs = p.near.flatMap((l, i) => l.map(n => [i, n]));
  const fits = (i, j) => p.kinds[i] === q.kinds[j] && p.near[i].length === q.near[j].length;
  const solve = () => {
    const open = pairs.find(([i, n]) => map.has(i) && !map.has(n.to));
    if (!open) return pairs.every(([i, n]) => q.near[map.get(i)].some(m => m.to === map.get(n.to) && m.order === n.order));
    const [i, n] = open;
    for (const m of q.near[map.get(i)]) {
      if (taken.has(m.to) || m.order !== n.order || !fits(n.to, m.to)) continue;
      map.set(n.to, m.to); taken.add(m.to);
      if (solve()) return true;
      map.delete(n.to); taken.delete(m.to);
    }
    return false;
  };
  return fits(p.root, q.root) && solve();
}

/** Replace the atoms by one label. `smiles` is stored with the label when it is not a standard abbreviation. */
export function contractAtoms(doc, ids, root, label, smiles = null) {
  for (const id of ids) if (id !== root) delete doc.atoms[id];
  for (const b of Object.values(doc.bonds)) if (!doc.atoms[b.a] || !doc.atoms[b.b]) delete doc.bonds[b.id];
  Object.assign(doc.atoms[root], { el: '*', label, smiles, charge: 0, isotope: 0, h: null, show: true });
}
export const fragmentToSmiles = graph => writeSmiles(graph);
