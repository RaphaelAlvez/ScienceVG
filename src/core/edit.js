// Editing operations on a document. No DOM and no interaction state.
import { setBond, addAtom, addBond, addObject, adjacency, components, findBond, shortestPath, fillRing, markRing, captionsOn, findRings, placeCentres } from './model.js';
import { parseLabel, isMetal } from './chem.js';
import { scaleTable, fixBox } from './table.js';
import { bounds, objectBox, layoutText, textLeft, doubleSide, chargeOf, crossings, placeSpots, markItems } from './render.js';
import { setPath, pathPoints } from './path.js';
import { mirrorHeads, arrowMiddle } from './arrow.js';

export const DEG = Math.PI / 180;

/** Direction from a to b. */
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

/** Bring an angle into the range -180° to 180°. */
const norm = t => Math.atan2(Math.sin(t), Math.cos(t));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Direction a chemist would draw the next bond from this atom. */
export function bestAngle(doc, id, order = 1, adj = adjacency(doc)) {
  const a = doc.atoms[id], nb = adj[id], L = doc.style.bondLength;
  if (!nb.length) return -30 * DEG;
  if (nb.length === 1) {
    const t = ang(a, nb[0].o), far = adj[nb[0].o.id].filter(n => n.o.id !== id);
    if (nb[0].b.order === 3 || order === 3 || (nb[0].b.order === 2 && order === 2)) return t + Math.PI;
    const opts = [t + 120 * DEG, t - 120 * DEG];
    if (far.length) { // zig-zag: stay away from what hangs off the neighbour
      const room = s => Math.min(...far.map(f => dist(f.o, { x: a.x + Math.cos(s) * L, y: a.y + Math.sin(s) * L })));
      const [p, q] = opts.map(room);
      if (Math.abs(p - q) > 0.5) return p > q ? opts[0] : opts[1];
    }
    const flat = s => Math.abs(Math.sin(s)) - 0.01 * Math.cos(s); // prefer sideways, then rightwards
    return flat(opts[0]) <= flat(opts[1]) ? opts[0] : opts[1];
  }
  const ts = nb.map(n => ang(a, n.o)).sort((x, y) => x - y);
  let best = 0, gap = -1;
  ts.forEach((t, i) => {
    const g = (i + 1 < ts.length ? ts[i + 1] : ts[0] + 2 * Math.PI) - t;
    if (g > gap + 1e-3) {
      gap = g;
      best = t + g / 2;
    }
  });
  return best;
}

/** The closest atom within distance r of a point. `skip` is a set of ids to ignore. */
export function atomNear(doc, p, r, skip) {
  let best = null, d = r;
  for (const a of Object.values(doc.atoms)) {
    if (skip?.has(a.id)) continue;
    const k = dist(a, p);
    if (k < d) {
      d = k;
      best = a;
    }
  }
  return best;
}

/** Grow a bond with a new atom from an atom. An atom that is already there is joined instead. Returns the atom at the far end. */
export function sprout(doc, id, props = {}, angle = bestAngle(doc, id, props.order), len = doc.style.bondLength) {
  const a = doc.atoms[id], p = { x: a.x + Math.cos(angle) * len, y: a.y + Math.sin(angle) * len };
  const hit = atomNear(doc, p, doc.style.bondLength * 0.3, new Set([id])) || addAtom(doc, p.x, p.y);
  addBond(doc, id, hit.id, props);
  return hit;
}

/* ---------- rings ---------- */
const CHAIR = [[0, 0], [0.5, -0.866], [1.466, -0.607], [2.432, -0.866], [1.932, 0], [0.966, -0.259]];

/** ring = { n, aromatic, chair }; placed on empty space (at), an atom or a bond. */
export function addRing(doc, ring, { at, atom, bond, angle, mouse }) {
  const L = doc.style.bondLength, adj = adjacency(doc);
  if (ring.chair) {
    const a = doc.atoms[atom] || (bond && doc.atoms[doc.bonds[bond].a]);
    const o = a ? { x: a.x, y: a.y } : { x: at.x - 1.216 * L, y: at.y + 0.433 * L };
    return closeRing(doc, CHAIR.map(([x, y]) => ({ x: x * L + o.x, y: y * L + o.y })), false);
  }
  const n = ring.n, step = 2 * Math.PI / n, R = L / (2 * Math.sin(Math.PI / n));
  const polygon = (c, r, t0, dir = 1) =>
    Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos(t0 + dir * step * i), y: c.y + r * Math.sin(t0 + dir * step * i) }));
  if (bond) {
    const b = doc.bonds[bond], A = doc.atoms[b.a], B = doc.atoms[b.b], l = dist(A, B), ux = (B.x - A.x) / l, uy = (B.y - A.y) / l;
    const side = p => ux * (p.y - A.y) - uy * (p.x - A.x);
    const crowd = [...adj[b.a], ...adj[b.b]].filter(m => m.b !== b).reduce((s, m) => s + Math.sign(Math.round(side(m.o))), 0);
    const old = shortestPath(adj, b.a, b.b, bond); // never fuse on top of a ring the bond already belongs to
    const taken = old && old.length < 9 ? Math.sign(old.reduce((t, i) => t + side(doc.atoms[i]), 0)) : 0;
    const s = taken ? -taken : crowd ? -Math.sign(crowd) : (mouse && side(mouse) < 0 ? -1 : 1);
    const r = l / (2 * Math.sin(Math.PI / n)), h = r * Math.cos(Math.PI / n);
    const c = { x: (A.x + B.x) / 2 - uy * h * s, y: (A.y + B.y) / 2 + ux * h * s }, t0 = ang(c, A);
    return closeRing(doc, polygon(c, r, t0, Math.sign(norm(ang(c, B) - t0)) || 1), ring.aromatic);
  }
  if (atom) {
    const a = doc.atoms[atom], t = angle ?? bestAngle(doc, atom);
    return closeRing(doc, polygon({ x: a.x + R * Math.cos(t), y: a.y + R * Math.sin(t) }, R, t + Math.PI), ring.aromatic);
  }
  return closeRing(doc, polygon(at, R, angle ?? -Math.PI / 2 + (n % 4 === 0 ? step / 2 : 0)), ring.aromatic);
}

/** Turn the corner points of a ring into atoms and bonds, reusing atoms that are already there. */
function closeRing(doc, pts, aromatic) {
  const ids = pts.map(p => (atomNear(doc, p, doc.style.bondLength * 0.25) || addAtom(doc, p.x, p.y)).id), n = ids.length;
  const edges = ids.map((id, i) => findBond(doc, id, ids[(i + 1) % n]) || addBond(doc, id, ids[(i + 1) % n]));
  if (aromatic) {
    const adj = adjacency(doc), busy = id => adj[id].some(m => m.b.order > 1 && !edges.includes(m.b));
    const plan = s => { // alternate double bonds without overloading atoms that already have one
      const used = new Set(ids.filter(busy));
      edges.forEach((e, i) => {
        if (e.order > 1) {
          used.add(ids[i]);
          used.add(ids[(i + 1) % n]);
        }
      });
      return edges.filter((e, i) => {
        const a = ids[i], b = ids[(i + 1) % n];
        if (i % 2 !== s || used.has(a) || used.has(b)) return false;
        used.add(a);
        used.add(b);
        return true;
      });
    };
    const p = [plan(1), plan(0)];
    (p[0].length >= p[1].length ? p[0] : p[1]).forEach(e => {
      e.order = 2;
      e.type = 'plain';
    });
  }
  return ids;
}

/* ---------- structure edits ---------- */
/** Delete atoms, bonds and objects, and the bonds that lose an atom. */
export function removeIds(doc, ids) {
  const touched = new Set();
  for (const b of Object.values(doc.bonds)) if (ids.has(b.id) || ids.has(b.a) || ids.has(b.b)) {
    touched.add(b.a);
    touched.add(b.b);
    delete doc.bonds[b.id];
  }
  for (const id of ids) {
    delete doc.atoms[id];
    delete doc.objects[id];
    delete doc.rings[id];
  }
  const adj = adjacency(doc); // bare carbons left without a bond go too
  for (const id of touched) {
    const a = doc.atoms[id];
    if (a && !adj[id].length && a.el === 'C' && !a.show && !a.charge) delete doc.atoms[id];
  }
}

/** Fuse moved atoms with the atoms they were dropped on. */
export function mergeOverlaps(doc, moved) {
  for (const id of moved) {
    const a = doc.atoms[id];
    if (!a) continue;
    const t = atomNear(doc, a, doc.style.bondLength * 0.2, moved);
    if (t) fuseAtom(doc, id, t);
  }
}

/** Make atom `id` part of atom `t`: its bonds, ring and captions move to `t`, and a label wins over a plain carbon. */
function fuseAtom(doc, id, t) {
    const a = doc.atoms[id];
    if (t.el === 'C' && !t.label && (a.el !== 'C' || a.label))
      for (const k of ['el', 'label', 'charge', 'h', 'show', 'radical', 'lone', 'isotope', 'ox', 'brackets']) t[k] = a[k];
    t.hl ||= a.hl;
    for (const r of Object.values(doc.rings)) r.atoms = r.atoms.map(i => i === id ? t.id : i);
    for (const o of captionsOn(doc, new Set([id]))) o.on = t.id;
    for (const b of Object.values(doc.bonds)) {
      if (b.a !== id && b.b !== id) continue;
      const o = b.a === id ? b.b : b.a, dup = findBond(doc, o, t.id);
      if (o === t.id) delete doc.bonds[b.id];
      else if (dup) {
        dup.order = Math.max(dup.order, b.order);
        delete doc.bonds[b.id];
      }
      else if (b.a === id) b.a = t.id; else b.b = t.id;
    }
    delete doc.atoms[id];
}

/**
 * Make two atoms one. From two molecules, the smaller molecule moves so its atom lands on the other one (joining
 * fragments); in one molecule, the joined atom sits halfway (closing a ring). Returns an error text, or null.
 */
export function joinAtoms(doc, id1, id2) {
  if (findBond(doc, id1, id2)) return 'These atoms are bonded to each other. Pick two atoms that are not.';
  const parts = components(doc), part = id => parts.find(c => c.includes(id)) || [id];
  let [keep, go] = [id1, id2];
  const p1 = part(id1), p2 = part(id2);
  const a = doc.atoms[keep], b = doc.atoms[go];
  if (p1 !== p2 && p1.length < p2.length) [keep, go] = [id2, id1];
  const t = doc.atoms[keep], m = doc.atoms[go];
  if (part(keep) !== part(go)) { // move the whole smaller molecule
    const dx = t.x - m.x, dy = t.y - m.y;
    for (const id of part(go)) { doc.atoms[id].x += dx; doc.atoms[id].y += dy; }
  } else {
    t.x = (a.x + b.x) / 2;
    t.y = (a.y + b.y) / 2;
  }
  fuseAtom(doc, go, t);
  return null;
}

/** Apply a point map. `scale` resizes shapes and text boxes, but not the letters in them. `mirror` keeps stereochemistry by swapping wedges and hashes. */
export function transform(doc, ids, fn, { scale = 1, mirror = false } = {}) {
  for (const id of ids) {
    const a = doc.atoms[id], o = doc.objects[id], b = doc.bonds[id];
    if (a?.spots) { // dots, lone pairs and charges turn and mirror with the atom
      const c = fn(a);
      a.spots = a.spots.map(d => {
        if (!Number.isFinite(d)) { const q = fn({ x: a.x + d.x, y: a.y + d.y }); return { x: q.x - c.x, y: q.y - c.y }; } // one placed freely keeps its offset
        const q = fn({ x: a.x + Math.cos(d * DEG), y: a.y + Math.sin(d * DEG) });
        return Math.round(Math.atan2(q.y - c.y, q.x - c.x) / DEG * 10) / 10;
      });
    }
    if (a?.qAt) { const c = fn(a), q = fn({ x: a.x + a.qAt.x, y: a.y + a.qAt.y }); a.qAt = { x: q.x - c.x, y: q.y - c.y }; }
    if (a) Object.assign(a, fn(a));
    if (o) {
      if (Number.isFinite(o.turn)) { // an orbital points somewhere: follow the turn (or the mirror) the map applies
        const m = { x: (o.x1 + o.x2) / 2, y: (o.y1 + o.y2) / 2 }, c = fn(m), q = fn({ x: m.x + 1, y: m.y });
        const went = Math.atan2(q.y - c.y, q.x - c.x) / DEG;
        o.turn = (((mirror ? went - o.turn : o.turn + went) % 360) + 360) % 360;
      }
      if (o.type === 'text') {
        const [x0, y0, x1, y1] = objectBox(o, doc), c = fn({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }), part = (o.x - x0) / (x1 - x0);
        if (o.width) o.width *= scale;
        const { w, h } = layoutText(o);
        o.x = c.x + (part - 0.5) * w;
        o.y = c.y - h / 2;
      } else if (o.type === 'table') { // the corner moves; a scale takes the columns, rows and text with it
        const p = fn({ x: o.x1, y: o.y1 });
        o.x1 = p.x; o.y1 = p.y;
        if (scale !== 1) scaleTable(o, scale); else fixBox(o);
      } else if (o.kind === 'path') setPath(o, pathPoints(o).map(fn));
      else if (o.type === 'arrow' || scale !== 1) {
        const p = fn({ x: o.x1, y: o.y1 }), q = fn({ x: o.x2, y: o.y2 });
        Object.assign(o, { x1: p.x, y1: p.y, x2: q.x, y2: q.y });
        if (o.bend) o.bend *= scale * (mirror ? -1 : 1);
        if (mirror && o.type === 'arrow') mirrorHeads(o);
      } else {
        const m = { x: (o.x1 + o.x2) / 2, y: (o.y1 + o.y2) / 2 }, c = fn(m);
        o.x1 += c.x - m.x;
        o.x2 += c.x - m.x;
        o.y1 += c.y - m.y;
        o.y2 += c.y - m.y;
      }
    }
    if (mirror && b) {
      b.type = { wedge: 'hash', hash: 'wedge' }[b.type] || b.type;
      b.pos = { l: 'r', r: 'l' }[b.pos] || b.pos;
    }
  }
}

/** Copy part of a drawing into a new document. */
export function extract(doc, ids) {
  const d = { ...doc, atoms: {}, bonds: {}, objects: {}, rings: {} };
  for (const id of ids) {
    if (doc.atoms[id]) d.atoms[id] = doc.atoms[id];
    if (doc.objects[id]) d.objects[id] = doc.objects[id];
  }
  for (const b of Object.values(doc.bonds)) if (d.atoms[b.a] && d.atoms[b.b]) d.bonds[b.id] = b;
  for (const r of Object.values(doc.rings)) if (r.atoms.every(a => d.atoms[a])) d.rings[r.id] = r;
  const copy = JSON.parse(JSON.stringify(d));
  for (const o of Object.values(copy.objects)) if (o.on && !copy.atoms[o.on] && !copy.objects[o.on]) o.on = null; // copied without its atom
  return copy;
}

/** Copy `sub` into `doc`, scaled then shifted. Returns the new ids. */
export function insert(doc, sub, dx = 0, dy = 0, k = 1) {
  const map = {}, ids = new Set();
  for (const { x, y, ...rest } of Object.values(sub.atoms)) {
    map[rest.id] = addAtom(doc, x * k + dx, y * k + dy, rest).id;
    ids.add(map[rest.id]);
  }
  for (const b of Object.values(sub.bonds))
    ids.add(addBond(doc, map[b.a], map[b.b], { order: b.order, type: b.type, pos: b.pos, color: b.color, hl: b.hl, ...(b.pin && { pin: Object.fromEntries(Object.entries(b.pin).map(([k, v]) => [map[k], v])) }) }).id);
  for (const a of Object.values(sub.atoms)) if (a.centre) doc.atoms[map[a.id]].centre = a.centre.map(i => map[i]).filter(Boolean);
  for (const r of Object.values(sub.rings)) markRing(doc, r.atoms.map(a => map[a]), { color: r.color, circle: r.circle, open: r.open, ...(r.line && { line: r.line }), ...(r.ink && { ink: r.ink }), ...(r.flip && { flip: true }) });
  for (const o of Object.values(sub.objects)) {
    const c = addObject(doc, o);
    map[o.id] = c.id;
    ids.add(c.id);
    for (const p of ['x', 'x1', 'x2']) if (p in c) c[p] = c[p] * k + dx;
    for (const p of ['y', 'y1', 'y2']) if (p in c) c[p] = c[p] * k + dy;
  }
  for (const o of Object.values(sub.objects)) if (o.on) doc.objects[map[o.id]].on = map[o.on] || null;
  for (const o of Object.values(sub.objects)) { const c = doc.objects[map[o.id]]; if (c.compound) c.compound = doc.atoms[c.on] ? { ...c.compound } : undefined; } // a label copied without its structure is plain text
  renameGroups(doc, ids);
  return ids;
}

/* ---------- captions ---------- */
/** Change the alignment of the text inside its box. The box stays where it is. */
export function alignText(o, align) {
  const { w } = layoutText(o), left = textLeft(o, w);
  o.align = align;
  o.x = left + { left: 0, center: w / 2, right: w }[align];
}

/** Where a caption on this atom or arrow is attached. */
const anchor = (doc, id) => doc.atoms[id] || (doc.objects[id]?.type === 'arrow' ? arrowMiddle(doc.objects[id]) : null);

/** After any edit: captions that did not move by themselves follow the atom or arrow they belong to. */
/**
 * After an edit: atoms that got or lost a dot, lone pair or charge, or a bond, have them placed again on free sides.
 * The others keep where they are, including where the user dragged them.
 */
export function respot(before, doc) {
  let adj = null;
  for (const a of Object.values(doc.atoms)) {
    if (!a.radical && !a.lone && !a.charge && !a.spots) continue;
    adj ||= adjacency(doc);
    const old = before.atoms[a.id], count = (x, list) => list.filter(b => b.a === x || b.b === x).length;
    const key = x => x && [x.radical, x.lone, x.charge, x.circled, x.label, x.el].join();
    if (!old || key(old) !== key(a) || count(a.id, Object.values(before.bonds)) !== adj[a.id].length || !a.spots && markItems(a, null).length) placeSpots(doc, a, adj[a.id]);
  }
}

export function followHosts(before, doc) {
  for (const o of Object.values(doc.objects)) {
    const old = o.on && before.objects[o.id];
    if (!old || old.on !== o.on || old.x !== o.x || old.y !== o.y || old.x1 !== o.x1 || old.y1 !== o.y1) continue;
    const a = anchor(before, o.on), b = anchor(doc, o.on);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (o.x1 === undefined) { o.x += dx; o.y += dy; } else { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; } // a caption, or an orbital's box
  }
}

/** The direction in which text beside an arrow is: away from its line, upwards (or to the right of a vertical arrow) for side 1. */
function awayFrom(arrow, side) {
  const dx = arrow.x2 - arrow.x1, dy = arrow.y2 - arrow.y1, l = Math.hypot(dx, dy) || 1;
  const up = -dx / l < -0.01 || (Math.abs(dx / l) <= 0.01 && dy > 0) ? 1 : -1; // turn to the side that points up
  return { x: dy / l * up * side, y: -dx / l * up * side };
}
const reach = (n, { w, h }) => Math.abs(n.x) * w / 2 + Math.abs(n.y) * h / 2;
/** Which side of its arrow a caption is on: 1 above, -1 below. */
export function sideOf(arrow, o) {
  const { w, h } = layoutText(o), m = arrowMiddle(arrow), n = awayFrom(arrow, 1);
  return (textLeft(o, w) + w / 2 - m.x) * n.x + (o.y + h / 2 - m.y) * n.y < 0 ? -1 : 1;
}
/** Put a centred caption beside the middle of an arrow. */
export function placeBeside(arrow, o, side) {
  const size = layoutText(o), m = arrowMiddle(arrow), n = awayFrom(arrow, side), gap = 2.5 + arrow.w * (arrow.shaft === 'single' ? 1 : 4) + reach(n, size);
  o.align = 'center';
  o.x = m.x + n.x * gap;
  o.y = m.y + n.y * gap - size.h / 2;
}
/** Run an edit that changes the size of a caption beside an arrow, and let it grow away from the arrow. */
export function growBeside(arrow, o, edit) {
  const n = awayFrom(arrow, sideOf(arrow, o)), before = layoutText(o), y = o.y + before.h / 2;
  edit();
  const after = layoutText(o), more = reach(n, after) - reach(n, before);
  o.x += n.x * more;
  o.y = y + n.y * more - after.h / 2;
}

/* ---------- arranging ---------- */
/** Whole molecules and single objects touched by a selection, each with the captions that belong to it. */
export function unitsOf(doc, ids) {
  const units = [...components(doc).filter(c => c.some(i => ids.has(i))).map(c => new Set(c)), ...[...ids].filter(i => doc.objects[i] && !ids.has(doc.objects[i].on)).map(i => new Set([i]))];
  for (const unit of units) for (const o of captionsOn(doc, unit)) if (!units.some(u => u.has(o.id))) unit.add(o.id);
  return units;
}

/** Line up or distribute molecules and objects. `how`: left, center, right, top, middle, bottom, distH, distV. */
export function align(doc, ids, how) {
  const us = unitsOf(doc, ids).map(u => ({ u, b: bounds(doc, new Set([...u].filter(i => !u.has(doc.objects[i]?.on)))) }));
  if (us.length < 2) return;
  const all = bounds(doc, new Set(us.flatMap(x => [...x.u])));
  const shift = (u, dx, dy) => transform(doc, u, p => ({ x: p.x + dx, y: p.y + dy }));
  if (how === 'distH' || how === 'distV') {
    const i = how === 'distH' ? 0 : 1;
    us.sort((a, b) => a.b[i] - b.b[i]);
    const gap = (all[i + 2] - all[i] - us.reduce((s, x) => s + x.b[i + 2] - x.b[i], 0)) / (us.length - 1);
    let at = all[i];
    for (const x of us) {
      const d = at - x.b[i];
      shift(x.u, i ? 0 : d, i ? d : 0);
      at += x.b[i + 2] - x.b[i] + gap;
    }
    return;
  }
  for (const { u, b } of us) {
    const d = {
      left: [all[0] - b[0], 0], right: [all[2] - b[2], 0], center: [(all[0] + all[2] - b[0] - b[2]) / 2, 0],
      top: [0, all[1] - b[1]], bottom: [0, all[3] - b[3]], middle: [0, (all[1] + all[3] - b[1] - b[3]) / 2],
    }[how];
    shift(u, ...d);
  }
}

/** Average position of some points. */
const centroid = P => ({ x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length });

/** The atoms that hang from `from` on the far side of `centre`, or null if the branch comes back to `centre` (a ring). */
function branchOf(adj, centre, from) {
  const others = new Set(adj[centre].map(n => n.o.id).filter(id => id !== from)), seen = new Set([centre, from]), todo = [from];
  while (todo.length) for (const n of adj[todo.pop()]) {
    if (others.has(n.o.id)) return null; // reached another bond of the centre
    if (!seen.has(n.o.id)) { seen.add(n.o.id); todo.push(n.o.id); }
  }
  seen.delete(centre);
  return seen;
}

/**
 * Directions for the four bonds of an atom outside rings, as chemists draw them: the two biggest branches form the
 * main chain at 120°, the two smaller ones are 60° apart on the other side, each 90° from its nearer main bond.
 * Returns a target angle (radians) for each neighbour in `nb`, or null when this does not apply.
 */
export function fourBondAngles(a, nb, adj) {
  const branches = nb.map(n => branchOf(adj, a.id, n.o.id));
  if (branches.some(s => s === null)) return null;
  const sizes = branches.map(s => s.size);
  const dir = nb.map(n => ang(a, n.o)), diff = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
  // the biggest branch, then the one that is most in line with it among the next biggest
  const order = nb.map((_, i) => i).sort((p, q) => sizes[q] - sizes[p]), m1 = order[0];
  const rest = order.slice(1), best = Math.max(...rest.map(i => sizes[i]));
  const m2 = rest.filter(i => sizes[i] === best).sort((p, q) => diff(dir[q], dir[m1]) - diff(dir[p], dir[m1]))[0];
  const small = order.filter(i => i !== m1 && i !== m2);
  // keep the current sides: the main chain's middle direction, and which side of it the first main bond is on
  const mid = Math.atan2(Math.sin(dir[m1]) + Math.sin(dir[m2]), Math.cos(dir[m1]) + Math.cos(dir[m2]));
  const side = Math.sin(dir[m1] - mid) >= 0 ? 1 : -1, out = [];
  out[m1] = mid + side * 60 * DEG;
  out[m2] = mid - side * 60 * DEG;
  const spots = [mid + Math.PI - side * 30 * DEG, mid + Math.PI + side * 30 * DEG]; // the first one is next to m1
  const keep = diff(dir[small[0]], spots[0]) + diff(dir[small[1]], spots[1]) <= diff(dir[small[0]], spots[1]) + diff(dir[small[1]], spots[0]);
  out[small[0]] = spots[keep ? 0 : 1];
  out[small[1]] = spots[keep ? 1 : 0];
  out.branches = branches;
  return out;
}

/** Whether a bond is part of a ring: its two atoms stay connected without it. */
function inCycle(adj, from, to, bond) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) for (const n of adj[todo.pop()]) {
    if (n.b.id === bond || seen.has(n.o.id)) continue;
    if (n.o.id === to) return true;
    seen.add(n.o.id);
    todo.push(n.o.id);
  }
  return false;
}

/**
 * Rebuild everything outside rings bond by bond from the relaxed shape: exact bond lengths, 120° chains that zig-zag,
 * straight triple bonds, and each ring system moved as one rigid piece. Relaxing alone leaves long chains slowly
 * curving, because small errors at each atom add up.
 */
function layoutChains(doc, comp, adj, inRing, ringAtoms, isLinear, L, opts, ref = null) {
  const R = Object.fromEntries(comp.map(id => [id, { id, x: doc.atoms[id].x, y: doc.atoms[id].y }])); // the relaxed shape
  const dirR = (u, v) => ang(R[u], R[v]), at = id => doc.atoms[id], dir = (u, v) => ang(at(u), at(v));
  const norm = t => Math.atan2(Math.sin(t), Math.cos(t));
  const snap = (t, step = opts.step) => { const s = Math.round(t / (step * DEG)) * step * DEG; return Math.abs(norm(t - s)) <= opts.tolerance * DEG + 1e-9 ? s : t; };
  /**
   * Where the bonds out of a ring atom go (GR-4.2): into the widest gap between its ring bonds, one on the bisector,
   * two 60° apart about it, more spread evenly. `pos` gives positions (relaxed or placed). Returns { neighbour: direction }.
   */
  const outward = (u, pos, snapped) => {
    const ring = adj[u].filter(n => inRing.has(n.b.id)).map(n => ang(pos(u), pos(n.o.id))).sort((p, q) => p - q);
    const ext = adj[u].filter(n => !inRing.has(n.b.id)).map(n => n.o.id), out = {};
    if (!ext.length || !ring.length) return out;
    let start = ring[ring.length - 1], gap = 2 * Math.PI - (ring[ring.length - 1] - ring[0]);
    for (let i = 1; i < ring.length; i++) if (ring[i] - ring[i - 1] > gap) { gap = ring[i] - ring[i - 1]; start = ring[i - 1]; }
    if (ring.length === 1) gap = 2 * Math.PI;
    let mid = start + gap / 2;
    if (snapped) mid = snap(mid);
    const k = ext.length, spread = k === 2 && opts.ringPairs60 && gap > 150 * DEG ? 30 * DEG : gap / (k + 1) * (k - 1) / 2;
    const dirs = k === 1 ? [mid] : ext.map((_, i) => mid - spread + 2 * spread * i / (k - 1));
    // keep the side each substituent was drawn on
    const order = [...ext].sort((p, q) => norm(dirR(u, p) - mid) - norm(dirR(u, q) - mid));
    order.forEach((v, i) => { out[v] = dirs[i]; });
    return out;
  };
  // ring systems: atoms joined by ring bonds
  const unitOf = {};
  for (const id of comp) if (ringAtoms.has(id) && !unitOf[id]) {
    const unit = [id], todo = [id];
    unitOf[id] = unit;
    while (todo.length) for (const n of adj[todo.pop()]) if (inRing.has(n.b.id) && !unitOf[n.o.id]) { unitOf[n.o.id] = unit; unit.push(n.o.id); todo.push(n.o.id); }
  }
  const placed = new Set(), turn = {}, parent = {}, queue = [];
  const put = (id, x, y, t, from) => { at(id).x = x; at(id).y = y; turn[id] = t; parent[id] = from; placed.add(id); queue.push(id); };
  const placeUnit = (unit, anchor, x, y, t, from) => { // move a ring system rigidly so `anchor` lands on (x, y), turned by t
    const cs = Math.cos(t), sn = Math.sin(t);
    for (const id of unit) {
      const dx = R[id].x - R[anchor].x, dy = R[id].y - R[anchor].y;
      put(id, x + dx * cs - dy * sn, y + dx * sn + dy * cs, t, id === anchor ? from : null);
    }
  };
  // start from the biggest ring system, or else from the atom with the most bonds
  const units = [...new Set(Object.values(unitOf))].sort((a, b) => (ref && b.includes(ref[0])) - (ref && a.includes(ref[0])) || b.length - a.length);
  if (units.length) placeUnit(units[0], units[0][0], R[units[0][0]].x, R[units[0][0]].y, 0, null);
  else {
    const root = [...comp].sort((a, b) => adj[b].length - adj[a].length)[0], first = adj[root][0].o.id, t = snap(dirR(root, first), 30);
    put(first, R[root].x + Math.cos(t) * L, R[root].y + Math.sin(t) * L, 0, root); // one bond as drawn, then the rest from it
    put(root, R[root].x, R[root].y, 0, first);
    queue.reverse();
  }
  while (queue.length) {
    const u = queue.shift(), p = parent[u], nb = adj[u].map(n => n.o.id), kids = nb.filter(v => !placed.has(v));
    if (!kids.length) continue;
    const want = {}; // the direction of each new bond
    if (unitOf[u]) { // a ring atom: its substituents point out of the ring
      const out = outward(u, at, true);
      for (const v of kids) want[v] = out[v] ?? snap(dirR(u, v) + turn[u]);
    } else if (p == null || adj[u].length > 4) { // keep the relaxed directions, turned with the atom
      for (const v of kids) want[v] = snap(dirR(u, v) + turn[u]);
    } else if (isLinear(u)) {
      for (const v of kids) want[v] = dir(u, p) + Math.PI;
    } else if (adj[u].length <= 3) {
      // the chain goes on at 120°, away from the atom before (a zig-zag); a branch takes the other 120°
      // the atom before p along the chain: p's own parent, or (at the start) its other placed neighbour
      const back = dir(u, p), g = parent[p] != null && parent[p] !== u ? parent[p] : adj[p].map(n => n.o.id).find(x => x !== u && placed.has(x));
      const options = [back + 120 * DEG, back - 120 * DEG];
      const size = v => branchOf(adj, u, v)?.size ?? Infinity, main = [...kids].sort((a, b) => size(b) - size(a))[0];
      let pick;
      if (g != null && !unitOf[p] && adj[p].length <= 3 && !isLinear(p)) {
        const side = t => Math.sign(Math.cos(back) * Math.sin(t) - Math.sin(back) * Math.cos(t));
        const gSide = Math.sign(Math.cos(back) * (at(g).y - at(u).y) - Math.sin(back) * (at(g).x - at(u).x));
        pick = options.find(t => side(t) !== gSide) ?? options[0];
      } else if (opts.outward) { // a side chain bends away from the rest of the molecule
        const away = t => { let s = 0; for (const id of placed) if (id !== u) { const q = at(id), d = Math.hypot(q.x - at(u).x - Math.cos(t) * L, q.y - at(u).y - Math.sin(t) * L); s += 1 / (d * d + 1); } return -s; };
        pick = away(options[0]) >= away(options[1]) ? options[0] : options[1];
      } else pick = norm(dirR(u, main) - dirR(u, p)) > 0 ? options[0] : options[1]; // keep the side it was drawn on
      want[main] = pick;
      for (const v of kids) if (v !== main) want[v] = pick === options[0] ? options[1] : options[0];
    } else { // four bonds: the layout chosen for them, turned so the bond already placed fits
      const order = [...adj[u]].sort((a, b) => dirR(u, a.o.id) - dirR(u, b.o.id)), nbR = order.map(n => ({ ...n, o: R[n.o.id] }));
      const out = fourBondAngles(R[u], nbR, adj) || order.map(n => dirR(u, n.o.id)), i = order.findIndex(n => n.o.id === p);
      const t = dir(u, p) - out[i];
      order.forEach((n, j) => { if (kids.includes(n.o.id)) want[n.o.id] = out[j] + t; });
    }
    for (const v of kids) {
      const x = at(u).x + Math.cos(want[v]) * L, y = at(u).y + Math.sin(want[v]) * L;
      if (unitOf[v]) placeUnit(unitOf[v], v, x, y, norm(want[v] + Math.PI - (outward(v, id => R[id])[u] ?? dirR(v, u))), u); // the ring's bond back points at u
      else put(v, x, y, norm(want[v] - dirR(u, v)), u);
    }
  }
}

/**
 * Settings of Clean up (see the IUPAC recommendations of 2008, GR-3 and GR-4):
 * step: bonds out of rings and chain starts point in multiples of this angle (15 or 30°), when within `tolerance` of one;
 * regularRings: rings become regular polygons, fused rings share their bonds exactly;
 * ringPairs60: two substituents on one ring atom are 60° apart (GR-4.2.3), not spread over the outside angle;
 * horizontal: turn the molecule so its long axis is horizontal (GR-3.1.1), a lone ring with upright sides, C=O above;
 * outward: side chains leave a ring or chain away from the rest of the molecule;
 * untangle: bonds that come to cross, and atoms that land on each other, are moved apart by turning side chains over.
 *   Bonds that crossed before Clean up cross on purpose and stay as they are;
 * largeRings: rings of 9 atoms or more: 'cycle' draws them as polygons, then puckered (zig-zag) on the next Clean up;
 *   'polygon' always as polygons.
 * first: what the first Clean up does: 'layout' lays the molecule out again; 'straighten' only turns rings so a bond is
 *   across or upright, and side chains to the nearest 30°, keeping the drawing otherwise as it is. The other comes last
 *   (or second) in the round of Clean ups in a row.
 * Options for one run: press counts Clean ups in a row on the same drawing. Molecules with several ring systems take
 * them in turn as the one that keeps its angle; large rings pucker on every second press.
 */
export const CLEAN_UP = { step: 15, tolerance: 8, regularRings: true, ringPairs60: true, horizontal: true, outward: true, untangle: true, largeRings: 'cycle', first: 'layout' };

/** Regularise bond lengths and angles, starting from the current shape. */
export function cleanUp(doc, ids, options = {}) {
  // Centre atoms (η bonds, any-position bonds) stay out of the layout and go back to the middle of their atoms after.
  const centres = Object.values(doc.atoms).filter(a => a.centre), aside = { atoms: {}, bonds: {} };
  for (const a of centres) { aside.atoms[a.id] = a; delete doc.atoms[a.id]; }
  for (const b of Object.values(doc.bonds)) if (aside.atoms[b.a] || aside.atoms[b.b]) { aside.bonds[b.id] = b; delete doc.bonds[b.id]; }
  try { return layOut(doc, ids, options); } finally {
    Object.assign(doc.atoms, aside.atoms);
    Object.assign(doc.bonds, aside.bonds);
    placeCentres(doc);
  }
}
function layOut(doc, ids, options) {
  const opts = { press: 0, ...CLEAN_UP, ...options };
  const adj = adjacency(doc), L = doc.style.bondLength, allRings = opts.regularRings ? findRings(doc, adj) : [];
  const crossed = new Set([...crossings(doc)].flatMap(([id, list]) => list.map(q => [id, q.id].sort().join()))); // on purpose
  const reference = { ref: [], axis: [], link: [], chain: [] }; // what to blink: the reference, the bond put across or upright, side chains turned
  for (const comp of components(doc, adj)) {
    if (comp.length < 2 || (ids && !comp.some(i => ids.has(i)))) continue;
    const c0 = centroid(comp.map(i => doc.atoms[i])); // where the molecule stays
    const drawn = new Map(comp.map(id => [id, { x: doc.atoms[id].x, y: doc.atoms[id].y }])); // for straightening
    for (const id of comp) {
      const a = doc.atoms[id], nb = [...adj[id]].sort((p, q) => ang(a, p.o) - ang(a, q.o));
      const four = nb.length === 4 ? fourBondAngles(a, nb, adj) : null;
      if (four) nb.forEach((n, i) => {
        const t = four[i] - ang(a, n.o), cs = Math.cos(t), sn = Math.sin(t);
        for (const b of four.branches[i]) {
          const p = doc.atoms[b], x = p.x - a.x, y = p.y - a.y;
          p.x = a.x + x * cs - y * sn;
          p.y = a.y + x * sn + y * cs;
        }
      });
    }
    const P = comp.map(i => doc.atoms[i]), idx = new Map(comp.map((id, i) => [id, i]));
    const cons = [], straight = [], linked = new Set(), key = (i, j) => i < j ? i * 1e4 + j : j * 1e4 + i;
    const link = (i, j, r, k) => {
      if (linked.has(key(i, j))) return;
      linked.add(key(i, j));
      cons.push([i, j, r, k]);
    };
    // bonds in rings, and atoms that sit in a ring or are linear (triple bonds, C=C=C)
    const inRing = new Set(), ringAtoms = new Set(), isLinear = id => adj[id].length === 2 && (adj[id].some(n => n.b.order === 3) || adj[id].every(n => n.b.order === 2));
    for (const id of comp) for (const n of adj[id]) if (id < n.o.id && inCycle(adj, id, n.o.id, n.b.id)) {
      inRing.add(n.b.id);
      ringAtoms.add(id).add(n.o.id);
    }
    const open = id => !ringAtoms.has(id) && !isLinear(id) && adj[id].length <= 4;
    // a chain drawn as a straight line cannot bend by itself: start it as a zig-zag
    const depth = { [comp[0]]: 0 }, todo = [comp[0]];
    while (todo.length) {
      const v = todo.shift();
      for (const n of adj[v]) if (!(n.o.id in depth)) { depth[n.o.id] = depth[v] + 1; todo.push(n.o.id); }
    }
    for (const id of comp) {
      if (adj[id].length !== 2 || !open(id)) continue;
      const a = doc.atoms[id], [p, q] = adj[id].map(n => n.o).sort((u, v) => depth[u.id] - depth[v.id]);
      const t = Math.abs(Math.atan2(Math.sin(ang(a, q) - ang(p, a)), Math.cos(ang(a, q) - ang(p, a))));
      if (t > 10 * DEG) continue; // already bent
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1, s = depth[id] % 2 ? 0.3 : -0.3;
      a.x += -(q.y - p.y) / d * L * s;
      a.y += (q.x - p.x) / d * L * s;
    }
    for (const id of comp) for (const n of adj[id]) link(idx.get(id), idx.get(n.o.id), L, 0.5);
    // each chain bond a–b–c–d: in a plain chain d goes to the far side (a zig-zag); at branches each end keeps its side.
    // Without this every bond may fold either way, and small errors add up to a curved chain.
    const side = (b, c, p) => Math.sign((c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x));
    for (const id of comp) for (const n of adj[id]) {
      const b = doc.atoms[id], c = n.o;
      if (id > c.id || inRing.has(n.b.id) || !open(id) || !open(c.id)) continue;
      const plain = adj[id].length === 2 && adj[c.id].length === 2;
      for (const m of adj[id]) for (const o of adj[c.id]) {
        if (m.o.id === c.id || o.o.id === id || m.o.id === o.o.id) continue;
        const trans = plain || side(b, c, m.o) !== side(b, c, o.o);
        link(idx.get(m.o.id), idx.get(o.o.id), trans ? Math.sqrt(7) * L : 2 * L, 0.25);
      }
    }
    for (const id of comp) {
      const a = doc.atoms[id], nb = [...adj[id]].sort((p, q) => ang(a, p.o) - ang(a, q.o)), k = nb.length;
      if (k < 2) continue;
      const four = k === 4 ? fourBondAngles(a, nb, adj) : null;
      if (four) { // every pair, so the shape is fixed: main chain at 120°, the smaller branches 60° apart
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
          const t = Math.abs(Math.atan2(Math.sin(four[i] - four[j]), Math.cos(four[i] - four[j])));
          link(idx.get(nb[i].o.id), idx.get(nb[j].o.id), 2 * L * Math.sin(t / 2), 0.25);
        }
        continue;
      }
      const pairs = k === 2 ? [[0, 1]] : nb.map((_, i) => [i, (i + 1) % k]);
      const ring = pairs.map(([i, j]) => {
        const p = shortestPath(adj, nb[i].o.id, nb[j].o.id, null, id);
        return p && p.length < 8 ? 180 - 360 / (p.length + 1) : 0;
      });
      const linear = k === 2 && (nb.some(n => n.b.order === 3) || nb.every(n => n.b.order === 2));
      if (linear && !ring[0]) straight.push([idx.get(id), idx.get(nb[0].o.id), idx.get(nb[1].o.id)]); // triple bonds and C=C=C
      const fixed = ring.reduce((s, r) => s + r, 0), open = ring.filter(r => !r).length;
      pairs.forEach(([i, j], q) => {
        const t = ring[q] || (k === 2 ? (linear ? 180 : 120) : Math.min(170, Math.max(40, (360 - fixed) / open)));
        link(idx.get(nb[i].o.id), idx.get(nb[j].o.id), 2 * L * Math.sin(t * DEG / 2), 0.25);
      });
    }
    for (let it = 0; it < 600; it++) {
      if (it < 400 && P.length < 250) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        if (linked.has(key(i, j))) continue;
        const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || 0.01, min = L * 1.6;
        if (d >= min) continue;
        const f = (min - d) / d * 0.06;
        P[i].x -= dx * f;
        P[i].y -= dy * f;
        P[j].x += dx * f;
        P[j].y += dy * f;
      }
      for (const [i, j, r, k] of cons) {
        const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || 0.01, f = (d - r) / d * k;
        P[i].x += dx * f;
        P[i].y += dy * f;
        P[j].x -= dx * f;
        P[j].y -= dy * f;
      }
      // a distance alone hardly pulls near 180°, so put linear atoms on the line through their neighbours
      for (const [i, p, q] of straight) {
        const mx = (P[p].x + P[q].x) / 2 - P[i].x, my = (P[p].y + P[q].y) / 2 - P[i].y;
        P[i].x += mx * 0.5;
        P[i].y += my * 0.5;
        P[p].x -= mx * 0.25;
        P[p].y -= my * 0.25;
        P[q].x -= mx * 0.25;
        P[q].y -= my * 0.25;
      }
    }
    if (opts.regularRings) regularRings(doc, comp, adj, allRings, L, opts.largeRings === 'cycle' && opts.press >= 1);
    // turn so the main rings (or else all bonds) lie on 30° directions; the chains are then built from there
    const units = ringSystems(comp, adj, inRing), main = units[0] || null, inMain = new Set(main || comp);
    const ringBonds = comp.flatMap(id => adj[id].filter(n => id < n.o.id && inRing.has(n.b.id) && inMain.has(id)).map(n => ang(doc.atoms[id], n.o)));
    turnAbout(P, alignTurn(ringBonds.length ? ringBonds : comp.flatMap(id => adj[id].filter(n => id < n.o.id).map(n => ang(doc.atoms[id], n.o)))));
    layoutChains(doc, comp, adj, inRing, ringAtoms, isLinear, L, opts, main);
    if (opts.untangle) untangle(doc, comp, adj, inRing, isLinear, L, crossed);
    // What this Clean up goes by. The first lays out (or straightens, see opts.first); each one after on a drawing that
    // did not change takes the next reference: each ring and bond of the ring systems put across or upright, then
    // double and triple bonds across, then end atoms on top; then it straightens (or lays out).
    if (opts.horizontal) { // the usual layout: long axis across, C=O up
      const ringPairs = comp.flatMap(id => adj[id].filter(n => id < n.o.id && inRing.has(n.b.id)).map(n => [doc.atoms[id], n.o]));
      turnAbout(P, levelTurn(P, ringPairs));
      faceUp(doc, comp, adj, P);
    }
    { const fine = main && axisBond(doc, main, adj, inRing); if (fine && Math.abs(fine.turn) < 7.5 * DEG) turnAbout(P, fine.turn); } // a bond of the main rings exactly upright or across
    // other references, each kept only when it turns the molecule to a picture not seen yet
    const ringsOf = allRings.length ? allRings : findRings(doc, adj), seenTurns = [0], cands = [];
    for (const c of referenceCandidates(doc, comp, adj, inRing, units, ringsOf)) {
      c.turn ??= referenceTurn(doc, c, adj);
      if (seenTurns.some(t => Math.abs(norm(c.turn - t)) < 0.2 * DEG)) continue;
      seenTurns.push(c.turn);
      cands.push(c);
    }
    // A drawing with rings at odd angles first has its rings lined up, then also its side chains, before anything is
    // laid out again. Whether it had them is decided on the first press (opts.odd carries it to the next ones).
    const odd = opts.odd ?? tiltedRings(comp, adj, inRing, drawn);
    reference.odd ||= odd;
    const slots = odd ? ['align', 'straighten', 'layout', ...cands] : opts.first === 'straighten' ? ['straighten', 'layout', ...cands] : ['layout', ...cands];
    const own = opts.refBond && opts.refBond.every(id => comp.includes(id)); // one selected bond: it is the reference
    const slot = own ? 'layout' : slots[opts.press % slots.length], bondId = (a, b) => adj[a].find(n => n.o.id === b)?.b.id;
    if (slot === 'straighten' || slot === 'align') {
      for (const [id, p] of drawn) Object.assign(doc.atoms[id], p); // back to the drawing as it was
      straighten(doc, comp, adj, inRing, units, reference, slot === 'straighten');
      for (const id of comp) if (doc.atoms[id].radical || doc.atoms[id].lone || doc.atoms[id].charge || doc.atoms[id].spots) placeSpots(doc, doc.atoms[id], adj[id]);
      continue;
    }
    if (slot === 'layout') {
      if (own) { // the selected bond exactly across or upright, the rest following
        const [x, y] = opts.refBond, t = ang(doc.atoms[x], doc.atoms[y]);
        turnAbout(P, norm(Math.round(t / (Math.PI / 2)) * Math.PI / 2 - t));
        reference.ref.push(...(units.find(u => u.includes(x) && u.includes(y)) || [x, y]));
        reference.axis.push(bondId(x, y));
      } else if (main) {
        reference.ref.push(...main);
        const axis = axisBond(doc, main, adj, inRing);
        if (axis) reference.axis.push(bondId(...axis.ids));
      } else reference.ref.push(...cands.find(c => c.type === 'bond')?.ids || []);
    } else {
      turnAbout(P, slot.turn);
      reference.ref.push(...slot.ids);
      if (slot.bond) reference.axis.push(bondId(...slot.bond));
      snapSideChains(doc, units, adj, inRing, ringAtoms, reference); // chains off rings back on 30° steps, as turned
    }
    const c = centroid(P);
    for (const a of P) { a.x += c0.x - c.x; a.y += c0.y - c.y; }
    for (const id of comp) if (doc.atoms[id].radical || doc.atoms[id].lone || doc.atoms[id].charge || doc.atoms[id].spots) placeSpots(doc, doc.atoms[id], adj[id]);
  }
  return reference;
}

/**
 * What Clean up can take as its reference, in order: each ring system (biggest first; for a molecule without rings
 * the bond its chains are built from), then one double or triple bond outside rings. Each is
 * { type: 'ring' | 'bond', ids }. To work around one atom instead, select it and use `spreadAtom`.
 */
function referenceCandidates(doc, comp, adj, inRing, units, rings) {
  const out = [];
  for (const unit of units) { // each ring once, with its bond nearest to across or upright put exactly so
    const inUnit = new Set(unit), own = rings.filter(r => r.every(id => inUnit.has(id))).sort((a, b) => b.length - a.length);
    for (const ring of own) {
      let best = null;
      ring.forEach((id, i) => {
        const other = ring[(i + 1) % ring.length], t = ang(doc.atoms[id], doc.atoms[other]), turn = norm(Math.round(t / (Math.PI / 2)) * Math.PI / 2 - t);
        if (!best || Math.abs(turn) < Math.abs(best.turn) - 1e-9) best = { type: 'ring', ids: ring, bond: [id, other], turn };
      });
      out.push(best);
    }
  }
  if (!units.length) {
    const root = [...comp].sort((a, b) => adj[b].length - adj[a].length)[0];
    out.push({ type: 'bond', ids: [root, adj[root][0].o.id] });
  }
  const seen = new Set(out.map(c => c.ids.slice().sort().join()));
  // then one double or triple bond outside rings: one is enough, the drawing can be turned by hand after
  const multiple = comp.flatMap(id => adj[id].filter(n => id < n.o.id && n.b.order > 1 && !inRing.has(n.b.id) && !seen.has([id, n.o.id].sort().join())).map(n => [id, n.o.id]))[0];
  if (multiple) out.push({ type: 'bond', ids: multiple });
  return out;
}

/** The turn that shows a reference at its best: a bond across, an end atom on top. */
function referenceTurn(doc, ref, adj) {
  const at = id => doc.atoms[id];
  if (ref.type === 'bond') {
    const t = ang(at(ref.ids[0]), at(ref.ids[1]));
    return Math.abs(norm(-t)) <= Math.PI / 2 ? norm(-t) : norm(Math.PI - t);
  }
  const id = ref.ids[0], nb = adj[id][0].o;
  return norm(-Math.PI / 2 - ang(nb, at(id)));
}

/** The ring bond of a ring system nearest to lying across or upright, and the turn that puts it exactly so. */
function axisBond(doc, unit, adj, inRing) {
  const inUnit = new Set(unit);
  let best = null;
  for (const id of unit) for (const n of adj[id]) {
    if (id > n.o.id || !inUnit.has(n.o.id) || !inRing.has(n.b.id)) continue;
    const t = ang(doc.atoms[id], n.o), turn = norm(Math.round(t / (Math.PI / 2)) * Math.PI / 2 - t);
    if (!best || Math.abs(turn) < Math.abs(best.turn) - 1e-9) best = { ids: [id, n.o.id], turn };
  }
  return best;
}

/** Turn atoms about a point. */
function turnSome(doc, ids, about, r) {
  const cs = Math.cos(r), sn = Math.sin(r);
  for (const id of ids) {
    const p = doc.atoms[id], x = p.x - about.x, y = p.y - about.y;
    p.x = about.x + x * cs - y * sn;
    p.y = about.y + x * sn + y * cs;
  }
}

/**
 * Straighten a drawing without laying it out again: the main ring system turns (with the whole molecule) so its bond
 * nearest to across or upright is exactly so; every other ring system does the same with what hangs beyond it; and
 * each side chain whose bond to a ring is at an odd angle turns about the ring atom to the nearest multiple of 30°,
 * the rest of the chain following. Fills `marks` with what to blink.
 */
function straighten(doc, comp, adj, inRing, units, marks, chains = true) {
  const at = id => doc.atoms[id], bondId = (a, b) => adj[a].find(n => n.o.id === b)?.b.id;
  if (!units.length) { // no rings: the whole molecule, so that most bonds lie on 30°
    turnSome(doc, comp, centroid(comp.map(at)), alignTurn(comp.flatMap(id => adj[id].filter(n => id < n.o.id).map(n => ang(at(id), n.o)))));
    return;
  }
  const main = units[0], inMain = new Set(main), step = 30 * DEG;
  units.forEach((unit, k) => {
    const axis = axisBond(doc, unit, adj, inRing);
    if (k === 0) {
      turnSome(doc, comp, centroid(main.map(at)), axis.turn);
      marks.ref.push(...main);
    } else { // turn this ring system with what hangs beyond it, about the atom that leads back to the main one
      const inUnit = new Set(unit);
      let hinge = null;
      for (const x of unit) for (const n of adj[x]) if (!hinge && !inUnit.has(n.o.id)) {
        const beyond = branchOf(adj, n.o.id, x);
        if (beyond && !beyond.has(main[0])) hinge = { x, beyond };
      }
      if (hinge) turnSome(doc, hinge.beyond, { ...at(hinge.x) }, axis.turn);
    }
    if (axis) marks.axis.push(bondId(...axis.ids));
    if (chains) for (const u of unit) for (const n of adj[u]) { // side chains at odd angles
      if (inRing.has(n.b.id)) continue;
      const v = n.o.id, beyond = branchOf(adj, u, v);
      if (!beyond || beyond.has(main[0]) || (k > 0 && [...beyond].some(id => inMain.has(id)))) continue; // that way lies the main ring
      const t = ang(at(u), at(v)), turn = norm(Math.round(t / step) * step - t);
      if (Math.abs(turn) < 0.5 * DEG) continue;
      turnSome(doc, beyond, { ...at(u) }, turn);
      marks.link.push(n.b.id);
      marks.chain.push(...beyond);
    }
  });
}

/**
 * Put a selected chain at good angles and keep the rest of the molecule as it is. The chain is followed from where it
 * joins the rest: its first bond turns to the nearest 30°, and each bond after it to a 120° zig-zag (straight through
 * triple bonds and C=C=C, or another 30° step where that is much nearer), whatever hangs beyond each bond following it.
 * Returns what to blink ({ link, chain }), or null when the selection is not a part of a molecule joined at one place.
 */
export function straightenChain(doc, selected) {
  const adj = adjacency(doc), at = id => doc.atoms[id], S = new Set([...selected].filter(id => doc.atoms[id]));
  const roots = [...S].flatMap(u => adj[u].filter(n => !S.has(n.o.id)).map(n => ({ x: n.o.id, u, b: n.b })));
  if (!roots.length || !S.size) return null;
  const root = roots.find(r => branchOf(adj, r.x, r.u)) ;
  if (!root) return null;
  const step = 30 * DEG, marks = { link: [root.b.id], chain: [...S] }, done = new Set([root.x]);
  const t = ang(at(root.x), at(root.u)), beyond = branchOf(adj, root.x, root.u);
  if (beyond) turnSome(doc, beyond, { ...at(root.x) }, norm(Math.round(t / step) * step - t));
  zigzagOut(doc, adj, [[root.x, root.u]], S, done);
  return marks;
}

/**
 * Walk outwards from each [from, to] pair and turn every bond beyond it onto the usual zig-zag: 60° to either side
 * where it can, else 30°, 90° or 120°, and straight on through a triple bond or an allene. Only atoms in `inSet`
 * are moved, and only branches that do not lead back into a ring.
 */
function zigzagOut(doc, adj, seeds, inSet, done = new Set()) {
  const at = id => doc.atoms[id];
  const turn = (p, c, delta) => { const beyond = branchOf(adj, p, c); if (beyond) turnSome(doc, beyond, { ...at(p) }, delta); };
  const linear = id => adj[id].length === 2 && (adj[id].some(n => n.b.order === 3) || adj[id].every(n => n.b.order === 2));
  const todo = [...seeds];
  while (todo.length) {
    const [p, c] = todo.shift();
    done.add(c);
    const into = ang(at(p), at(c));
    for (const n of adj[c]) {
      const d = n.o.id;
      if (done.has(d) || !inSet.has(d) || !branchOf(adj, c, d)) continue;
      const now = ang(at(c), at(d)), taken = adj[c].filter(m => m.o.id !== d && (done.has(m.o.id) || !inSet.has(m.o.id))).map(m => ang(at(c), m.o));
      const options = linear(c) ? [[0, 0]] : [[60, 0], [-60, 0], [0, 0.35], [30, 0.6], [-30, 0.6], [90, 0.6], [-90, 0.6], [120, 0.9], [-120, 0.9]];
      let best = null;
      for (const [deg, cost] of options) {
        const t = into + deg * DEG, clash = taken.some(x => Math.abs(norm(t - x)) < 40 * DEG) ? 10 : 0;
        const score = Math.abs(norm(t - now)) + cost + clash;
        if (!best || score < best.score) best = { t, score };
      }
      turn(c, d, norm(best.t - now));
      done.add(d);
      todo.push([c, d]);
    }
  }
}

/** How the bonds of an atom are spread, in degrees: 120° for two or three, and 120° + 60° on the far side for four. */
const SPREAD = { 2: [0, 120], 3: [0, 120, 240], 4: [0, 120, 210, 270] };

/**
 * A metal centre is drawn flat as its coordination shape instead, upright, every bond plain: wedges and hashes say
 * more about a metal's geometry than a drawing can keep true, so they are not used and any already there are
 * flattened. A count with more than one shape cycles through them on repeated Clean up. Bonds drawn as anything
 * else (dative, dashed) keep their look.
 */
const COORDINATION = {
  4: [[0, 120, 210, 270], [30, 150, 210, 330]],      // as a carbon is drawn, then the cross seen from above
  5: [[20, 90, 180, 270, 340]],                      // trigonal bipyramidal, flat
  6: [[30, 90, 150, 210, 270, 330]],                 // octahedral: a six-pointed star
};
const STEREO = new Set(['wedge', 'hash']); // flattened on a metal centre, so the shape reads as drawn
/** A metal centre: by its element, or by its label, since M and the like are written as a label over a generic atom. */
const metalCentre = a => isMetal(a.el) || isMetal(a.label);

/**
 * Clean up around one atom: its bonds are spread at the usual angles (180° when it is linear, else SPREAD), turned
 * as little as possible, and the chain hanging from each is then laid out at 30° steps. Bonds that lead into a ring
 * cannot move, so the rest are fitted around them. Returns what to blink, or null when nothing could move.
 */
export function spreadAtom(doc, centre, options = {}) {
  const adj = adjacency(doc), at = id => doc.atoms[id];
  if (!at(centre) || !adj[centre] || adj[centre].length < 2) return null;
  const arms = adj[centre].map(n => ({ id: n.o.id, bond: n.b, now: ang(at(centre), n.o), branch: branchOf(adj, centre, n.o.id) }))
    .sort((a, b) => a.now - b.now); // in the order they go round, so the directions can be handed out in order too
  if (!arms.some(m => m.branch)) return null;
  const linear = arms.length === 2 && (arms.some(m => m.bond.order === 3) || arms.every(m => m.bond.order === 2));
  const shapes = metalCentre(at(centre)) ? COORDINATION[arms.length] : null;
  const shape = shapes ? shapes[(options.press || 0) % shapes.length] : null;
  const spread = shape || (linear ? [0, 180] : SPREAD[arms.length] || arms.map((_, i) => i * 360 / arms.length));
  let best = null; // the base direction and the first arm's slot that together move the arms least
  const turns = shape ? 1 : 24; // a coordination shape is always drawn upright, so only which arm goes where is chosen
  for (let k = 0; k < turns; k++) for (let shift = 0; shift < arms.length; shift++) {
    const want = arms.map((_, i) => norm(k * 15 * DEG + spread[(i + shift) % arms.length] * DEG));
    const cost = arms.reduce((s, m, i) => s + Math.abs(norm(want[i] - m.now)) * (m.branch ? 1 : 12), 0); // a bond into a ring weighs most
    if (!best || cost < best.cost - 1e-9) best = { cost, want, shift };
  }
  for (const [i, m] of arms.entries()) if (m.branch) turnSome(doc, m.branch, { ...at(centre) }, norm(best.want[i] - m.now));
  if (shape) for (const m of arms) if (STEREO.has(m.bond.type) && m.bond.order === 1) m.bond.type = 'plain'; // the shape is read flat
  const moved = arms.filter(m => m.branch), inSet = new Set(moved.flatMap(m => [...m.branch]));
  zigzagOut(doc, adj, moved.map(m => [centre, m.id]), inSet, new Set([centre]));
  return { ref: [centre], link: moved.map(m => m.bond.id), chain: [...inSet] };
}

/**
 * Whether the rings of a molecule are well drawn but turned off the 15° directions: all ring bonds the same length,
 * and the angles inside the rings those of regular rings. Badly drawn rings are laid out again instead.
 */
function tiltedRings(comp, adj, inRing, at) {
  const lengths = [], angles = [];
  for (const id of comp) {
    const ring = adj[id].filter(n => inRing.has(n.b.id)), p = at.get(id);
    for (const n of ring) if (id < n.o.id) {
      const q = at.get(n.o.id);
      lengths.push(Math.hypot(q.x - p.x, q.y - p.y));
      angles.push(Math.atan2(q.y - p.y, q.x - p.x) / DEG);
    }
    if (ring.length === 2) {
      const [a, b] = ring.map(n => at.get(n.o.id)), inside = Math.abs(norm(Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(b.y - p.y, b.x - p.x))) / DEG;
      if (![60, 90, 108, 120, 128.57, 135].some(x => Math.abs(inside - x) < 3)) return false;
    }
  }
  if (!lengths.length || Math.max(...lengths) > Math.min(...lengths) * 1.03) return false;
  return angles.some(t => Math.abs(t - Math.round(t / 15) * 15) > 0.5);
}

/**
 * Side chains that leave a ring at an odd angle turn about their ring atom to the nearest 30°, the rest of the chain
 * following. A branch that leads to another ring stays. Marks what turned: the bond in link, the chain in chain.
 */
function snapSideChains(doc, units, adj, inRing, ringAtoms, marks) {
  const at = id => doc.atoms[id], step = 30 * DEG;
  for (const unit of units) for (const u of unit) for (const n of adj[u]) {
    if (inRing.has(n.b.id)) continue;
    const beyond = branchOf(adj, u, n.o.id);
    if (!beyond || [...beyond].some(id => ringAtoms.has(id))) continue;
    const t = ang(at(u), n.o), turn = norm(Math.round(t / step) * step - t);
    if (Math.abs(turn) < 0.5 * DEG) continue;
    turnSome(doc, beyond, { ...at(u) }, turn);
    marks.link.push(n.b.id);
    marks.chain.push(...beyond);
  }
}

/** Ring systems of a molecule (atoms joined by ring bonds), biggest first. */
function ringSystems(comp, adj, inRing) {
  const unitOf = {}, units = [];
  for (const id of comp) if (!unitOf[id] && adj[id].some(n => inRing.has(n.b.id))) {
    const unit = [id], todo = [id];
    unitOf[id] = unit;
    while (todo.length) for (const n of adj[todo.pop()]) if (inRing.has(n.b.id) && !unitOf[n.o.id]) { unitOf[n.o.id] = unit; unit.push(n.o.id); todo.push(n.o.id); }
    units.push(unit);
  }
  return units.sort((a, b) => b.length - a.length);
}

/** Turn a molecule over (180°) when more of its C=O, C=S and C=N groups point down than up (GR-3). */
function faceUp(doc, comp, adj, P) {
  let down = 0;
  for (const id of comp) {
    const a = doc.atoms[id];
    if (a.el === 'C' || adj[id].length !== 1 || adj[id][0].b.order !== 2) continue;
    const dy = a.y - adj[id][0].o.y;
    if (Math.abs(dy) > doc.style.bondLength * 0.3) down += Math.sign(dy);
  }
  if (down > 0) turnAbout(P, Math.PI);
}

/**
 * Move apart atoms that land on each other and bonds that come to cross, by turning side chains over the bond they
 * hang from (a mirror image across that bond keeps every angle). Bonds that crossed before (`crossed`) are on purpose.
 */
function untangle(doc, comp, adj, inRing, isLinear, L, crossed) {
  if (comp.length > 300) return;
  const P = comp.map(id => doc.atoms[id]), near = L * 0.55;
  const bonds = [...new Set(comp.flatMap(id => adj[id].map(n => n.b)))];
  const stereo = new Set(bonds.filter(b => ['wedge', 'hash', 'hollow'].includes(b.type)).flatMap(b => [b.a, b.b]));
  const bonded = new Set(bonds.map(b => [b.a, b.b].sort().join()));
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const badness = () => {
    let n = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++)
      if (!bonded.has([P[i].id, P[j].id].sort().join()) && Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) < near) n++;
    for (let i = 0; i < bonds.length; i++) for (let j = i + 1; j < bonds.length; j++) {
      const p = bonds[i], q = bonds[j];
      if (p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b || crossed.has([p.id, q.id].sort().join())) continue;
      const A = doc.atoms[p.a], B = doc.atoms[p.b], C = doc.atoms[q.a], D = doc.atoms[q.b];
      if (side(A, B, C) * side(A, B, D) < -1e-6 && side(C, D, A) * side(C, D, B) < -1e-6) n++;
    }
    return n;
  };
  // bonds a side chain can turn over: single, not in a ring, the smaller side without wedges
  const hinges = [];
  for (const b of bonds) {
    if (inRing.has(b.id) || b.order !== 1) continue;
    for (const [u, v] of [[b.a, b.b], [b.b, b.a]]) {
      const branch = branchOf(adj, u, v);
      if (branch && branch.size > 1 && branch.size <= comp.length / 2 && ![...branch].some(id => stereo.has(id))) hinges.push({ u, v, branch });
    }
  }
  let now = badness();
  for (let round = 0; round < 6 && now > 0; round++) {
    let best = null;
    for (const h of hinges) {
      const flip = () => { // mirror the branch across the line u–v
        const U = doc.atoms[h.u], V = doc.atoms[h.v], dx = V.x - U.x, dy = V.y - U.y, l2 = dx * dx + dy * dy || 1;
        for (const id of h.branch) {
          const p = doc.atoms[id], t = ((p.x - U.x) * dx + (p.y - U.y) * dy) / l2, fx = U.x + t * dx, fy = U.y + t * dy;
          p.x = 2 * fx - p.x;
          p.y = 2 * fy - p.y;
        }
      };
      flip();
      const score = badness();
      flip();
      if (score < now && (!best || score < best.score)) best = { score, flip };
    }
    if (!best) break;
    best.flip();
    now = best.score;
  }
}

/** Turn points by r about their centre. */
function turnAbout(P, r) {
  if (!r) return;
  const c = centroid(P), cs = Math.cos(r), sn = Math.sin(r);
  for (const a of P) {
    const x = a.x - c.x, y = a.y - c.y;
    a.x = c.x + x * cs - y * sn;
    a.y = c.y + x * sn + y * cs;
  }
}

/** The smallest turn that puts the most bond directions exactly on multiples of 30°. */
function alignTurn(dirs) {
  const step = 30 * DEG, off = t => norm(Math.round(t / step) * step - t);
  let best = 0, score = -1;
  for (const t of dirs) {
    const r = off(t), n = dirs.filter(u => Math.abs(off(u + r)) < 1.5 * DEG).length;
    if (n > score || (n === score && Math.abs(r) < Math.abs(best))) { best = r; score = n; }
  }
  return best;
}

/**
 * The turn, in steps of 30°, that makes the molecule widest and least tall (its main axis horizontal). Rings
 * prefer upright sides, as benzene is usually drawn, unless that makes the molecule much taller.
 */
function levelTurn(P, ringPairs = []) {
  const options = [];
  for (let k = -5; k <= 6; k++) {
    const r = k * 30 * DEG, cs = Math.cos(r), sn = Math.sin(r), xs = P.map(p => p.x * cs - p.y * sn), ys = P.map(p => p.x * sn + p.y * cs);
    const h = Math.max(...ys) - Math.min(...ys), w = Math.max(...xs) - Math.min(...xs);
    const upright = ringPairs.filter(([p, q]) => Math.abs((q.x - p.x) * cs - (q.y - p.y) * sn) < 0.05 * Math.hypot(q.x - p.x, q.y - p.y)).length;
    options.push({ r, s: h / (w + 1e-6) + Math.abs(k) * 1e-3, upright });
  }
  const flat = Math.min(...options.map(o => o.s));
  const fine = options.filter(o => o.s <= flat * 1.4 + 1e-6 && o.upright > 0);
  return (fine.length ? fine.sort((a, b) => a.s - b.s)[0] : options.sort((a, b) => a.s - b.s)[0]).r;
}

/**
 * Make each ring system exact: regular polygons with sides L, fused rings sharing a bond, spiro rings sharing an atom.
 * Bridged systems, which cannot be built this way, keep their relaxed shape.
 */
function regularRings(doc, comp, adj, allRings, L, pucker = false) {
  const inComp = new Set(comp), rings = allRings.filter(r => inComp.has(r[0]) && r.length >= 3 && r.length <= 24);
  const done = new Set();
  for (const first of rings) {
    if (done.has(first)) continue;
    // the rings of this system: those that share atoms, directly or through others
    const system = [first], atoms = new Set(first);
    for (let grew = true; grew;) {
      grew = false;
      for (const r of rings) if (!system.includes(r) && r.some(a => atoms.has(a))) { system.push(r); r.forEach(a => atoms.add(a)); grew = true; }
    }
    system.forEach(r => done.add(r));
    // start with the ring that touches the most others
    system.sort((p, q) => system.filter(r => r !== q && r.some(a => q.includes(a))).length - system.filter(r => r !== p && r.some(a => p.includes(a))).length);
    const pos = new Map(), relaxed = id => doc.atoms[id];
    const polygon = (ring, centre, a0, sense) => { // vertex i at angle a0 + sense·i·360/n
      const n = ring.length, rad = L / (2 * Math.sin(Math.PI / n));
      ring.forEach((id, i) => pos.set(id, { x: centre.x + rad * Math.cos(a0 + sense * i * 2 * Math.PI / n), y: centre.y + rad * Math.sin(a0 + sense * i * 2 * Math.PI / n) }));
    };
    const area = ring => ring.reduce((s, id, i) => { const p = relaxed(id), q = relaxed(ring[(i + 1) % ring.length]); return s + p.x * q.y - q.x * p.y; }, 0);
    { // the first ring where it was, turned as it was
      const c = centroid(system[0].map(relaxed)), p = relaxed(system[0][0]);
      polygon(system[0], c, Math.atan2(p.y - c.y, p.x - c.x), area(system[0]) >= 0 ? 1 : -1);
    }
    let ok = true;
    const left = system.slice(1);
    while (left.length && ok) {
      // next: a ring sharing a bond with what is built, or else an atom
      const shared = r => r.filter(a => pos.has(a));
      const i = left.findIndex(r => shared(r).length === 2) >= 0 ? left.findIndex(r => shared(r).length === 2) : left.findIndex(r => shared(r).length === 1);
      if (i < 0) { ok = left.every(r => shared(r).length === r.length); break; }
      const ring = left.splice(i, 1)[0], n = ring.length, have = shared(ring);
      if (have.length === 2) {
        const ia = ring.indexOf(have[0]), ib = ring.indexOf(have[1]);
        if ((ia + 1) % n !== ib && (ib + 1) % n !== ia) { ok = false; break; } // not one bond: bridged
        const [p, q] = (ia + 1) % n === ib ? [have[0], have[1]] : [have[1], have[0]]; // q follows p in the ring
        const P = pos.get(p), Q = pos.get(q), m = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 }, apothem = L / (2 * Math.tan(Math.PI / n));
        const nx = -(Q.y - P.y) / L, ny = (Q.x - P.x) / L;
        // the new ring goes on the side away from the atoms already built
        const built = [...pos.values()], cb = centroid(built), sgn = (cb.x - m.x) * nx + (cb.y - m.y) * ny > 0 ? -1 : 1;
        const c = { x: m.x + nx * apothem * sgn, y: m.y + ny * apothem * sgn }, ap = Math.atan2(P.y - c.y, P.x - c.x), aq = Math.atan2(Q.y - c.y, Q.x - c.x);
        const sense = norm(aq - ap) > 0 ? 1 : -1, start = ring.indexOf(p), order = ring.map((_, k) => ring[(start + k) % n]);
        polygon(order, c, ap, sense);
      } else if (have.length === 1) { // spiro: the new ring sits where it was drawn, against the shared atom
        const a = have[0], k = ring.indexOf(a), A = pos.get(a), cr = centroid(ring.map(relaxed)), ra = relaxed(a);
        const t = Math.atan2(cr.y - ra.y, cr.x - ra.x), rad = L / (2 * Math.sin(Math.PI / n));
        const c = { x: A.x + rad * Math.cos(t), y: A.y + rad * Math.sin(t) }, order = ring.map((_, j) => ring[(k + j) % n]);
        polygon(order, c, t + Math.PI, area(ring) >= 0 ? 1 : -1);
      } else ok = false;
    }
    if (!ok) continue;
    if (pucker && system.length === 1 && system[0].length >= 9) puckered(system[0], pos, L);
    // keep the system where the relaxed one was
    const ids = [...pos.keys()], c1 = centroid(ids.map(relaxed)), c2 = centroid(ids.map(id => pos.get(id)));
    for (const id of ids) { const p = pos.get(id); doc.atoms[id].x = p.x + c1.x - c2.x; doc.atoms[id].y = p.y + c1.y - c2.y; }
  }
}

/**
 * A large ring drawn puckered: two zig-zag rows joined by an upright bond at each end, every angle 120°. This shape
 * exists for 10, 14, 18… atoms; other sizes keep the polygon. `pos` has the polygon, which this replaces in place.
 */
function puckered(ring, pos, L) {
  const n = ring.length, m = n / 2, dx = L * Math.cos(30 * DEG), up = L / 2;
  if (n % 4 !== 2) return;
  const top = Array.from({ length: m }, (_, i) => ({ x: i * dx, y: i % 2 ? -up : 0 }));
  const shape = [...top, ...top.map(p => ({ x: p.x, y: L - p.y })).reverse()];
  // keep the ring's centre and its direction around
  const area = list => list.reduce((s, p, i) => { const q = list[(i + 1) % n]; return s + p.x * q.y - q.x * p.y; }, 0);
  const before = ring.map(id => pos.get(id)), c0 = centroid(before), c1 = centroid(shape);
  const list = Math.sign(area(before)) === Math.sign(area(shape)) ? shape : [...shape].reverse();
  ring.forEach((id, i) => pos.set(id, { x: list[i].x - c1.x + c0.x, y: list[i].y - c1.y + c0.y }));
}

/** Change drawing style; everything is rescaled to the new bond length. */
export function applyStyle(doc, style, name) {
  const k = style.bondLength / doc.style.bondLength, f = style.fontSize / doc.style.fontSize, w = style.lineWidth / doc.style.lineWidth;
  const b = bounds(doc);
  Object.assign(doc.style, style);
  doc.preset = name;
  if (!b) return;
  const m = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, put = (p, x, y) => {
    p[x] = m.x + (p[x] - m.x) * k;
    p[y] = m.y + (p[y] - m.y) * k;
  };
  for (const a of Object.values(doc.atoms)) put(a, 'x', 'y');
  for (const o of Object.values(doc.objects)) {
    if (o.type === 'text') {
      put(o, 'x', 'y');
      o.size *= f;
      if (o.width) o.width *= f;
    } else {
      put(o, 'x1', 'y1');
      put(o, 'x2', 'y2');
      o.w *= w;
      if (o.bend) o.bend *= k;
    }
  }
}

/* ---------- bond types ---------- */
/** What clicking a bond does: step through the orders, flip a wedge, or move the second line. */
export function cycleBond(doc, b, look) {
  if (look.type === 'plain') {
    if (look.order === 1) setBond(b, { order: b.type !== 'plain' ? 1 : b.order % 3 + 1 });
    else if (look.order === 2 && b.order === 2 && b.type === 'plain') {
      const sides = ['c', 'l', 'r'];
      b.pos = sides[(sides.indexOf(doubleSide(b, doc, adjacency(doc))) + 1) % 3];
    } else setBond(b, { order: look.order });
    return;
  }
  if (b.type === look.type && b.order === look.order) {
    [b.a, b.b] = [b.b, b.a];
    return;
  }
  // The narrow end of a stereo bond belongs at the more substituted atom.
  const adj = adjacency(doc);
  const flip = ['wedge', 'hash', 'hollow'].includes(look.type) && adj[b.b].length > adj[b.a].length;
  setBond(b, { order: look.order, type: look.type }, flip ? b.b : b.a);
}

/** Give bonds a type. When all of them already have it, repeat the click action (flip, or move the second line). */
export function setBonds(doc, ids, look) {
  const bonds = ids.map(i => doc.bonds[i]);
  const all = bonds.every(b => b.order === look.order && b.type === look.type);
  for (const b of bonds) {
    if (look.type === 'plain' && look.order !== 2) setBond(b, { order: look.order });
    else if (all || b.order !== look.order || b.type !== look.type) cycleBond(doc, b, look);
  }
}

/** Set the charge of an atom, or the one at the end of its label. Hydrogens go back to automatic. */
export function setCharge(atom, q) {
  q = Math.max(-4, Math.min(8, q));
  if (atom.label) {
    const p = parseLabel(atom.label);
    if (p.ok) atom.label = p.core + (q ? (q > 0 ? '+' : '-') + (Math.abs(q) > 1 ? Math.abs(q) : '') : '');
    return;
  }
  atom.charge = q;
  atom.h = null;
}
/** Raise or lower a charge. */
export const addCharge = (atom, q) => setCharge(atom, chargeOf(atom) + q);

/* ---------- front and back ---------- */
/** Draw things in front of or behind everything else. Whole molecules move together. */
export function stack(doc, ids, front) {
  const move = (map, chosen) => { // later entries are drawn on top
    const entries = Object.entries(map), picked = entries.filter(([id]) => chosen(id)), rest = entries.filter(([id]) => !chosen(id));
    return Object.fromEntries(front ? [...rest, ...picked] : [...picked, ...rest]);
  };
  for (const id of ids) if (doc.objects[id]) doc.objects[id].back = !front;
  doc.objects = move(doc.objects, id => ids.has(id));
  doc.bonds = move(doc.bonds, id => ids.has(id)); // a bond on top cuts a gap in the bonds it crosses

  const atoms = new Set(components(doc).filter(m => m.some(id => ids.has(id))).flat());
  if (!atoms.size) return;
  const box = bounds(doc, atoms);
  doc.atoms = move(doc.atoms, id => atoms.has(id));
  for (const o of Object.values(doc.objects)) { // molecules share one layer, so objects that overlap have to change sides
    const b = objectBox(o, doc), apart = b[0] > box[2] || b[2] < box[0] || b[1] > box[3] || b[3] < box[1];
    if (!ids.has(o.id) && !apart) o.back = front;
  }
}

/* =================== groups =================== */
// Atoms and objects can share a group name (field `group`). Selecting one of them selects the whole group.
const groupOf = (doc, id) => (doc.atoms[id] || doc.objects[id] || doc.atoms[doc.bonds[id]?.a])?.group || null;

/** These ids, plus everything in the same groups, with the bonds between atoms of those groups. */
export function withGroups(doc, ids) {
  const names = new Set([...ids].map(id => groupOf(doc, id)).filter(Boolean)), out = new Set(ids);
  if (!names.size) return out;
  for (const x of [...Object.values(doc.atoms), ...Object.values(doc.objects)]) if (names.has(x.group)) out.add(x.id);
  for (const b of Object.values(doc.bonds)) if (names.has(doc.atoms[b.a].group) && names.has(doc.atoms[b.b].group)) out.add(b.id);
  return out;
}
/** Make one group of the atoms and objects among these ids. Groups inside it are taken up in it. Returns its name. */
export function group(doc, ids) {
  const name = 'g' + doc.next++;
  for (const id of withGroups(doc, ids)) { const x = doc.atoms[id] || doc.objects[id]; if (x) x.group = name; }
  return name;
}
/** Undo the groups that these ids belong to. */
export function ungroup(doc, ids) {
  for (const id of withGroups(doc, ids)) { const x = doc.atoms[id] || doc.objects[id]; if (x) delete x.group; }
}
/** Give the groups among these ids new names, so a copy does not join the groups of the original. */
export function renameGroups(doc, ids) {
  const names = {};
  for (const id of ids) {
    const x = doc.atoms[id] || doc.objects[id];
    if (x?.group) x.group = names[x.group] ||= 'g' + doc.next++;
  }
}
