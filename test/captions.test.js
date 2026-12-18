// Captions: formatting marks, wrapping, alignment, and captions that belong to atoms and arrows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addAtom, addBond, addObject, normalize, pruneCaptions } from '../src/core/model.js';
import { parseText, toText, toggleFormat, textRuns } from '../src/core/caption.js';
import { layoutText, objectBox, renderDoc, atomColor } from '../src/core/render.js';
import { transform, alignText, followHosts, extract, insert, removeIds, mergeOverlaps, placeBeside, growBeside, sideOf, unitsOf, cleanUp } from '../src/core/edit.js';
import { arrowMiddle } from '../src/core/arrow.js';

const near = (a, b, slack = 0.01) => assert.ok(Math.abs(a - b) < slack, `${a} is not close to ${b}`);
const caption = (props = {}) => ({ type: 'text', text: 'Hello world', size: 10, font: 'Arial', bold: false, italic: false, chem: false, align: 'left', x: 100, y: 100, ...props });
const runs = (t, chem) => textRuns(t, chem).map(r => r.t + ['k', 'b', 'i', 'u', 's'].filter(f => r[f]).map(f => `:${f === 'k' ? r.k : f}`).join('')).join('|');

test('marks for a part of a caption', () => {
  assert.equal(runs('H_{2}O \\b{bold} \\u{\\i{both}}'), 'H|2:sub|O |bold:b| |both:i:u');
  assert.equal(runs('\\s{struck\\}}'), 'struck}:s');
  assert.equal(runs('_{unfinished'), '_{unfinished', 'an unfinished mark is ordinary text');
  for (const text of ['H_{2}O', '\\b{a}\\i{b}', 'a\\b{x\\}y}z', '\\b{H_{2}O}, ^{13}C', 'line one\n\\s{line two}', '_{_{_{', 'back\\slash']) {
    assert.equal(toText(parseText(toText(parseText(text)))), toText(parseText(text)), text);
    assert.equal(parseText(toText(parseText(text))).flat().map(c => c.c).join(''), parseText(text).flat().map(c => c.c).join(''), text);
  }
  assert.equal(toggleFormat('ab c', 'sub'), '_{ab c}');
  assert.equal(toggleFormat('_{ab c}', 'sub'), 'ab c');
  assert.equal(toggleFormat('a\\b{b}', 'b'), '\\b{ab}');
});

test('formulas inside formatted text still get small digits', () => {
  assert.equal(runs('\\b{H2SO4}, NH4+', true), 'H:b|2:sub:b|SO:b|4:sub:b|, NH|4:sub|+:sup');
  assert.equal(runs('C_{2}H5', true), 'C|2:sub|H|5:sub');
  assert.equal(runs('x^{a}2', true), 'x|a:sup|2', 'a digit after a superscript stays as it is');
});

test('a box with a width wraps its text and keeps the size of the letters', () => {
  const o = caption({ text: 'one two three four five six', width: 40 }), m = layoutText(o);
  assert.ok(m.lines.length > 2);
  assert.equal(m.w, 40);
  for (const line of m.lines) assert.ok(line.w <= 40 + 0.01 || line.runs.length === 1, 'every line fits, unless one word is too long');
  assert.equal(layoutText(caption({ text: 'abcdefghijklmnopqrstuvwxyz', width: 30 })).lines.length > 1, true, 'a long word is broken');
  const doc = newDoc(), c = addObject(doc, caption({ width: 60 }));
  transform(doc, new Set([c.id]), p => ({ x: 50 + (p.x - 50) * 2, y: 50 + (p.y - 50) * 2 }), { scale: 2 });
  assert.equal(c.size, 10, 'the letters keep their size');
  assert.equal(c.width, 120);
});

test('changing the alignment leaves the box where it is', () => {
  for (const props of [{}, { text: 'short\na much longer line' }, { width: 80 }]) {
    const o = caption(props), before = objectBox(o);
    for (const align of ['center', 'right', 'left']) {
      alignText(o, align);
      objectBox(o).forEach((v, i) => near(v, before[i]));
    }
  }
});

test('formatting is drawn', () => {
  const doc = newDoc();
  addObject(doc, caption({ text: 'a\\b{b}\\s{c}', underline: true }));
  const svg = renderDoc(doc);
  assert.match(svg, /font-weight="bold" text-decoration="underline">b</);
  assert.match(svg, /text-decoration="underline line-through">c</);
});

function numbered() {
  const doc = newDoc(), a = addAtom(doc, 100, 100), b = addAtom(doc, 112.5, 107.2);
  addBond(doc, a.id, b.id);
  const n = addObject(doc, caption({ text: '1', x: 100, y: 85, align: 'center', on: a.id }));
  return { doc, a, b, n };
}

test('numbers follow their atom, and can still be moved on their own', () => {
  const { doc, a, b, n } = numbered(), before = structuredClone(doc);
  a.x += 30; a.y -= 5;
  followHosts(before, doc);
  assert.deepEqual([n.x, n.y], [130, 80]);
  const moved = structuredClone(doc);
  n.x += 4; a.x += 10;
  followHosts(moved, doc);
  assert.equal(n.x, 134, 'a caption that was moved itself stays where it was put');
  // Clean up moves the atoms one by one.
  const tidy = structuredClone(doc);
  b.x += 20;
  cleanUp(doc);
  followHosts(tidy, doc);
  near(n.x - doc.atoms[a.id].x, tidy.objects[n.id].x - tidy.atoms[a.id].x);
});

test('captions go where their atom goes: copies, merges and deletions', () => {
  const { doc, a, n } = numbered();
  const copy = extract(doc, new Set([a.id, n.id]));
  const ids = insert(doc, copy, 50, 0), made = [...ids].map(id => doc.objects[id]).find(Boolean);
  assert.ok(doc.atoms[made.on] && made.on !== a.id, 'the copy belongs to the copied atom');
  assert.equal(extract(doc, new Set([n.id])).objects[n.id].on, null, 'copied without its atom, it is free');
  const other = addAtom(doc, a.x, a.y);
  mergeOverlaps(doc, new Set([a.id]));
  assert.equal(n.on, other.id);
  removeIds(doc, new Set([other.id]));
  pruneCaptions(doc);
  assert.equal(doc.objects[n.id], undefined);
  assert.ok(doc.objects[made.id]);
});

test('aligning uses the molecule, with its numbers along', () => {
  const { doc, a, n } = numbered(), units = unitsOf(doc, new Set([a.id, n.id]));
  assert.equal(units.length, 1);
  assert.ok(units[0].has(n.id));
});

test('text beside an arrow', () => {
  const doc = newDoc(), arrow = addObject(doc, { type: 'arrow', x1: 0, y1: 100, x2: 80, y2: 100, w: 0.6 });
  const above = addObject(doc, caption({ text: 'NaOH', on: arrow.id })), below = addObject(doc, caption({ text: 'reflux', on: arrow.id }));
  placeBeside(arrow, above, 1);
  placeBeside(arrow, below, -1);
  assert.ok(objectBox(above)[3] < 100 && objectBox(below)[1] > 100);
  assert.deepEqual([sideOf(arrow, above), sideOf(arrow, below)], [1, -1]);
  const bottom = objectBox(above)[3];
  growBeside(arrow, above, () => { above.text = 'NaOH\nH2O'; });
  near(objectBox(above)[3], bottom, 0.01); // grows upwards, away from the arrow
  const before = structuredClone(doc);
  arrow.bend = -20;
  followHosts(before, doc);
  near(objectBox(above)[3] - arrowMiddle(arrow).y, bottom - 100);
  // A vertical arrow has its text on the right (above) and left (below).
  const down = addObject(doc, { type: 'arrow', x1: 200, y1: 0, x2: 200, y2: 80, w: 0.6 }), side = addObject(doc, caption({ on: down.id }));
  placeBeside(down, side, 1);
  assert.ok(objectBox(side)[0] > 200);
});

test('older files: colour by element becomes colours of the atoms', () => {
  const raw = newDoc();
  raw.style.colorByElement = true;
  const n = addAtom(raw, 0, 0, { el: 'N' }), c = addAtom(raw, 14, 0), o = addAtom(raw, 28, 0, { el: 'O', color: '#123456' });
  const doc = normalize(raw), [N, C, O] = [n, c, o].map(x => Object.values(doc.atoms).find(y => y.x === x.x));
  assert.deepEqual([atomColor(doc, N), atomColor(doc, C), atomColor(doc, O)], ['#1f4fd8', '#000000', '#123456']);
  assert.equal('colorByElement' in doc.style, false);
});

test('older files: links and widths survive saving', () => {
  const { doc, n } = numbered();
  n.width = 30;
  const again = normalize(JSON.parse(JSON.stringify(doc))), copy = Object.values(again.objects)[0];
  assert.equal(again.atoms[copy.on].x, 100);
  assert.equal(copy.width, 30);
});
