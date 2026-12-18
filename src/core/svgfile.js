// ScienceVG files ARE SVG files: a clean picture, plus the editable document as JSON in <metadata>.
//
// Word and PowerPoint rewrite the SVG when a document is saved. They throw away <metadata>, attributes they do not know
// and <desc>, but keep every id. So files and copies also carry the drawing, compressed, as the id of an invisible element.
import { renderDoc, bounds, esc } from './render.js';
import { normalize, pageTop } from './model.js';
import { addImage, imageData, fromBase64, toBase64 } from './images.js';

const NS = 'urn:sciencevg:document:1';
const CARRIER = 'scvg1-'; // the start of the id that holds the compressed drawing
const OLD_NS = 'urn:valence:document:1'; // files saved before the project was renamed

/** The drawing as an SVG file. It is cropped to its contents, unless `page` gives a page: true for the first, or a number from 0. */
export function toSVG(doc, { page = false, pad = 4, title = 'Drawing', background = null, carried = null } = {}) {
  const b = page === false ? bounds(doc) : null;
  const [x, y, w, h] = b
    ? [b[0] - pad, b[1] - pad, b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2].map(v => +v.toFixed(2))
    : [0, pageTop(doc, page === true ? 0 : page), doc.page.w, doc.page.h];
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${w}pt" height="${h}pt" viewBox="${x} ${y} ${w} ${h}">
<title>${esc(title)}</title>
<metadata><scvg:document xmlns:scvg="${NS}" encoding="json">${esc(JSON.stringify(doc))}</scvg:document></metadata>
${carried ? `<defs><path id="${carried}" d="M0 0"/></defs>\n` : ''}${originals(doc)}${background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${esc(background)}"/>\n` : ''}${renderDoc(doc, { embed: true }).replace(/(<g id="mol)/g, '\n$1')}
</svg>
`;
}

/** The originals of edited pictures, kept out of sight so the edits can be changed again after opening the file. */
function originals(doc) {
  const keys = [...new Set(Object.values(doc.objects).filter(o => o.kind === 'image' && o.orig && imageData(o.orig)).map(o => o.orig))];
  return keys.length ? `<defs>${keys.map(k => `<image id="original-${k}" width="1" height="1" href="${esc(imageData(k))}"/>`).join('')}</defs>\n` : '';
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

/** Compress or expand bytes. */
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Like toSVG(), for files and copies that may end up in a Word document and have to come back editable. */
export async function toPortableSVG(doc, options) {
  const packed = await through(new TextEncoder().encode(JSON.stringify(doc)), new CompressionStream('deflate-raw'));
  return toSVG(doc, { ...options, carried: CARRIER + toBase64(packed).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') });
}

const carrierIn = text => text.match(new RegExp(`\\sid=["']${CARRIER}([\\w-]+)["']`))?.[1];
/** Does this SVG contain a drawing that can be edited? */
export const isDrawing = text => text.includes(NS) || text.includes(OLD_NS) || !!carrierIn(text);

/** Read the editable drawing from an SVG, also after Word has rewritten it. */
export async function readSVG(text) {
  const packed = carrierIn(text);
  if (text.includes(NS) || text.includes(OLD_NS) || !packed) return fromSVG(text);
  let doc;
  try { doc = normalize(JSON.parse(new TextDecoder().decode(await through(fromBase64(packed.replace(/-/g, '+').replace(/_/g, '/')), new DecompressionStream('deflate-raw'))))); }
  catch { throw new Error('The drawing data in this picture is damaged.'); }
  for (const [, url] of text.matchAll(/href=["'](data:image\/[^"']+)["']/g)) addImage(url);
  for (const o of Object.values(doc.objects)) { // a picture that was encoded again is found by its place in the file
    if (o.kind !== 'image' || imageData(o.img)) continue;
    const from = text.indexOf(`id="${o.id}"`), url = from < 0 ? null : text.slice(from).match(/href=["'](data:image\/[^"']+)["']/)?.[1];
    o.img = addImage(url) || o.img;
  }
  return doc;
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
