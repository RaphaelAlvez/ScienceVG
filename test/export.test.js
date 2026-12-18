// Zip archives, PowerPoint files, and ChemDraw text on the clipboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addAtom, addBond, addObject, pageTop } from '../src/core/model.js';
import { makeZip, listZip } from '../src/core/zip.js';
import { toPPTX, pagesOf, piecesOf, placeOnSlide } from '../importers/powerpoint.js';
import { toCDXML } from '../importers/chemdraw/write.js';
import { readChemDraw } from '../importers/chemdraw/read.js';
import { isDrawing } from '../src/core/svgfile.js';

test('zip archives come back as they were written', async () => {
  const text = 'Hello ✓ '.repeat(200), bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const zip = await makeZip([{ name: 'a/b.txt', data: text }, { name: 'c.png', data: bytes }]);
  const files = listZip(zip);
  assert.deepEqual(files.map(f => f.name), ['a/b.txt', 'c.png']);
  assert.equal(new TextDecoder().decode(await files[0].read()), text);
  assert.deepEqual([...await files[1].read()], [...bytes]);
  assert.ok(zip.length < text.length, 'text is compressed');
});

const drawing = () => {
  const doc = newDoc(), a = addAtom(doc, 100, 100), b = addAtom(doc, 112.5, 92.8, { el: 'O' });
  addBond(doc, a.id, b.id);
  addObject(doc, { type: 'arrow', x1: 150, y1: 100, x2: 200, y2: 100, w: 0.6 });
  doc.page.count = 3;
  addObject(doc, { type: 'shape', kind: 'rect', x1: 100, y1: pageTop(doc, 2) + 50, x2: 150, y2: pageTop(doc, 2) + 80, w: 0.6 });
  return doc;
};

test('PowerPoint: a slide for each page with something on it', async () => {
  const doc = drawing();
  assert.equal(pagesOf(doc).length, 2, 'the empty middle page is left out');
  assert.deepEqual(pagesOf(doc).map(p => p.length), [2, 1], 'the molecule and the arrow are separate pictures');
  const arrow = Object.values(doc.objects).find(o => o.type === 'arrow');
  addObject(doc, { type: 'text', text: 'heat', x: 175, y: 90, size: 10, font: 'Arial', align: 'center', on: arrow.id });
  assert.equal(piecesOf(doc).length, 3, 'text on an arrow goes with it');
  for (const a of Object.values(doc.atoms)) a.group = 'g';
  arrow.group = 'g';
  assert.equal(piecesOf(doc).length, 2, 'a group is one picture');
  assert.deepEqual(placeOnSlide(100, 50, [960, 540], false), { x: 430, y: 245, w: 100, h: 50 });
  assert.equal(placeOnSlide(2000, 100, [960, 540], false).w, 912, 'too wide: made smaller');
  assert.equal(Math.round(placeOnSlide(100, 50, [960, 540], true).w), 912, 'enlarged when asked');

  const files = listZip(await toPPTX(doc, { title: 'Scheme & co', picture: async () => new Blob([new Uint8Array([137, 80, 78, 71])]) }));
  const names = files.map(f => f.name), read = async n => new TextDecoder().decode(await files.find(f => f.name === n).read());
  assert.ok(names.includes('ppt/slides/slide2.xml') && !names.includes('ppt/slides/slide3.xml'));
  const types = await read('[Content_Types].xml');
  for (const n of names.filter(n => !n.endsWith('.rels'))) {
    const ext = n.split('.').pop();
    assert.ok(types.includes(`PartName="/${n}"`) || types.includes(`Extension="${ext}"`), `${n} has a content type`);
  }
  for (const r of names.filter(n => n.endsWith('.rels'))) { // every link points at a file in the package
    const base = r.replace(/_rels\/[^/]+$/, '');
    for (const [, target] of (await read(r)).matchAll(/Target="([^"]+)"/g)) {
      const path = new URL(target, 'http://x/' + base).pathname.slice(1);
      assert.ok(names.includes(path), `${r} → ${path}`);
    }
  }
  for (const n of names.filter(n => /\.(xml|rels)$/.test(n))) { // tags are balanced
    const xml = await read(n), stack = [];
    for (const [, close, name, self] of xml.replace(/<\?[^>]*\?>/g, '').matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
      if (close) assert.equal(stack.pop(), name, n); else if (!self) stack.push(name);
    }
    assert.equal(stack.length, 0, n);
  }
  assert.match(await read('docProps/core.xml'), /Scheme &amp; co/);
  // the drawings can be opened again in ScienceVG (office.js reads them; its own tests cover the rest)
  const svgs = names.filter(n => n.endsWith('.svg'));
  assert.equal(svgs.length, 2, 'the group and the rectangle');
  assert.equal((await read('ppt/slides/slide1.xml')).match(/<p:pic>/g).length, 1);
  const loose = listZip(await toPPTX(drawing(), { picture: async () => new Blob([]) })), slide = new TextDecoder().decode(await loose.find(f => f.name === 'ppt/slides/slide1.xml').read());
  assert.deepEqual([...slide.matchAll(/name="([^"]+)"/g)].map(m => m[1]).filter(n => n), ['Structure 1', 'Arrow 1']);
  for (const n of svgs) assert.ok(isDrawing(await read(n)), n);
});

test('ChemDraw text pasted back gives the same structure', () => {
  const doc = drawing(), { doc: back } = readChemDraw(new TextEncoder().encode(toCDXML(doc, 'x')));
  assert.deepEqual(Object.values(back.atoms).map(a => a.el || 'C').sort(), ['C', 'O']);
  assert.equal(Object.keys(back.bonds).length, 1);
});

test('Molfiles, as ChemDraw copies them', async () => {
  const { readMolfile, isMolfile } = await import('../importers/molfile.js');
  const { analyse } = await import('../src/core/model.js');
  const mol = `
  ChemDraw12172612002D

  5  4  0  0  0  0  0  0  0  0999 V2000
   -0.7145    0.2062    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000   -0.2062    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.7145    0.2062    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000   -1.0312    0.0000 N   0  3  0  0  0  0  0  0  0  0  0  0
   -1.4289   -0.2062    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0
  2  3  2  0
  2  4  1  1
  1  5  1  0
A    5
OMe
M  END
`;
  assert.ok(isMolfile(mol));
  assert.ok(!isMolfile('just some text\nwith lines\n\n  1  2 V2000'));
  const { doc } = readMolfile(mol), atoms = Object.values(doc.atoms), bonds = Object.values(doc.bonds);
  assert.equal(atoms.length, 5);
  assert.equal(atoms.find(a => a.el === 'N').charge, 1);
  assert.equal(atoms.find(a => a.label).label, 'OMe');
  assert.deepEqual(bonds.map(b => b.order).sort(), [1, 1, 1, 2]);
  assert.equal(bonds.filter(b => b.type === 'wedge').length, 1);
  const n = atoms.find(a => a.el === 'N'), c = atoms.find(a => a.el === 'O');
  assert.ok(n.y > c.y, 'y points down here');
  near(Math.hypot(atoms[0].x - atoms[1].x, atoms[0].y - atoms[1].y), doc.style.bondLength);
  assert.equal(analyse(doc).charge, 1);
});
function near(a, b) { assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`); }
