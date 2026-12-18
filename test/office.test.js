// Drawings that went through Word: the portable SVG and the importer for Office files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { newDoc, addAtom, addBond, addObject, normalize } from '../src/core/model.js';
import { addImage } from '../src/core/images.js';
import { toSVG, toPortableSVG, readSVG, isDrawing } from '../src/core/svgfile.js';
import office from '../importers/office.js';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
function drawing(text = 'H2SO4, Δ, “é”') {
  const doc = newDoc(), a = addAtom(doc, 100, 100, { el: 'N', charge: 1, circled: true }), b = addAtom(doc, 114, 100);
  addBond(doc, a.id, b.id, { order: 2 });
  addObject(doc, { type: 'text', x: 130, y: 90, text, font: 'Arial', size: 10, chem: true, align: 'left' });
  return normalize(doc);
}
/** What Word does to an SVG when the document is saved: it keeps shapes and ids, and drops the rest. */
const throughWord = svg => svg.replace(/<\?xml[^>]*>\s*/, '').replace(/<(title|metadata)>[\s\S]*?<\/\1>/g, '').replace(/ (class|data-[\w-]+)="[^"]*"/g, '');

/** A small zip archive. */
function zip(files) {
  const parts = [], directory = [];
  let at = 0;
  for (const [name, text, packed = true] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), data = packed ? deflateRawSync(raw) : raw, local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(packed ? 8 : 0, 8);
    local.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(packed ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, n, data);
    directory.push(entry, n);
    at += 30 + n.length + data.length;
  }
  const list = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, list, end]));
}

test('a drawing comes back complete after Word rewrote its SVG', async () => {
  const doc = drawing(), back = throughWord(await toPortableSVG(doc));
  assert.doesNotMatch(back, /metadata|urn:sciencevg/);
  assert.ok(isDrawing(back));
  assert.deepEqual(await readSVG(back), doc);
  assert.ok(!isDrawing(throughWord(toSVG(doc))), 'an ordinary SVG loses its drawing');
  assert.ok(!isDrawing('<svg xmlns="http://www.w3.org/2000/svg"><path id="p1" d="M0 0"/></svg>'));
});

test('a picture inside a drawing is found again, also when it was encoded anew', async () => {
  const doc = drawing(), o = addObject(doc, { type: 'shape', kind: 'image', img: 'p00unknown', x1: 10, y1: 10, x2: 20, y2: 20, w: 0 });
  const svg = throughWord(await toPortableSVG(doc)).replace('</svg>', `<g id="place"><image xlink:href="${PIXEL}"/></g></svg>`).replace(new RegExp(` id="${o.id}"`), '').replace('id="place"', `id="${o.id}"`);
  assert.equal((await readSVG(svg)).objects[o.id].img, addImage(PIXEL));
});

test('damaged drawing data gives a readable message', async () => {
  await assert.rejects(readSVG('<svg><path id="scvg1-AAAA"/></svg>'), /damaged/);
});

test('Word files: finds the drawings, in order, once each', async () => {
  const one = throughWord(await toPortableSVG(drawing('one'))), two = throughWord(await toPortableSVG(drawing('two')));
  const { drawings, notes } = await office.read(zip([
    ['word/document.xml', '<w/>'], ['word/media/image10.svg', two], ['word/media/image2.svg', one, false],
    ['word/media/image4.svg', one], ['word/media/image5.svg', '<svg/>'], ['word/media/image1.png', 'x'],
  ]));
  assert.deepEqual(drawings.map(d => Object.values(d.objects)[0].text), ['one', 'two']);
  assert.deepEqual(notes, ['1 other SVG picture was left out']);
  await assert.rejects(office.read(zip([['word/document.xml', '<w/>']])), /no ChemDraw drawings/);
  await assert.rejects(office.read(new TextEncoder().encode('this is not a zip archive at all')), /damaged/);
});
