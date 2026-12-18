// Ends and middles of lines, arrows and brackets that a new or moved end of a line or arrow can snap to.
import { arrowMiddle } from '../core/arrow.js';

const REACH = 8; // pixels

/** The end or middle of a line, arrow or bracket near a point, other than those of `except`: { x, y, kind } or null. */
export function snapPoint(doc, p, k, except = null) {
  let best = null, reach = REACH / k;
  for (const o of Object.values(doc.objects)) {
    if (o.id === except) continue;
    for (const [x, y, kind] of hooks(o)) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < reach) { reach = d; best = { x, y, kind }; }
    }
  }
  return best;
}

/** The points of an object that lines hook onto: [x, y, 'end' | 'middle']. */
function hooks(o) {
  if (o.type === 'arrow') { const m = arrowMiddle(o); return [[o.x1, o.y1, 'end'], [o.x2, o.y2, 'end'], [m.x, m.y, 'middle']]; }
  if (o.type !== 'bracket') return [];
  const x0 = Math.min(o.x1, o.x2), x1 = Math.max(o.x1, o.x2), y0 = Math.min(o.y1, o.y2), y1 = Math.max(o.y1, o.y2), out = [];
  for (const x of o.sides === 'left' ? [x0] : o.sides === 'right' ? [x1] : [x0, x1]) out.push([x, y0, 'end'], [x, y1, 'end'], [x, (y0 + y1) / 2, 'middle']);
  return out;
}
