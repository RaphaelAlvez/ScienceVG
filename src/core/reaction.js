// Reactions: an arrow together with the structures before and after it, the "+" signs between them and the text
// written above and below the arrow. Nothing is stored — a reaction is read off the drawing whenever it is needed,
// so moving a structure away from an arrow takes it out of the reaction with no bookkeeping.
import { components, adjacency, captionsOn } from './model.js';
import { arrowCurve } from './arrow.js';
import { objectBox } from './render.js';
import { cleanUp, transform } from './edit.js';

const mid = box => ({ x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 });

/**
 * The reaction an arrow stands for: `before` and `after` hold its structures and the captions between them (each
 * item is { ids, box, along }), left to right; `texts` are the captions the arrow carries. Null for anything but an
 * arrow. An item belongs when its middle is within `band` bond lengths of the arrow's line and `reach` of its ends.
 */
export function reactionOf(doc, arrowId, { band = 3, reach = 14 } = {}) {
  const o = doc.objects[arrowId];
  if (!o || o.type !== 'arrow') return null;
  const L = doc.style.bondLength, curve = arrowCurve(o), a = curve.at(0), b = curve.at(curve.length);
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, u = { x: dx / len, y: dy / len };
  const where = p => ({ along: (p.x - a.x) * u.x + (p.y - a.y) * u.y, across: -(p.x - a.x) * u.y + (p.y - a.y) * u.x });

  const items = [];
  const adj = adjacency(doc);
  for (const comp of components(doc, adj)) {
    const ids = new Set(comp);
    for (const bond of Object.values(doc.bonds)) if (ids.has(bond.a)) ids.add(bond.id);
    for (const cap of captionsOn(doc, new Set(comp))) ids.add(cap.id);
    items.push({ ids, box: boxOf(doc, comp) });
  }
  for (const cap of Object.values(doc.objects)) { // a "+" or another caption of its own between the structures
    if (cap.type !== 'text' || cap.on) continue;
    items.push({ ids: new Set([cap.id]), box: objectBox(cap, doc) });
  }
  const before = [], after = [];
  for (const item of items) {
    const m = where(mid(item.box));
    if (Math.abs(m.across) > L * band) continue;
    if (m.along < 0 && m.along > -L * reach) before.push({ ...item, along: m.along });
    else if (m.along > len && m.along < len + L * reach) after.push({ ...item, along: m.along });
  }
  const order = (p, q) => p.along - q.along;
  return { arrow: o, u, start: a, end: b, length: len, before: before.sort(order), after: after.sort(order), texts: captionsOn(doc, new Set([arrowId])) };
}

/** Every id a reaction is made of, for selecting it. */
export function reactionIds(doc, arrowId) {
  const r = reactionOf(doc, arrowId);
  if (!r) return null;
  return [arrowId, ...r.texts.map(t => t.id), ...[...r.before, ...r.after].flatMap(i => [...i.ids])];
}

/** The box round some atoms. */
function boxOf(doc, ids) {
  const xs = ids.map(id => doc.atoms[id]);
  return [Math.min(...xs.map(p => p.x)), Math.min(...xs.map(p => p.y)), Math.max(...xs.map(p => p.x)), Math.max(...xs.map(p => p.y))];
}

/**
 * Clean up a whole reaction: every structure laid out on its own, then the structures and the "+" signs lined up
 * along the arrow — each middle on the arrow's line, an even gap between them, the arrow left where it is.
 * Returns what to blink, or null when the arrow has no reaction around it.
 */
export function tidyReaction(doc, arrowId, options = {}) {
  const r = reactionOf(doc, arrowId);
  if (!r || (!r.before.length && !r.after.length)) return null;
  const L = doc.style.bondLength, gap = L * 1.2, { u } = r;

  for (const item of [...r.before, ...r.after]) { // each structure on its own first
    if ([...item.ids].some(id => doc.atoms[id])) cleanUp(doc, item.ids, options);
  }
  /** Where an item reaches along the arrow and across it, after the clean up. */
  const span = item => {
    const pts = [...item.ids].flatMap(id => {
      const a = doc.atoms[id], o = doc.objects[id];
      if (a) return [a];
      if (o && o.type !== 'arrow') { const b = objectBox(o, doc); return [{ x: b[0], y: b[1] }, { x: b[2], y: b[3] }, { x: b[0], y: b[3] }, { x: b[2], y: b[1] }]; }
      return [];
    });
    const along = pts.map(p => (p.x - r.start.x) * u.x + (p.y - r.start.y) * u.y);
    const across = pts.map(p => -(p.x - r.start.x) * u.y + (p.y - r.start.y) * u.x);
    return { lo: Math.min(...along), hi: Math.max(...along), mid: (Math.min(...across) + Math.max(...across)) / 2 };
  };
  /** Move an item so it starts (or ends) at `edge` along the arrow and sits on the arrow's line. */
  const place = (item, edge, side) => {
    const s = span(item), move = side < 0 ? edge - s.hi : edge - s.lo;
    transform(doc, item.ids, p => ({ x: p.x + u.x * move - u.y * -s.mid, y: p.y + u.y * move + u.x * -s.mid }));
    return side < 0 ? s.lo + move : s.hi + move;
  };
  let edge = -gap;
  for (const item of [...r.before].reverse()) edge = place(item, edge, -1) - gap; // right to left, up to the arrow
  edge = r.length + gap;
  for (const item of r.after) edge = place(item, edge, 1) + gap;
  return {
    ref: [...r.before, ...r.after].flatMap(i => [...i.ids].filter(id => doc.atoms[id])),
    link: [arrowId],
  };
}
