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

test('clean up: a carbon with four branches has its main chain at 120° and the two smaller branches 60° apart', async () => {
  const { cleanUp, fourBondAngles } = await import('../src/core/edit.js');
  const { adjacency } = await import('../src/core/model.js');
  const doc = newDoc(), L = doc.style.bondLength, c = addAtom(doc, 100, 100);
  const arm = (dx, dy, n) => { let prev = c; const out = []; for (let i = 1; i <= n; i++) { const a = addAtom(doc, 100 + dx * L * i, 100 + dy * L * i + (i % 2) * 3); addBond(doc, prev.id, a.id); out.push(a); prev = a; } return out; };
  const [left] = arm(-1, 0, 3), [right] = arm(1, 0, 4), [up] = arm(0, -1, 1), [down] = arm(0, 1, 1); // drawn as a cross
  cleanUp(doc);
  const angle = (p, q) => { const t = Math.abs(Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x)) * 180 / Math.PI; return Math.round(t > 180 ? 360 - t : t); };
  const close = (got, want) => assert.ok(Math.abs(got - want) <= 3, `${got}° is not ${want}°`);
  close(angle(left, right), 120);
  close(angle(up, down), 60);
  close(angle(left, up) + angle(right, up) + angle(left, down) + angle(right, down), 90 + 90 + 150 + 150);
  // the small branches are on the side away from the main chain
  const mid = { x: (left.x + right.x) / 2 - c.x, y: (left.y + right.y) / 2 - c.y }, small = { x: (up.x + down.x) / 2 - c.x, y: (up.y + down.y) / 2 - c.y };
  assert.ok(mid.x * small.x + mid.y * small.y < 0);
  // in a ring, the usual angles stay
  const ring = newDoc(), r = [0, 1, 2, 3, 4, 5].map(i => addAtom(ring, Math.cos(i * Math.PI / 3) * 14, Math.sin(i * Math.PI / 3) * 14));
  r.forEach((a, i) => addBond(ring, a.id, r[(i + 1) % 6].id));
  const m1 = addAtom(ring, 30, -5), m2 = addAtom(ring, 30, 5);
  addBond(ring, r[0].id, m1.id); addBond(ring, r[0].id, m2.id);
  const adj = adjacency(ring);
  assert.equal(fourBondAngles(r[0], adj[r[0].id], adj), null);
});

test('join atoms: two fragments become one molecule, or a chain closes into a ring', async () => {
  const { joinAtoms } = await import('../src/core/edit.js');
  const { components } = await import('../src/core/model.js');
  // a long chain and a short one: the short one moves
  const doc = newDoc(), chain = [0, 1, 2, 3].map(i => addAtom(doc, i * 20, 0));
  chain.slice(1).forEach((a, i) => addBond(doc, chain[i].id, a.id));
  const s1 = addAtom(doc, 200, 200), s2 = addAtom(doc, 220, 200, { el: 'O' });
  addBond(doc, s1.id, s2.id);
  assert.equal(joinAtoms(doc, s1.id, chain[3].id), null);
  assert.equal(components(doc).length, 1);
  assert.equal(Object.keys(doc.atoms).length, 5);
  assert.deepEqual([doc.atoms[chain[3].id].x, doc.atoms[chain[3].id].y], [60, 0]); // the long chain stayed
  assert.deepEqual([doc.atoms[s2.id].x, doc.atoms[s2.id].y], [80, 0]);
  // the ends of a five-atom chain close into a ring of four
  const ring = newDoc(), r = [0, 1, 2, 3, 4].map(i => addAtom(ring, i * 20, i % 2 * 10));
  r.slice(1).forEach((a, i) => addBond(ring, r[i].id, a.id));
  joinAtoms(ring, r[0].id, r[4].id);
  assert.equal(Object.keys(ring.atoms).length, 4);
  assert.equal(Object.keys(ring.bonds).length, 4);
  // bonded atoms are refused, and nothing changes
  assert.match(joinAtoms(ring, r[1].id, r[2].id), /bonded/);
  assert.equal(Object.keys(ring.atoms).length, 4);
});

test('clean up: triple bonds and cumulated double bonds come out straight', async () => {
  const { cleanUp } = await import('../src/core/edit.js');
  const turn = (a, b, c) => { const t = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * 180 / Math.PI; return t > 180 ? 360 - t : t; };
  for (const order of [i => (i % 2 ? 1 : 3), () => 2]) {
    const doc = newDoc(), L = doc.style.bondLength, A = [];
    for (let i = 0; i < 9; i++) A.push(addAtom(doc, i * L * 0.87, (i % 2) * L * 0.5)); // drawn as a zig-zag
    for (let i = 0; i < 8; i++) addBond(doc, A[i].id, A[i + 1].id, { order: order(i) });
    cleanUp(doc);
    for (let i = 1; i < 8; i++) assert.ok(turn(A[i - 1], A[i], A[i + 1]) > 179.5, `atom ${i} is at ${turn(A[i - 1], A[i], A[i + 1])}°`);
    for (let i = 0; i < 8; i++) assert.ok(Math.abs(Math.hypot(A[i + 1].x - A[i].x, A[i + 1].y - A[i].y) - L) < L * 0.02);
  }
});

test('clean up: long chains become an exact zig-zag, whatever shape they were drawn in', async () => {
  const { cleanUp } = await import('../src/core/edit.js');
  const turn = (a, b, c) => { let t = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x); return Math.atan2(Math.sin(t), Math.cos(t)) * 180 / Math.PI; };
  const shapes = { line: i => [i, 0], curve: i => [Math.cos(i / 9) * 8, Math.sin(i / 9) * 8], zigzag: i => [i * 0.87, (i % 2) * 0.5] };
  for (const [name, shape] of Object.entries(shapes)) {
    const doc = newDoc(), L = doc.style.bondLength, A = [];
    for (let i = 0; i < 30; i++) { const [x, y] = shape(i); A.push(addAtom(doc, x * L, y * L)); }
    for (let i = 0; i < 29; i++) addBond(doc, A[i].id, A[i + 1].id);
    cleanUp(doc);
    for (let i = 1; i < 29; i++) {
      const t = turn(A[i - 1], A[i], A[i + 1]), before = turn(A[Math.max(0, i - 2)], A[Math.max(1, i - 1)], A[i]);
      assert.ok(Math.abs(Math.abs(t) - 60) < 0.5, `${name}: atom ${i} turns ${t}°`);
      if (i > 1) assert.ok(Math.sign(t) !== Math.sign(before), `${name}: atom ${i} does not zig-zag`);
    }
    for (let i = 0; i < 29; i++) assert.ok(Math.abs(Math.hypot(A[i + 1].x - A[i].x, A[i + 1].y - A[i].y) - L) < L * 0.005, `${name}: bond ${i}`);
  }
});

test('breaking a bond makes two radicals', async () => {
  const { breakBond } = await import('../tools/homolysis.js');
  const { components } = await import('../src/core/model.js');
  const doc = newDoc(), a = addAtom(doc, 0, 0, { el: 'O' }), b = addAtom(doc, 20, 0, { el: 'O' }), c = addAtom(doc, 40, 0);
  const ab = addBond(doc, a.id, b.id), bc = addBond(doc, b.id, c.id, { order: 2 });
  breakBond(doc, bc.id); // the double bond becomes single
  assert.equal(doc.bonds[bc.id].order, 1);
  assert.equal(doc.atoms[c.id].radical, 1);
  breakBond(doc, ab.id); // a peroxide-like O–O bond goes, and nothing moves
  assert.ok(!doc.bonds[ab.id]);
  assert.equal(components(doc).length, 2);
  assert.deepEqual([doc.atoms[a.id].radical, doc.atoms[b.id].radical], [1, 2]);
  assert.deepEqual([doc.atoms[a.id].x, doc.atoms[b.id].x], [0, 20]);
});

test('clean up: rings become exact, and bonds out of rings follow the IUPAC directions', async () => {
  const { cleanUp } = await import('../src/core/edit.js');
  const L = 14.4, wobble = [1.5, -1, 0.8, -1.7, 1.2, -0.4, 0.9];
  const ring = (d, n, cx, cy, r0) => {
    const rad = L / (2 * Math.sin(Math.PI / n));
    const ids = [...Array(n).keys()].map(i => addAtom(d, cx + rad * Math.cos(r0 + i * 2 * Math.PI / n) + wobble[i], cy + rad * Math.sin(r0 + i * 2 * Math.PI / n) - wobble[i + 1]).id);
    ids.forEach((id, i) => addBond(d, id, ids[(i + 1) % n]));
    return ids;
  };
  const deg = (d, b) => Math.atan2(d.atoms[b.b].y - d.atoms[b.a].y, d.atoms[b.b].x - d.atoms[b.a].x) * 180 / Math.PI;
  const onStep = t => Math.abs(t / 15 - Math.round(t / 15)) < 1e-6;
  // a hexagon with a sloppy side chain: every bond on a 15° direction, all bonds of the same length
  let d = newDoc(), r = ring(d, 6, 100, 100, 0.2), m = addAtom(d, 125, 92);
  addBond(d, r[0], m.id);
  let last = m.id;
  for (const [x, y] of [[140, 105], [152, 90], [168, 100]]) { const a = addAtom(d, x, y); addBond(d, last, a.id); last = a.id; }
  cleanUp(d);
  for (const b of Object.values(d.bonds)) {
    assert.ok(onStep(deg(d, b)), `bond at ${deg(d, b)}°`);
    assert.ok(Math.abs(Math.hypot(d.atoms[b.b].x - d.atoms[b.a].x, d.atoms[b.b].y - d.atoms[b.a].y) - L) < 1e-6);
  }
  // a pentagon: its substituent bisects the outside angle, then snaps onto the nearest 15° direction
  d = newDoc(); r = ring(d, 5, 100, 100, 0.3);
  const sub = addBond(d, r[0], addAtom(d, 125, 95).id);
  cleanUp(d);
  assert.ok(onStep(deg(d, sub)));
  // two substituents on one ring atom: 60° apart (GR-4.2.3)
  d = newDoc(); r = ring(d, 6, 100, 100, 0.1);
  const [s1, s2] = [[128, 92], [126, 115]].map(([x, y]) => addBond(d, r[0], addAtom(d, x, y).id));
  cleanUp(d);
  assert.ok(Math.abs(Math.abs(deg(d, s1) - deg(d, s2)) - 60) < 1e-6);
  cleanUp(d, null, { ringPairs60: false }); // or spread evenly over the outside angle
  assert.ok(Math.abs(Math.abs(deg(d, s1) - deg(d, s2)) - 80) < 1e-6);
});
