// Document -> SVG markup. Everything is plain paths and text so any SVG editor can open it,
// and every atom, bond and molecule is its own element with a stable id for animation.
import { parseLabel, orientUnits, hillText } from './chem.js';
import { pathPoints, samplePath } from './path.js';
import { arrowCurve, arrowPath, arrowPoints, arrowKind } from './arrow.js';
import { textRuns } from './caption.js';
import { tableGrid, partAt, lookAt } from './table.js';
export { textRuns }; // older code and plugins look for it here
import { imageData, imageURL } from './images.js';
import { adjacency, components, hCount, shortestPath, analyse, ringClosed } from './model.js';

const CAP = 0.716; // Arial cap height / em

/** Two decimals are enough for print and keep files small. */
const n2 = v => +v.toFixed(2);

/** Make text safe to put into markup. */
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The colour an atom is drawn in. */
export const atomColor = (doc, a) => a.color || '#000000';

let ctx;

/** Width of a text in points, measured by the browser. */
export function textWidth(t, size, font = 'Arial', bold, italic) {
  if (typeof document === 'undefined') return t.length * size * 0.6;
  ctx ||= document.createElement('canvas').getContext('2d');
  ctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}100px "${font}", Arial, sans-serif`;
  return ctx.measureText(t).width * size / 100;
}

/* ---------- atom labels ---------- */
/** Plain carbons inside a chain are drawn as corners, without a label. */
export function labelVisible(doc, a, nbrs) {
  if (a.attach || a.centre) return false; // an attachment point is drawn as a wavy line instead; a centre is not drawn
  if (a.el !== 'C' || a.label || a.isotope || a.ox || !nbrs.length) return true;
  if (a.show === 'dot' || a.show === 'hide') return false;
  return a.show === true || (mustShowC(doc, a, nbrs) && doc.style.linearC !== 'dot') || (doc.style.showTerminalC && nbrs.length === 1);
}

/**
 * Carbons that a corner cannot show (GR-2.1.2): the middle of C=C=C or O=C=O, where the bonds run straight on.
 * The two carbons of ethane are left to the "End carbons" setting, which draws them or not as asked.
 */
export function mustShowC(doc, a, nbrs) {
  if (a.el !== 'C' || a.label || a.show === 'hide') return false;
  if (nbrs.length !== 2) return false;
  const [p, q] = nbrs, u = [p.o.x - a.x, p.o.y - a.y], v = [q.o.x - a.x, q.o.y - a.y];
  const straight = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1) < -0.985;
  return straight && p.b.order + q.b.order >= 4;
}
/** Is this carbon drawn as a dot? */
export const carbonDot = (doc, a, nbrs) => a.el === 'C' && !a.label && !a.centre && nbrs.length > 0 && (a.show === 'dot' || (doc.style.linearC === 'dot' && a.show !== true && mustShowC(doc, a, nbrs)));

/** Where the hydrogens go: on the side with no bonds. */
function labelSide(a, nbrs) {
  if (!nbrs.length) return ['O', 'S', 'Se', 'F', 'Cl', 'Br', 'I'].includes(a.el) && !a.charge ? 'left' : 'right';
  const v = nbrs.map(n => {
    const dx = n.o.x - a.x, dy = n.o.y - a.y, l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  });
  if (!v.some(d => d[0] > 0.35)) return 'right';
  if (!v.some(d => d[0] < -0.35)) return 'left';
  if (!v.some(d => d[1] > 0.35)) return 'down';
  if (!v.some(d => d[1] < -0.35)) return 'up';
  return 'right';
}

/** Split a label unit into runs of normal, subscript and superscript text. */
function unitRuns(u) {
  const r = u.inner ? [{ t: '(' }, ...u.inner.flatMap(unitRuns), { t: ')' }] : [{ t: u.text }];
  if (u.n) r.push({ t: u.n, k: u.sup ? 'sup' : 'sub' });
  return r;
}

/** The charge of an atom, or the one written at the end of its label. */
export const chargeOf = a => a.label ? parseLabel(a.label).charge : a.charge;
const chargeText = q => (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−');

/** Positioned text runs plus their boxes, in document coordinates. */
export function layoutLabel(doc, a, nbrs) {
  if (!labelVisible(doc, a, nbrs)) return null;
  const { fontSize: fs, font } = doc.style, side = labelSide(a, nbrs), runs = [];
  let line = [], stack = null, letters = 0;
  const pins = nbrs.map(n => n.b.pin?.[a.id]).filter(i => i !== undefined);
  if (a.label) {
    const p = parseLabel(a.label);
    if (!p.ok || pins.length) { // as typed: a name ScienceVG cannot read, or one with bonds at chosen letters
      line = p.ok ? p.units.flatMap(unitRuns) : [{ t: p.core }];
      letters = line.reduce((n, r) => n + r.t.length, 0);
      if (side === 'left' && !pins.length) line.at(-1).anchor = 'last'; // at the left end of a bond, it ends at the bond
      else line[0].anchor = 'first';
    } else {
      let units = orientUnits(p.units);
      const left = side === 'left';
      if (left) units = [...units].reverse();
      if ((side === 'up' || side === 'down') && units.length > 1 && nbrs.length >= 2) { // two lines (GR-2.1.7)
        line = unitRuns(units[0]);
        line[0].anchor = 'first';
        stack = units.slice(1).flatMap(unitRuns);
      } else units.forEach((u, i) => {
        const r = unitRuns(u);
        if (i === (left ? units.length - 1 : 0)) r[0].anchor = left ? 'last' : 'first';
        line.push(...r);
      });
    }
    if (p.charge && !a.circled && !a.qFree) line.push({ t: chargeText(p.charge), k: 'sup', charge: true });
  } else {
    const h = hCount(a, nbrs), H = h ? [{ t: 'H' }, ...(h > 1 ? [{ t: String(h), k: 'sub' }] : [])] : [];
    const symbol = [...(a.isotope ? [{ t: String(a.isotope), k: 'sup' }] : []), { t: a.el, anchor: side === 'left' ? 'last' : 'first' }, ...(a.ox ? [{ t: a.ox, k: 'sup' }] : [])];
    const core = a.brackets && a.isotope ? [{ t: '[' }, ...symbol, { t: ']' }] : symbol;
    const q = a.charge && !a.circled && !a.qFree ? [{ t: chargeText(a.charge), k: 'sup', charge: true }] : [];
    if (side === 'left') line = [...H, ...core, ...q];
    else if (side === 'right' || !h) line = [...core, ...H, ...q];
    else {
      line = [...core, ...q];
      stack = H;
    }
  }
  const place = (list, x0, base) => {
    let x = x0;
    for (const r of list) {
      const size = r.k ? fs * 0.72 : fs, y = base + (r.k === 'sub' ? fs * 0.2 : r.k === 'sup' ? -fs * 0.36 : 0), w = textWidth(r.t, size, font);
      runs.push({ t: r.t, k: r.k, charge: r.charge, x, y, size, w, box: [x, y - size * CAP, x + w, y] });
      x += w;
    }
  };
  let ax = 0;
  for (const r of line) {
    const w = textWidth(r.t, r.k ? fs * 0.72 : fs, font);
    if (r.anchor) {
      ax += r.anchor === 'first' ? textWidth(r.t[0], fs, font) / 2 : w - textWidth(r.t.at(-1), fs, font) / 2;
      break;
    }
    ax += w;
  }
  const base = a.y + fs * CAP / 2;
  place(line, a.x - ax, base);
  const first = runs.length;
  if (stack) {
    const head = line.find(r => r.anchor), w0 = textWidth(head.t[0], fs, font);
    place(stack, a.x - w0 / 2, base + (side === 'down' ? 1 : -1) * fs * 0.86);
  }
  // the middle of each letter, for bonds that start at a chosen letter
  const centres = [];
  for (const r of runs.slice(0, first)) {
    if (centres.length >= letters) break;
    let x = r.x;
    for (const ch of r.t) { const w = textWidth(ch, r.size, font); centres.push({ x: x + w / 2, y: r.y - r.size * CAP / 2 }); x += w; }
  }
  return { runs, side, boxes: runs.map(r => r.box), letters: centres.slice(0, letters) };
}

/** Distance along the ray p + t·u at which it leaves a label. */
function exitLabel(label, p, u, margin, len) {
  if (!label) return 0;
  const spans = [];
  for (const b of label.boxes) {
    let t0 = -Infinity, t1 = Infinity;
    for (const [o, d, lo, hi] of [[p.x, u.x, b[0] - margin, b[2] + margin], [p.y, u.y, b[1] - margin, b[3] + margin]]) {
      if (Math.abs(d) < 1e-6) {
        if (o < lo || o > hi) { t0 = Infinity; }
        continue;
      }
      const a = (lo - o) / d, c = (hi - o) / d;
      t0 = Math.max(t0, Math.min(a, c));
      t1 = Math.min(t1, Math.max(a, c));
    }
    if (t1 > Math.max(t0, 0)) spans.push([t0, t1]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let t = 0;
  for (const s of spans) if (s[0] <= t + 1) t = Math.max(t, s[1]);
  return Math.min(t, len * 0.85);
}

/* ---------- bonds ---------- */
const cross = (ux, uy, p, q) => ux * (q.y - p.y) - uy * (q.x - p.x); // >0 on the +n side, n = (-uy, ux)

/** Where the second line of a double bond goes: 'c', 'l' or 'r'. */
export function doubleSide(b, doc, adj) {
  if (b.pos) return b.pos;
  const A = doc.atoms[b.a], B = doc.atoms[b.b], ux = B.x - A.x, uy = B.y - A.y;
  let ring = shortestPath(adj, b.a, b.b, b.id);
  if (ring && adj[b.a].length > 2 && adj[b.b].length > 2) { // a bond two rings share: the second line goes into the ring with more double bonds (GR-4.4)
    const doubles = r => r.reduce((s, id, i) => s + (i && adj[id].find(n => n.o.id === r[i - 1])?.b.order === 2 ? 1 : 0), 0);
    const rings = adj[b.a].filter(n => n.b !== b).map(n => shortestPath(adj, n.o.id, b.b, b.id, b.a)).filter(p => p && p.length < 8).map(p => [b.a, ...p]);
    if (rings.length > 1) ring = rings.sort((p, q) => doubles(q) / q.length - doubles(p) / p.length || p.length - q.length)[0];
  }
  if (ring) {
    const c = ring.reduce((s, i) => ({ x: s.x + doc.atoms[i].x / ring.length, y: s.y + doc.atoms[i].y / ring.length }), { x: 0, y: 0 });
    return cross(ux, uy, A, c) > 0 ? 'r' : 'l';
  }
  const na = adj[b.a].filter(n => n.b !== b), nb = adj[b.b].filter(n => n.b !== b);
  if ((!na.length && nb.length !== 1) || (!nb.length && na.length !== 1)) return 'c';
  if ([...na, ...nb].some(n => n.b.order > 1)) { // cumulated and conjugated-at-one-atom bonds stay centred
    if ([na, nb].some(l => l.length === 1 && l[0].b.order > 1)) return 'c';
  }
  const s = [...na, ...nb].reduce((t, n) => t + Math.sign(Math.round(cross(ux, uy, A, n.o))), 0);
  return s < 0 ? 'l' : 'r';
}

/**
 * The letter of an atom label at a point, when it is not the letter bonds go to anyway: { atom, index, x, y } or null.
 * Bonds can start at such a letter, as in -Linker- with its bonds at L and r.
 */
export function letterAt(doc, p, adj = adjacency(doc)) {
  const fs = doc.style.fontSize;
  for (const a of Object.values(doc.atoms)) {
    if (!a.label) continue;
    const l = layoutLabel(doc, a, adj[a.id]);
    if (!l || l.letters.length < 2) continue;
    const i = l.letters.findIndex(c => Math.abs(c.x - p.x) < fs * 0.34 && Math.abs(c.y - p.y) < fs * 0.5);
    if (i < 0) continue;
    const c = l.letters[i];
    if (Math.hypot(c.x - a.x, c.y - a.y) < fs * 0.3) return null; // the usual letter
    return { atom: a.id, index: i, x: c.x, y: c.y, last: i === l.letters.length - 1 };
  }
  return null;
}

/** Where a bond ends at an atom: the atom, or the letter of its label the bond is pinned to. */
export function bondEnd(doc, b, id, labels) {
  const a = doc.atoms[id], i = b.pin?.[id], c = i !== undefined && labels?.[id]?.letters?.[Math.min(i, labels[id].letters.length - 1)];
  return c ? { id, x: c.x, y: c.y } : a;
}

/** The lines and shapes that make up one bond, cut short where they meet a label. */
function bondParts(doc, b, adj, labels, flat) {
  const st = doc.style, A = bondEnd(doc, b, b.a, labels), B = bondEnd(doc, b, b.b, labels), L = Math.hypot(B.x - A.x, B.y - A.y);
  if (L < 0.01) return [];
  const u = { x: (B.x - A.x) / L, y: (B.y - A.y) / L }, n = { x: -u.y, y: u.x };
  const at = (t, o = 0) => ({ x: A.x + u.x * t + n.x * o, y: A.y + u.y * t + n.y * o });
  const s = p => `${n2(p.x)} ${n2(p.y)}`;
  const neg = { x: -u.x, y: -u.y };
  // Trim an offset line so it meets its neighbours' lines cleanly.
  const trim = (end, o, centred) => {
    const P = end ? B : A, d = end ? neg : u, label = labels[P.id];
    if (label) return exitLabel(label, { x: P.x + n.x * o, y: P.y + n.y * o }, d, st.margin, L);
    if (!o) return 0;
    let best = Math.PI;
    for (const m of adj[P.id]) {
      if (m.b === b) continue;
      const vx = m.o.x - P.x, vy = m.o.y - P.y, l = Math.hypot(vx, vy) || 1;
      if ((vx * n.x + vy * n.y) * Math.sign(o) > 0.05 * l) best = Math.min(best, Math.acos(Math.max(-1, Math.min(1, (vx * d.x + vy * d.y) / l))));
    }
    if (best >= Math.PI) return 0;
    return Math.max(-Math.abs(o), Math.min(L * 0.3, Math.abs(o) / Math.tan(centred ? best : best / 2)));
  };
  const line = (o = 0, w = st.lineWidth, centred, dash) => {
    const t0 = trim(0, o, centred), t1 = L - trim(1, o, centred);
    return { d: `M${s(at(t0, o))}L${s(at(t1, o))}`, w, dash };
  };
  const t0 = trim(0, 0), t1 = L - trim(1, 0), sep = L * st.bondSpacing / 100 * Math.min(1, st.bondLength / L * 1.2);
  const dashes = [st.hashSpacing, st.hashSpacing * 0.9].map(n2).join(' ');

  const dots = `0 ${n2(Math.max(st.hashSpacing * 0.9, st.lineWidth * 3))}`; // round dots: dashes of no length (GR-1.8)
  if (b.order === 3) return [line(), line(sep), line(-sep)];
  if (b.order === 2 && !flat?.has(b.id)) {
    const side = doubleSide(b, doc, adj), d2 = b.type === 'dash' ? dashes : b.type === 'dot' ? dots : null;
    if (b.type === 'cross') {
      const h = sep / 2;
      return [{ d: `M${s(at(t0, h))}L${s(at(t1, -h))}`, w: st.lineWidth }, { d: `M${s(at(t0, -h))}L${s(at(t1, h))}`, w: st.lineWidth }];
    }
    if (side === 'c') return [line(sep / 2, st.lineWidth, true), line(-sep / 2, st.lineWidth, true, d2)];
    const o = side === 'r' ? sep : -sep;
    return [line(0, b.type === 'bold' ? st.boldWidth : st.lineWidth), line(b.type === 'bold' ? o * 1.25 : o, st.lineWidth, false, d2)];
  }
  const hw = st.boldWidth * 0.75;
  switch (b.type) {
    case 'wedge': case 'hollow': {
      const ends = [1, -1].map(sg => {
        const c = at(t1, hw * sg);
        if (labels[b.b] || b.type === 'hollow') return c;
        const others = adj[b.b].filter(m => m.b !== b && m.b.order === 1 && m.b.type !== 'wedge');
        let cand = others.filter(m => cross(u.x, u.y, B, m.o) * sg > 0);
        if (others.length === 1) cand = others;
        for (const m of cand) { // slide the corner onto the neighbouring bond so the two meet flush
          const tip = at(t0), ex = c.x - tip.x, ey = c.y - tip.y, vx = m.o.x - B.x, vy = m.o.y - B.y, det = ex * vy - ey * vx;
          if (Math.abs(det) < 1e-6) continue;
          const t = ((B.x - tip.x) * vy - (B.y - tip.y) * vx) / det;
          if (t > 0.75 && t < 1.25) return { x: tip.x + ex * t, y: tip.y + ey * t };
        }
        return c;
      });
      const tip = st.lineWidth / 2;
      const d = `M${s(at(t0, tip))}L${s(ends[0])}${labels[b.b] ? '' : 'L' + s(at(L))}L${s(ends[1])}L${s(at(t0, -tip))}Z`;
      return [b.type === 'wedge' ? { d, fill: true } : { d, w: st.lineWidth, join: true }];
    }
    case 'hash': {
      const k = Math.max(2, Math.round((t1 - t0) / st.hashSpacing));
      let d = '';
      for (let i = 0; i <= k; i++) {
        const f = i / k, h = st.lineWidth / 2 + (hw - st.lineWidth / 2) * f, t = t0 + (t1 - t0) * f;
        d += `M${s(at(t, h))}L${s(at(t, -h))}`;
      }
      return [{ d, w: st.lineWidth, butt: true }];
    }
    case 'bold': return [{ d: `M${s(at(t0))}L${s(at(t1))}`, w: st.boldWidth, butt: !!(labels[b.a] || labels[b.b]) }];
    case 'dash': return [{ d: `M${s(at(t0))}L${s(at(t1))}`, w: st.lineWidth, dash: dashes }];
    case 'dot': return [{ d: `M${s(at(t0 + st.lineWidth))}L${s(at(t1))}`, w: st.lineWidth * 1.7, dash: dots, round: true }];
    case 'wavy': {
      const k = Math.max(3, Math.round((t1 - t0) / (st.hashSpacing * 0.8))), step = (t1 - t0) / k;
      let d = `M${s(at(t0))}`;
      for (let i = 0; i < k; i++) d += `Q${s(at(t0 + step * (i + 0.5), (i % 2 ? 1 : -1) * hw * 1.7))} ${s(at(t0 + step * (i + 1)))}`;
      return [{ d, w: st.lineWidth }];
    }
    case 'dative': {
      const h = st.boldWidth * 2, e = labels[b.b] ? t1 : t1 - st.lineWidth;
      return [
        { d: `M${s(at(t0))}L${s(at(e - h * 0.8))}`, w: st.lineWidth },
        { d: `M${s(at(e))}L${s(at(e - h, h * 0.38))}L${s(at(e - h * 0.75))}L${s(at(e - h, -h * 0.38))}Z`, fill: true }
      ];
    }
    default: return [line()];
  }
}

/* ---------- bonds that cross ---------- */
/**
 * Bonds drawn over others: a bond later in doc.bonds lies on top of an earlier one it crosses, which gets a gap there.
 * Returns a Map from the id of each covered bond to the bonds over it.
 */
export function crossings(doc) {
  const list = Object.values(doc.bonds).map(b => ({ b, A: doc.atoms[b.a], B: doc.atoms[b.b] })).filter(s => s.A && s.B && !s.A.centre && !s.B.centre), out = new Map(); // bonds into a ring's middle cross it on purpose
  for (const s of list) s.box = [Math.min(s.A.x, s.B.x), Math.min(s.A.y, s.B.y), Math.max(s.A.x, s.B.x), Math.max(s.A.y, s.B.y)];
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const p = list[i], q = list[j];
    if (p.box[0] > q.box[2] || q.box[0] > p.box[2] || p.box[1] > q.box[3] || q.box[1] > p.box[3]) continue;
    if (p.b.a === q.b.a || p.b.a === q.b.b || p.b.b === q.b.a || p.b.b === q.b.b) continue;
    const lp = Math.hypot(p.B.x - p.A.x, p.B.y - p.A.y), lq = Math.hypot(q.B.x - q.A.x, q.B.y - q.A.y), e = 1e-3;
    const d1 = side(p.A, p.B, q.A) / lp, d2 = side(p.A, p.B, q.B) / lp, d3 = side(q.A, q.B, p.A) / lq, d4 = side(q.A, q.B, p.B) / lq;
    if (d1 * d2 < -e && d3 * d4 < -e) (out.get(p.b.id) || out.set(p.b.id, []).get(p.b.id)).push(q.b);
  }
  return out;
}

const SEGMENTS = /^(M-?[\d.]+ -?[\d.]+L-?[\d.]+ -?[\d.]+)+$/;
const segmentsOf = d => [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g)].map(m => [{ x: +m[1], y: +m[2] }, { x: +m[3], y: +m[4] }]);

/** The bands a bond on top covers: [{ P, Q, hw }], from its drawn lines and a margin around them. */
function bandsOf(doc, parts) {
  const out = [], margin = doc.style.margin;
  for (const p of parts) {
    if (!p.fill && SEGMENTS.test(p.d)) for (const [P, Q] of segmentsOf(p.d)) out.push({ P, Q, hw: p.w / 2 + margin });
    else { // a wedge or a wavy line: cover the points of its outline
      const pts = [...p.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => ({ x: +m[1], y: +m[2] }));
      if (pts.length < 2) continue;
      const [P, Q] = pts.reduce((best, a) => pts.reduce((bb, c) => (Math.hypot(c.x - a.x, c.y - a.y) > Math.hypot(bb[1].x - bb[0].x, bb[1].y - bb[0].y) ? [a, c] : bb), best), [pts[0], pts[1]]);
      const len = Math.hypot(Q.x - P.x, Q.y - P.y) || 1, wide = Math.max(...pts.map(r => Math.abs((r.x - P.x) * (Q.y - P.y) - (r.y - P.y) * (Q.x - P.x)) / len));
      out.push({ P, Q, hw: wide / 2 + (p.w || 0) / 2 + margin, mid: true });
    }
  }
  return out;
}

/** The part of segment S0→S1 inside a band, as [t0, t1] along the segment, or null. */
function insideBand(S0, S1, { P, Q, hw }) {
  const len = Math.hypot(Q.x - P.x, Q.y - P.y);
  if (len < 1e-6) return null;
  const e = { x: (Q.x - P.x) / len, y: (Q.y - P.y) / len }, m = { x: -e.y, y: e.x };
  const d0 = (S0.x - P.x) * m.x + (S0.y - P.y) * m.y, d1 = (S1.x - P.x) * m.x + (S1.y - P.y) * m.y;
  if (Math.abs(d1 - d0) < 1e-9) return null; // parallel
  let ta = (-hw - d0) / (d1 - d0), tb = (hw - d0) / (d1 - d0);
  if (ta > tb) [ta, tb] = [tb, ta];
  ta = Math.max(0, ta); tb = Math.min(1, tb);
  if (tb <= ta) return null;
  const t = (ta + tb) / 2, along = (S0.x + (S1.x - S0.x) * t - P.x) * e.x + (S0.y + (S1.y - S0.y) * t - P.y) * e.y;
  return along > -hw && along < len + hw ? [ta, tb] : null;
}

/** A bond's parts with gaps where the bands of the bonds over it cross. Straight lines are cut; other shapes get a clip. */
function withGaps(doc, id, parts, bands) {
  const cut = [], clip = [];
  for (const p of parts) {
    if (p.fill || !SEGMENTS.test(p.d)) { clip.push(p); continue; }
    let d = '';
    for (const [S0, S1] of segmentsOf(p.d)) {
      const holes = bands.map(band => insideBand(S0, S1, band)).filter(Boolean).sort((a, b) => a[0] - b[0]);
      let t = 0;
      const at = f => `${n2(S0.x + (S1.x - S0.x) * f)} ${n2(S0.y + (S1.y - S0.y) * f)}`;
      for (const [a, b] of holes) { if (a > t) d += `M${at(t)}L${at(a)}`; t = Math.max(t, b); }
      if (t < 1) d += `M${at(t)}L${at(1)}`;
    }
    if (d) cut.push({ ...p, d });
  }
  if (!clip.length) return { parts: cut, defs: '' };
  // Everything around the bond, minus the bands (even-odd), clips the shapes that cannot be cut.
  const pts = clip.flatMap(p => [...p.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => ({ x: +m[1], y: +m[2] })));
  const x0 = Math.min(...pts.map(p => p.x)) - 20, y0 = Math.min(...pts.map(p => p.y)) - 20, x1 = Math.max(...pts.map(p => p.x)) + 20, y1 = Math.max(...pts.map(p => p.y)) + 20;
  const band = ({ P, Q, hw }) => {
    const len = Math.hypot(Q.x - P.x, Q.y - P.y) || 1, e = { x: (Q.x - P.x) / len * hw, y: (Q.y - P.y) / len * hw }, m = { x: -e.y, y: e.x };
    const c = [[P, -1, 1], [Q, 1, 1], [Q, 1, -1], [P, -1, -1]].map(([R, s, k]) => `${n2(R.x + e.x * s + m.x * k)} ${n2(R.y + e.y * s + m.y * k)}`);
    return `M${c.join('L')}Z`;
  };
  const clipId = `gap-${id}`;
  const defs = `<clipPath id="${clipId}"><path clip-rule="evenodd" d="M${n2(x0)} ${n2(y0)}H${n2(x1)}V${n2(y1)}H${n2(x0)}Z${bands.map(band).join('')}"/></clipPath>`;
  return { parts: [...cut, ...clip.map(p => ({ ...p, clip: clipId }))], defs };
}

/** Markup for one part of a bond. */
function paint(p, color, cls = '') {
  const c = esc(color || '#000000');
  if (p.clip) cls += ` clip-path="url(#${p.clip})"`;
  return p.fill ? `<path${cls} d="${p.d}" fill="${p.fill === true ? c : esc(p.fill)}"${p.w ? ` stroke="${c}" stroke-width="${n2(p.w)}"` : ''}/>`
    : `<path${cls} d="${p.d}" fill="none" stroke="${c}" stroke-width="${n2(p.w)}" stroke-linecap="${p.round ? 'round' : p.butt || p.dash ? 'butt' : 'round'}" stroke-linejoin="${p.join ? 'miter' : 'round'}"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`;
}

/* ---------- dots, lone pairs and charges on bare carbons ---------- */
/**
 * What is drawn around an atom, in order: 'q' (a charge that is not part of the label), 'dot' for each unpaired
 * electron, 'pair' for each lone pair. atom.spots may hold the angle of each, in degrees (0 right, 90 down).
 */
export function markItems(a, label) {
  const charge = a.circled || a.qFree ? chargeOf(a) : label ? 0 : a.charge;
  return [...(charge ? ['q'] : []), ...Array(a.radical || 0).fill('dot'), ...Array(a.lone || 0).fill('pair')];
}
/** Directions around an atom that are in use: its bonds, and the side its H is written on. */
export function markTaken(a, nbrs, label) {
  const taken = nbrs.map(n => Math.atan2(n.o.y - a.y, n.o.x - a.x));
  if (label && !a.label && hCount(a, nbrs)) taken.push({ right: 0, left: Math.PI, down: Math.PI / 2, up: -Math.PI / 2 }[label.side]);
  return taken;
}
/**
 * Give each dot, lone pair and charge of an atom its own side: straight above, below, left or right where free
 * (GR-5.2), or else between them. Used when they are added and by Clean up; they can be dragged anywhere after.
 */
export function placeSpots(doc, a, nbrs) {
  const label = layoutLabel(doc, a, nbrs), items = markItems(a, label);
  delete a.qAt;
  if (!items.length) { delete a.spots; return; }
  const taken = markTaken(a, nbrs, label), spots = [];
  const order = [-90, 90, 0, 180, -45, -135, 45, 135];
  for (const it of items) {
    const gap = d => Math.min(Math.PI, ...taken.map(x => { const t = d * Math.PI / 180; return Math.abs(Math.atan2(Math.sin(t - x), Math.cos(t - x))); }));
    const free = order.filter(d => gap(d) > Math.PI / 3 + 1e-6);
    const pick = (free.length ? free.filter(d => d % 90 === 0).concat(free) : order).reduce((b, d) => gap(d) > gap(b) + (free.length ? 0.3 : 1e-6) ? d : b);
    spots.push(pick);
    taken.push(pick * Math.PI / 180);
  }
  a.spots = spots;
}
/** The dot, lone pair or charge of an atom at a point: { atom, index } or null. */
export function markAt(doc, p, reach, adj = adjacency(doc)) {
  for (const a of Object.values(doc.atoms)) {
    if (!a.radical && !a.lone && !chargeOf(a)) continue;
    const label = layoutLabel(doc, a, adj[a.id]), spots = markSpots(doc, a, adj[a.id], label);
    const i = spots.findIndex(s => Math.hypot(s.x - p.x, s.y - p.y) < reach);
    if (i >= 0) return { atom: a.id, index: i, it: spots[i].it };
    const q = label?.runs.find(r => r.charge); // the charge written in the label can be taken out of it
    if (q && p.x > q.box[0] - 1 && p.x < q.box[2] + 1 && p.y > q.box[1] - 1 && p.y < q.box[3] + 1) return { atom: a.id, index: 0, it: 'q', inLabel: true };
  }
  return null;
}
/** A spot kept as an angle: its direction in radians, or null when it is free or unset. */
export const spotAngle = s => Number.isFinite(s) ? s * Math.PI / 180 : null;
/** A spot placed freely: its offset { x, y } from the atom, or null. */
export const freeSpot = s => s && Number.isFinite(s.x) && Number.isFinite(s.y) ? s : null;

/** Where each dot, lone pair or charge sits around an atom: [{ it, x, y, angle, free }]. */
export function markSpots(doc, a, nbrs, label) {
  const st = doc.style, out = [], r = st.fontSize * 0.085;
  const items = markItems(a, label);
  if (!items.length) return out;
  const taken = markTaken(a, nbrs, label), fixed = items.map((_, i) => spotAngle(a.spots?.[i]));
  const free = items.map((_, i) => freeSpot(a.spots?.[i]));
  taken.push(...fixed.filter(t => t !== null));
  for (const [i, it] of items.entries()) {
    let best = fixed[i] ?? -Math.PI / 2, score = fixed[i] !== null ? Infinity : -1;
    for (let k = 0; k < 24 && score !== Infinity; k++) {
      const t = -Math.PI / 2 + k * Math.PI / 12;
      const gap = Math.min(Math.PI, ...taken.map(x => Math.abs(Math.atan2(Math.sin(t - x), Math.cos(t - x)))));
      const sc = Math.min(gap, 1.6) + (k % 6 === 0 ? 0.25 : k % 3 === 0 ? 0.1 : 0);
      if (sc > score + 1e-6) {
        score = sc;
        best = t;
      }
    }
    if (fixed[i] === null) taken.push(best);
    const u = { x: Math.cos(best), y: Math.sin(best) };
    const d = (label ? exitLabel(label, a, u, 0, 1e3) : 0) + (it !== 'q' ? r * 2.4 : st.fontSize * (a.circled ? (label ? 0.36 : 0.5) : 0.42)), x = a.x + u.x * d, y = a.y + u.y * d;
    const put = free[i] || (it === 'q' && a.qAt); // put somewhere by hand (a.qAt: how older drawings hold a charge)
    if (put) out.push({ it, x: a.x + put.x, y: a.y + put.y, angle: 0, free: true });
    else out.push({ it, x, y, angle: best + Math.PI / 2 });
  }
  return out;
}

/** Lone pairs, radicals and the charge of an unlabelled carbon. */
/** Where the wavy line of an attachment point goes: across the bond, through the atom. Null if it has no bond. */
export function attachLine(doc, a, nbrs) {
  if (!a.attach || !nbrs.length) return null;
  const o = nbrs[0].o, dx = o.x - a.x, dy = o.y - a.y, l = Math.hypot(dx, dy) || 1, half = doc.style.bondLength * 0.3;
  return { x1: a.x - dy / l * half, y1: a.y + dx / l * half, x2: a.x + dy / l * half, y2: a.y - dx / l * half, ux: dx / l, uy: dy / l };
}
function attachMarkup(doc, a, nbrs) {
  const w = attachLine(doc, a, nbrs);
  if (!w) return '';
  const k = 6, amp = doc.style.bondLength * 0.09;
  let d = `M${n2(w.x1)} ${n2(w.y1)}`;
  for (let i = 0; i < k; i++) {
    const t = (i + 0.5) / k, e = (i + 1) / k, side = i % 2 ? 1 : -1;
    d += `Q${n2(w.x1 + (w.x2 - w.x1) * t + w.ux * amp * side * 2)} ${n2(w.y1 + (w.y2 - w.y1) * t + w.uy * amp * side * 2)} ${n2(w.x1 + (w.x2 - w.x1) * e)} ${n2(w.y1 + (w.y2 - w.y1) * e)}`;
  }
  return `<path class="attachment" d="${d}" fill="none" stroke="${esc(a.color || '#000000')}" stroke-width="${n2(doc.style.lineWidth)}" stroke-linecap="round"/>`;
}

function marks(doc, a, nbrs, label) {
  const st = doc.style, out = [], color = esc(atomColor(doc, a)), r = st.fontSize * 0.085;
  for (const { it, x, y, angle } of markSpots(doc, a, nbrs, label)) {
    const dot = (px, py) => `<circle cx="${n2(px)}" cy="${n2(py)}" r="${n2(r)}" fill="${color}"/>`;
    if (it === 'q' && a.circled) {
      const q = chargeOf(a), one = Math.abs(q) === 1, R = st.fontSize * (one ? 0.3 : 0.42), arm = n2(R * 0.55), w = n2(st.lineWidth * 0.9), sz = st.fontSize * 0.55;
      const sign = one
        ? `<path d="M${n2(x - arm)} ${n2(y)}h${n2(2 * arm)}${q > 0 ? `M${n2(x)} ${n2(y - arm)}v${n2(2 * arm)}` : ''}" stroke="${color}" stroke-width="${w}"/>`
        : `<text font-size="${n2(sz)}" fill="${color}" x="${n2(x - textWidth(chargeText(q), sz, st.font) / 2)}" y="${n2(y + sz * 0.35)}">${chargeText(q)}</text>`;
      out.push(`<g class="charge"><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R)}" fill="none" stroke="${color}" stroke-width="${w}"/>${sign}</g>`);
    }
    else if (it === 'q') {
      const t = chargeText(chargeOf(a)), sz = st.fontSize * 0.8;
      out.push(`<text class="charge" font-size="${n2(sz)}" fill="${color}" x="${n2(x - textWidth(t, sz, st.font) / 2)}" y="${n2(y + sz * 0.34)}">${t}</text>`);
    }
    else if (it === 'dot') out.push(dot(x, y));
    else {
      const gx = r * 2 * Math.cos(angle), gy = r * 2 * Math.sin(angle);
      out.push(dot(x + gx, y + gy) + dot(x - gx, y - gy));
    }
  }
  return out.join('');
}

/* ---------- arrows, text, shapes ---------- */
/**
 * The lines and heads that make up an arrow; see arrow.js for its settings.
 * `size` is the length of a head. Returns parts for paint().
 */
function arrowParts(o, size = 4 + o.w * 5) {
  const { w } = o, curve = arrowCurve(o), L = curve.length, { at } = curve;
  const h = Math.min(size, L * 0.6), hw = h * 0.34, s = p => `${n2(p.x)} ${n2(p.y)}`, parts = [];
  const dash = o.dash ? `${n2(w * 5)} ${n2(w * 4)}` : null;

  /** A head at the end of the line, or at its start. `side` moves it sideways, for equilibrium arrows. */
  const head = (kind, atStart, side = 0) => {
    const tip = at(atStart ? 0 : L, side), inner = at(atStart ? h * 0.72 : L - h * 0.72, side);
    const l = Math.hypot(tip.x - inner.x, tip.y - inner.y) || 1, d = { x: (tip.x - inner.x) / l, y: (tip.y - inner.y) / l };
    const q = (back, k) => ({ x: tip.x - d.x * back - d.y * k, y: tip.y - d.y * back + d.x * k });
    if (kind === 'full') parts.push({ d: `M${[q(0, 0), q(h, hw), q(h * 0.72, 0), q(h, -hw)].map(s).join('L')}Z`, fill: true });
    if (kind === 'open') parts.push({ d: `M${[q(h * 0.85, hw * 1.15), q(0, 0), q(h * 0.85, -hw * 1.15)].map(s).join('L')}`, w, join: true });
    if (kind === 'left' || kind === 'right') {
      const half = kind === 'right' ? 1 : -1;
      parts.push({ d: `M${[q(0, 0), q(h, half * hw * 1.15), q(h * 0.72, 0)].map(s).join('L')}Z`, fill: true });
    }
  };
  /** How much shorter the line must be so that it does not stick out of a head. */
  const gap = kind => kind === 'none' ? 0 : kind === 'open' ? w / 2 : h * 0.74;

  if (o.shaft === 'equilibrium') {
    const side = hw * 0.55 + w / 2, trim = kind => kind === 'left' || kind === 'right' ? w : gap(kind);
    parts.push({ d: arrowPath(curve, 0, L - trim(o.head), -side), w, butt: true, dash });
    head(o.head, false, -side);
    parts.push({ d: arrowPath(curve, trim(o.tail), L, side), w, butt: true, dash });
    head(o.tail, true, side);
  } else if (o.shaft === 'double') { // any head becomes a wide open one that closes the two lines
    const side = hw * 0.62, wide = hw * 1.5, from = o.tail === 'none' ? 0 : side, to = L - (o.head === 'none' ? 0 : side);
    parts.push({ d: arrowPath(curve, from, to, side) + arrowPath(curve, from, to, -side), w, butt: true, dash });
    if (o.head !== 'none') parts.push({ d: `M${[at(L - wide, wide), at(L), at(L - wide, -wide)].map(s).join('L')}`, w, join: true });
    if (o.tail !== 'none') parts.push({ d: `M${[at(wide, wide), at(0), at(wide, -wide)].map(s).join('L')}`, w, join: true });
  } else {
    parts.push({ d: arrowPath(curve, gap(o.tail), L - gap(o.head)), w, butt: true, dash });
    head(o.head, false);
    head(o.tail, true);
  }
  if (o.cross) {
    const m = L / 2, k = hw * 1.3;
    parts.push({ d: `M${s(at(m - k, -k))}L${s(at(m + k, k))}M${s(at(m - k, k))}L${s(at(m + k, -k))}`, w });
  }
  return parts;
}

/** A small picture of an arrow for buttons and menus, drawn on the 24 x 24 grid of the icons. */
export function arrowIcon(spec) {
  const o = { ...spec, w: 1.4, ...(spec.curve ? { x1: 3, y1: 16, x2: 21, y2: 16, bend: spec.curve * 24 } : { x1: 2, y1: 12, x2: 22, y2: 12, bend: 0 }) };
  return arrowParts(o, spec.shaft === 'equilibrium' ? 8 : 7.5).map(p => p.fill
    ? `<path d="${p.d}" fill="currentColor" stroke="none"/>`
    : `<path d="${p.d}" stroke-width="${p.w}" stroke-linecap="butt"${p.dash ? ' stroke-dasharray="3 2"' : ''}/>`).join('');
}

/** Lines, runs and size of a caption. A caption with a `width` wraps its text; otherwise it is as wide as its longest line. */
export function layoutText(o) {
  const lh = o.size * 1.2, measure = r => {
    const size = r.k ? o.size * 0.72 : o.size;
    return { ...r, size, w: textWidth(r.t, size, o.font, o.bold || r.b, o.italic || r.i) };
  };
  const lines = o.text.split('\n').flatMap(t => wrap(textRuns(t, o.chem), o.width, measure))
    .map(runs => ({ runs, w: runs.reduce((s, r) => s + r.w, 0) }));
  return { w: o.width || Math.max(o.size * 0.4, ...lines.map(l => l.w)), h: lh * lines.length, lh, lines };
}

/**
 * A table: its rules, then its cells. The heading rows are bold. Cell text is written the way a caption is, so
 * with `chem` on the digits of a formula come out small, and it is clipped to its cell rather than running over.
 */
function tableMarkup(o, c) {
  const { xs, ys } = tableGrid(o), ink = c || '#000000', right = xs[xs.length - 1], foot = ys[ys.length - 1];
  const rule = (x1, y1, x2, y2, heavy) => `<path d="M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}" stroke-width="${n2(o.w * (heavy ? 1.6 : 1))}"/>`;
  // shading goes under everything: the heading rows, then every other body row, then whatever single cells ask for
  let wash = '';
  const patch = (x1, y1, x2, y2, fill) => `<rect x="${n2(x1)}" y="${n2(y1)}" width="${n2(x2 - x1)}" height="${n2(y2 - y1)}" fill="${esc(fill)}"/>`;
  if (o.headFill && o.head) wash += patch(xs[0], ys[0], right, ys[o.head], o.headFill);
  if (o.band) for (let r = o.head; r < o.rows.length; r++) if ((r - o.head) % 2 === 1) wash += patch(xs[0], ys[r], right, ys[r + 1], '#f1f4f6');
  o.rows.forEach((_, r) => o.cols.forEach((__, k) => {
    const fill = lookAt(o, r, k).fill;
    if (fill) wash += patch(xs[k], ys[r], xs[k + 1], ys[r + 1], fill);
  }));
  let lines = '';
  if (o.rules === 'grid') {
    for (const y of ys) lines += rule(xs[0], y, right, y);
    for (const x of xs) lines += rule(x, ys[0], x, foot);
  } else if (o.rules === 'rows') {
    for (const y of ys) lines += rule(xs[0], y, right, y);
  } else if (o.rules === 'book') { // above the headings, under them, and under the last row
    lines += rule(xs[0], ys[0], right, ys[0], true);
    if (o.head) lines += rule(xs[0], ys[o.head], right, ys[o.head]);
    lines += rule(xs[0], foot, right, foot, true);
  }
  // lines a single cell asks for, over whatever the table's own style draws
  o.rows.forEach((_, r) => o.cols.forEach((__, k) => {
    const { edges, heavy } = lookAt(o, r, k);
    if (!edges) return;
    const [x1, y1, x2, y2] = [xs[k], ys[r], xs[k + 1], ys[r + 1]];
    if (edges.includes('t')) lines += rule(x1, y1, x2, y1, heavy);
    if (edges.includes('r')) lines += rule(x2, y1, x2, y2, heavy);
    if (edges.includes('b')) lines += rule(x1, y2, x2, y2, heavy);
    if (edges.includes('l')) lines += rule(x1, y1, x1, y2, heavy);
  }));
  let body = '';
  o.rows.forEach((_, r) => o.cols.forEach((__, k) => {
    const part = partAt(o, r, k);
    if (!part) return;
    const b = bounds(part);
    if (!Number.isFinite(b[0])) return;
    const w = Math.max(b[2] - b[0], 1), hgt = Math.max(b[3] - b[1], 1);
    const room = xs[k + 1] - xs[k] - o.pad * 2, high = ys[r + 1] - ys[r] - o.pad * 2;
    const by = Math.min(room / w, high / hgt, 1);
    const x = (xs[k] + xs[k + 1]) / 2 - (b[0] + b[2]) / 2 * by, y = (ys[r] + ys[r + 1]) / 2 - (b[1] + b[3]) / 2 * by;
    body += `<g transform="translate(${n2(x)} ${n2(y)}) scale(${n2(by)})" stroke-width="${n2(part.style.lineWidth)}">${renderDoc(part)}</g>`;
  }));
  o.cells.forEach((row, r) => row.forEach((text, k) => {
    if (!text || partAt(o, r, k)) return;
    const own = lookAt(o, r, k);
    const bold = own.bold ?? r < o.head, italic = !!own.italic, align = own.align || o.align[k] || 'left';
    const line = own.underline && own.strike ? 'underline line-through' : own.underline ? 'underline' : own.strike ? 'line-through' : '';
    const runs = textRuns(text, o.chem).map(q => ({ ...q, size: q.k ? o.size * 0.72 : o.size }));
    const width = runs.reduce((s, q) => s + textWidth(q.t, q.size, o.font, bold || q.b, q.i || italic), 0);
    const room = xs[k + 1] - xs[k] - o.pad * 2;
    let x = align === 'right' ? xs[k + 1] - o.pad - Math.min(width, room)
      : align === 'center' ? (xs[k] + xs[k + 1]) / 2 - Math.min(width, room) / 2 : xs[k] + o.pad;
    const y = ys[r] + (ys[r + 1] - ys[r] + o.size * 0.72) / 2;
    let spans = '';
    for (const q of runs) {
      const look = (bold || q.b ? ' font-weight="bold"' : '') + (q.i || italic ? ' font-style="italic"' : '');
      spans += `<tspan x="${n2(x)}" y="${n2(y + (q.k === 'sub' ? o.size * 0.2 : q.k === 'sup' ? -o.size * 0.36 : 0))}"${q.k ? ` font-size="${n2(q.size)}"` : ''}${look}>${esc(q.t)}</tspan>`;
      x += textWidth(q.t, q.size, o.font, bold || q.b, q.i || italic);
    }
    body += `<text class="cell" data-row="${r}" data-col="${k}"${own.color ? ` fill="${esc(own.color)}"` : ''}${line ? ` text-decoration="${line}"` : ''} xml:space="preserve">${spans}</text>`;
  }));
  // the rules are stroked, the text only filled: a stroke on the letters would make the whole table look bold
  return `<g id="${o.id}" class="table" font-family="${esc(o.font)}, Arial, sans-serif" font-size="${n2(o.size)}" fill="${esc(ink)}">`
    + wash + `<g stroke="${esc(ink)}" fill="none" stroke-linecap="square">${lines}</g>${body}</g>`;
}

/** Break runs into lines that fit the width: between words, or inside a word that is too long by itself. */
function wrap(runs, width, measure) {
  const all = runs.map(measure);
  if (!width || all.reduce((s, r) => s + r.w, 0) <= width) return [all];
  const words = [];
  for (const r of runs) for (const t of r.t.split(/(\s+)/)) if (t) {
    const space = !t.trim(), last = words.at(-1);
    if (last && !space && !last.space) last.runs.push({ ...r, t }); else words.push({ space, runs: [{ ...r, t }] });
  }
  const lines = [[]], same = (a, b) => ['k', 'b', 'i', 'u', 's'].every(f => a[f] === b[f]);
  let x = 0;
  const put = (r, w) => {
    const last = lines.at(-1).at(-1);
    if (last && same(last, r)) last.t += r.t; else lines.at(-1).push({ ...r });
    x += w;
  };
  const size = list => list.reduce((s, r) => s + measure(r).w, 0);
  for (const word of words) {
    const w = size(word.runs);
    if (word.space) { if (x || lines.length === 1) word.runs.forEach(r => put(r, w)); continue; }
    if (x && x + w > width) { lines.push([]); x = 0; }
    if (w <= width) word.runs.forEach(r => put(r, measure(r).w));
    else for (const r of word.runs) for (const t of r.t) {
      const one = { ...r, t }, cw = measure(one).w;
      if (x && x + cw > width) { lines.push([]); x = 0; }
      put(one, cw);
    }
  }
  return lines.map((line, i) => {
    const last = line.at(-1);
    if (last && i < lines.length - 1) last.t = last.t.trimEnd(); // the space where the line was broken
    return line.filter(r => r.t).map(measure);
  });
}

/** Left edge of a caption of width w. */
export const textLeft = (o, w) => o.x - (o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0);

/** Path of a pair of brackets. */
function bracketPath(o) {
  const x1 = Math.min(o.x1, o.x2),
    x2 = Math.max(o.x1, o.x2),
    y1 = Math.min(o.y1, o.y2),
    y2 = Math.max(o.y1, o.y2),
    h = y2 - y1,
    k = Math.min(h * 0.12, (x2 - x1) * 0.2, 6 + o.w * 2);
  const side = (x, s) => {
    const p = v => `${n2(x + s * v)}`;
    if (o.kind === 'round') return `M${p(k)} ${n2(y1)}Q${p(-k * 0.9)} ${n2((y1 + y2) / 2)} ${p(k)} ${n2(y2)}`;
    if (o.kind === 'curly') {
      const m = (y1 + y2) / 2, c = k * 0.5;
      return `M${p(k)} ${n2(y1)}Q${p(c)} ${n2(y1)} ${p(c)} ${n2(y1 + k)}L${p(c)} ${n2(m - k)}Q${p(c)} ${n2(m)} ${p(0)} ${n2(m)}Q${p(c)} ${n2(m)} ${p(c)} ${n2(m + k)}L${p(c)} ${n2(y2 - k)}Q${p(c)} ${n2(y2)} ${p(k)} ${n2(y2)}`;
    }
    return `M${p(k)} ${n2(y1)}L${p(0)} ${n2(y1)}L${p(0)} ${n2(y2)}L${p(k)} ${n2(y2)}`;
  };
  return (o.sides !== 'right' ? side(x1, 1) : '') + (o.sides !== 'left' ? side(x2, -1) : '');
}

/** Where the subscript ('sub') or superscript ('sup') of brackets goes: { x, y (baseline), size, anchor, w }. */
export function bracketText(o, doc, which) {
  const size = doc.style.fontSize * 0.85, left = o.sides === 'left', w = textWidth(o[which] || '', size, doc.style.font);
  const x = left ? Math.min(o.x1, o.x2) - 2 : Math.max(o.x1, o.x2) + 2, y = (which === 'sub' ? Math.max(o.y1, o.y2) : Math.min(o.y1, o.y2)) + size * 0.35;
  return { x, y, size, w, anchor: left ? 'end' : 'start', box: [left ? x - w : x, y - size * 0.8, left ? x : x + w, y + size * 0.2] };
}

/** A free-form curve; its line stops short of any arrowhead. */
function pathMarkup(o) {
  const P = pathPoints(o),
    m = P.length - 1,
    len = P.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - P[i].x, p.y - P[i].y), 0),
    h = Math.min(4 + o.w * 5, len * 0.5),
    out = [];
  const tip = (i, dir, half) => { // pull the end back and put a head where it was
    let j = i + dir;
    while (P[j + dir] && Math.hypot(P[j].x - P[i].x, P[j].y - P[i].y) < 0.1) j += dir;
    const l = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) || 1,
      d = { x: (P[i].x - P[j].x) / l, y: (P[i].y - P[j].y) / l },
      e = P[i],
      q = (b, k) => `${n2(e.x - d.x * b - d.y * k)} ${n2(e.y - d.y * b + d.x * k)}`;
    out.push({ d: 'M' + [q(0, 0), q(h, -h * 0.34), q(h * 0.72, 0), ...(half === 2 ? [] : [q(h, h * 0.34)])].join('L') + 'Z', fill: true });
    const k = h * 0.74;
    P[i] = { x: e.x - d.x * k, y: e.y - d.y * k };
    if (Math.hypot(P[i + dir].x - e.x, P[i + dir].y - e.y) < k) P[i + dir] = P[i];
  };
  if (o.head) tip(m, -1, o.head);
  if (o.tail) tip(0, 1, o.tail);
  let d = `M${n2(P[0].x)} ${n2(P[0].y)}`;
  for (let i = 1; i + 2 <= m; i += 3) d += `C${[P[i], P[i + 1], P[i + 2]].map(p => `${n2(p.x)} ${n2(p.y)}`).join(' ')}`;
  const dash = o.dash ? ` stroke-dasharray="${n2(o.w * 5)} ${n2(o.w * 4)}"` : '', c = esc(o.color || '#000000');
  return `<g id="${o.id}" class="shape"><path d="${d}${o.closed ? 'Z' : ''}" fill="${esc(o.fill || 'none')}" stroke="${c}" stroke-width="${n2(o.w)}" stroke-linejoin="round"${dash}/>${out.map(p => paint(p, o.color, ' class="head"')).join('')}</g>`;
}

/** Markup for a caption, arrow, shape, picture or bracket. */
function objectMarkup(doc, o, embed) {
  const c = o.color;
  if (o.type === 'table') return tableMarkup(o, c);
  if (o.type === 'text') {
    const m = layoutText(o), x0 = textLeft(o, m.w);
    let body = '';
    m.lines.forEach((l, i) => {
      let x = o.align === 'center' ? o.x - l.w / 2 : o.align === 'right' ? o.x - l.w : x0;
      const y = o.y + m.lh * i + o.size * 0.92;
      for (const r of l.runs) {
        const lines = [(o.underline || r.u) && 'underline', (o.strike || r.s) && 'line-through'].filter(Boolean).join(' ');
        const look = (r.b ? ' font-weight="bold"' : '') + (r.i ? ' font-style="italic"' : '') + (lines ? ` text-decoration="${lines}"` : '');
        body += `<tspan x="${n2(x)}" y="${n2(y + (r.k === 'sub' ? o.size * 0.2 : r.k === 'sup' ? -o.size * 0.36 : 0))}"${r.k ? ` font-size="${n2(r.size)}"` : ''}${look}>${esc(r.t)}</tspan>`;
        x += r.w;
      }
    });
    return `<text id="${o.id}" class="caption" xml:space="preserve" font-family="${esc(o.font)}, Arial, sans-serif" font-size="${n2(o.size)}"${o.bold ? ' font-weight="bold"' : ''}${o.italic ? ' font-style="italic"' : ''} fill="${esc(c || '#000000')}">${body}</text>`;
  }
  if (o.type === 'arrow')
    return `<g id="${o.id}" class="arrow arrow-${arrowKind(o)}">${arrowParts(o).map(p => paint(p, c, p.fill ? ' class="head"' : ' class="shaft"')).join('')}</g>`;
  if (o.type === 'bracket') {
    const t = which => {
      if (!o[which]) return '';
      const { x, y, size, anchor } = bracketText(o, doc, which);
      return `<text class="bracket-${which}" font-family="${esc(doc.style.font)}, Arial, sans-serif" font-size="${n2(size)}" fill="${esc(c || '#000000')}" x="${n2(x)}" y="${n2(y)}"${anchor === 'end' ? ' text-anchor="end"' : ''}>${esc(o[which])}</text>`;
    };
    return `<g id="${o.id}" class="bracket">${paint({ d: bracketPath(o), w: o.w, join: true }, c)}${t('sub')}${t('sup')}</g>`;
  }
  const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
  if (o.kind?.startsWith('orb-')) return orbitalMarkup(o, c, x, y, w, h);
  if (o.kind === 'path') return pathMarkup(o);
  if (o.kind === 'image') {
    const href = embed ? imageData(o.img) : imageURL(o.img),
      at = `id="${o.id}" class="picture" x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"`;
    return href
      ? `<image ${at} preserveAspectRatio="none" href="${esc(href)}"/>`
      : `<rect ${at} fill="#f2f2f2" stroke="#999999" stroke-width="0.5" stroke-dasharray="3 2"/>`;
  }
  const look = `id="${o.id}" class="shape" fill="${esc(o.fill || 'none')}" stroke="${esc(c || '#000000')}" stroke-width="${n2(o.w)}"${o.dash ? ` stroke-dasharray="${n2(o.w * 5)} ${n2(o.w * 4)}"` : ''}`;
  if (o.kind === 'ellipse') return `<ellipse ${look} cx="${n2(x + w / 2)}" cy="${n2(y + h / 2)}" rx="${n2(w / 2)}" ry="${n2(h / 2)}"/>`;
  return `<rect ${look} x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"${o.kind === 'round' ? ` rx="${n2(Math.min(w, h) * (Number.isFinite(o.round) ? o.round : 18) / 100)}"` : ''}/>`;
}

/**
 * One lobe of an orbital, as a teardrop from the nucleus at (0, 0) out along +x: narrow where it starts, round at
 * the far end. `len` is how far it reaches, `halfW` how wide it is at its widest.
 */
export const lobePath = (len, halfW) =>
  `M0 0C${n2(len * 0.20)} ${n2(-halfW * 0.55)} ${n2(len * 0.90)} ${n2(-halfW * 1.45)} ${n2(len)} 0`
  + `C${n2(len * 0.90)} ${n2(halfW * 1.45)} ${n2(len * 0.20)} ${n2(halfW * 0.55)} 0 0Z`;

/**
 * An orbital: s, p, sp3, a single lobe, d or dz². The lobes of one phase are filled with the shape's fill colour and
 * those of the other are left white, which is how phases are shown; with no fill colour every lobe is an outline.
 */
function orbitalMarkup(o, c, x, y, w, h) {
  const L = w / 2, W = h / 2, R = Math.min(L, W);
  const look = phase => `fill="${o.fill ? (phase > 0 ? esc(o.fill) : '#ffffff') : 'none'}" stroke="${esc(c || '#000000')}" stroke-width="${n2(o.w)}"${o.dash ? ` stroke-dasharray="${n2(o.w * 5)} ${n2(o.w * 4)}"` : ''}`;
  const lobe = (len, halfW, angle, phase, shift = 0) =>
    `<path ${look(phase)} d="${lobePath(len, halfW)}" transform="rotate(${n2(angle)})${shift ? ` translate(${n2(shift)} 0)` : ''}"/>`;
  const parts = {
    'orb-s': () => `<circle ${look(1)} cx="0" cy="0" r="${n2(R)}"/>`,
    'orb-lobe': () => lobe(w, W, 0, 1, -L),
    'orb-p': () => lobe(L, W, 0, 1) + lobe(L, W, 180, -1),
    'orb-sp3': () => lobe(L, W, 0, 1) + lobe(L * 0.42, W * 0.52, 180, -1),
    'orb-d': () => [45, 135, 225, 315].map((a, i) => lobe(R * 1.35, R * 0.45, a, i % 2 ? -1 : 1)).join(''),
    'orb-dz2': () => lobe(L, W * 0.72, 0, 1) + lobe(L, W * 0.72, 180, 1)
      + `<ellipse ${look(-1)} cx="0" cy="0" rx="${n2(W * 0.38)}" ry="${n2(W)}"/>`,
  }[o.kind];
  return `<g id="${o.id}" class="shape orbital" transform="translate(${n2(x + L)} ${n2(y + W)})${o.turn ? ` rotate(${n2(o.turn)})` : ''}">${parts ? parts() : ''}</g>`;
}

/* ---------- ring fills and highlights, drawn beneath the bonds ---------- */
/** Mix a colour with white. */
const tint = (hex, k) => '#'
  + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, '0')).join('');

/** How far a highlight reaches around atoms and bonds. */
export const haloRadius = doc => doc.style.bondLength * 0.27;

/** The coloured areas behind highlighted atoms and bonds. */
function highlightMarkup(doc, ids, bonds, labels) {
  const R = haloRadius(doc), outline = doc.style.highlightStyle !== 'solid', t = outline ? Math.max(doc.style.lineWidth * 1.3, R * 0.2) : 0;
  const shapes = [
    ...bonds.filter(b => b.hl).map(b => ({ id: b.id, c: b.hl, A: doc.atoms[b.a], B: doc.atoms[b.b] })),
    ...ids.map(i => doc.atoms[i]).filter(a => a.hl).map(a => ({ id: a.id, c: a.hl, a, l: labels[a.id] })),
  ];
  if (!shapes.length) return '';
  const draw = (s, inset, fill) => {
    const r = R - inset, at = `class="highlight" data-for="${s.id}"`;
    if (s.A)
      return `<line ${at} x1="${n2(s.A.x)}" y1="${n2(s.A.y)}" x2="${n2(s.B.x)}" y2="${n2(s.B.y)}" stroke="${fill}" stroke-width="${n2(r * 2)}" stroke-linecap="round"/>`;
    if (!s.l) return `<circle ${at} cx="${n2(s.a.x)}" cy="${n2(s.a.y)}" r="${n2(r)}" fill="${fill}"/>`;
    if (s.a.hlRound) { // a circle just big enough for the label, rather than a rounded box
      const q = labelBox(s.l), cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2;
      const rad = Math.hypot(q[2] - q[0], q[3] - q[1]) / 2 + R * 0.5 - inset;
      return `<circle ${at} cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(Math.max(0, rad))}" fill="${fill}"/>`;
    }
    const b = labelBox(s.l), p = R * 0.6 - inset;
    return `<rect ${at} x="${n2(b[0] - p)}" y="${n2(b[1] - p)}" width="${n2(b[2] - b[0] + 2 * p)}" height="${n2(b[3] - b[1] + 2 * p)}" rx="${n2(Math.max(0, R - inset))}" fill="${fill}"/>`;
  };
  // Outline: full-size shapes in the colour, then slightly smaller ones in a tint, so neighbours merge into one contour.
  return `<g class="highlights">${shapes.map(s => draw(s, 0, esc(s.c))).join('')}${outline ? shapes.map(s => draw(s, t, tint(s.c, 0.22))).join('') : ''}</g>`;
}

/** The coloured area behind a highlighted caption, arrow, shape or bracket. */
function objectHighlight(doc, o) {
  if (!o.hl) return '';
  const R = haloRadius(doc), outline = doc.style.highlightStyle !== 'solid', rim = Math.max(doc.style.lineWidth * 1.3, R * 0.2);
  const draw = (inset, color) => {
    const at = `class="highlight" data-for="${o.id}"`, b = objectBox(o, doc);
    if (o.type === 'text' || o.kind === 'image') {
      const p = R * 0.6 - inset;
      return `<rect ${at} x="${n2(b[0] - p)}" y="${n2(b[1] - p)}" width="${n2(b[2] - b[0] + 2 * p)}" height="${n2(b[3] - b[1] + 2 * p)}" rx="${n2(Math.max(0, R - inset))}" fill="${color}"/>`;
    }
    const wide = o.type === 'arrow' && o.shaft !== 'single' ? 1.4 : 1;
    const line = `${at} fill="none" stroke="${color}" stroke-width="${n2((R * wide - inset) * 2 + o.w)}" stroke-linecap="round" stroke-linejoin="round"`;
    if (o.type === 'arrow') return `<path ${line} d="${arrowPath(arrowCurve(o))}"/>`;
    if (o.type === 'bracket') return `<path ${line} d="${bracketPath(o)}"/>`;
    if (o.kind === 'path') return `<path ${line} d="M${samplePath(o).map(p => `${n2(p.x)} ${n2(p.y)}`).join('L')}${o.closed ? 'Z' : ''}"/>`;
    if (o.kind === 'ellipse') return `<ellipse ${line} cx="${n2((o.x1 + o.x2) / 2)}" cy="${n2((o.y1 + o.y2) / 2)}" rx="${n2(Math.abs(o.x2 - o.x1) / 2)}" ry="${n2(Math.abs(o.y2 - o.y1) / 2)}"/>`;
    return `<rect ${line} x="${n2(b[0])}" y="${n2(b[1])}" width="${n2(b[2] - b[0])}" height="${n2(b[3] - b[1])}"/>`;
  };
  return draw(0, esc(o.hl)) + (outline ? draw(rim, tint(o.hl, 0.22)) : '');
}

/** One box around a whole label. */
const labelBox = l => l.boxes.reduce((m, b) => [Math.min(m[0], b[0]), Math.min(m[1], b[1]), Math.max(m[2], b[2]), Math.max(m[3], b[3])]);

/* ---------- whole document ---------- */
/** Markup for the whole drawing, from back to front. `embed` puts pictures inside the file instead of linking to them. */
export function renderDoc(doc, { embed = false } = {}) {
  const adj = adjacency(doc), labels = {}, st = doc.style;
  // double bonds in a ring with a circle are drawn single: the circle stands for them (GR-6)
  const flat = new Set();
  for (const r of Object.values(doc.rings)) if (r.circle && !r.open && ringClosed(r, adj))
    r.atoms.forEach((a, i) => { const n = adj[a]?.find(m => m.o.id === r.atoms[(i + 1) % r.atoms.length]); if (n) flat.add(n.b.id); });
  for (const id in doc.atoms) {
    const l = layoutLabel(doc, doc.atoms[id], adj[id]);
    if (l) labels[id] = l;
  }
  const objs = Object.values(doc.objects), front = o => !o.back, draw = o => objectHighlight(doc, o) + objectMarkup(doc, o, embed);
  let out = objs.filter(o => o.back).map(draw).join('');
  const over = crossings(doc), drawBond = b => {
    let parts = bondParts(doc, b, adj, labels, flat), defs = '';
    if (over.has(b.id)) ({ parts, defs } = withGaps(doc, b.id, parts, over.get(b.id).flatMap(q => bandsOf(doc, bondParts(doc, q, adj, labels, flat)))));
    return `${defs}<g id="${b.id}" class="bond bond-${b.type}" data-order="${b.order}" data-atoms="${b.a} ${b.b}">${parts.map(p => paint(p, b.color)).join('')}</g>`;
  };
  components(doc, adj).forEach((ids, i) => {
    const bonds = [...new Set(ids.flatMap(id => adj[id].map(n => n.b)))];
    const info = analyse(doc, ids);
    out += `<g id="mol${i + 1}" class="molecule"${info.unknown.length ? '' : ` data-formula="${hillText(info.f)}"`}>`;
    const inMol = new Set(ids), marked = Object.values(doc.rings).filter(r => inMol.has(r.atoms[0]) && ringClosed(r, adj)), fills = marked.filter(r => r.color && !r.open);
    if (fills.length)
      out += `<g class="ring-fills">${fills.map(r => `<path id="${r.id}" class="ring-fill" d="M${r.atoms.map(a => `${n2(doc.atoms[a].x)} ${n2(doc.atoms[a].y)}`).join('L')}Z" fill="${esc(r.color)}"/>`).join('')}</g>`;
    out += highlightMarkup(doc, ids, bonds, labels);
    if (bonds.length)
      out += `<g class="bonds">${bonds.map(drawBond).join('')}</g>`;
    const circles = marked.filter(r => r.circle).map(r => delocalMarkup(doc, r)).join('');
    if (circles) out += `<g class="delocalized">${circles}</g>`;
    const atoms = ids.map(id => {
      const a = doc.atoms[id], l = labels[id], m = marks(doc, a, adj[id], l) + attachMarkup(doc, a, adj[id])
        + (carbonDot(doc, a, adj[id]) ? `<circle class="carbon-dot" cx="${n2(a.x)}" cy="${n2(a.y)}" r="${n2(Math.max(st.lineWidth * 1.6, st.bondLength * 0.06))}" fill="${esc(atomColor(doc, a))}"/>` : '');
      if (!l && !m) return '';
      const t = l
        ? `<text xml:space="preserve" font-size="${n2(st.fontSize)}" fill="${esc(atomColor(doc, a))}">${l.runs.map(r => `<tspan x="${n2(r.x)}" y="${n2(r.y)}"${r.k ? ` font-size="${n2(r.size)}"` : ''}>${esc(r.t)}</tspan>`).join('')}</text>`
        : '';
      return `<g id="${id}" class="atom" data-element="${esc(a.label || a.el)}">${t}${m}</g>`;
    }).join('');
    if (atoms) out += `<g class="atoms" font-family="${esc(st.font)}, Arial, sans-serif">${atoms}</g>`;
    out += '</g>';
  });
  return seeThrough(out + objs.filter(front).map(draw).join(''));
}

/**
 * A circle in a ring, or a curve along an open path of atoms such as an allyl system (GR-6): solid, dashed or dotted
 * (r.line), as thick as a bond. The curve runs where the second lines of double bonds would be: on the side the drawn
 * double bonds have theirs, or else all on one side of the chain (inside its bend); parallel to the first and last
 * bonds at its ends, and across the middle of each bond at that bond's angle.
 */
export function delocalMarkup(doc, r) {
  const st = doc.style, w = n2(st.lineWidth), color = r.ink || '#000000', shape = delocalShape(doc, r);
  const look = r.line === 'dash' ? ` stroke-dasharray="${n2(st.hashSpacing)} ${n2(st.hashSpacing * 0.9)}"` : r.line === 'dot' ? ` stroke-dasharray="0 ${n2(Math.max(st.hashSpacing * 0.9, st.lineWidth * 3))}" stroke-linecap="round"` : '';
  if (shape.circle) return `<circle id="${r.id}" class="ring-circle" cx="${n2(shape.circle.cx)}" cy="${n2(shape.circle.cy)}" r="${n2(shape.circle.r)}" fill="none" stroke="${color}" stroke-width="${w}"${look}/>`;
  return `<path id="${r.id}" class="ring-circle" d="${shape.d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"${look}/>`;
}

/** The outline of a ring circle ({ circle: { cx, cy, r } }) or of a delocalized curve ({ d }). */
export function delocalShape(doc, r) {
  const st = doc.style, P = r.atoms.map(i => doc.atoms[i]);
  const spacing = len => len * st.bondSpacing / 100 * Math.min(1, st.bondLength / len * 1.2); // as for a double bond
  if (!r.open) {
    const c = { x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length }, sep = spacing(st.bondLength);
    const mids = P.map((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot((p.x + q.x) / 2 - c.x, (p.y + q.y) / 2 - c.y); });
    return { circle: { cx: c.x, cy: c.y, r: Math.max(sep, Math.min(...mids) - sep * 1.4) } };
  }
  const bonds = delocalBonds(doc, r);
  const first = bonds[0], last = bonds.at(-1), cut = t => t.len * 0.12; // a little short of the end atoms
  const S = { x: first.start.x + first.u.x * cut(first), y: first.start.y + first.u.y * cut(first) };
  const E = { x: last.end.x - last.u.x * cut(last), y: last.end.y - last.u.y * cut(last) };
  let d = `M${n2(S.x)} ${n2(S.y)}L${n2(first.mid.x)} ${n2(first.mid.y)}`;
  for (let i = 0; i < bonds.length - 1; i++) { // from the middle of one bond to the next, leaving and arriving along each
    const p = bonds[i], q = bonds[i + 1], h = Math.hypot(q.mid.x - p.mid.x, q.mid.y - p.mid.y) / 3;
    d += `C${n2(p.mid.x + p.u.x * h)} ${n2(p.mid.y + p.u.y * h)} ${n2(q.mid.x - q.u.x * h)} ${n2(q.mid.y - q.u.y * h)} ${n2(q.mid.x)} ${n2(q.mid.y)}`;
  }
  return { d: d + `L${n2(E.x)} ${n2(E.y)}` };
}

/**
 * The bonds of an open delocalized path, each with its direction u and its start, middle and end moved to where the
 * second line of a double bond goes: [{ u, len, start, mid, end }].
 */
export function delocalBonds(doc, r, adj = adjacency(doc)) {
  const st = doc.style, P = r.atoms.map(i => doc.atoms[i]), first = P[0], last = P.at(-1);
  const spacing = len => len * st.bondSpacing / 100 * Math.min(1, st.bondLength / len * 1.2);
  // the side for bonds that are not drawn as double: away from the middle atoms, inside the bend (or else below)
  const cl = Math.hypot(last.x - first.x, last.y - first.y);
  let N = cl > 0.01 ? { x: -(last.y - first.y) / cl, y: (last.x - first.x) / cl } : { x: 0, y: 1 };
  const inner = P.slice(1, -1), bulge = inner.reduce((s, p) => s + (p.x - first.x) * N.x + (p.y - first.y) * N.y, 0) / (inner.length || 1);
  if (Math.abs(bulge) > 0.01 * st.bondLength ? bulge > 0 : N.y < 0) N = { x: -N.x, y: -N.y };
  if (r.flip) N = { x: -N.x, y: -N.y }; // the user chose the other side
  return P.slice(1).map((q, i) => {
    const p = P[i], len = Math.hypot(q.x - p.x, q.y - p.y) || 1, u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
    let n = { x: -u.y, y: u.x };
    if (n.x * N.x + n.y * N.y < 0) n = { x: -n.x, y: -n.y };
    const b = adj[r.atoms[i]]?.find(m => m.o.id === r.atoms[i + 1])?.b;
    if (b?.order === 2) { // follow the drawn double bond
      const side = doubleSide(b, doc, adj), A = doc.atoms[b.a], B = doc.atoms[b.b], l = Math.hypot(B.x - A.x, B.y - A.y) || 1;
      if (side !== 'c') { const s = side === 'r' ? 1 : -1; n = { x: -(B.y - A.y) / l * s, y: (B.x - A.x) / l * s }; }
    }
    const o = spacing(len), m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    return { u, len, start: { x: p.x + n.x * o, y: p.y + n.y * o }, mid: { x: m.x + n.x * o, y: m.y + n.y * o }, end: { x: q.x + n.x * o, y: q.y + n.y * o } };
  });
}

/** Colours with opacity (#rrggbbaa) become a colour and an opacity, which every SVG program understands. */
export const seeThrough = markup => markup.replace(/ (fill|stroke)="#([0-9a-f]{6})([0-9a-f]{2})"/gi, (m, k, c, a) => ` ${k}="#${c}" ${k}-opacity="${+(parseInt(a, 16) / 255).toFixed(3)}"`);

/** Bounding box [x0, y0, x1, y1] of a set of ids, or of everything. */
export function bounds(doc, ids) {
  const has = ids ? id => ids.has(id) : () => true, adj = adjacency(doc), b = [Infinity, Infinity, -Infinity, -Infinity];
  const put = (x0, y0, x1 = x0, y1 = y0) => {
    b[0] = Math.min(b[0], x0, x1);
    b[1] = Math.min(b[1], y0, y1);
    b[2] = Math.max(b[2], x0, x1);
    b[3] = Math.max(b[3], y0, y1);
  };
  for (const id in doc.atoms) if (has(id)) {
    const a = doc.atoms[id], l = layoutLabel(doc, a, adj[id]);
    put(a.x, a.y);
    l?.boxes.forEach(x => put(...x));
    const w = attachLine(doc, a, adj[id]);
    if (w) put(w.x1, w.y1, w.x2, w.y2);
    if (a.charge || a.radical || a.lone) {
      const r = doc.style.fontSize * 0.8;
      put(a.x - r, a.y - r, a.x + r, a.y + r);
    }
    if (a.circled) for (const m of markSpots(doc, a, adj[id], l)) {
      const r = doc.style.fontSize * 0.45;
      put(m.x - r, m.y - r, m.x + r, m.y + r);
    }
    if (a.hl || adj[id].some(n => n.b.hl)) {
      const r = haloRadius(doc) * 1.15, x = a.hl && l ? labelBox(l) : [a.x, a.y, a.x, a.y];
      put(x[0] - r, x[1] - r, x[2] + r, x[3] + r);
    }
  }
  for (const id in doc.objects) if (has(id)) {
    const o = doc.objects[id], x = objectBox(o, doc), r = o.hl ? haloRadius(doc) * 1.4 : 0;
    put(x[0] - r, x[1] - r, x[2] + r, x[3] + r);
  }
  return b[0] === Infinity ? null : b;
}

/** Box around a caption, arrow, shape or bracket: [x0, y0, x1, y1]. */
export function objectBox(o, doc) {
  if (o.type === 'table') { const { w, h } = tableGrid(o); return [o.x1, o.y1, o.x1 + w, o.y1 + h]; }
  if (o.type === 'text') {
    const m = layoutText(o), x = textLeft(o, m.w);
    return [x, o.y, x + m.w, o.y + m.h];
  }
  let b = [Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2)];
  if (o.type === 'arrow') {
    const pad = 2 + o.w * 2, points = arrowPoints(o), xs = points.map(p => p.x), ys = points.map(p => p.y);
    b = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  }
  if (o.kind === 'path' && (o.head || o.tail)) b = [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3];
  if (o.type === 'bracket' && doc) for (const which of ['sub', 'sup']) if (o[which]) {
    const t = bracketText(o, doc, which).box;
    b = [Math.min(b[0], t[0]), Math.min(b[1], t[1]), Math.max(b[2], t[2]), Math.max(b[3], t[3])];
  }
  return b;
}
