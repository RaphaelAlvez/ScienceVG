// Readers for the format's two encodings, .cdxml and .cdx. Both produce the same plain tree,
// { name, at: { attribute: value }, kids: [], text }, using CDXML's names, so one importer serves both.

/* ---------- CDXML (text) ---------- */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const char = n => n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';

/** Replace entities such as &amp; and &#176; by their characters. */
const decode = s => s.includes('&')
  ? s.replace(
    /&(#x[\da-f]+|#\d+|\w+);/gi,
    (m, e) => e[0] === '#' ? char(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? m
  )
  : s;

/** Read CDXML. Forgiving on purpose: files in the wild are not always valid XML. */
export function parseXML(src) {
  const root = { name: '', at: {}, kids: [], text: '' }, stack = [root];
  const tag = /<(?:!--[\s\S]*?-->|!\[CDATA\[([\s\S]*?)\]\]>|[?!](?:[^>"]|"[^"]*")*>|(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>)/g;
  let at = 0, m;
  while ((m = tag.exec(src))) {
    const top = stack[stack.length - 1];
    if (m.index > at) top.text += decode(src.slice(at, m.index));
    at = tag.lastIndex;
    if (m[1] !== undefined) top.text += m[1];
    if (!m[3]) continue;
    if (m[2]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = { name: m[3], at: {}, kids: [], text: '' };
    for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) el.at[a[1]] = decode(a[2] ?? a[3]);
    top.kids.push(el);
    if (!m[5]) stack.push(el);
  }
  return root.kids[0];
}

/* ---------- CDX (binary) ---------- */
const OBJECTS = {
  0x8000: 'CDXML', 0x8001: 'page', 0x8002: 'group', 0x8003: 'fragment', 0x8004: 'n', 0x8005: 'b', 0x8006: 't', 0x8007: 'graphic',
  0x8008: 'curve', 0x8009: 'embeddedobject',
  0x800a: 'altgroup', 0x800d: 'scheme', 0x800e: 'step', 0x8010: 'spectrum', 0x8011: 'objecttag', 0x8016: 'table',
  0x8017: 'bracketedgroup', 0x8018: 'bracketattachment', 0x8019: 'crossingbond',
  0x8023: 'tlcplate', 0x8024: 'tlclane', 0x8025: 'tlcspot', 0x8021: 'arrow', 0x8026: 'chemicalproperty', 0x8027: 'arrow',
  // the published table says 8027; real files have 8021
};

// Helpers for the tables below: numbers to names, and bits to names.
const list = (...v) => Object.fromEntries(v.map((x, i) => [i, x]));
const flags = (...v) => n => v.filter((_, i) => n & (1 << i)).join(' ');
const of = map => n => map[n];
const NODE = list('Unspecified', 'Element', 'ElementList', 'ElementListNickname', 'Nickname', 'Fragment', 'Formula', 'GenericNickname', 'AnonymousAlternativeGroup', 'NamedAlternativeGroup', 'MultiAttachment', 'VariableAttachment', 'ExternalConnectionPoint', 'LinkNode');
const ORDER = {
  1: '1', 2: '2', 4: '3', 8: '4', 0x10: '5', 0x20: '6', 0x40: '0.5', 0x80: '1.5', 0x100: '2.5', 0x1000: 'dative', 0x2000: 'ionic',
  0x4000: 'hydrogen', 0x8000: 'threecenter'
};
const DISPLAY = list('Solid', 'Dash', 'Hash', 'WedgedHashBegin', 'WedgedHashEnd', 'Bold', 'WedgeBegin', 'WedgeEnd', 'Wavy', 'HollowWedgeBegin', 'HollowWedgeEnd', 'WavyWedgeBegin', 'WavyWedgeEnd', 'Dot', 'DashDot');
const JUSTIFY = { 65535: 'Right', 255: 'Right', ...list('Left', 'Center', 'Full', 'Above', 'Below', 'Auto', 'Best') };
const HEAD = list('', 'None', 'Full', 'HalfLeft', 'HalfRight');
// Property tag: [attribute, type of the data, how to turn the number into CDXML's word for it]
const PROPS = {
  0x000a: ['Z', 'int'],
  0x0008: ['Name', 'str'],
  0x0011: ['Visible', 'bool'],
  0x0012: ['SupersededBy', 'int'],
  0x0200: ['p', 'p2'],
  0x0204: ['BoundingBox', 'rect'],
  0x0205: ['RotationAngle', 'int'],
  0x0207: ['Head3D', 'p3'],
  0x0208: ['Tail3D', 'p3'],
  0x0209: ['TopLeft', 'p2'],
  0x020a: ['TopRight', 'p2'],
  0x020b: ['BottomRight', 'p2'],
  0x020c: ['BottomLeft', 'p2'],
  0x020d: ['Center3D', 'p3'],
  0x020e: ['MajorAxisEnd3D', 'p3'],
  0x020f: ['MinorAxisEnd3D', 'p3'],
  0x0301: ['color', 'uint'],
  0x0302: ['bgcolor', 'uint'],
  0x0400: ['NodeType', 'uint', of(NODE)],
  0x0402: ['Element', 'uint'],
  0x0420: ['Isotope', 'int'],
  0x0421: ['Charge', 'int8'],
  0x0422: ['Radical', 'uint', of(list('None', 'Singlet', 'Doublet', 'Triplet'))],
  0x042b: ['NumHydrogens', 'uint'],
  0x0600: ['Order', 'uint', of(ORDER)],
  0x0601: ['Display', 'uint', of(DISPLAY)],
  0x0602: ['Display2', 'uint', of(DISPLAY)],
  0x0603: ['DoublePosition', 'uint', n => n > 255 ? list('Center', 'Right', 'Left')[n & 255] : undefined],
  0x0604: ['B', 'uint'],
  0x0605: ['E', 'uint'],
  0x0701: ['Justification', 'uint', of(JUSTIFY)],
  0x0704: ['LineStarts', 'u16s'],
  0x080c: ['CaptionJustification', 'uint', of(JUSTIFY)],
  0x0804: ['BondSpacing', 'uint', n => n / 10],
  0x0805: ['BondLength', 'coord'],
  0x0806: ['BoldWidth', 'coord'],
  0x0807: ['LineWidth', 'coord'],
  0x0808: ['MarginWidth', 'coord'],
  0x0809: ['HashSpacing', 'coord'],
  0x0a00: ['GraphicType', 'uint', of(list('Undefined', 'Line', 'Arc', 'Rectangle', 'Oval', 'Orbital', 'Bracket', 'Symbol'))],
  0x0a01: ['LineType', 'uint', flags('Dashed', 'Bold', 'Wavy')],
  0x0a02: ['ArrowType', 'uint', of({ 0: 'NoHead', 1: 'HalfHead', 2: 'FullHead', 4: 'Resonance', 8: 'Equilibrium', 16: 'Hollow', 32: 'RetroSynthetic', 64: 'NoGo', 128: 'Dipole' })],
  0x0a03: ['RectangleType', 'uint', flags('RoundEdge', 'Shadow', 'Shaded', 'Filled', 'Dashed', 'Bold')],
  0x0a04: ['OvalType', 'uint', flags('Circle', 'Shaded', 'Filled', 'Dashed', 'Bold', 'Shadowed')],
  0x0a06: ['BracketType', 'uint', of(list('RoundPair', 'SquarePair', 'CurlyPair', 'Square', 'Curly', 'Round'))],
  0x0a07: ['SymbolType', 'uint', of(list('LonePair', 'Electron', 'RadicalCation', 'RadicalAnion', 'CirclePlus', 'CircleMinus', 'Dagger', 'DoubleDagger', 'Plus', 'Minus', 'Racemic', 'Absolute', 'Relative', 'LonePair'))],
  0x0a08: ['CurveType', 'uint'],
  0x0a21: ['AngularSize', 'int', n => n / 10],
  0x0a23: ['CurvePoints', 'curve'],
  0x0a2f: ['ArrowheadType', 'uint', of(list('', 'Solid', 'Hollow', 'Angle'))],
  0x0a33: ['ArrowShaftSpacing', 'uint'],
  0x0a35: ['ArrowheadHead', 'uint', of(HEAD)],
  0x0a36: ['ArrowheadTail', 'uint', of(HEAD)],
  0x0a37: ['FillType', 'uint', of(list('', 'None', 'Solid', 'Shaded'))],
  0x0a3b: ['NoGo', 'uint', of(list('', 'None', 'Cross', 'Hash'))],
  0x0a6e: ['GIF', 'raw'],
  0x0a70: ['PNG', 'raw'],
  0x0a71: ['JPEG', 'raw'],
  0x0aa0: ['OriginFraction', 'f64'],
  0x0aa1: ['SolventFrontFraction', 'f64'],
  0x0aa2: ['ShowOrigin', 'bool'],
  0x0aa3: ['ShowSolventFront', 'bool'],
  0x0aa4: ['ShowBorders', 'bool'],
  0x0ab0: ['Rf', 'f64'],
  0x0b82: ['BasisObjects', 'ids'],
};

/**
 * Read binary CDX: nested objects, each with properties of the form tag, length, data.
 * `unknown` collects properties that are not in the table, for debugging.
 */
export function parseCDX(bytes, unknown = {}) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length;
  const coord = p => +(v.getInt32(p, true) / 65536).toFixed(3);
  const utf8 = new TextDecoder('utf-8', { fatal: true }), ansi = new TextDecoder('windows-1252');
  const string = b => {
    try { return utf8.decode(b); } catch { return ansi.decode(b); }
  };
  const int = (p, n, signed) => n === 1
    ? (signed ? v.getInt8(p) : v.getUint8(p))
    : n === 2 ? (signed ? v.getInt16(p, true) : v.getUint16(p, true)) : n === 4 ? (signed ? v.getInt32(p, true) : v.getUint32(p, true)) : undefined;
  const seq = (p, n, size, f) => Array.from({ length: Math.max(0, Math.floor(n / size)) }, (_, i) => f(p + i * size));
  const read = (type, p, n) => {
    switch (type) {
      case 'int': return int(p, n, true);
      case 'uint': return int(p, n, false);
      case 'int8': return v.getInt8(p);
      case 'bool': return !n || v.getUint8(p) ? 'yes' : 'no';
      case 'coord': return coord(p);
      case 'f64': return v.getFloat64(p, true);
      case 'p2': return `${coord(p + 4)} ${coord(p)}`; // stored y first
      case 'p3': return `${coord(p)} ${coord(p + 4)}`;
      case 'rect': return `${coord(p + 4)} ${coord(p)} ${coord(p + 12)} ${coord(p + 8)}`; // top, left, bottom, right
      case 'curve': return seq(p + 2, n - 2, 8, q => `${coord(q + 4)} ${coord(q)}`).join(' ');
      case 'ids': return seq(p, n, 4, q => v.getUint32(q, true)).join(' ');
      case 'u16s': return seq(p + 2, n - 2, 2, q => v.getUint16(q, true)).join(' ');
      case 'str': return string(bytes.subarray(p + 2 + v.getUint16(p, true) * 10, p + n));
      case 'raw': return bytes.slice(p, p + n);
    }
  };
  let p = [22, 28].find(q => q + 2 <= end && v.getUint16(q, true) === 0x8000);
  if (p === undefined) throw new Error('This CDX file has an unfamiliar header.');
  const styled = (el, q, n) => { // a string split into runs of one font, size, face and colour
    const runs = v.getUint16(q, true), body = q + 2 + runs * 10, stop = q + n;
    const starts = seq(q + 2, runs * 10, 10, r => [
      v.getUint16(r, true),
      { font: v.getUint16(r + 2, true), face: v.getUint16(r + 4, true), size: v.getUint16(r + 6, true) / 20, color: v.getUint16(r + 8, true) }
    ]);
    if (!starts.length) starts.push([0, {}]);
    starts.forEach(([s, at], i) => el.kids.push({
      name: 's',
      at,
      kids: [],
      text: string(bytes.subarray(body + s, i + 1 < starts.length ? body + starts[i + 1][0] : stop)).replace(/\r\n?/g, '\n')
    }));
  };
  // One object with its properties and the objects inside it.
  const object = depth => {
    const tag = v.getUint16(p, true), id = v.getUint32(p + 2, true);
    p += 6;
    const el = { name: OBJECTS[tag] || '?' + tag.toString(16), at: { id: String(id) }, kids: [], text: '' };
    if (depth > 60) throw new Error('This CDX file is damaged.');
    while (p + 2 <= end) {
      const t = v.getUint16(p, true);
      if (t === 0) {
        p += 2;
        break;
      }
      if (t & 0x8000) {
        el.kids.push(object(depth + 1));
        continue;
      }
      let n = v.getUint16(p + 2, true);
      p += 4;
      if (n === 0xffff) {
        n = v.getUint32(p, true);
        p += 4;
      }
      if (p + n > end) throw new Error('This CDX file is cut short.');
      try {
        if (t === 0x0700) styled(el, p, n);
        else if (t === 0x0300)
          el.kids.push({
            name: 'colortable',
            at: {},
            text: '',
            kids: seq(p + 2, n - 2, 6, q => ({
              name: 'color',
              at: { r: v.getUint16(q, true) / 65535, g: v.getUint16(q + 2, true) / 65535, b: v.getUint16(q + 4, true) / 65535 },
              kids: [],
              text: ''
            }))
          });
        else if (t === 0x0100) {
          const fonts = [];
          let q = p + 4;
          for (let i = v.getUint16(p + 2, true); i > 0; i--) {
            const l = v.getUint16(q + 4, true);
            fonts.push({
              name: 'font',
              at: { id: String(v.getUint16(q, true)), name: string(bytes.subarray(q + 6, q + 6 + l)) },
              kids: [],
              text: ''
            });
            q += 6 + l;
          }
          el.kids.push({ name: 'fonttable', at: {}, kids: fonts, text: '' });
        }
        else if (t === 0x080a || t === 0x080b) {
          const k = t === 0x080a ? 'Label' : 'Caption';
          el.at[k + 'Font'] = v.getUint16(p, true);
          el.at[k + 'Size'] = v.getUint16(p + 4, true) / 20;
        }
        else if (t === 0x000e)
          el.kids.push({
            name: 'represent',
            at: { object: String(v.getUint32(p, true)), attribute: PROPS[v.getUint16(p + 4, true)]?.[0] || '' },
            kids: [],
            text: ''
          });
        else if (PROPS[t]) {
          const [name, type, map] = PROPS[t];
          let x = read(type, p, n);
          if (map) x = map(x);
          if (x !== undefined) el.at[name] = x instanceof Uint8Array ? x : String(x);
        }
        else {
          const k = el.name + ' 0x' + t.toString(16).padStart(4, '0') + ' len ' + n;
          unknown[k] = (unknown[k] || 0) + 1;
        }
      } catch (e) { if (!(e instanceof RangeError)) throw e; } // a property shorter than its type: skip it
      p += n;
    }
    return el;
  };
  return object(0);
}
