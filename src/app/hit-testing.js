// What is under the pointer?
import { atomNear } from '../core/edit.js';
import { adjacency, findRings } from '../core/model.js';
import { samplePath } from '../core/path.js';
import { arrowPoints } from '../core/arrow.js';
import { layoutLabel, objectBox, bracketText, delocalBonds, attachLine } from '../core/render.js';
import { middle, segmentDistance, insidePolygon } from './geometry.js';

/** The atom, bond or object at a point: { type, id } or null. `k` is screen pixels per point. */
export function hitTest(doc, p, k) {
  const L = doc.style.bondLength;
  // 0. A caption that belongs to an atom, such as its number, unless the atom is closer.
  const number = Object.values(doc.objects).reverse().find(o => doc.atoms[o.on] && hitObject(doc, o, p, 1 / k));
  if (number) {
    const m = middle(objectBox(number, doc)), away = q => Math.hypot(q.x - p.x, q.y - p.y);
    if (away(m) < away(doc.atoms[number.on])) return { type: 'obj', id: number.id };
  }
  // 1. Atoms: near the position, or anywhere on the label.
  let atom = atomNear(doc, p, Math.max(L * 0.28, 5 / k));
  if (!atom) {
    const adj = adjacency(doc);
    const inBox = b => p.x > b[0] - 1 && p.x < b[2] + 1 && p.y > b[1] - 1 && p.y < b[3] + 1;
    atom = Object.values(doc.atoms).find(a => layoutLabel(doc, a, adj[a.id])?.boxes.some(inBox));
  }
  if (atom) return { type: 'atom', id: atom.id };
  // 1½. The wavy line of an attachment point. It is not a bond and not quite an atom: clicking it takes hold of the
  // point itself, as clicking a terminal atom would, so the bond it crosses is never picked up by mistake.
  const wavy = attachAt(doc, p, Math.max(L * 0.1, 4 / k));
  if (wavy) return { type: 'atom', id: wavy };
  // 2. The nearest bond.
  let best = null, reach = Math.max(L * 0.2, 4 / k);
  for (const b of Object.values(doc.bonds)) {
    const d = segmentDistance(p, doc.atoms[b.a], doc.atoms[b.b]);
    if (d < reach) { reach = d; best = b; }
  }
  // 2½. An aromatic circle or a delocalized curve, if nearer than any bond: it stands for its atoms and bonds
  const deloc = delocalAt(doc, p, Math.max(L * 0.12, 4 / k));
  if (deloc && (!best || deloc.dist < reach)) return { type: 'deloc', id: deloc.id, atoms: deloc.atoms };
  if (best) return { type: 'bond', id: best.id };
  // 3. The topmost arrow, shape, picture or caption.
  const object = Object.values(doc.objects).reverse().find(o => hitObject(doc, o, p, 4 / k));
  return object ? { type: 'obj', id: object.id } : null;
}

/** The attachment point whose wavy line is under the point, or null. */
export function attachAt(doc, p, reach, adj = adjacency(doc)) {
  for (const a of Object.values(doc.atoms)) {
    if (!a.attach) continue;
    const w = attachLine(doc, a, adj[a.id]);
    if (w && segmentDistance(p, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) < reach) return a.id;
  }
  return null;
}

function hitObject(doc, o, p, reach) {
  /** Is the point on a line through these points? */
  const on = line => line.some((q, i) => i && segmentDistance(p, line[i - 1], q) < reach + 2);
  if (o.type === 'arrow') return on(arrowPoints(o));
  const b = objectBox(o, doc);
  if (p.x < b[0] - reach || p.x > b[2] + reach || p.y < b[1] - reach || p.y > b[3] + reach) return false;
  if (o.type === 'text' || o.type === 'table' || o.fill || o.kind === 'image') return true;
  if (o.kind === 'path') return on(samplePath(o));
  if (o.type === 'bracket') return !!bracketTextAt(doc, o, p, reach) || bracketSide(o, p) < reach + 4;
  const sides = Math.min(p.x - b[0], b[2] - p.x);
  return Math.min(sides, p.y - b[1], b[3] - p.y) < reach + 2;
}

/** How far a point is from the drawn side(s) of brackets, across. */
function bracketSide(o, p) {
  const x0 = Math.min(o.x1, o.x2), x1 = Math.max(o.x1, o.x2);
  if (p.y < Math.min(o.y1, o.y2) - 3 || p.y > Math.max(o.y1, o.y2) + 3) return Infinity;
  return Math.min(o.sides === 'right' ? Infinity : Math.abs(p.x - x0), o.sides === 'left' ? Infinity : Math.abs(x1 - p.x));
}
/** Is the point on the subscript or superscript of brackets, or where an empty one would go? Gives 'sub', 'sup' or null. */
export function bracketTextAt(doc, o, p, reach = 0, empty = false) {
  for (const which of ['sub', 'sup']) {
    if (!o[which] && !empty) continue;
    const { box, size } = bracketText(o, doc, which), right = o[which] ? box[2] : box[0] + size * 1.5, left = o[which] ? box[0] : box[2] - size * 1.5;
    const [x0, x1] = o.sides === 'left' ? [left, box[2]] : [box[0], right];
    if (p.x > x0 - reach && p.x < x1 + reach && p.y > box[1] - reach && p.y < box[3] + reach) return which;
  }
  return null;
}

/** The circle or delocalized curve nearest a point within reach, from doc.rings, with its distance (dist), or null. */
export function delocalAt(doc, p, reach) {
  const st = doc.style, sep = st.bondLength * st.bondSpacing / 100;
  let found = null;
  const near = (r, d) => { if (d < reach) { reach = d; found = { ...r, dist: d }; } };
  for (const r of Object.values(doc.rings)) {
    if (!r.circle || !r.atoms.every(i => doc.atoms[i])) continue;
    const P = r.atoms.map(i => doc.atoms[i]);
    const cx = P.reduce((s, q) => s + q.x, 0) / P.length, cy = P.reduce((s, q) => s + q.y, 0) / P.length;
    if (!r.open) {
      const mids = P.map((q, i) => { const o = P[(i + 1) % P.length]; return Math.hypot((q.x + o.x) / 2 - cx, (q.y + o.y) / 2 - cy); });
      near(r, Math.abs(Math.hypot(p.x - cx, p.y - cy) - Math.max(sep, Math.min(...mids) - sep * 1.4)));
      continue;
    }
    for (const b of delocalBonds(doc, r)) near(r, segmentDistance(p, b.start, b.end)); // the curve, roughly
  }
  return found;
}

/** The smallest ring around a point. */
export function ringAt(doc, p) {
  const atoms = findRings(doc).find(ring => insidePolygon(p, ring.map(id => doc.atoms[id])));
  return atoms ? { type: 'ring', id: atoms.join(), atoms } : null;
}

/** Ids of everything inside a polygon, for the marquee and the lasso. */
export function idsInside(doc, polygon) {
  const found = new Set(Object.values(doc.atoms).filter(a => insidePolygon(a, polygon)).map(a => a.id));
  for (const b of Object.values(doc.bonds)) if (found.has(b.a) && found.has(b.b)) found.add(b.id);
  for (const o of Object.values(doc.objects)) if (insidePolygon(middle(objectBox(o, doc)), polygon)) found.add(o.id);
  return found;
}
