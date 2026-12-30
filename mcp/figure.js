// Turns a short description of a figure into a ScienceVG drawing: structures from SMILES, reaction arrows with their
// conditions, labels, and curved arrows between numbered atoms. The description is the input of the draw_figure tool;
// its fields are explained in tools.js. No DOM in this file.
import { newDoc, addAtom, addBond, addObject, adjacency, analyse, crossings, findRings, normalize, problemOf, setAtomText, PRESETS } from './core.js';
import { parseSmiles, drawFragment, drawStereo, cleanUp, insert, placeBeside, bounds, objectBox, layoutText, layoutLabel, placeSpots, placeCompounds, elementColor, hillText, arrowSpec, arrowPoints } from './core.js';

const MARGIN = 36; // around the figure on its page, in points
const COLORS = { black: '#000000', red: '#c0392b', blue: '#1f5fbf', green: '#1e8449', orange: '#d35400', purple: '#7d3c98', grey: '#7f8c8d', gray: '#7f8c8d', teal: '#0b6b70', yellow: '#f4d03f' };

/** A colour as the document stores it, or null. */
function color(v, what) {
  if (v === undefined || v === null) return null;
  const c = COLORS[v] || v;
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)) throw new Error(`${what}: "${v}" is not a colour. Use #rrggbb or one of ${Object.keys(COLORS).join(', ')}.`);
  return c;
}

/* =================== the pieces =================== */
/**
 * The atom to start drawing from. In a molecule with fused rings that is a corner of the largest ring system, so that
 * everything else grows outwards from it; otherwise the first atom, as long as it has room for its neighbours.
 */
function startOf({ atoms, bonds }) {
  const temp = newDoc(), ids = atoms.map(() => addAtom(temp, 0, 0).id);
  for (const b of bonds) addBond(temp, ids[b.a], ids[b.b]);
  const rings = findRings(temp), adj = adjacency(temp), systems = [];
  for (const ring of rings) {
    const touching = systems.filter(s => ring.filter(i => s.has(i)).length > 1);
    systems.splice(0, systems.length, ...systems.filter(s => !touching.includes(s)), new Set([...ring, ...touching.flatMap(s => [...s])]));
  }
  const largest = systems.sort((p, q) => q.size - p.size)[0];
  if (largest && !rings.some(r => r.length === largest.size)) return ids.indexOf([...largest].sort((p, q) => adj[p].length - adj[q].length)[0]);
  return adj[ids[0]].length < 4 ? 0 : Math.max(0, ids.findIndex(i => adj[i].length === 1));
}

/** A structure, or several side by side when the SMILES has dots. Each atom keeps its number from the SMILES in `map`. */
function structure(item, style, atoms, notes) {
  const doc = newDoc(style), L = doc.style.bondLength;
  let x = 0;
  for (const text of item.smiles.trim().split('.').filter(Boolean)) {
    const graph = parseSmiles(text), part = newDoc(style);
    const root = startOf(graph);
    const ids = drawFragment(part, { ...graph, root }, addAtom(part, 0, 0), 0);
    if (ids.length > 1) cleanUp(part, new Set(ids), {});
    turn(part, item);
    graph.atoms.forEach((g, i) => { if (g.map !== undefined) part.atoms[ids[i]].map = g.map; });
    notes.push(...drawStereo(part, ids, graph).map(n => `${text}: ${n}`));
    dress(part, atoms, notes);
    if (item.color) for (const a of [...Object.values(part.atoms), ...Object.values(part.bonds)]) a.color ||= color(item.color, 'color');
    const b = bounds(part);
    insert(doc, part, x - b[0], -(b[1] + b[3]) / 2);
    x += b[2] - b[0] + L * 0.8;
  }
  if (!Object.keys(doc.atoms).length) throw new Error('An item has an empty SMILES.');
  const all = bounds(doc);
  if (item.brackets) {
    const { kind = 'square', sup = '', sub = '' } = item.brackets, pad = L * 0.5;
    addObject(doc, { type: 'bracket', kind, sides: 'both', sup, sub, w: doc.style.lineWidth, x1: all[0] - pad, y1: all[1] - pad, x2: all[2] + pad, y2: all[3] + pad });
  }
  return { doc, middle: (all[1] + all[3]) / 2, label: item.label };
}

/** Turn or mirror a structure as asked. This comes before its wedges are chosen, so the molecule stays the same one. */
function turn(doc, { rotate = 0, flip }) {
  if (flip !== undefined && flip !== 'horizontal' && flip !== 'vertical') throw new Error('flip is "horizontal" or "vertical".');
  const t = rotate * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  for (const a of Object.values(doc.atoms)) {
    const x = flip === 'horizontal' ? -a.x : a.x, y = flip === 'vertical' ? -a.y : a.y;
    Object.assign(a, { x: x * c - y * s, y: x * s + y * c });
  }
}

/** Apply the settings for numbered atoms: labels, colours, highlights, dots and lone pairs. */
function dress(doc, atoms, notes) {
  for (const a of Object.values(doc.atoms)) {
    const set = atoms[a.map] || {}, links = adjacency(doc)[a.id];
    if (set.label) setAtomText(doc, a.id, set.label);
    else if (a.el === '*') { // a bare * is where the structure goes on, or an unnamed group
      if (links.length === 1) Object.assign(a, { el: 'C', attach: true });
      else setAtomText(doc, a.id, 'R');
    }
    if (set.color) a.color = color(set.color, `atom ${a.map}`);
    if (set.highlight) a.hl = color(set.highlight, `atom ${a.map}`);
    if (set.lone_pairs) a.lone = set.lone_pairs;
    if (set.radical) a.radical = set.radical;
    if (set.circled_charge) a.circled = true;
    if (set.show_carbon) a.show = true;
    if (a.lone || a.radical || a.circled) placeSpots(doc, a, adjacency(doc)[a.id]);
    const problem = problemOf(a, adjacency(doc)[a.id]);
    if (problem) notes.push(problem.text);
  }
  for (const b of Object.values(doc.bonds)) { // a highlight runs on over the bonds between highlighted atoms
    const p = doc.atoms[b.a], q = doc.atoms[b.b];
    if (p.hl && p.hl === q.hl) b.hl = p.hl;
  }
}

const caption = (doc, text, more = {}) => ({ type: 'text', x: 0, y: 0, text, size: doc.style.fontSize, font: doc.style.font, bold: false, italic: false, underline: false, strike: false, chem: true, width: null, on: null, align: 'center', ...more });

/** A reaction arrow as wide as its conditions need. */
function reactionArrow(item, style) {
  const doc = newDoc(style), L = doc.style.bondLength, { curve, ...look } = arrowSpec(item.arrow);
  const texts = [[item.above, 1], [item.below, -1]].filter(([t]) => t).map(([t, side]) => [caption(doc, t), side]);
  const length = Math.max(L * 3.4, item.length || 0, ...texts.map(([t]) => layoutText(t).w + L * 1.2));
  const arrow = addObject(doc, { type: 'arrow', ...look, bend: 0, x1: 0, y1: 0, x2: length, y2: 0, w: doc.style.lineWidth, color: color(item.color, 'color') });
  for (const [text, side] of texts) {
    text.on = arrow.id;
    placeBeside(arrow, text, side);
    addObject(doc, text);
  }
  return { doc, middle: 0 };
}

/** Free text, such as a "+" or a heading. */
function words(text, style, more) {
  const doc = newDoc(style), o = addObject(doc, caption(doc, text, more)), b = objectBox(o, doc);
  return { doc, middle: (b[1] + b[3]) / 2 };
}

function piece(item, i, style, atoms, notes) {
  try {
    if (typeof item.smiles === 'string') return structure(item, style, atoms, notes);
    if (item.arrow) return reactionArrow(item, style);
    if (item.plus) return { ...words('+', style, { size: PRESETS[style].fontSize * 1.3, chem: false }), plus: true };
    if (item.text) return words(item.text, style, { color: color(item.color, 'color'), bold: !!item.bold, chem: false });
  } catch (e) { throw new Error(`Item ${i + 1}: ${e.message}`); }
  throw new Error(`Item ${i + 1} needs one of: smiles, arrow, plus, text, new_row.`);
}

/* =================== curved arrows =================== */
/** The atoms an end of a curved arrow names: "3" is an atom, "3-4" the middle of a bond or of the gap between two atoms. */
function endOf(doc, numbered, text) {
  const list = String(text).split('-').map(n => numbered.get(+n));
  if (list.length > 2 || list.some(a => !a)) throw new Error(`Curved arrow end "${text}": write the number of an atom, such as "3", or two atoms, such as "3-4". Numbers come from the SMILES, as in [OH-:3].`);
  const x = list.reduce((s, a) => s + a.x, 0) / list.length, y = list.reduce((s, a) => s + a.y, 0) / list.length;
  return { x, y, atoms: list };
}

/** How far from an atom's middle an arrow stops, in the direction u: outside its label, dots and lone pairs. */
function clearance(doc, end, u, adj) {
  const L = doc.style.bondLength;
  if (end.atoms.length === 2) return L * 0.14;
  const a = end.atoms[0], label = layoutLabel(doc, a, adj[a.id]);
  let far = L * 0.14;
  if (label) for (const [x0, y0, x1, y1] of label.boxes) for (let t = far; t < L * 3; t += 0.5) {
    const x = a.x + u.x * t, y = a.y + u.y * t;
    if (x > x0 - 1.5 && x < x1 + 1.5 && y > y0 - 1.5 && y < y1 + 1.5) far = t;
  }
  return far + (a.lone || a.radical ? doc.style.fontSize * 0.42 : 0.5);
}

/** Draw one electron-pushing arrow, bent to the side where it crosses least. */
function curvedArrow(doc, numbered, item) {
  const from = endOf(doc, numbered, item.from), to = endOf(doc, numbered, item.to), L = doc.style.bondLength, adj = adjacency(doc);
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d < 0.5) throw new Error(`A curved arrow goes from "${item.from}" to the same place.`);
  const u = { x: (to.x - from.x) / d, y: (to.y - from.y) / d }, ends = new Set([...from.atoms, ...to.atoms].map(a => a.id));
  const things = [];
  for (const a of Object.values(doc.atoms)) {
    const l = layoutLabel(doc, a, adj[a.id]);
    things.push({ x: a.x, y: a.y, own: ends.has(a.id) });
    for (const b of l?.boxes || []) things.push({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, own: ends.has(a.id) });
  }
  for (const b of Object.values(doc.bonds)) for (const f of [0.25, 0.5, 0.75]) {
    const p = doc.atoms[b.a], q = doc.atoms[b.b];
    things.push({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, own: ends.has(p.id) && ends.has(q.id) });
  }
  const near = d < L * 1.3; // such as from a double bond to its own oxygen: the arrow has to swing out and back
  let best = null;
  for (const side of [1, -1]) for (const lean of near ? [75, 60] : [35, 50, 65]) { // side 1 bulges to the right of the direction of travel
    const t = lean * Math.PI / 180, n = { x: -u.y * side, y: u.x * side };
    const out = { x: u.x * Math.cos(t) + n.x * Math.sin(t), y: u.y * Math.cos(t) + n.y * Math.sin(t) }, back = { x: -u.x * Math.cos(t) + n.x * Math.sin(t), y: -u.y * Math.cos(t) + n.y * Math.sin(t) };
    if (near && to.atoms.length === 1) Object.assign(back, { x: n.x, y: n.y });
    const c1 = clearance(doc, from, out, adj), c2 = clearance(doc, to, back, adj);
    const p = { x: from.x + out.x * c1, y: from.y + out.y * c1 }, q = { x: to.x + back.x * c2, y: to.y + back.y * c2 }, chord = Math.hypot(q.x - p.x, q.y - p.y);
    const o = { x1: p.x, y1: p.y, x2: q.x, y2: q.y, bend: side * chord * (near ? 0.55 : Math.tan(t / 2) / 2) };
    const pts = arrowPoints(o).slice(4, -4);
    const cost = things.reduce((s, m) => {
      const r = Math.min(...pts.map(k => Math.hypot(k.x - m.x, k.y - m.y)));
      return s + Math.max(0, L * 0.45 - r) * (m.own ? 0.5 : 2);
    }, 0) + lean * 0.01 + (side > 0) * 0.02;
    if (!best || cost < best.cost) best = { cost, o };
  }
  const one = item.electrons === 1;
  addObject(doc, { type: 'arrow', ...arrowSpec('forward'), ...best.o, curve: undefined, w: doc.style.lineWidth, color: color(item.color, 'curved arrow'), head: one ? (best.o.bend > 0 ? 'right' : 'left') : 'full' });
}

/* =================== the figure =================== */
/** Structures that ended up on top of each other. */
function overlaps(doc) {
  const list = Object.values(doc.atoms).filter(a => !a.centre), L = doc.style.bondLength, notes = [];
  const adj = adjacency(doc), boxes = new Map(list.map(a => [a, layoutLabel(doc, a, adj[a.id])?.boxes || []]));
  const touch = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < L * 0.4
    || boxes.get(a).some(p => boxes.get(b).some(q => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]));
  if (list.some((a, i) => list.slice(i + 1).some(b => touch(a, b)))) notes.push('Some atoms or their labels are drawn on top of each other. Shortening a group to a label, such as NHBoc, often helps.');
  if (crossings(doc).size) notes.push('Some bonds cross. This is normal for bridged ring systems; otherwise try writing the SMILES from another atom.');
  return notes;
}

/** Formula and mass of each structure in the drawing. */
export function describe(doc, groups) {
  return groups.map(({ ids, label }) => {
    const r = analyse(doc, ids), q = r.charge;
    return { ...(label && { label }), formula: hillText(r.f) + (q ? (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−') : ''), mw: +r.mw.toFixed(2), ...(r.unknown.length && { not_counted: r.unknown }) };
  });
}

/** Build the drawing. Returns { doc, notes, structures }. */
export function buildFigure(spec) {
  const style = spec.style || 'ACS Document 1996', atoms = spec.atoms || {}, notes = [];
  if (!PRESETS[style]) throw new Error(`Unknown style "${style}". Use one of: ${Object.keys(PRESETS).join(', ')}.`);
  if (!Array.isArray(spec.items) || !spec.items.length) throw new Error('A figure needs at least one item.');
  const doc = newDoc(style), L = doc.style.bondLength, rows = [[]];
  spec.items.forEach((item, i) => {
    if (item.new_row) rows.push([]);
    else rows.at(-1).push(piece(item, i, style, atoms, notes));
  });

  for (const p of rows.flat()) p.box = bounds(p.doc);
  const wide = p => p.box[2] - p.box[0], columns = [];
  if (spec.grid) for (const row of rows) row.forEach((p, k) => { columns[k] = Math.max(columns[k] || 0, wide(p), p.label ? layoutText(caption(doc, p.label)).w : 0); });
  const groups = [], labels = [];
  let top = 0;
  for (const row of rows.filter(r => r.length)) {
    const up = Math.max(...row.map(p => p.middle - p.box[1])), down = Math.max(...row.map(p => p.box[3] - p.middle)), line = top + up;
    let x = 0, before = null, foot = line + down;
    row.forEach((p, k) => {
      const labelWidth = p.label ? layoutText(caption(doc, p.label)).w : 0, room = columns[k] ?? Math.max(wide(p), labelWidth);
      if (before) x += L * (spec.grid ? 2 : before.label !== undefined || p.label !== undefined ? 1.6 : 1.1);
      const had = new Set(Object.keys(doc.atoms));
      insert(doc, p.doc, x + (room - wide(p)) / 2 - p.box[0], line - p.middle);
      const ids = Object.keys(doc.atoms).filter(id => !had.has(id));
      if (ids.length) groups.push({ ids, label: p.label });
      if (p.label) {
        const own = bounds(doc, new Set(ids)), size = layoutText(caption(doc, p.label));
        labels.push(addObject(doc, caption(doc, p.label, { on: ids[0], chem: false, x: x + room / 2, y: line + down + L * 0.8,
          ...(ids.length && { compound: { kind: /^\d+[a-z]?$/.test(p.label) ? 'number' : 'name', gap: line + down + L * 0.8 - own[3] } }) })));
        foot = Math.max(foot, line + down + L * 0.8 + size.h);
      }
      x += room;
      before = p;
    });
    top = foot + L * 2;
  }

  const numbered = new Map();
  for (const a of Object.values(doc.atoms)) if (a.map !== undefined) {
    if (numbered.has(a.map)) throw new Error(`Atom number ${a.map} is used twice. Number each atom once in the whole figure.`);
    numbered.set(a.map, a);
  }
  for (const n of Object.keys(atoms)) if (!numbered.has(+n)) throw new Error(`"atoms" has settings for number ${n}, but no SMILES has an atom with that number, as in [CH3:${n}].`);
  if (spec.color_by_element) for (const a of Object.values(doc.atoms)) a.color ||= elementColor(a);
  placeCompounds(doc);
  for (const item of spec.curved_arrows || []) curvedArrow(doc, numbered, item);
  for (const a of Object.values(doc.atoms)) delete a.map;
  notes.push(...overlaps(doc));

  const b = bounds(doc), w = b[2] - b[0] + MARGIN * 2, h = b[3] - b[1] + MARGIN * 2;
  doc.page = { w: Math.max(doc.page.w, w), h: Math.max(doc.page.h, h), count: 1 };
  const out = normalize({ ...doc, atoms: {}, bonds: {}, objects: {}, rings: {} }); // numbering of ids starts again at 1
  insert(out, doc, (out.page.w - (b[2] - b[0])) / 2 - b[0], MARGIN - b[1]);
  const all = Object.keys(out.atoms), was = Object.keys(doc.atoms), now = new Map(was.map((id, i) => [id, all[i]]));
  return { doc: normalize(out), notes: [...new Set(notes)], structures: describe(out, groups.map(g => ({ ...g, ids: g.ids.map(i => now.get(i)) }))) };
}
