// ScienceVG files ARE SVG files: a clean picture, plus the editable document as JSON in <metadata>.
import { renderDoc, bounds, esc } from './render.js';
import { normalize } from './model.js';
import { addImage } from './images.js';

const NS = 'urn:sciencevg:document:1';
const OLD_NS = 'urn:valence:document:1'; // files saved before the project was renamed

/** The drawing as an SVG file. It is cropped to its contents unless `page` is set. */
export function toSVG(doc, { page = false, pad = 4, title = 'Drawing', background = null } = {}) {
  const b = page ? null : bounds(doc);
  const [x, y, w, h] = b
    ? [b[0] - pad, b[1] - pad, b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2].map(v => +v.toFixed(2))
    : [0, 0, doc.page.w, doc.page.h];
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${w}pt" height="${h}pt" viewBox="${x} ${y} ${w} ${h}">
<title>${esc(title)}</title>
<metadata><scvg:document xmlns:scvg="${NS}" encoding="json">${esc(JSON.stringify(doc))}</scvg:document></metadata>
${background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${esc(background)}"/>\n` : ''}${renderDoc(doc, { embed: true }).replace(/(<g id="mol)/g, '\n$1')}
</svg>
`;
}

/** Read the editable drawing back from an SVG file made by toSVG(). */
export function fromSVG(text) {
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (xml.querySelector('parsererror')) throw new Error('This is not a valid SVG file.');
  const node = xml.getElementsByTagNameNS(NS, 'document')[0] || xml.getElementsByTagNameNS(OLD_NS, 'document')[0];
  if (!node) throw new Error('This SVG has no ScienceVG drawing data, so it can be viewed but not edited as chemistry.');
  let raw;
  try { raw = JSON.parse(node.textContent); } catch { throw new Error('The drawing data in this file is damaged.'); }
  for (const i of xml.getElementsByTagName('image')) addImage(i.getAttribute('href') || i.getAttribute('xlink:href'));
  return normalize(raw);
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

/** Store the resolution in a PNG. */
function withDpi(bytes, dpi) { // insert a pHYs chunk after IHDR so Word places the image at its real size
  const c = new Uint8Array(21), v = new DataView(c.buffer), ppm = Math.round(dpi / 0.0254);
  v.setUint32(0, 9);
  c.set([112, 72, 89, 115], 4);
  v.setUint32(8, ppm);
  v.setUint32(12, ppm);
  c[16] = 1;
  let crc = 0xffffffff;
  for (let i = 4; i < 17; i++) crc = crcTable[(crc ^ c[i]) & 255] ^ (crc >>> 8);
  v.setUint32(17, (crc ^ 0xffffffff) >>> 0);
  return new Blob([bytes.slice(0, 33), c, bytes.slice(33)], { type: 'image/png' });
}

/** The drawing as a PNG picture. A background of null is transparent. */
export async function toPNG(doc, { dpi = 300, background = '#ffffff' } = {}) {
  const svg = toSVG(doc, { background }), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [, w, h] = svg.match(/width="([\d.]+)pt" height="([\d.]+)pt"/).map(Number);
    const c = document.createElement('canvas'), k = Math.min(dpi / 72, 12000 / Math.max(w, h));
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return withDpi(new Uint8Array(await blob.arrayBuffer()), k * 72);
  } finally { URL.revokeObjectURL(url); }
}
