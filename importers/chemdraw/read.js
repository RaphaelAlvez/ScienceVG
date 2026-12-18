// ChemDraw tree -> ScienceVG document. Anything approximated or left out is reported in `notes`.
import { parseXML, parseCDX } from './parse.js';
import { ELEMENT_LIST, implicitH, parseLabel, readAtomText } from '../../src/core/chem.js';
import {
  newDoc, normalize, addAtom, addBond, addObject, adjacency, bondSum, findRings, fillRing, kekulize, PRESETS, FONTS
} from '../../src/core/model.js';
import { bounds } from '../../src/core/render.js';
import { addImage, toBase64 } from '../../src/core/images.js';
import { setPath } from '../../src/core/path.js';

/** ChemDraw writes Greek letters as Latin ones in the Symbol font. */
const SYMBOL = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => [
  c,
  [...'αβχδεφγηιϕκλμνοπθρστυϖωξψζΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ'][i]
]));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const yes = v => v === 'yes' || v === '1';

/* =================== reading =================== */
/** Read a .cdxml (text) or .cdx (binary) file. Returns { doc, notes } - notes list what was approximated or left out. */
export function readChemDraw(bytes) {
  let root;
  if (String.fromCharCode(...bytes.subarray(0, 8)) === 'VjCD0100') root = parseCDX(bytes);
  else {
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    let text = new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(bytes);
    const enc = text.slice(0, 200).match(/encoding="([\w-]+)"/)?.[1];
    if (enc && !utf16 && !/^utf-?8$/i.test(enc)) try { text = new TextDecoder(enc).decode(bytes); } catch { /* unknown encoding name: keep UTF-8 */ }
    root = parseXML(text);
  }
  if (root?.name !== 'CDXML') throw new Error('This is not a ChemDraw file.');
  return fromTree(root);
}

/**
 * Build the document. Structures come first, then drawing objects; things that depend on the whole
 * drawing (loose symbols, bracket pairs, coloured rings, style) are settled at the end.
 */
function fromTree(root) {
  const doc = newDoc(), notes = new Map(), note = (k, n = 1) => notes.set(k, (notes.get(k) || 0) + n);
  const table = root.kids.find(k => k.name === 'colortable')?.kids.map(c => '#'
    + ['r', 'g', 'b'].map(k => Math.round(Math.max(0, Math.min(1, +c.at[k] || 0)) * 255).toString(16).padStart(2, '0')).join(''))
    || [];
  const fonts = Object.fromEntries((root.kids.find(k => k.name === 'fonttable')?.kids || []).map(f => [f.at.id, f.at.name]));
  const color = i => {
    const c = i === undefined ? null : +i === 1 ? '#ffffff' : table[i - 2];
    return !c || c === '#000000' ? null : c;
  };
  const atoms = new Map(),
    bondEnds = new Map(),
    bondZ = new Map(), // the order bonds are drawn in: one on top cuts a gap in the bonds it crosses
    bonds = [],
    items = [],
    singles = [],
    areas = [],
    styles = new Map(),
    symbols = [],
    oddFonts = new Set();
  let dy = 0, pageW = 0, pageH = 0;
  // Attribute readers. `dy` moves later pages below earlier ones.
  const nums = s => (s || '').split(/\s+/).filter(Boolean).map(Number);
  const pt = s => {
    const [x, y] = nums(s);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y: y + dy } : null;
  };
  const box = s => {
    const n = nums(s);
    return n.length === 4 && n.every(Number.isFinite) ? { x1: n[0], y1: n[1] + dy, x2: n[2], y2: n[3] + dy } : null;
  };

  /* ---- text ---- */
  // Pieces of text with one style each.
  const runsOf = t =>
    t.kids.filter(k => k.name === 's')
      .map(k => ({
        t: fonts[k.at.font] === 'Symbol' ? k.text.replace(/[A-Za-z]/g, c => SYMBOL[c]) : k.text,
        face: +k.at.face || 0,
        font: k.at.font,
        size: +k.at.size,
        color: k.at.color
      }))
      .filter(r => r.t);
  // The value that covers most of the text; captions have a single style here.
  const major = (runs, f) => {
    const m = new Map();
    for (const r of runs) {
      const k = f(r);
      m.set(k, (m.get(k) || 0) + r.t.trim().length + 0.01);
    }
    return [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  /** A text block becomes a caption. `plain` means its box must not be trusted for the position. */
  function caption(t, ctx, z, plain) {
    const runs = runsOf(t);
    if (!runs.some(r => r.t.trim())) return;
    const main = major(runs, r => r.face & 7) || 0; // bold, italic and underline of most of the text
    const breaks = new Set(), all = runs.map(r => r.t).join('');
    for (const p of nums(t.at.LineStarts).slice(0, -1)) if (p > 0 && p < all.length && all[p] !== '\n' && all[p - 1] !== '\n') breaks.add(p);
    let n = 0, text = '';
    for (const r of runs) {
      let part = '';
      for (const c of r.t) {
        if (breaks.has(n)) part += '\n';
        part += c;
        n += c.length;
      }
      const k = (r.face & 96) === 32 ? '_' : (r.face & 96) === 64 ? '^' : '';
      // What only a part of the caption has is written as marks; see src/core/caption.js.
      const marks = [[1, '\\b'], [2, '\\i'], [4, '\\u']].filter(([bit]) => r.face & bit && !(main & bit)).map(([, mark]) => mark + '{');
      if (k) marks.push(k + '{');
      text += marks.length ? part.split('\n').map(x => x.trim() ? marks.join('') + x.replace(/}/g, '\\}') + '}'.repeat(marks.length) : x).join('\n') : part;
    }
    const size = major(runs, r => r.size) || +ctx.CaptionSize || 10,
      name = fonts[major(runs.filter(r => fonts[r.font] !== 'Symbol'), r => r.font)] || 'Arial',
      tint = major(runs, r => r.color);
    const shown = runs.filter(r => r.t.trim());
    if (new Set(shown.map(r => [r.size, r.color].join())).size > 1 || shown.some(r => main & 7 & ~r.face))
      note('captions that mix styles now use their main one');
    if (!FONTS.includes(name)) oddFonts.add(name);
    const j = t.at.Justification || t.at.CaptionJustification || t.at.LabelJustification || ctx.CaptionJustification,
      p = pt(t.at.p),
      b = box(t.at.BoundingBox);
    if (!p) return;
    const align = j === 'Center' ? 'center' : j === 'Right' ? 'right' : 'left', turned = +t.at.RotationAngle;
    if (turned) note('rotated captions are shown level');
    const x = !b || turned || plain ? p.x : align === 'center' ? (b.x1 + b.x2) / 2 : align === 'right' ? Math.max(b.x1, b.x2) : Math.min(b.x1, b.x2);
    items.push({
      z,
      o: {
        type: 'text', x, y: p.y - size * 0.92, text: text.replace(/\s+$/, ''), size, font: FONTS.includes(name)
          ? name
          : /times|roman|serif|garamond|cambria|palatino/i.test(name)
            ? 'Times New Roman'
            : /courier|mono|consol/i.test(name) ? 'Courier New' : 'Arial', bold: !!(main & 1), italic: !!(main & 2), underline: !!(main & 4),
            chem: runs.some(r => (r.face & 96) === 96), align, color: color(tint ?? t.at.color ?? ctx.color)
      }
    });
  }

  /* ---- structures ---- */
  /** An atom, or a label that stands for a group. */
  function node(n, ctx) {
    if (n.at.Visible === 'no') return;
    const b = box(n.at.BoundingBox), p = pt(n.at.p) || (b && { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 });
    if (!p) return;
    const t = n.kids.find(k => k.name === 't'), runs = t ? runsOf(t) : [], type = n.at.NodeType || 'Element', z = +n.at.Z || 0;
    const q = Math.round(+n.at.Charge || 0), radical = { Singlet: 2, Doublet: 1, Triplet: 2 }[n.at.Radical] || 0;
    const a = addAtom(doc, p.x, p.y, {
      charge: q,
      radical,
      isotope: +n.at.Isotope || 0,
      color: color(n.at.color ?? t?.at.color ?? runs[0]?.color ?? ctx.color),
      hl: color(n.at.highlightColor)
    });
    const text = runs.map(r => r.t).join('').trim();
    if (type === 'Element' && (n.at.Element || !text || /^\d*C(H\d*)?([+\-−–]\d*)?$/.test(text))) {
      a.el = ELEMENT_LIST[(+n.at.Element || 6) - 1] || 'C';
      a.show = a.el === 'C' && !!text;
      if (n.at.NumHydrogens !== undefined) a.h = Math.max(0, +n.at.NumHydrogens || 0);
      else if (text) a.h = readAtomText(text).h;
    } else if (text) {
      let s = '', tail = ''; // superscripts: digits stay raised (R1), signs are the overall charge
      for (const r of runs) {
        const v = r.t.replace(/\s*\n\s*/g, ' ').replace(/[−–]/g, '-');
        if ((r.face & 96) === 64) {
          if (/^[+-]\d?$|^\d?[+-]$/.test(v.trim())) tail += v.trim(); else s += v.replace(/\d+/g, '^$&');
        } else s += v;
      }
      a.el = '*';
      a.label = (s + tail).trim();
      a.charge = 0;
      a.show = true;
      a.auto = { q, radical };
    }
    if (type === 'MultiAttachment' || type === 'VariableAttachment') note('bonds to a whole ring or group are drawn to a point at its centre');
    const LabelSize = major(runs, r => r.size);
    if (LabelSize && Math.abs(LabelSize - (+ctx.LabelSize || 10)) > 0.5) a.ls = LabelSize;
    atoms.set(n.at.id, { a, t, z, ctx, dy, centred: t && (t.at.Justification || t.at.LabelJustification) === 'Center' });
    for (const k of n.kids)
      if (k.name === 'objecttag' && k.at.Visible !== 'no') for (const c of k.kids) if (c.name === 't' && c.at.Visible !== 'no') caption(c, ctx, z);
  }
  // ChemDraw line styles and the bond types they become.
  const BOND = {
    Bold: 'bold', Dash: 'dash', Hash: 'dash', Dot: 'dot', DashDot: 'dash', Wavy: 'wavy', WedgeBegin: 'wedge', WedgeEnd: 'wedge',
    WedgedHashBegin: 'hash', WedgedHashEnd: 'hash', HollowWedgeBegin: 'hollow', HollowWedgeEnd: 'hollow', WavyWedgeBegin: 'wavy',
    WavyWedgeEnd: 'wavy'
  };
  /** A bond. Wedges that end at the second atom are turned around. */
  function bond(b, ctx) {
    if (b.at.Visible === 'no') return;
    const A = atoms.get(b.at.B)?.a, B = atoms.get(b.at.E)?.a;
    if (!A || !B || A === B) return;
    const raw = b.at.Order || '1', num = parseFloat(raw), disp = b.at.Display, flip = /End$/.test(disp || '');
    let order = 1, type = BOND[disp] || 'plain';
    if (raw === 'dative') type = 'dative';
    else if (!num || num < 1) type = 'dash'; else order = Math.min(3, Math.floor(num));
    if (num > 3) note('quadruple bonds are drawn as triple');
    if (order === 2) {
      type = disp === 'Wavy'
        ? 'cross'
        : disp === 'Bold' ? 'bold' : b.at.Display2 && ['dash', 'dot'].includes(BOND[b.at.Display2]) ? BOND[b.at.Display2] : type === 'dash' || type === 'dot' ? type : 'plain';
    }
    if (order === 3) type = 'plain';
    const made = addBond(doc, flip ? B.id : A.id, flip ? A.id : B.id, {
      order,
      type,
      pos: order === 2 ? { Center: 'c', Left: 'l', Right: 'r' }[b.at.DoublePosition] || null : null,
      color: color(b.at.color ?? ctx.color),
      hl: color(b.at.highlightColor)
    });
    if (num === 1.5) made.half = true;
    bondZ.set(made.id, +b.at.Z || 0);
    bondEnds.set(b.at.id, [A.id, B.id]);
    bonds.push(dist(A, B));
    const s = ['LabelSize', 'LabelFont', 'BondLength', 'LineWidth', 'BoldWidth', 'BondSpacing', 'HashSpacing', 'MarginWidth'].map(k => ctx[k])
      .join('|'),
      e = styles.get(s);
    if (e) e.n++; else styles.set(s, { n: 1, ctx });
    for (const k of b.kids)
      if (k.name === 'objecttag' && k.at.Visible !== 'no') for (const c of k.kids) if (c.name === 't' && c.at.Visible !== 'no') caption(c, ctx, 0);
  }

  /* ---- drawing objects ---- */
  // Objects wait in `items` until they can be sorted by their stacking order z.
  const put = (z, o) => items.push({ z, o });
  const path = (z, pts, props) => {
    const o = { type: 'shape', kind: 'path', fill: null, dash: false, back: true, ...props };
    setPath(o, pts);
    put(z, o);
  };
  // Is there an arrow head?
  const headed = v => v && v !== 'None';
  const arc = (c, u, v, t0, t1) => { // elliptical arc c + u cos t + v sin t, as cubic curves
    const n = Math.max(1, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 2) - 1e-6)),
      k = (t1 - t0) / n,
      h = 4 / 3 * Math.tan(k / 4),
      at = (t, d = 0) => ({
        x: c.x + u.x * (Math.cos(t) - d * Math.sin(t)) + v.x * (Math.sin(t) + d * Math.cos(t)),
        y: c.y + u.y * (Math.cos(t) - d * Math.sin(t)) + v.y * (Math.sin(t) + d * Math.cos(t))
      });
    const out = [at(t0)];
    for (let i = 0; i < n; i++) out.push(at(t0 + k * i, h), at(t0 + k * (i + 1), -h), at(t0 + k * (i + 1)));
    return out;
  };
  /** Any arrow or line. `old` is the arrow type of files made by early ChemDraw versions. */
  function arrow(e, ctx, from, to, old) {
    const z = +e.at.Z || 0,
      line = e.at.LineType || '',
      c = color(e.at.color ?? ctx.color),
      w = /Bold/.test(line) ? +(e.at.BoldWidth || ctx.BoldWidth) || 2 : +(e.at.LineWidth || ctx.LineWidth) || 0.6,
      dash = /Dash/.test(line);
    let head = e.at.ArrowheadHead,
      tail = e.at.ArrowheadTail,
      spaced = +e.at.ArrowShaftSpacing > 0,
      open = e.at.ArrowheadType === 'Angle',
      cross = !!headed(e.at.NoGo);
    const theta = +e.at.AngularSize || 0;
    if (old) {
      head = { HalfHead: 'HalfLeft', NoHead: '' }[old] ?? 'Full';
      if (old === 'Resonance') tail = 'Full';
      if (old === 'Equilibrium') head = tail = 'HalfLeft';
      open = old === 'RetroSynthetic';
      spaced = open || old === 'Equilibrium';
      cross = old === 'NoGo';
    }
    const L = dist(from, to);
    if (L < 0.1) return;
    const kindOfHead = v => !headed(v) ? 'none' : v === 'HalfLeft' ? 'left' : v === 'HalfRight' ? 'right' : open ? 'open' : 'full';
    const both = headed(head) && headed(tail), shaft = spaced && !open && both ? 'equilibrium' : spaced ? 'double' : 'single';
    const o = {
      type: 'arrow', shaft, head: kindOfHead(head), tail: kindOfHead(tail), dash, cross, bend: 0,
      x1: from.x, y1: from.y, x2: to.x, y2: to.y, w, color: c
    };
    if (/Wavy/.test(line)) note('wavy arrows are drawn straight');
    const C = pt(e.at.Center3D);
    if (Math.abs(theta) > 1 && C) {
      const t = Math.abs(theta) * Math.PI / 180;
      const r0 = Math.atan2(from.y - C.y, from.x - C.x),
        r1 = r0 - Math.sign(theta) * t,
        R = dist(from, C); // positive sizes run anticlockwise on screen
      const end = { x: C.x + R * Math.cos(r1), y: C.y + R * Math.sin(r1) },
        sg = dist(end, to) < dist({ x: C.x + R * Math.cos(2 * r0 - r1), y: C.y + R * Math.sin(2 * r0 - r1) }, to)
          ? -Math.sign(theta)
          : Math.sign(theta);
      const apex = { x: C.x + R * Math.cos(r0 + sg * t / 2), y: C.y + R * Math.sin(r0 + sg * t / 2) },
        n = { x: -(to.y - from.y) / L, y: (to.x - from.x) / L };
      const bend = (apex.x - (from.x + to.x) / 2) * n.x + (apex.y - (from.y + to.y) / 2) * n.y;
      if (t < 6) return put(z, { ...o, bend });
      return path(
        z,
        arc(C, { x: R, y: 0 }, { x: 0, y: R }, r0, r0 + sg * t),
        { w, dash, color: c, head: headed(head) ? 1 : 0, tail: headed(tail) ? 1 : 0 }
      );
    }
    put(z, o);
  }
  /** Lines, boxes, ovals, brackets and symbols. */
  function graphic(e, ctx) {
    if (e.at.SupersededBy || e.at.Visible === 'no') return;
    const b = box(e.at.BoundingBox), z = +e.at.Z || 0, c = color(e.at.color ?? ctx.color), w = +(e.at.LineWidth || ctx.LineWidth) || 0.6;
    if (!b) return;
    const sorted = { x1: Math.min(b.x1, b.x2), y1: Math.min(b.y1, b.y2), x2: Math.max(b.x1, b.x2), y2: Math.max(b.y1, b.y2) };
    const look = s => {
      const f = /Filled/.test(s), sh = /Shaded/.test(s);
      return {
        w: /Bold/.test(s) ? +ctx.BoldWidth || 2 : w,
        dash: /Dash/.test(s),
        fill: f ? c || '#000000' : sh ? mix(c || '#000000', 0.35) : null,
        color: c,
        back: true
      };
    };
    switch (e.at.GraphicType) {
      case 'Line': return arrow(e, ctx, { x: b.x2, y: b.y2 }, { x: b.x1, y: b.y1 }, e.at.ArrowType || 'NoHead');
      case 'Rectangle': {
        const t = e.at.RectangleType || '';
        if (/Shadow/.test(t)) note('box shadows are left out');
        return put(z, { type: 'shape', kind: /Round/.test(t) ? 'round' : 'rect', ...sorted, ...look(t) });
      }
      case 'Oval': {
        const C = pt(e.at.Center3D), M = pt(e.at.MajorAxisEnd3D), m = pt(e.at.MinorAxisEnd3D), l = look(e.at.OvalType || '');
        if (!C || !M || !m) return put(z, { type: 'shape', kind: 'ellipse', ...sorted, ...l });
        const u = { x: M.x - C.x, y: M.y - C.y }, v = { x: m.x - C.x, y: m.y - C.y }, flat = (p, q) => Math.abs(p.y) < 0.05 && Math.abs(q.x) < 0.05;
        const rx = Math.hypot(u.x, v.x),
          ry = Math.hypot(u.y, v.y),
          circle = Math.abs(u.x * v.x + u.y * v.y) < 0.05 && Math.abs(Math.hypot(u.x, u.y) - Math.hypot(v.x, v.y)) < 0.05;
        if (circle || flat(u, v) || flat(v, u))
          return put(z, { type: 'shape', kind: 'ellipse', x1: C.x - rx, y1: C.y - ry, x2: C.x + rx, y2: C.y + ry, ...l });
        return path(z, arc(C, u, v, 0, 2 * Math.PI), { ...l, closed: true });
      }
      case 'Bracket': {
        const k = (e.at.BracketType || 'Square').replace('Pair', '').toLowerCase();
        for (const t of e.kids)
          if (t.name === 'objecttag' && t.at.Visible !== 'no')
            for (const s of t.kids) if (s.name === 't' && s.at.Visible !== 'no') caption(s, ctx, z);
        if (/Pair$/.test(e.at.BracketType)) return put(z, { type: 'bracket', kind: k, ...sorted, w, sub: '', sup: '', color: c });
        return singles.push({ z, kind: k, w, color: c, b });
      }
      case 'Symbol': return symbols.push({ e, b, z, c, ctx });
      default: note(e.at.GraphicType === 'Orbital' ? 'orbitals are left out' : 'some drawing objects are left out');
    }
  }
  /** Free-form curves. Simple ones become curved arrows, which are easier to edit. */
  function curve(e, ctx) {
    const v = nums(e.at.CurvePoints || e.at.CurvePoints3D), P = [];
    for (let i = 0; i + 1 < v.length; i += 2) P.push({ x: v[i], y: v[i + 1] + dy });
    const n = Math.floor(P.length / 3);
    if (n < 2) return;
    const bits = +e.at.CurveType || 0,
      closed = yes(e.at.Closed) || !!(bits & 1),
      fill = /Solid|Shaded/.test(e.at.FillType || '') || !!(bits & 128),
      pts = P.slice(1, n * 3 - 1),
      c = color(e.at.color ?? ctx.color),
      w = +(e.at.LineWidth || ctx.LineWidth) || 0.6;
    const end = (a, full, half) => /Half/.test(a || '') || (!a && bits & half) ? 2 : headed(a) || (!a && bits & full) ? 1 : 0;
    let head = end(e.at.ArrowheadHead, 8, 32), tail = end(e.at.ArrowheadTail, 16, 64), q = pts;
    if (tail && !head) {
      q = [...pts].reverse();
      [head, tail] = [tail, 0];
    }
    if (closed) q.push(P[n * 3 - 1], P[0], P[1]);
    const dash = /Dash/.test(e.at.LineType || '') || !!(bits & 2), z = +e.at.Z || 0;
    if (head && !tail && !closed && !dash && q.length === 4) { // one segment: editable as a curved arrow if it bends one way
      const [a, c1, c2, b] = q, L = dist(a, b), s = p => (p.x - a.x) * -(b.y - a.y) / L + (p.y - a.y) * (b.x - a.x) / L;
      if (L > 1 && s(c1) * s(c2) >= 0 && Math.abs(s(c1) - s(c2)) < 0.4 * Math.max(Math.abs(s(c1)), Math.abs(s(c2)), 1))
        return put(z, {
          type: 'arrow', kind: head === 2 ? 'fishhook' : 'curved', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w,
          bend: (s(c1) + s(c2)) * 3 / 8, color: c
        });
    }
    path(z, q, { w, dash, closed, fill: fill ? c || '#000000' : null, color: c, head, tail });
  }
  /** An embedded bitmap. */
  function picture(e) {
    const b = box(e.at.BoundingBox), kind = ['PNG', 'JPEG', 'GIF'].find(k => e.at[k]);
    const img = b && kind
      && addImage(`data:image/${kind.toLowerCase()};base64,${e.at[kind] instanceof Uint8Array ? toBase64(e.at[kind]) : toBase64(fromHex(e.at[kind]))}`);
    if (!img) return note('embedded pictures in a Windows-only format are left out');
    if (e.at.CompressedOLEObject || e.at.OLEObject) note('objects embedded from other programs are kept as pictures only');
    put(+e.at.Z || 0, {
      type: 'shape', kind: 'image', img, x1: Math.min(b.x1, b.x2), y1: Math.min(b.y1, b.y2), x2: Math.max(b.x1, b.x2),
      y2: Math.max(b.y1, b.y2), w: 0.6, back: true
    });
  }
  /** A thin-layer chromatography plate, as lines and ellipses. */
  function tlc(e, ctx) {
    const [A, B, C, D] = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => pt(e.at[k])),
      z = +e.at.Z || 0,
      c = color(e.at.color ?? ctx.color),
      w = +ctx.LineWidth || 0.6;
    if (!A || !B || !C || !D) return;
    const H = D.y - A.y,
      W = B.x - A.x,
      orig = D.y - H * (+e.at.OriginFraction || 0),
      front = A.y + H * (+e.at.SolventFrontFraction || 0),
      line = (y, dash) => put(z, { type: 'shape', kind: 'line', x1: A.x, y1: y, x2: B.x, y2: y, w, dash, fill: null, back: false, color: c });
    if (e.at.ShowBorders !== 'no')
      put(z, { type: 'shape', kind: 'rect', x1: A.x, y1: A.y, x2: C.x, y2: C.y, w, dash: false, fill: null, back: true, color: c });
    if (yes(e.at.ShowOrigin)) line(orig, false);
    if (yes(e.at.ShowSolventFront)) line(front, true);
    const lanes = e.kids.filter(k => k.name === 'tlclane');
    lanes.forEach((l, i) => {
      for (const s of l.kids) if (s.name === 'tlcspot') {
        const x = A.x + W * (i + 1) / (lanes.length + 1),
          y = orig - (+s.at.Rf || 0) * (orig - front),
          rx = (+s.at.Width / 65536 || 3) / 2,
          ry = (+s.at.Height / 65536 || 3) / 2,
          sc = color(s.at.color ?? e.at.color ?? ctx.color);
        put(z, {
          type: 'shape', kind: 'ellipse', x1: x - rx, y1: y - ry, x2: x + rx, y2: y + ry, w, dash: false, fill: sc || '#000000',
          back: false, color: sc
        });
        if (yes(s.at.ShowRf)) for (const t of s.kids) for (const k of t.kids) if (k.name === 't' && k.at.Visible !== 'no') caption(k, ctx, z);
      }
    });
    note('TLC plates become ordinary shapes');
  }

  /* ---- walk the tree; attributes set on a container apply to everything inside it ---- */
  const INHERIT = [
    'color', 'LabelSize', 'LabelFont', 'CaptionSize', 'CaptionJustification', 'BondLength', 'LineWidth', 'BoldWidth', 'BondSpacing',
    'HashSpacing', 'MarginWidth'
  ];
  // The settings that apply inside an element.
  const enter = (e, ctx) => {
    let c = ctx;
    for (const k of INHERIT) if (e.at[k] !== undefined) {
      if (c === ctx) c = { ...ctx };
      c[k] = e.at[k];
    }
    return c;
  };
  /** Read an element and everything inside it. Atoms go first, because bonds refer to them. */
  function walk(e, ctx) {
    ctx = enter(e, ctx);
    for (const k of e.kids) if (k.name === 'n') node(k, ctx);
    for (const k of e.kids) switch (k.name) {
      case 'b':
        bond(k, ctx);
        break;
      case 't':
        if (k.at.Visible !== 'no') caption(k, ctx, +k.at.Z || 0);
        break;
      case 'page': case 'group': case 'fragment': case 'altgroup':
        walk(k, ctx);
        break;
      case 'graphic':
        graphic(k, ctx);
        break;
      case 'curve':
        curve(k, ctx);
        break;
      case 'arrow': {
        const a = pt(k.at.Tail3D), b = pt(k.at.Head3D);
        if (a && b && k.at.Visible !== 'no') arrow(k, ctx, a, b);
        break;
      }
      case 'embeddedobject':
        picture(k);
        break;
      case 'tlcplate':
        tlc(k, ctx);
        break;
      case 'table':
        note('tables are left out');
        break;
      case 'spectrum':
        note('spectra are left out');
        break;
      case 'ColoredMolecularArea':
        areas.push(k);
        break;
      default: if (k.at.BasisObjects && k.at.bgcolor) areas.push(k);
    }
  }
  const base = enter(root, {});
  for (const p of root.kids) if (p.name === 'page') {
    const b = nums(p.at.BoundingBox);
    walk(p, base);
    pageW = Math.max(pageW, b[2] || 0);
    dy += b[3] || 0;
    pageH = dy;
  }

  /* ---- settle what depends on the whole drawing ---- */
  for (const { e, b, c, z, ctx } of symbols) {
    const kind = e.at.SymbolType || 'Electron', rep = e.kids.find(k => k.name === 'represent'), at = { x: b.x1, y: b.y1 };
    if (kind === 'LonePair') {
      const a = atoms.get(rep?.at.object)?.a || Object.values(doc.atoms).sort((p, q) => dist(p, at) - dist(q, at))[0];
      if (a && dist(a, at) < 20) a.lone = Math.min(4, a.lone + 1);
      continue;
    }
    const owner = atoms.get(rep?.at.object)?.a;
    if (owner && /^Circle/.test(kind)) {
      owner.circled = true;
      if (owner.label && !owner.auto?.q) owner.auto = { radical: 0, ...owner.auto, q: kind === 'CirclePlus' ? 1 : -1 };
      continue;
    }
    if (owner && !owner.label) continue; // the atom already carries its charge or dot
    const s = {
      Electron: '•', RadicalCation: '•+', RadicalAnion: '•−', CirclePlus: '⊕', CircleMinus: '⊖', Dagger: '†', DoubleDagger: '‡',
      Plus: '+', Minus: '−', Racemic: '(±)', Absolute: 'Abs', Relative: 'Rel'
    }[kind],
      size = +ctx.CaptionSize || 10;
    if (s)
      put(z, {
        type: 'text', x: at.x, y: at.y - size * 0.6, text: s, size, font: 'Arial', bold: false, italic: false, chem: false,
        align: 'center', color: c
      });
  }
  const adj0 = adjacency(doc);
  for (const [id, r] of atoms) { // a label on its own is a reagent or a note, not an atom
    if (!adj0[r.a.id].length && r.t && (r.a.label || (r.centred && (r.a.h || runsOf(r.t).length > 1)))) {
      dy = r.dy;
      caption({ ...r.t, at: { Justification: r.t.at.LabelJustification, ...r.t.at } }, r.ctx, r.z, true);
      delete doc.atoms[r.a.id];
      atoms.delete(id);
    }
  }
  kekulize(doc);
  const adj = adjacency(doc);
  let small = 0;
  for (const a of Object.values(doc.atoms)) {
    if (a.h !== null && a.h === implicitH(a.el, a.charge, a.radical, bondSum(adj[a.id]))) a.h = null;
    if (a.ls) small++;
    delete a.ls;
    if (a.auto) {
      if (a.auto.radical) a.radical = a.auto.radical;
      if (a.auto.q && !parseLabel(a.label).charge) a.label += (a.auto.q > 0 ? '+' : '-') + (Math.abs(a.auto.q) > 1 ? Math.abs(a.auto.q) : '');
      delete a.auto;
    }
  }
  if (small) note('atom labels with their own text size now share one size', small);
  for (const b of singles) { // left and right brackets are separate in ChemDraw; here a pair is one object
    if (b.used) continue;
    const up = s => Math.abs(s.b.x1 - s.b.x2) < 1,
      mid = s => (s.b.y1 + s.b.y2) / 2,
      tall = s => Math.abs(s.b.y2 - s.b.y1),
      left = s => s.b.y2 < s.b.y1;
    b.used = true;
    const m = up(b)
      && singles.filter(s =>
        !s.used && s.kind === b.kind && up(s) && left(s) !== left(b) && (left(b) ? s.b.x1 > b.b.x1 : s.b.x1 < b.b.x1)
        && Math.abs(mid(s) - mid(b)) < tall(b) * 0.2
        && Math.abs(tall(s) - tall(b)) < tall(b) * 0.3)
        .sort((p, q) => Math.abs(p.b.x1 - b.b.x1) - Math.abs(q.b.x1 - b.b.x1))[0];
    if (m) {
      m.used = true;
      put(b.z, {
        type: 'bracket', kind: b.kind, x1: Math.min(b.b.x1, m.b.x1), y1: Math.min(b.b.y1, b.b.y2), x2: Math.max(b.b.x1, m.b.x1),
        y2: Math.max(b.b.y1, b.b.y2), w: b.w, sub: '', sup: '', color: b.color
      });
    }
    else path(b.z, loneBracket(b), { w: b.w, color: b.color });
  }
  if (areas.length) {
    const rings = findRings(doc), real = new Map([...atoms].map(([k, v]) => [k, v.a.id]));
    for (const k of areas) {
      const c = color(k.at.bgcolor),
        ids = new Set(nums(k.at.BasisObjects).flatMap(i => bondEnds.get(String(i)) || [real.get(String(i))]).filter(Boolean)),
        hit = rings.filter(r => r.every(a => ids.has(a)));
      if (c && hit.length) hit.forEach(r => fillRing(doc, r, c));
      else if (c) note('coloured areas that are not a ring are left out');
    }
  }
  const list = Object.values(doc.atoms), zOf = new Map([...atoms.values()].map(v => [v.a.id, v.z]));
  for (const { z, o } of items.sort((a, b) => a.z - b.z)) {
    if (o.fill || o.kind === 'image') {
      const x = [o.x1, o.x2].sort((a, b) => a - b),
        y = [o.y1, o.y2].sort((a, b) => a - b),
        over = list.filter(a => a.x > x[0] && a.x < x[1] && a.y > y[0] && a.y < y[1]);
      o.back = !over.length || over.some(a => zOf.get(a.id) > z);
    }
    addObject(doc, o);
  }

  doc.bonds = Object.fromEntries(Object.entries(doc.bonds).sort(([p], [q]) => (bondZ.get(p) || 0) - (bondZ.get(q) || 0)));

  /* ---- style and page ---- */
  const st = [...styles.values()].sort((a, b) => b.n - a.n)[0]?.ctx || base, S = doc.style;
  for (const [k, v] of Object.entries({
    bondLength: st.BondLength, lineWidth: st.LineWidth, boldWidth: st.BoldWidth, bondSpacing: st.BondSpacing,
    hashSpacing: st.HashSpacing, margin: st.MarginWidth, fontSize: st.LabelSize
  }))
    if (+v > 0) S[k] = +v;
  const face = fonts[st.LabelFont];
  if (FONTS.includes(face)) S.font = face; else if (face) oddFonts.add(face);
  const real = bonds.sort((a, b) => a - b)[bonds.length >> 1];
  if (real && Math.abs(real / S.bondLength - 1) > 0.02) S.bondLength = +real.toFixed(2);
  doc.preset = Object.keys(PRESETS)
    .find(p => Object.entries(PRESETS[p]).every(([k, v]) => typeof v === 'string' ? S[k] === v : Math.abs(S[k] - v) <= v * 0.015))
    || 'ChemDraw';
  if (PRESETS[doc.preset]) Object.assign(S, PRESETS[doc.preset]);
  if (list.some(a => a.hl) || Object.values(doc.bonds).some(b => b.hl)) S.highlightStyle = 'solid';
  if (oddFonts.size) notes.set(`text in ${[...oddFonts].slice(0, 3).join(', ')} is shown in a similar font`, 0);
  const b = bounds(doc);
  if (!b)
    throw Object.assign(new Error(notes.size ? 'Nothing in this ChemDraw file can be shown here yet.' : 'This ChemDraw file is empty.'), { notes });
  const sx = b[0] < 0 ? 10 - b[0] : 0, sy = b[1] < 0 ? 10 - b[1] : 0;
  if (sx || sy) {
    for (const a of list) if (doc.atoms[a.id]) {
      a.x += sx;
      a.y += sy;
    }
    for (const o of Object.values(doc.objects)) if (o.type === 'text') {
      o.x += sx;
      o.y += sy;
    } else {
      o.x1 += sx;
      o.x2 += sx;
      o.y1 += sy;
      o.y2 += sy;
    }
  }
  doc.page = { w: Math.max(pageW, b[2] + sx + 10), h: Math.max(pageH, b[3] + sy + 10) };
  return { doc: normalize(doc), notes: [...notes].map(([k, n]) => n > 1 ? `${k} (${n})` : k) };
}

/** CDXML stores pictures as hexadecimal text. */
const fromHex = s => {
  s = s.replace(/\s+/g, '');
  const b = new Uint8Array(s.length >> 1);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16);
  return b;
};

/** Mix a colour with white: k = 1 keeps it, 0 gives white. */
const mix = (hex, k) => '#'
  + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, '0')).join('');

/** One bracket drawn from (x1,y1) to (x2,y2); its lips point to the right of travel. */
function loneBracket({ kind, b }) {
  const p = { x: b.x1, y: b.y1 },
    L = Math.hypot(b.x2 - b.x1, b.y2 - b.y1) || 1,
    u = { x: (b.x2 - b.x1) / L, y: (b.y2 - b.y1) / L },
    n = { x: -u.y, y: u.x },
    k = Math.min(6, L * 0.12),
    at = (t, o) => ({ x: p.x + u.x * t + n.x * o, y: p.y + u.y * t + n.y * o });
  const line = (a, z) => [a, z, z];
  if (kind === 'round') return [at(0, k), at(L * 0.3, -k * 0.4), at(L * 0.7, -k * 0.4), at(L, k)];
  if (kind === 'curly') {
    const c = k * 0.5, m = L / 2;
    return [
      at(0, k),
      at(0, c),
      at(0, c),
      at(k, c),
      ...line(at(k, c), at(m - k, c)),
      at(m - k * 0.2, c),
      at(m, c),
      at(m, 0),
      at(m, c),
      at(m + k * 0.2, c),
      at(m + k, c),
      ...line(at(m + k, c), at(L - k, c)),
      at(L, c),
      at(L, c),
      at(L, k)
    ];
  }
  return [at(0, k), ...line(at(0, k), at(0, 0)), ...line(at(0, 0), at(L, 0)), ...line(at(L, 0), at(L, k))];
}
