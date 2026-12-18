// Groups, cutting arrows and circles, single brackets, pages and element colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addAtom, addBond, addObject, normalize, pageTop, pagesHeight, pageAt } from '../src/core/model.js';
import { withGroups, group, ungroup, extract, insert } from '../src/core/edit.js';
import { splitArrow, ellipseToArrows, arrowCurve, completeArrow } from '../src/core/arrow.js';
import { bracketText, objectBox, renderDoc } from '../src/core/render.js';
import { toSVG } from '../src/core/svgfile.js';
import { elementColor, setElementColor } from '../src/core/chem.js';

const near = (a, b, slack = 0.01) => assert.ok(Math.abs(a - b) <= slack, `${a} is not close to ${b}`);

test('groups select, copy and come undone together', () => {
  const doc = newDoc(), a = addAtom(doc, 0, 0), b = addAtom(doc, 14, 0), bond = addBond(doc, a.id, b.id), c = addObject(doc, { type: 'shape', kind: 'rect', x1: 30, y1: 0, x2: 40, y2: 10 });
  const lone = addAtom(doc, 100, 100);
  group(doc, new Set([a.id, b.id, bond.id, c.id]));
  assert.deepEqual([...withGroups(doc, [c.id])].sort(), [a.id, b.id, bond.id, c.id].sort());
  assert.deepEqual([...withGroups(doc, [bond.id])].sort(), [a.id, b.id, bond.id, c.id].sort(), 'a bond belongs to the group of its atoms');
  assert.deepEqual([...withGroups(doc, [lone.id])], [lone.id]);
  const ids = insert(doc, extract(doc, new Set([a.id, b.id, bond.id, c.id])), 50, 0);
  const copy = doc.atoms[[...ids].find(id => doc.atoms[id])];
  assert.ok(copy.group && copy.group !== a.group, 'a copy is a group of its own');
  const again = normalize(JSON.parse(JSON.stringify(doc)));
  assert.equal(new Set(Object.values(again.atoms).map(x => x.group).filter(Boolean)).size, 2, 'groups survive saving');
  ungroup(doc, [a.id]);
  assert.equal(a.group, undefined);
  assert.equal(c.group, undefined);
});

test('an arrow breaks in two with a gap, on the same line or circle', () => {
  for (const bend of [0, 20, -35]) {
    const o = completeArrow({ type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, w: 0.6, bend, tail: 'full' }), [p, q] = splitArrow(o, 6);
    assert.deepEqual([p.tail, p.head, q.tail, q.head], ['full', 'none', 'none', 'full']);
    const c = arrowCurve(o), cp = arrowCurve(p), cq = arrowCurve(q);
    near(cp.length + cq.length + 6, c.length, 0.05);
    if (bend) { near(cp.radius, c.radius, 0.01); near(cp.centre.x, c.centre.x, 0.01); near(cq.centre.y, c.centre.y, 0.01); }
    near(Math.hypot(q.x1 - p.x2, q.y1 - p.y2), 6, 0.05);
  }
});

test('a circle becomes two arrows along it', () => {
  const [top, bottom] = ellipseToArrows({ x1: 0, y1: 0, x2: 100, y2: 100, w: 0.6, color: null }, 6);
  for (const arc of [top, bottom]) {
    const c = arrowCurve(arc);
    near(c.radius, 50, 0.01);
    near(c.centre.x, 50, 0.01);
    near(c.centre.y, 50, 0.01);
  }
  assert.ok(top.y1 < 50 && top.x1 < top.x2 && arrowCurve(top).at(arrowCurve(top).length / 2).y < 1, 'the first goes over the top');
  assert.ok(arrowCurve(bottom).at(arrowCurve(bottom).length / 2).y > 99, 'the second along the bottom');
});

test('single brackets and their text', () => {
  const doc = newDoc(), left = addObject(doc, { type: 'bracket', kind: 'round', sides: 'left', x1: 50, y1: 0, x2: 80, y2: 40, w: 0.6, sub: 'n', sup: '' });
  assert.equal(bracketText(left, doc, 'sub').anchor, 'end');
  assert.ok(objectBox(left, doc)[0] < 50, 'the text is on the left');
  const svg = renderDoc(doc);
  assert.equal((svg.match(/<path[^>]*d="M[^"]*"/g) || []).length, 1);
  assert.equal(normalize(JSON.parse(JSON.stringify(doc))).objects[Object.keys(normalize(JSON.parse(JSON.stringify(doc))).objects)[0]].sides, 'left');
});

test('pages', () => {
  const doc = newDoc();
  doc.page.count = 3;
  assert.equal(pagesHeight(doc), 3 * doc.page.h + 2 * 24);
  assert.equal(pageAt(doc, pageTop(doc, 2) + 5), 2);
  assert.match(toSVG(doc, { page: 1 }), new RegExp(`viewBox="0 ${pageTop(doc, 1)} `));
  assert.equal(normalize(JSON.parse(JSON.stringify(doc))).page.count, 3);
  assert.equal(normalize({ ...JSON.parse(JSON.stringify(doc)), page: { w: 500, h: 700 } }).page.count, 1, 'older files have one page');
});

test('element colours can be changed', () => {
  const n = { el: 'N' };
  assert.equal(elementColor(n), '#1f4fd8');
  setElementColor('N', '#00aa00');
  assert.equal(elementColor(n), '#00aa00');
  setElementColor('N', null);
  assert.equal(elementColor(n), null);
  setElementColor('N', undefined);
  assert.equal(elementColor(n), '#1f4fd8');
  assert.equal(elementColor({ label: 'CO2Me' }), null, 'a label takes the colour of its first atom');
});

test('attachment points: a wavy line, no hydrogens, left out of the formula', async () => {
  const { analyse, setAtomText } = await import('../src/core/model.js');
  const doc = newDoc(), a = addAtom(doc, 0, 0), b = addAtom(doc, 14.4, 0), c = addAtom(doc, 28.8, 0, { el: 'O' });
  addBond(doc, a.id, b.id); addBond(doc, b.id, c.id);
  a.attach = true;
  assert.deepEqual(analyse(doc).f, { C: 1, H: 3, O: 1 }, 'CH2-OH: the attachment atom counts for nothing');
  assert.match(renderDoc(doc), /class="attachment"/);
  assert.equal(normalize(JSON.parse(JSON.stringify(doc))).atoms[Object.keys(normalize(JSON.parse(JSON.stringify(doc))).atoms)[0]].attach, true);
  setAtomText(doc, a.id, 'N');
  assert.equal(a.attach, undefined);
});

test('colours with opacity', async () => {
  const { seeThrough } = await import('../src/core/render.js');
  const { documentColors } = await import('../src/core/model.js');
  assert.equal(seeThrough('<path fill="#ff000080" stroke="#00ff00"/>'), '<path fill="#ff0000" fill-opacity="0.502" stroke="#00ff00"/>');
  const doc = newDoc(), r = addObject(doc, { type: 'shape', kind: 'rect', x1: 0, y1: 0, x2: 10, y2: 10, w: 1, fill: '#ffd43b80', color: '#c0392b' });
  addAtom(doc, 0, 0, { color: '#c0392b' });
  assert.equal(normalize(JSON.parse(JSON.stringify(doc))).objects[Object.keys(normalize(JSON.parse(JSON.stringify(doc))).objects)[0]].fill, '#ffd43b80');
  assert.match(renderDoc(doc), /fill-opacity="0\.502"/);
  assert.deepEqual(documentColors(doc), ['#c0392b', '#ffd43b80']);
  void r;
});
