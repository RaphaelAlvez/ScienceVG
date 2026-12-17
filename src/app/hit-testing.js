// What is under the pointer?
import { atomNear } from '../core/edit.js';
import { adjacency, findRings } from '../core/model.js';
import { samplePath } from '../core/path.js';
import { arrowPoints } from '../core/arrow.js';
import { layoutLabel, objectBox } from '../core/render.js';
import { middle, segmentDistance, insidePolygon } from './geometry.js';

/** The atom, bond or object at a point: { type, id } or null. `k` is screen pixels per point. */
export function hitTest(doc, p, k) {
  const L = doc.style.bondLength;
  // 1. Atoms: near the position, or anywhere on the label.
  let atom = atomNear(doc, p, Math.max(L * 0.28, 5 / k));
  if (!atom) {
    const adj = adjacency(doc);
    const inBox = b => p.x > b[0] - 1 && p.x < b[2] + 1 && p.y > b[1] - 1 && p.y < b[3] + 1;
    atom = Object.values(doc.atoms).find(a => layoutLabel(doc, a, adj[a.id])?.boxes.some(inBox));
  }
  if (atom) return { type: 'atom', id: atom.id };
  // 2. The nearest bond.
  let best = null, reach = Math.max(L * 0.2, 4 / k);
  for (const b of Object.values(doc.bonds)) {
    const d = segmentDistance(p, doc.atoms[b.a], doc.atoms[b.b]);
    if (d < reach) { reach = d; best = b; }
  }
  if (best) return { type: 'bond', id: best.id };
  // 3. The topmost arrow, shape, picture or caption.
  const object = Object.values(doc.objects).reverse().find(o => hitObject(doc, o, p, 4 / k));
  return object ? { type: 'obj', id: object.id } : null;
}

function hitObject(doc, o, p, reach) {
  /** Is the point on a line through these points? */
  const on = line => line.some((q, i) => i && segmentDistance(p, line[i - 1], q) < reach + 2);
  if (o.type === 'arrow') return on(arrowPoints(o));
  const b = objectBox(o, doc);
  if (p.x < b[0] - reach || p.x > b[2] + reach || p.y < b[1] - reach || p.y > b[3] + reach) return false;
  if (o.type === 'text' || o.fill || o.kind === 'image') return true;
  if (o.kind === 'path') return on(samplePath(o));
  const sides = Math.min(p.x - b[0], b[2] - p.x);
  return o.type === 'bracket' ? sides < reach + 4 : Math.min(sides, p.y - b[1], b[3] - p.y) < reach + 2;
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
