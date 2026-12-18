// Arrows. There is only one kind of arrow; what it looks like follows from a few settings:
//
//   shaft   'single', 'double' (retrosynthesis) or 'equilibrium' (two shafts in opposite directions)
//   head    what is at the end (x2, y2): 'none', 'full', 'open', 'left' or 'right'
//   tail    the same for the start (x1, y1)
//   dash    dashed line
//   cross   crossed out, for a reaction that does not work
//   bend    how far the middle bulges out, in points. 0 is straight; anything else makes a part of a circle.
//           Positive values bulge to the right, seen in the direction of the arrow.
//
// 'left' and 'right' are half heads. The side is seen in the direction in which the head points.
// A plain line is an arrow without heads. No DOM in this file.

export const SHAFTS = ['single', 'double', 'equilibrium'];
export const HEADS = ['none', 'full', 'open', 'left', 'right'];

/** The settings of an ordinary reaction arrow. */
export const PLAIN_ARROW = { shaft: 'single', head: 'full', tail: 'none', dash: false, cross: false };

/** Ready-made arrows, as differences from the ordinary one. `curve` is the bend of a new arrow, as a fraction of its length. */
export const ARROW_KINDS = {
  forward: {},
  open: { head: 'open' },
  resonance: { tail: 'full' },
  equilibrium: { shaft: 'equilibrium', head: 'left', tail: 'left' },
  reversible: { shaft: 'equilibrium', tail: 'full' },
  retro: { shaft: 'double', head: 'open' },
  dashed: { dash: true },
  failed: { cross: true },
  curved: { curve: -0.3 },
  fishhook: { head: 'left', curve: -0.3 },
  line: { head: 'none' },
};
/** All settings of a ready-made arrow. */
export const arrowSpec = kind => ({ ...PLAIN_ARROW, curve: 0, ...ARROW_KINDS[kind] });

/** Fill in missing arrow settings. Also understands the `kind` that the first version of ScienceVG used. */
export function completeArrow({ kind, curve, fill, ...o }) {
  const old = kind && !o.shaft && ARROW_KINDS[kind] ? arrowSpec(kind) : PLAIN_ARROW;
  const arrow = { bend: 0, ...old, ...o };
  delete arrow.curve; // only for drawing new arrows
  if (kind === 'fishhook' && !o.shaft) arrow.head = arrow.bend > 0 ? 'right' : 'left'; // the barb was always on the outside
  return arrow;
}

/** The name of the ready-made arrow that this one looks like, or 'custom'. */
export function arrowKind(o) {
  const same = spec => Object.keys(PLAIN_ARROW).every(k => spec[k] === o[k]);
  const simple = o.shaft === 'single' && o.tail === 'none' && !o.dash && !o.cross;
  if (simple && (o.head === 'left' || o.head === 'right')) return 'fishhook';
  if (simple && o.head === 'full' && o.bend) return 'curved';
  return Object.keys(ARROW_KINDS).find(k => !ARROW_KINDS[k].curve && same(arrowSpec(k))) || 'custom';
}

/* =================== geometry =================== */
const MOST_SWEEP = 350 * Math.PI / 180; // an arrow never closes into a full circle

/**
 * The line an arrow follows: { length, sweep, at(t, side) }.
 * at() gives the point at distance t from the start, moved `side` points to the right of the direction of travel.
 * For a bent arrow there are also `centre`, `radius`, `start` (angle of the start) and `turn` (1 or -1).
 */
export function arrowCurve(o) {
  const dx = o.x2 - o.x1, dy = o.y2 - o.y1, chord = Math.hypot(dx, dy) || 0.001;
  const u = { x: dx / chord, y: dy / chord }, n = { x: -u.y, y: u.x }; // n points to the right
  const out = Math.abs(o.bend);
  if (out < 0.01) {
    return { length: chord, sweep: 0, at: (t, side = 0) => ({ x: o.x1 + u.x * t + n.x * side, y: o.y1 + u.y * t + n.y * side }) };
  }
  const sign = Math.sign(o.bend), half = chord / 2, radius = (half * half + out * out) / (2 * out), sweep = 4 * Math.atan(out / half);
  const centre = { x: (o.x1 + o.x2) / 2 + n.x * sign * (out - radius), y: (o.y1 + o.y2) / 2 + n.y * sign * (out - radius) };
  const start = Math.atan2(o.y1 - centre.y, o.x1 - centre.x), turn = -sign;
  const at = (t, side = 0) => {
    const angle = start + turn * t / radius, r = Math.max(0.1, radius + sign * side);
    return { x: centre.x + r * Math.cos(angle), y: centre.y + r * Math.sin(angle) };
  };
  return { length: radius * sweep, sweep, centre, radius, start, turn, sign, at };
}

const n2 = v => +v.toFixed(2);

/** SVG path along the curve, from distance t0 to t1. */
export function arrowPath(curve, t0 = 0, t1 = curve.length, side = 0) {
  const a = curve.at(t0, side), b = curve.at(t1, side);
  const line = curve.sweep ? `A${n2(Math.max(0.1, curve.radius + curve.sign * side))} ${n2(Math.max(0.1, curve.radius + curve.sign * side))} 0 ${Math.abs(t1 - t0) / curve.radius > Math.PI ? 1 : 0} ${(curve.turn > 0) === (t1 > t0) ? 1 : 0} ` : 'L';
  return `M${n2(a.x)} ${n2(a.y)}${line}${n2(b.x)} ${n2(b.y)}`;
}

/** Points along an arrow, for hit testing and measuring. */
export function arrowPoints(o) {
  const curve = arrowCurve(o), steps = curve.sweep ? 36 : 1;
  return Array.from({ length: steps + 1 }, (_, i) => curve.at(curve.length * i / steps));
}

/** The middle of an arrow, where its bend handle sits. */
export const arrowMiddle = o => { const c = arrowCurve(o); return c.at(c.length / 2); };

/* =================== reshaping =================== */
const DEG = Math.PI / 180;
const shapeOf = sweep => Math.tan(Math.min(MOST_SWEEP, sweep) / 4) / 2; // bend / distance between the ends

/** Bend an arrow so that its middle passes the pointer. The arc steps by 15° unless `free`. Returns the arc in radians. */
export function bendTo(o, p, free) {
  const dx = o.x2 - o.x1, dy = o.y2 - o.y1, chord = Math.hypot(dx, dy) || 0.001;
  const out = ((p.x - (o.x1 + o.x2) / 2) * -dy + (p.y - (o.y1 + o.y2) / 2) * dx) / chord;
  let sweep = 4 * Math.atan(2 * Math.abs(out) / chord);
  if (!free) sweep = Math.round(sweep / (15 * DEG)) * 15 * DEG;
  o.bend = Math.sign(out) * shapeOf(sweep) * chord;
  return Math.min(sweep, MOST_SWEEP);
}

/**
 * Make an arrow longer or shorter by dragging one end ('p1' or 'p2') along the circle or line it already follows.
 * `state` remembers how far round the pointer has gone, so the end does not jump when it passes the other one.
 * Returns the arc in radians.
 */
export function slideEnd(o, end, p, state = {}) {
  const c = arrowCurve(o), atStart = end === 'p1';
  if (!c.sweep) { // straight: keep the direction
    const fixed = atStart ? { x: o.x2, y: o.y2 } : { x: o.x1, y: o.y1 }, moving = atStart ? { x: o.x1, y: o.y1 } : { x: o.x2, y: o.y2 };
    const u = { x: (moving.x - fixed.x) / c.length, y: (moving.y - fixed.y) / c.length };
    const length = Math.max(4, (p.x - fixed.x) * u.x + (p.y - fixed.y) * u.y);
    setEnd(o, end, { x: fixed.x + u.x * length, y: fixed.y + u.y * length });
    return 0;
  }
  const angle = Math.atan2(p.y - c.centre.y, p.x - c.centre.x), last = c.start + c.turn * c.sweep;
  const raw = c.turn * (atStart ? last - angle : angle - c.start), before = state.sweep ?? c.sweep;
  state.sweep = before + Math.atan2(Math.sin(raw - before), Math.cos(raw - before)); // the reading nearest to the previous one
  const sweep = Math.max(Math.min(4 / c.radius, c.sweep), Math.min(MOST_SWEEP, state.sweep));
  const to = atStart ? last - c.turn * sweep : c.start + c.turn * sweep;
  setEnd(o, end, { x: c.centre.x + c.radius * Math.cos(to), y: c.centre.y + c.radius * Math.sin(to) });
  o.bend = c.sign * c.radius * (1 - Math.cos(sweep / 2));
  return sweep;
}

/** Put one end anywhere; the arc keeps its shape. */
export function moveEnd(o, end, p) {
  const ratio = o.bend / (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1);
  setEnd(o, end, p);
  o.bend = ratio * Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
}
const setEnd = (o, end, p) => Object.assign(o, end === 'p1' ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y });

const OTHER_SIDE = { left: 'right', right: 'left' };
/** Swap left and right half heads, for mirror images. */
export function mirrorHeads(o) {
  if (o.shaft === 'equilibrium') return; // keeps its usual look
  o.head = OTHER_SIDE[o.head] || o.head;
  o.tail = OTHER_SIDE[o.tail] || o.tail;
}

/** Let the arrow run the other way along the same line. */
export function reverseArrow(o) {
  [o.x1, o.y1, o.x2, o.y2, o.bend] = [o.x2, o.y2, o.x1, o.y1, -o.bend];
  mirrorHeads(o); // a half head stays on the same side of the line
}

/** Turn an arrow into one of the ready-made kinds. It stays bent, unless being straight is the only difference. */
export function setArrowKind(o, kind) {
  const { curve, ...look } = arrowSpec(kind), same = Object.keys(look).every(k => o[k] === look[k]);
  Object.assign(o, look);
  if (curve && !o.bend) o.bend = curve * Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
  else if (!curve && same) o.bend = 0;
}

/* =================== cutting =================== */
/** An arc of length s on a circle of radius r bulges out this far. */
const sagitta = (s, r) => r * (1 - Math.cos(s / (2 * r)));

/**
 * Cut an arrow in two at its middle, with a gap between the pieces so each end can still be grabbed.
 * The first piece keeps the tail, the second the head. Returns two arrows without ids.
 */
export function splitArrow(o, gap = 6) {
  const c = arrowCurve(o), cut = Math.min(gap, c.length * 0.3) / 2, half = c.length / 2;
  const a = c.at(0), b = c.at(half - cut), d = c.at(half + cut), e = c.at(c.length);
  const bend = c.sweep ? c.sign * sagitta(half - cut, c.radius) : 0, { id, ...rest } = o;
  return [
    { ...rest, x1: a.x, y1: a.y, x2: b.x, y2: b.y, bend, head: 'none' },
    { ...rest, x1: d.x, y1: d.y, x2: e.x, y2: e.y, bend, tail: 'none' },
  ];
}

/**
 * Two curved arrows that follow an ellipse or circle (a shape's box x1..x2, y1..y2): one over the top from left to right,
 * one along the bottom back again, as in a catalytic cycle. They leave a small gap at both ends.
 */
export function ellipseToArrows(o, gap = 6) {
  const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2, rx = Math.abs(o.x2 - o.x1) / 2, ry = Math.abs(o.y2 - o.y1) / 2;
  const d = Math.min(0.3, gap / 2 / Math.max(1, (rx + ry) / 2)), at = t => ({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
  const arc = (from, to) => {
    const a = at(from), b = at(to), m = at((from + to) / 2), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; // to the right of the direction of travel
    const bend = (m.x - (a.x + b.x) / 2) * n.x + (m.y - (a.y + b.y) / 2) * n.y;
    return { type: 'arrow', ...PLAIN_ARROW, x1: a.x, y1: a.y, x2: b.x, y2: b.y, bend, w: o.w, color: o.color, dash: !!o.dash };
  };
  return [arc(Math.PI + d, 2 * Math.PI - d), arc(d, Math.PI - d)];
}
