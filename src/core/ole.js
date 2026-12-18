// Objects embedded by Office: ChemDraw drawings pasted into Word are stored as OLE objects, which hold
// an ordinary ChemDraw .cdx file in a stream called CONTENTS. Two wrappings are read here:
//   - Word's Rich Text on the clipboard, where each object is written as hex digits in {\*\objdata ...},
//     an "OLE 1" header followed by a compound file;
//   - the compound files themselves, as found in word/embeddings/*.bin inside .docx files.

const CDX = [0x56, 0x6a, 0x43, 0x44, 0x30, 0x31, 0x30, 0x30]; // "VjCD0100", how every .cdx file begins
const isCDX = b => b.length > 8 && CDX.every((c, i) => b[i] === c);

/** The streams of a compound file (the format of old .doc files and of OLE objects): Map of name → bytes. */
export function readCompoundFile(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (d.getUint32(0, true) !== 0xe011cfd0 || d.getUint32(4, true) !== 0xe11ab1a1) throw new Error('This is not a compound file.');
  const ss = 1 << d.getUint16(30, true), mss = 1 << d.getUint16(32, true), cut = d.getUint32(56, true);
  const sector = s => bytes.subarray(512 + s * ss, 512 + (s + 1) * ss);
  const ints = b => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); return Array.from({ length: b.length >> 2 }, (_, i) => v.getInt32(i * 4, true)); };
  // the sector table, whose own sectors are listed in the header and, for big files, in a chain of further sectors
  const fatSectors = [];
  for (let i = 0; i < 109; i++) fatSectors.push(d.getInt32(76 + i * 4, true));
  for (let s = d.getInt32(68, true), n = 0; s >= 0 && n < 1e4; n++) { const list = ints(sector(s)); fatSectors.push(...list.slice(0, -1)); s = list.at(-1); }
  const fat = fatSectors.filter(s => s >= 0).flatMap(s => ints(sector(s)));
  const chain = (start, next, max) => { const out = []; for (let s = start; s >= 0 && out.length < max; s = next[s]) out.push(s); return out; };
  const join = (parts, size) => { const o = new Uint8Array(parts.length * size); parts.forEach((p, i) => o.set(p, i * size)); return o; };
  const read = start => join(chain(start, fat, fat.length).map(sector), ss);
  const dir = read(d.getInt32(48, true)), dv = new DataView(dir.buffer), entries = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const len = dv.getUint16(o + 64, true);
    if (len >= 2 && len <= 64) entries.push({ name: new TextDecoder('utf-16le').decode(dir.subarray(o, o + len - 2)), type: dir[o + 66], start: dv.getInt32(o + 116, true), size: dv.getUint32(o + 120, true) });
  }
  const root = entries.find(e => e.type === 5), mini = root ? read(root.start) : new Uint8Array(), miniFat = d.getInt32(60, true) >= 0 ? ints(read(d.getInt32(60, true))) : [];
  const streams = new Map();
  for (const e of entries.filter(e => e.type === 2)) {
    const data = e.size < cut
      ? join(chain(e.start, miniFat, miniFat.length).map(s => mini.subarray(s * mss, (s + 1) * mss)), mss)
      : read(e.start);
    streams.set(e.name, data.subarray(0, e.size));
  }
  return streams;
}

/** The .cdx file inside a compound file, or null if it holds no ChemDraw drawing. */
export function chemDrawInCompoundFile(bytes) {
  try {
    const cdx = readCompoundFile(bytes).get('CONTENTS');
    return cdx && isCDX(cdx) ? cdx : null;
  } catch { return null; }
}

/** Every ChemDraw drawing embedded in Rich Text, as .cdx files, in order. */
export function chemDrawInRTF(rtf) {
  const out = [];
  for (const [, hex] of rtf.matchAll(/\{\\\*\\objdata\s*([0-9a-fA-F\s]+)\}/g)) {
    const digits = hex.replace(/\s+/g, '');
    if (digits.length < 64) continue;
    const bytes = new Uint8Array(digits.length >> 1);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(digits.substr(i * 2, 2), 16);
    // OLE 1 header: version, format, class name (length first), topic and item names, then the size of the data
    const v = new DataView(bytes.buffer);
    let p = 8;
    for (let k = 0; k < 3 && p + 4 <= bytes.length; k++) p += 4 + v.getUint32(p, true);
    if (p + 4 > bytes.length) continue;
    const size = v.getUint32(p, true), cdx = chemDrawInCompoundFile(bytes.subarray(p + 4, p + 4 + size));
    if (cdx) out.push(cdx);
  }
  return out;
}
