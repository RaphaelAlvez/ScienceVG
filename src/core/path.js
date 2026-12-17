// Free-form curves. `pts` is start, then (control, control, point) triples, as fractions of the object's box,
// so moving or resizing the box (x1, y1, x2, y2) reshapes the curve with no further bookkeeping.
export function setPath(o, P) {
  const xs = P.map(p => p.x), ys = P.map(p => p.y);
  o.x1 = Math.min(...xs);
  o.x2 = Math.max(...xs);
  o.y1 = Math.min(...ys);
  o.y2 = Math.max(...ys);
  const w = o.x2 - o.x1 || 1, h = o.y2 - o.y1 || 1;
  o.pts = P.flatMap(p => [+((p.x - o.x1) / w).toFixed(5), +((p.y - o.y1) / h).toFixed(5)]);
}

/** The points in page coordinates. */
export function pathPoints(o) {
  const out = [];
  for (let i = 0; i < o.pts.length; i += 2) out.push({ x: o.x1 + (o.x2 - o.x1) * o.pts[i], y: o.y1 + (o.y2 - o.y1) * o.pts[i + 1] });
  return out;
}

/** Points along the curve itself, for hit testing. */
export function samplePath(o) {
  const P = pathPoints(o), out = [P[0]];
  for (let i = 1; i + 2 < P.length; i += 3) for (let k = 1; k <= 12; k++) {
    const t = k / 12, s = 1 - t, f = v => s ** 3 * P[i - 1][v] + 3 * s * s * t * P[i][v] + 3 * s * t * t * P[i + 1][v] + t ** 3 * P[i + 2][v];
    out.push({ x: f('x'), y: f('y') });
  }
  return out;
}
