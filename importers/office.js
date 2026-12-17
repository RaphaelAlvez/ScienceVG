// Opens the ScienceVG drawings inside a Word or PowerPoint file. These files are zip archives with the pictures in a
// "media" folder. The file itself is never changed: copy the edited drawing and paste it over the picture.
import { readSVG, isDrawing } from '../src/core/svgfile.js';

export default {
  id: 'office',
  name: 'Word and PowerPoint',
  extensions: ['docx', 'docm', 'pptx'],
  async read(bytes) {
    const drawings = [], seen = new Set();
    let others = 0;
    const pictures = listZip(bytes).filter(f => /(^|\/)media\/[^/]+\.svg$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    for (const file of pictures) {
      const text = new TextDecoder().decode(await file.read());
      if (!isDrawing(text)) { others++; continue; }
      const doc = await readSVG(text), same = JSON.stringify(doc);
      if (!seen.has(same)) drawings.push(doc);
      seen.add(same);
    }
    if (!drawings.length) throw new Error('It contains no pictures that were copied or saved from ScienceVG.');
    return { drawings, notes: others ? [`${others} other SVG picture${others > 1 ? 's were' : ' was'} left out`] : [] };
  },
};

/** The files in a zip archive: [{ name, read() }]. */
function listZip(bytes) {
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
