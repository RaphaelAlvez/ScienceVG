// Arrows: their settings, the circle they follow, and reshaping them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addObject, addAtom, addBond, normalize, setAtomText } from '../src/core/model.js';
import { ARROW_KINDS, SHAFTS, HEADS, arrowSpec, arrowKind, setArrowKind, arrowCurve, arrowMiddle, bendTo, slideEnd, moveEnd, reverseArrow } from '../src/core/arrow.js';
import { transform, setCharge, addCharge, stack } from '../src/core/edit.js';
import { renderDoc, bounds, chargeOf } from '../src/core/render.js';
import { toCDXML } from '../importers/chemdraw/write.js';
import { readChemDraw } from '../importers/chemdraw/read.js';
import { addAbbreviations } from '../src/core/abbreviations.js';
import { builtins } from '../src/generated/contents.js';

addAbbreviations(builtins.abbreviations);

const near = (a, b, slack = 0.01) => assert.ok(Math.abs(a - b) < slack, `${a} is not close to ${b}`);
const arrow = (look = {}) => addObject(newDoc(), { type: 'arrow', x1: 100, y1: 100, x2: 200, y2: 100, w: 0.6, ...look });
const at = (x, y) => ({ x, y });

test('a bent arrow is part of a circle through both ends and the middle', () => {
  for (const bend of [5, -30, 50, 120, -200]) {
    const o = arrow({ bend }), c = arrowCurve(o), m = arrowMiddle(o);
    for (const p of [at(o.x1, o.y1), at(o.x2, o.y2), m]) near(Math.hypot(p.x - c.centre.x, p.y - c.centre.y), c.radius);
    near(c.at(0).x, 100); near(c.at(0).y, 100); near(c.at(c.length).x, 200); near(c.at(c.length).y, 100);
    near(m.x, 150); near(m.y, 100 + bend); // positive bends bulge to the right of the direction of travel
  }
});

test('dragging an end follows the line or the circle', () => {
  const line = arrow();
  slideEnd(line, 'p2', at(260, 170));
  near(line.x2, 260); near(line.y2, 100);
  slideEnd(line, 'p1', at(90, 0));
  near(line.x1, 90); near(line.y1, 100);

  for (const bend of [30, -30, 90]) for (const end of ['p1', 'p2']) {
    const o = arrow({ bend }), before = arrowCurve(o), state = {};
    for (let a = 0; a < 2; a += 0.1) { // go round in small steps, at a varying distance from the circle
      const from = end === 'p2' ? before.start + before.turn * before.sweep : before.start, angle = from + before.turn * (end === 'p2' ? a : -a), r = before.radius * (1 + a / 4);
      slideEnd(o, end, at(before.centre.x + r * Math.cos(angle), before.centre.y + r * Math.sin(angle)), state);
      const c = arrowCurve(o);
      near(c.radius, before.radius, 0.05); near(c.centre.x, before.centre.x, 0.05); near(c.centre.y, before.centre.y, 0.05);
      near(c.sweep, Math.min(before.sweep + a, 350 * Math.PI / 180), 0.01);
    }
    assert.deepEqual(end === 'p2' ? [o.x1, o.y1] : [o.x2, o.y2], end === 'p2' ? [100, 100] : [200, 100], 'the other end stays put');
  }
});

test('bending steps by 15 degrees, and a straight arrow stays straight', () => {
  const o = arrow();
  near(bendTo(o, at(150, 149)), Math.PI); near(o.bend, 50);
  assert.equal(bendTo(o, at(150, 101)), 0); near(o.bend, 0);
  bendTo(o, at(150, 63.4), true); near(o.bend, -36.6);
  moveEnd(o, 'p2', at(300, 100)); near(o.bend, -73.2);
});

test('every combination of settings draws', () => {
  const doc = newDoc();
  for (const shaft of SHAFTS) for (const head of HEADS) for (const tail of HEADS) for (const bend of [0, 20, -70]) {
    addObject(doc, { type: 'arrow', x1: 0, y1: 0, x2: 60, y2: 20, w: 0.6, shaft, head, tail, bend, dash: bend > 0, cross: bend < 0, hl: '#ffd43b' });
  }
  assert.doesNotMatch(renderDoc(doc), /NaN|undefined|Infinity/);
  assert.doesNotMatch(renderDoc({ ...doc, objects: { o1: arrow({ x2: 100, bend: 5 }) } }), /NaN|Infinity/, 'even without any length');
});

test('arrows and lines of older files are understood', () => {
  const old = newDoc();
  const kinds = ['forward', 'resonance', 'equilibrium', 'retro', 'dashed', 'failed', 'curved', 'fishhook'];
  kinds.forEach((kind, i) => { old.objects['o' + i] = { id: 'o' + i, type: 'arrow', kind, x1: 0, y1: 0, x2: 60, y2: 0, w: 0.6, bend: i > 5 ? 12 : 0 }; });
  old.objects.o9 = { id: 'o9', type: 'shape', kind: 'line', x1: 0, y1: 0, x2: 60, y2: 0, w: 0.6, dash: true, fill: null };
  const now = Object.values(normalize(old).objects);
  assert.deepEqual(now.map(arrowKind), [...kinds, 'custom']);
  assert.equal(now[7].head, 'right', 'the barb stays on the outside');
  assert.deepEqual([now[8].type, now[8].head, now[8].tail, now[8].dash], ['arrow', 'none', 'none', true]);
  const again = normalize(JSON.parse(JSON.stringify(normalize(old))));
  assert.deepEqual(Object.values(again.objects).map(o => ({ ...o, id: 0 })), now.map(o => ({ ...o, id: 0 })));
});

test('arrows survive a trip through ChemDraw', () => {
  for (const kind of Object.keys(ARROW_KINDS)) for (const bend of [0, 25, -60]) {
    const doc = newDoc(), { curve, ...look } = arrowSpec(kind);
    const o = addObject(doc, { type: 'arrow', ...look, x1: 100, y1: 200, x2: 180, y2: 240, w: 0.6, bend });
    const [back] = Object.values(readChemDraw(new TextEncoder().encode(toCDXML(doc))).doc.objects);
    for (const key of ['shaft', 'head', 'tail', 'dash', 'cross']) assert.equal(back[key], o[key], `${kind} ${bend} ${key}`);
    for (const key of ['x1', 'y1', 'x2', 'y2', 'bend']) near(back[key], o[key], 0.1);
  }
});

test('mirror images and reversing keep half heads on the same side of the curve', () => {
  const doc = newDoc(), o = addObject(doc, { type: 'arrow', ...arrowSpec('fishhook'), x1: 0, y1: 0, x2: 60, y2: 0, w: 0.6, bend: -18 });
  transform(doc, new Set([o.id]), p => ({ x: -p.x, y: p.y }), { mirror: true });
  assert.deepEqual([o.x2, o.bend, o.head], [-60, 18, 'right']);
  const middle = arrowMiddle(o);
  reverseArrow(o);
  near(arrowMiddle(o).x, middle.x); near(arrowMiddle(o).y, middle.y);
  assert.deepEqual([o.x1, o.head], [-60, 'left']);
});

test('charges: plain, circled, and on labels', () => {
  const doc = newDoc(), a = addAtom(doc, 100, 100, { el: 'N' }), b = addAtom(doc, 114, 100);
  addBond(doc, a.id, b.id);
  setCharge(a, 1);
  assert.match(renderDoc(doc), />\+<\/tspan>/);
  a.circled = true;
  assert.doesNotMatch(renderDoc(doc), />\+<\/tspan>/);
  assert.match(renderDoc(doc), /class="charge"><circle/);
  setAtomText(doc, b.id, 'NMe3');
  addCharge(b, 1);
  assert.equal(b.label, 'NMe3+');
  addCharge(b, 1); assert.equal(chargeOf(b), 2);
  addCharge(b, -2); assert.equal(b.label, 'NMe3');
  setCharge(b, 1); b.circled = true;
  const back = Object.values(readChemDraw(new TextEncoder().encode(toCDXML(doc))).doc.atoms);
  assert.deepEqual(back.map(x => [chargeOf(x), x.circled]), [[1, true], [1, true]]);
  assert.equal(normalize(doc).atoms.a1.circled, true);
});

test('front and back', () => {
  const doc = newDoc(), box = (x, props) => addObject(doc, { type: 'shape', kind: 'rect', x1: x, y1: 0, x2: x + 50, y2: 50, w: 1, fill: '#ffffff', ...props });
  const a = addAtom(doc, 20, 20), b = addAtom(doc, 34, 20), c = addAtom(doc, 30, 30), d = addAtom(doc, 44, 30), near1 = box(0), far = box(500);
  addBond(doc, a.id, b.id); addBond(doc, c.id, d.id);
  stack(doc, new Set([a.id]), true);
  assert.deepEqual(Object.keys(doc.atoms), [c.id, d.id, a.id, b.id], 'the molecule moves as a whole');
  assert.equal(near1.back, true); assert.ok(!far.back, 'objects elsewhere stay as they are');
  stack(doc, new Set([near1.id]), true);
  assert.equal(doc.objects[near1.id].back, false); assert.equal(Object.keys(doc.objects).at(-1), near1.id);
  assert.equal(Object.values(normalize(doc).objects).map(o => o.back).join(), 'false,false');
});

test('highlighted objects need more room', () => {
  const doc = newDoc(), o = addObject(doc, { type: 'arrow', ...arrowSpec('forward'), x1: 0, y1: 0, x2: 60, y2: 0, w: 0.6 }), before = bounds(doc);
  o.hl = '#ffd43b';
  assert.ok(bounds(doc)[1] < before[1]);
  assert.match(renderDoc(doc), /class="highlight"/);
});

test('changing the kind of an arrow keeps its bend where that makes sense', () => {
  const o = arrow({ ...arrowSpec('retro'), bend: 20 });
  setArrowKind(o, 'equilibrium'); assert.deepEqual([arrowKind(o), o.bend], ['equilibrium', 20]);
  setArrowKind(o, 'curved'); assert.deepEqual([arrowKind(o), o.bend], ['curved', 20]);
  setArrowKind(o, 'forward'); assert.deepEqual([arrowKind(o), o.bend], ['forward', 0]);
});
