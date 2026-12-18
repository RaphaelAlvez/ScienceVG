// Zip archives, as used by Word and PowerPoint files: reading their file list, and writing new ones.

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const deflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());

/** Write a zip archive. `files`: [{ name, data }], data being text or bytes. Pictures that are already compressed are stored as they are. */
export async function makeZip(files) {
  const parts = [], directory = [], text = new TextEncoder();
  let at = 0;
  for (const { name, data } of files) {
    const raw = typeof data === 'string' ? text.encode(data) : data, squeeze = !/\.(png|jpe?g|gif)$/i.test(name);
    const body = squeeze ? await deflate(raw) : raw, path = text.encode(name), crc = crc32(raw);
    const head = (size, extra) => {
      const v = new DataView(new ArrayBuffer(size));
      v.setUint16(extra + 0, 20, true); // version needed
      v.setUint16(extra + 2, 0x0800, true); // names are UTF-8
      v.setUint16(extra + 4, squeeze ? 8 : 0, true);
      v.setUint32(extra + 6, 0x00210000, true); // 1 January 1980
      v.setUint32(extra + 10, crc, true);
      v.setUint32(extra + 14, body.length, true);
      v.setUint32(extra + 18, raw.length, true);
      v.setUint16(extra + 22, path.length, true);
      return v;
    };
    const local = head(30, 4);
    local.setUint32(0, 0x04034b50, true);
    const entry = head(46, 6);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true); // made by
    entry.setUint32(42, at, true);
    parts.push(new Uint8Array(local.buffer), path, body);
    directory.push(new Uint8Array(entry.buffer), path);
    at += 30 + path.length + body.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Uint8Array(await new Blob([...parts, ...directory, end.buffer]).arrayBuffer());
}

/** The files in a zip archive: [{ name, read() }]. */
export function listZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), bad = () => new Error('The file is damaged or protected with a password.');
  let end = bytes.length - 22; // the directory is announced at the end, possibly followed by a comment
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad();
  const files = [];
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw bad();
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), header = view.getUint32(at + 42, true);
    const nameEnd = at + 46 + view.getUint16(at + 28, true), name = new TextDecoder().decode(bytes.subarray(at + 46, nameEnd));
    files.push({
      name,
      async read() {
        const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true), data = bytes.subarray(start, start + size);
        if (method === 0) return data;
        if (method !== 8) throw bad();
        return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      },
    });
    at = nameEnd + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}
