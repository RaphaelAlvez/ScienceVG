// ScienceVG document -> CDXML, the text form of the CDX drawing format.
import { ELEMENTS, parseLabel, orientUnits } from '../../src/core/chem.js';
import { adjacency, hCount, components, FONTS } from '../../src/core/model.js';
import { layoutLabel, layoutText, textWidth, markSpots, atomColor, chargeOf, esc, crossings } from '../../src/core/render.js';
import { imageData, fromBase64 } from '../../src/core/images.js';
import { pathPoints } from '../../src/core/path.js';
import { arrowCurve } from '../../src/core/arrow.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// f2: two decimals. P: a list of coordinates.
const f2 = v => +v.toFixed(2), P = (...v) => v.map(f2).join(' ');

/** One XML element. Empty attributes are left out. */
const tag = (name, at, kids = '') =>
  `<${name}${Object.entries(at).map(([k, v]) => v === undefined || v === null || v === '' ? '' : ` ${k}="${esc(v)}"`).join('')}${kids ? `>${kids}</${name}>` : '/>'}`;

/** Text of a label unit, with its count. */
const unitText = u => (u.inner ? `(${u.inner.map(unitText).join('')})` : u.text) + (u.n && !u.sup ? u.n : '');

/** The whole drawing as CDXML. */
export function toCDXML(doc, title = 'Drawing') {
  const S = doc.style,
    adj = adjacency(doc),
    ids = {},
    colors = ['#ffffff', '#000000', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff'];
  let n = 1, z = 1;
  // The format wants numbers as ids; every document id gets one the first time it is used.
  const id = k => ids[k] ||= n++, fresh = () => n++;
  // Position of a colour in the colour table, which starts at 2. Black is the default and left out.
  const col = c => {
    if (!c) return undefined;
    c = c.toLowerCase().slice(0, 7); // the format has no transparency
    if (c === '#000000') return undefined;
    let i = colors.indexOf(c);
    if (i < 0) i = colors.push(c) - 1;
    return i + 2;
  };
  const fontId = f => FONTS.indexOf(f) + 3,
    run = (t, face, size, font, c) => t ? tag('s', { font: fontId(font), size: f2(size), face: face || undefined, color: col(c) ?? 0 }, esc(t)) : '';
  let out = '';
  for (const o of Object.values(doc.objects)) if (o.back) out += object(o);
  // Bonds keep their order, so a reader puts the same bond on top where two cross, and leaves a gap in the other.
  const bondBase = z, bondOrder = new Map(Object.keys(doc.bonds).map((k, i) => [k, i])), over = crossings(doc), crossing = new Map();
  z += bondOrder.size;
  for (const [under, tops] of over) for (const t of tops) {
    (crossing.get(under) || crossing.set(under, []).get(under)).push(t.id);
    (crossing.get(t.id) || crossing.set(t.id, []).get(t.id)).push(under);
  }
  for (const comp of components(doc, adj)) {
    let body = '';
    const bonds = new Set(comp.flatMap(i => adj[i].map(m => m.b)));
    for (const i of comp) body += atom(doc.atoms[i]);
    for (const b of bonds) body += tag('b', {
      id: id(b.id), Z: bondBase + bondOrder.get(b.id), B: id(b.a), E: id(b.b), color: col(b.color), highlightColor: col(b.hl),
      Order: b.type === 'dative' ? 'dative' : b.order > 1 ? b.order : undefined,
      Display: {
        wedge: 'WedgeBegin', hash: 'WedgedHashBegin', hollow: 'HollowWedgeBegin', bold: 'Bold',
        dash: b.order > 1 ? undefined : 'Dash', dot: b.order > 1 ? undefined : 'Dot', wavy: 'Wavy', cross: 'Wavy'
      }[b.type], Display2: (b.type === 'dash' || b.type === 'dot') && b.order > 1 ? (b.type === 'dot' ? 'Dot' : 'Dash') : undefined, DoublePosition: { c: 'Center', l: 'Left', r: 'Right' }[b.pos],
      CrossingBonds: crossing.get(b.id)?.map(id).join(' '),
    });
    const has = new Set(comp);
    for (const r of Object.values(doc.rings))
      if (has.has(r.atoms[0]))
        body += tag('ColoredMolecularArea', {
          id: fresh(),
          bgcolor: col(r.color) ?? 3,
          BasisObjects: r.atoms.map((a, i) => adj[a].find(m => m.o.id === r.atoms[(i + 1) % r.atoms.length])?.b.id).filter(Boolean).map(id).join(' ')
        });
    out += tag('fragment', { id: fresh(), Z: z++ }, body);
  }
  for (const o of Object.values(doc.objects)) if (!o.back) out += object(o);

  /** An atom with its label and its charge, radical and lone pair marks. */
  function atom(a) {
    const nb = adj[a.id], l = layoutLabel(doc, a, nb), c = atomColor(doc, a), fs = S.fontSize, base = a.y + fs * 0.39, round = a.circled;
    let t = '', extra = '';
    if (l) {
      const p = a.label ? parseLabel(a.label) : null,
        h = a.label ? 0 : hCount(a, nb),
        q = round ? 0 : a.label ? p.charge : a.charge,
        units = p && orientUnits(p.units);
      const s = (k, face = 96) => run(k, face, fs, S.font, c), sign = q ? (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '-') : '';
      const first = p ? units[0].inner ? '(' : units[0].text : a.el, left = l.side === 'left';
      const text = p
        ? units.map(u => s(unitText(u)) + (u.sup ? s(u.n, 64) : '')).join('')
        : s(a.isotope ? String(a.isotope) : '', 64) + s(a.el + (h ? 'H' + (h > 1 ? h : '') : ''));
      const iso = a.isotope && !left ? textWidth(String(a.isotope), fs * 0.72, S.font) : 0, over = h && l.side === 'up';
      const stack = h && (l.side === 'up' || l.side === 'down') ? { up: 'Above', down: 'Below' }[l.side] : undefined;
      t = tag('t', {
        p: P(a.x + (left ? 1 : -1) * textWidth(left ? first.at(-1) : first[0], fs, S.font) / 2 - iso, base - (over ? fs * 0.86 : 0)),
        LabelJustification: left ? 'Right' : 'Left',
        Justification: left ? 'Right' : undefined,
        LabelAlignment: stack || (left ? 'Right' : undefined)
      }, text + s(sign, 64));
    }
    for (const m of markSpots(doc, a, nb, l)) {
      const dot = m.it === 'dot', pair = m.it === 'pair';
      extra += tag(
        'graphic',
        {
          id: fresh(),
          Z: z++,
          BoundingBox: P(m.x, m.y, m.x + (pair ? fs * 0.75 * Math.cos(m.angle) : fs * 0.75), m.y + (pair ? fs * 0.75 * Math.sin(m.angle) : 0)),
          color: col(c),
          GraphicType: 'Symbol',
          SymbolType: dot ? 'Electron' : pair ? 'LonePair' : (round ? 'Circle' : '') + (chargeOf(a) > 0 ? 'Plus' : 'Minus')
        },
        pair ? tag('represent', { object: id(a.id) }) : tag('represent', { attribute: dot ? 'Radical' : 'Charge', object: id(a.id) })
      );
    }
    return tag('n', {
      id: id(a.id), p: P(a.x, a.y), Z: z++, color: col(c), highlightColor: col(a.hl), NodeType: a.label ? 'Unspecified' : undefined,
      Element: a.label || a.el === 'C' ? undefined : ELEMENTS[a.el].z, NumHydrogens: a.label || (a.el === 'C' && a.h === null && !l)
        ? undefined
        : hCount(a, nb), Charge: (a.label && !round ? 0 : chargeOf(a)) || undefined, Isotope: a.isotope || undefined,
        Radical: [undefined, 'Doublet', 'Triplet'][a.radical]
    }, t) + extra;
  }
  /** A caption. */
  function text(t, x, y, align, size, font, c, look = {}) {
    const m = layoutText({ text: t, size, font, ...look }); // lines that were wrapped become separate lines
    const face = r => (look.bold || r.b ? 1 : 0) | (look.italic || r.i ? 2 : 0) | (look.underline || r.u ? 4 : 0) | (r.k === 'sub' ? 32 : r.k === 'sup' ? 64 : 0);
    const body = m.lines.flatMap(({ runs }, i) => [...(i ? [{ t: '\n' }] : []), ...runs]).map(r => run(r.t, face(r), size, font, c)).join('');
    const just = { center: 'Center', right: 'Right' }[align],
      x0 = x - (align === 'center' ? m.w / 2 : align === 'right' ? m.w : 0);
    return tag('t', {
      id: fresh(),
      p: P(x, y),
      BoundingBox: P(x0, y - size * 0.9, x0 + m.w, y - size * 0.9 + m.h),
      Z: z++,
      CaptionJustification: just,
      Justification: just,
      LineHeight: 'auto'
    }, body);
  }
  /** An arrow or line from a to b. */
  function shaft(a, b, w, c, at) {
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, r = dist(a, b) / 2;
    return tag('arrow', {
      id: fresh(), BoundingBox: P(Math.min(a.x, b.x) - 2, Math.min(a.y, b.y) - 2, Math.max(a.x, b.x) + 2, Math.max(a.y, b.y) + 2),
      Z: z++, LineWidth: f2(w), color: col(c), FillType: 'None', ArrowheadType: 'Solid', HeadSize: 1000, ArrowheadCenterSize: 875,
      ArrowheadWidth: 250, Head3D: P(b.x, b.y, 0), Tail3D: P(a.x, a.y, 0), Center3D: P(m.x, m.y, 0), MajorAxisEnd3D: P(m.x + r, m.y, 0),
      MinorAxisEnd3D: P(m.x, m.y + r, 0), ...at
    });
  }
  /** A rectangle or oval. */
  function graphicBox(o, c, at) {
    const x1 = Math.min(o.x1, o.x2),
      x2 = Math.max(o.x1, o.x2),
      y1 = Math.min(o.y1, o.y2),
      y2 = Math.max(o.y1, o.y2),
      m = [(x1 + x2) / 2, (y1 + y2) / 2];
    return tag('graphic', {
      id: fresh(), BoundingBox: P(x2, y2, x1, y1), Z: z++, LineWidth: f2(o.w), color: col(c), ...at, Center3D: P(...m, 0),
      MajorAxisEnd3D: P(x2, m[1], 0), MinorAxisEnd3D: P(m[0], y2, 0)
    });
  }
  /** A caption, arrow, shape, picture or bracket. */
  function object(o) {
    const a = { x: o.x1, y: o.y1 }, b = { x: o.x2, y: o.y2 }, c = o.color;
    if (o.type === 'text') return text(o.text, o.x, o.y + o.size * 0.92, o.align, o.size, o.font, c, o);
    if (o.type === 'bracket') {
      const x1 = Math.min(o.x1, o.x2),
        x2 = Math.max(o.x1, o.x2),
        y1 = Math.min(o.y1, o.y2),
        y2 = Math.max(o.y1, o.y2),
        k = { square: 'Square', round: 'Round', curly: 'Curly' }[o.kind],
        one = p => tag('graphic', { id: fresh(), BoundingBox: p, Z: z++, LineWidth: f2(o.w), color: col(c), GraphicType: 'Bracket', BracketType: k });
      const lab = (t, y) => t ? text(t, x2 + 2, y + S.fontSize * 0.3, 'left', S.fontSize * 0.85, S.font, c) : '';
      return one(P(x1, y2, x1, y1)) + one(P(x2, y1, x2, y2)) + lab(o.sub, y2) + lab(o.sup, y1);
    }
    if (o.type === 'arrow') {
      const HEAD = { full: 'Full', open: 'Full', left: 'HalfLeft', right: 'HalfRight' }, curve = arrowCurve(o);
      const at = { ArrowheadHead: HEAD[o.head], ArrowheadTail: HEAD[o.tail], LineType: o.dash ? 'Dashed' : undefined, NoGo: o.cross ? 'Cross' : undefined };
      if (o.shaft === 'equilibrium') at.ArrowShaftSpacing = 300;
      if (o.shaft === 'double') Object.assign(at, { ArrowheadType: 'Angle', HeadSize: 600, ArrowheadCenterSize: 600, ArrowheadWidth: 150, ArrowShaftSpacing: 600 });
      else if (o.head === 'open' || o.tail === 'open') at.ArrowheadType = 'Angle';
      if (curve.sweep) {
        const { centre: C, radius } = curve;
        Object.assign(at, {
          AngularSize: f2(curve.sign * curve.sweep * 180 / Math.PI), Center3D: P(C.x, C.y, 0),
          MajorAxisEnd3D: P(C.x + radius, C.y, 0), MinorAxisEnd3D: P(C.x, C.y + radius, 0)
        });
      }
      return shaft(a, b, o.w, c, at);
    }
    if (o.kind === 'image') {
      const d = imageData(o.img);
      return d
        ? tag('embeddedobject', {
          id: fresh(),
          BoundingBox: P(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2)),
          Z: z++,
          [d.match(/image\/(\w+)/)[1].toUpperCase()]: Array.from(fromBase64(d.slice(d.indexOf(',') + 1)), v => v.toString(16).padStart(2, '0')).join('')
            .toUpperCase()
        })
        : '';
    }
    if (o.kind === 'path') {
      const v = pathPoints(o),
        m = v.length - 1,
        shut = o.closed,
        all = shut ? [v[m - 1], ...v.slice(0, m - 1)] : [v[0], ...v, v[m]],
        H = ['', 'Full', 'HalfLeft'];
      const one = (colour, fill) => tag('curve', {
        id: fresh(), Z: z++, LineWidth: f2(o.w), color: col(colour), FillType: fill ? 'Solid' : 'None',
        LineType: o.dash ? 'Dashed' : undefined,
        CurveType: (shut ? 1 : 0) | (o.dash ? 2 : 0) | (o.head ? 8 : 0) | (o.tail ? 16 : 0) | (fill ? 128 : 0), ArrowheadHead: H[o.head],
        ArrowheadTail: H[o.tail], ArrowheadType: 'Solid', Closed: shut ? 'yes' : undefined,
        CurvePoints: all.map(p => P(p.x, p.y)).join(' ')
      });
      return o.fill ? one(o.fill, true) + (o.fill === (c || '#000000') ? '' : one(c, false)) : one(c, false);
    }
    const oval = o.kind === 'ellipse',
      key = oval ? 'OvalType' : 'RectangleType',
      kind = { GraphicType: oval ? 'Oval' : 'Rectangle' },
      shape = [o.kind === 'round' ? 'RoundEdge' : ''];
    const edge = () => graphicBox(o, c, { ...kind, [key]: [...shape, o.dash ? 'Dashed' : ''].filter(Boolean).join(' ') });
    return o.fill
      ? graphicBox(o, o.fill, { ...kind, [key]: [...shape, 'Filled'].filter(Boolean).join(' ') }) + (o.fill === (c || '#000000') ? '' : edge())
      : edge();
  }
  const wide = Math.max(1, Math.ceil(doc.page.w / 540 - 0.3)), high = Math.max(1, Math.ceil(doc.page.h / 720 - 0.3));
  const style = {
    LabelFont: fontId(S.font), LabelSize: f2(S.fontSize), LabelFace: 96, CaptionFont: fontId(S.font), CaptionSize: f2(S.fontSize),
    HashSpacing: f2(S.hashSpacing), MarginWidth: f2(S.margin), LineWidth: f2(S.lineWidth), BoldWidth: f2(S.boldWidth),
    BondLength: f2(S.bondLength), BondSpacing: f2(S.bondSpacing), ChainAngle: 120, LabelJustification: 'Auto',
    CaptionJustification: 'Left', InterpretChemically: 'yes', ShowTerminalCarbonLabels: S.showTerminalC ? 'yes' : 'no',
    ShowNonTerminalCarbonLabels: 'no', HideImplicitHydrogens: 'no', color: 0, bgcolor: 1
  };
  const rgb = h => ({
    r: +(parseInt(h.slice(1, 3), 16) / 255).toFixed(4),
    g: +(parseInt(h.slice(3, 5), 16) / 255).toFixed(4),
    b: +(parseInt(h.slice(5, 7), 16) / 255).toFixed(4)
  });
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<!DOCTYPE CDXML SYSTEM "http://www.cambridgesoft.com/xml/cdxml.dtd" >\n`
    + tag('CDXML', { CreationProgram: 'ScienceVG', Name: title + '.cdxml', ...style },
      tag('colortable', {}, colors.map(c => tag('color', rgb(c))).join(''))
      + tag('fonttable', {}, FONTS.map(f => tag('font', { id: fontId(f), charset: 'iso-8859-1', name: f })).join(''))
      +
      tag('page', {
        id: fresh(),
        BoundingBox: P(0, 0, Math.max(doc.page.w, wide * 540), Math.max(doc.page.h, high * 720)),
        WidthPages: wide,
        HeightPages: high
      }, out)) + '\n';
}
