// IUPAC drawing details: bonds from any letter of a label, dotted bonds, aromatic circles, bonds into a ring's middle,
// carbons that must be shown, isotopes and oxidation numbers, R¹, and Clean up's orientation and large rings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readAtomText } from '../src/core/chem.js';
import { newDoc, addAtom, addBond, analyse, normalize, adjacency, setAtomText, problemOf, markRing, centreAtom, findRings } from '../src/core/model.js';
import { cleanUp, extract, insert, straightenChain, spreadAtom } from '../src/core/edit.js';
import { renderDoc, layoutLabel, letterAt, doubleSide } from '../src/core/render.js';

const deg = (p, q) => Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI);
const ring = (d, n, cx = 100, cy = 100, r = 20, rot = 0.17) => {
  const ids = Array.from({ length: n }, (_, i) => addAtom(d, cx + r * Math.cos(rot + i * 2 * Math.PI / n), cy + r * Math.sin(rot + i * 2 * Math.PI / n)).id);
  ids.forEach((id, i) => addBond(d, id, ids[(i + 1) % n], { order: n === 6 && i % 2 === 0 ? 2 : 1 }));
  return ids;
};

test('a label ScienceVG cannot read ends at a bond on its right, and bonds can leave any letter', () => {
  const d = newDoc(), L = addAtom(d, 100, 100), x = addAtom(d, 130, 100);
  setAtomText(d, L.id, 'Linker');
  addBond(d, L.id, x.id);
  const l = layoutLabel(d, d.atoms[L.id], adjacency(d)[L.id]);
  assert.ok(l.boxes.at(-1)[2] < 104 && l.boxes[0][0] < 80, 'right-aligned on the atom');
  const right = addAtom(d, 160, 100), left = addAtom(d, 40, 100);
  d.bonds = {};
  addBond(d, left.id, L.id);
  const r = layoutLabel(d, d.atoms[L.id], adjacency(d)[L.id]).letters[5];
  assert.equal(letterAt(d, r).index, 5);
  addBond(d, L.id, right.id, { pin: { [L.id]: 5 } });
  const n = normalize(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(Object.values(n.bonds).map(b => b.pin && Object.values(b.pin)[0]), [undefined, 5]);
  const copy = new Set(Object.keys(d.atoms)), into = newDoc();
  insert(into, extract(d, copy));
  assert.equal(Object.values(into.bonds).filter(b => b.pin).length, 1);
});

test('dotted bonds, and circles and curves for delocalized bonds', () => {
  const d = newDoc(), a = addAtom(d, 0, 0), b = addAtom(d, 20, 0);
  addBond(d, a.id, b.id, { type: 'dot' });
  assert.match(renderDoc(d), /stroke-dasharray="0 [\d.]+"/);
  const r = ring(d, 6);
  markRing(d, r, { circle: true });
  const svg = renderDoc(d);
  assert.match(svg, /<circle id="r\d+" class="ring-circle"/);
  assert.equal(svg.match(/class="bond bond-plain" data-order="2"[^>]*><path/g).length, 3, 'still double bonds underneath');
  assert.equal((svg.match(/class="bond bond-plain" data-order="2"[^>]*>(<path[^>]*\/>){2}/g) || []).length, 0, 'drawn as single lines');
  assert.equal(Object.values(normalize(JSON.parse(JSON.stringify(d))).rings)[0].circle, true);
});

test('a bond into the middle of a ring: η bonds and substituents at any position', () => {
  const d = newDoc(), r = ring(d, 6), c = centreAtom(d, r), me = addAtom(d, 100, 40);
  addBond(d, me.id, c.id);
  assert.ok(Math.abs(d.atoms[c.id].x - 100) < 1e-6 && Math.abs(d.atoms[c.id].y - 100) < 1e-6);
  assert.deepEqual(analyse(d).f, { C: 7, H: 8 }, 'toluene: the methyl takes the place of one H');
  setAtomText(d, me.id, 'Fe');
  assert.deepEqual(analyse(d).f, { C: 6, H: 6, Fe: 1 }, 'an η bond to a metal takes none');
  assert.doesNotMatch(renderDoc(d), /data-element="C"[^>]*><text/, 'the middle is not drawn');
});

test('carbons a corner cannot show, isotopes, oxidation numbers and R¹', () => {
  const d = newDoc(), o1 = addAtom(d, 0, 0), c = addAtom(d, 20, 0), o2 = addAtom(d, 40, 0);
  addBond(d, o1.id, c.id, { order: 2 });
  addBond(d, c.id, o2.id, { order: 2 });
  assert.ok(layoutLabel(d, d.atoms[c.id], adjacency(d)[c.id]), 'O=C=O shows its C');
  d.style.linearC = 'dot';
  assert.match(renderDoc(d), /carbon-dot/);
  assert.equal(readAtomText('13C').isotope, 13);
  assert.equal(readAtomText('[13C]').brackets, true);
  assert.equal(readAtomText('Fe(III)').ox, 'III');
  assert.equal(readAtomText('Pb^IV').ox, 'IV');
  const r = addAtom(d, 0, 50);
  setAtomText(d, r.id, 'R1');
  assert.equal(problemOf(d.atoms[r.id], []).fix, 'R^1');
  setAtomText(d, r.id, "R'");
  assert.equal(problemOf(d.atoms[r.id], []), null);
});

test('clean up: a lone benzene with upright sides, C=O above the chain, large rings polygon then puckered', () => {
  let d = newDoc();
  ring(d, 6);
  cleanUp(d, null, { odd: false }); // laid out (a tilted regular ring would first only be lined up)
  assert.ok(Object.values(d.bonds).some(b => Math.abs(deg(d.atoms[b.a], d.atoms[b.b])) === 90));
  d = newDoc();
  const ch = Array.from({ length: 6 }, (_, i) => addAtom(d, i * 17, i % 2 ? 9 : 0).id);
  ch.slice(1).forEach((id, i) => addBond(d, ch[i], id));
  const o = addAtom(d, 17, 30);
  setAtomText(d, o.id, 'O');
  addBond(d, ch[1], o.id, { order: 2 });
  cleanUp(d, null);
  assert.ok(d.atoms[o.id].y < d.atoms[ch[1]].y);
  d = newDoc();
  ring(d, 10, 100, 100, 30);
  cleanUp(d, null, { press: 0, odd: false }); // (a regular ring at a tilt would first only be lined up)
  assert.ok(Object.values(d.bonds).some(b => deg(d.atoms[b.a], d.atoms[b.b]) % 30 !== 0), 'a regular decagon');
  cleanUp(d, null, { press: 1, odd: false });
  assert.ok(Object.values(d.bonds).every(b => deg(d.atoms[b.a], d.atoms[b.b]) % 30 === 0), 'puckered: every bond on 30°');
  assert.equal(findRings(d)[0].length, 10);
});

test('clean up keeps each ring system straight in turn, and a fused double bond leans into the busier ring', () => {
  const d = newDoc(), r1 = ring(d, 6, 100, 100, 20, 0.3), r2 = ring(d, 6, 160, 130, 20, 0.7);
  addBond(d, r1[0], r2[3]);
  const refs = new Set([0, 1, 2, 3, 4, 5, 6].map(press => cleanUp(d, null, { press }).ref.slice().sort().join()));
  assert.ok(refs.has([...r1].sort().join()) || refs.has([...r2].sort().join()), 'a ring system is the reference');
  const f = newDoc(), A = Array.from({ length: 6 }, (_, i) => addAtom(f, 100 + 20 * Math.cos(i * Math.PI / 3), 100 + 20 * Math.sin(i * Math.PI / 3)).id);
  A.forEach((id, i) => addBond(f, id, A[(i + 1) % 6], { order: i === 0 || i === 2 ? 2 : 1 }));
  const p1 = addAtom(f, 150, 90), p2 = addAtom(f, 150, 115);
  addBond(f, A[0], p1.id);
  addBond(f, p1.id, p2.id);
  addBond(f, p2.id, A[1]);
  const fusion = Object.values(f.bonds).find(b => b.a === A[0] && b.b === A[1]);
  assert.equal(doubleSide(fusion, f, adjacency(f)), 'r', 'towards the benzene ring');
});

test('compound labels sit under their structure, follow it, and work out their text', async () => {
  const { placeCompounds, nextCompoundNumber } = await import('../src/core/compounds.js');
  const { addObject } = await import('../src/core/model.js');
  const d = newDoc(), r = ring(d, 6), L = d.style.bondLength;
  const label = (kind, text = '') => addObject(d, { type: 'text', text, size: 10, font: 'Arial', align: 'center', x: 0, y: 0, on: r[0], compound: { kind, gap: null } });
  const n = label('number', nextCompoundNumber(d)), f = label('formula');
  placeCompounds(d);
  const bottom = Math.max(...r.map(id => d.atoms[id].y));
  assert.equal(n.text, '1');
  assert.equal(f.text, 'C6H6');
  assert.ok(n.y > bottom + L * 0.4 && n.y < bottom + L * 2.1 && f.y > n.y, 'number, then formula below it');
  assert.ok(Math.abs(n.x - 100) < 1, 'centred');
  const before = JSON.parse(JSON.stringify(d));
  n.y += 100; // dragged far down: kept within two bond lengths
  placeCompounds(d, before);
  assert.ok(n.compound.gap <= L * 2 + 1e-9);
  const me = addAtom(d, 140, 100);
  addBond(d, r[0], me.id);
  placeCompounds(d);
  assert.equal(f.text, 'C7H8', 'the formula follows the structure');
  assert.equal(nextCompoundNumber(d), '2');
});

test('lone pairs and charges go straight up, down, left or right when added, and turn with the atom', async () => {
  const { placeSpots } = await import('../src/core/render.js');
  const { transform } = await import('../src/core/edit.js');
  const d = newDoc(), o = addAtom(d, 0, 0), c = addAtom(d, -20, 0);
  setAtomText(d, o.id, 'O');
  addBond(d, c.id, o.id);
  d.atoms[o.id].lone = 2;
  placeSpots(d, d.atoms[o.id], adjacency(d)[o.id]);
  assert.deepEqual([...d.atoms[o.id].spots].sort((a, b) => a - b), [-90, 90]);
  transform(d, new Set([o.id, c.id]), p => ({ x: -p.y, y: p.x })); // a quarter turn
  assert.deepEqual([...d.atoms[o.id].spots].map(Math.round).sort((a, b) => a - b), [0, 180]);
});

test('the font check flags a caption in another font or size', async () => {
  const { fontProblems, addObject } = await import('../src/core/model.js');
  const d = newDoc(), text = (font, size) => addObject(d, { type: 'text', text: 'x', font, size, x: 0, y: 0, align: 'left' });
  text('Arial', 10); text('Arial', 10); const odd = text('Times New Roman', 10), big = text('Arial', 14);
  assert.deepEqual(fontProblems(d).odd.sort(), [odd.id, big.id].sort());
  big.quiet = true;
  assert.deepEqual(fontProblems(d).odd, [odd.id]);
});

test('clean up goes by the next reference each time: a ring, then a C=O', () => {
  const d = newDoc(), r = ring(d, 6), c = addAtom(d, 140, 100), o = addAtom(d, 150, 80);
  addBond(d, r[0], c.id);
  addBond(d, c.id, o.id, { order: 2 });
  setAtomText(d, o.id, 'O');
  const first = cleanUp(d, null, { press: 0 });
  assert.equal(first.ref.length, 6);
  assert.equal(first.axis.length, 1, 'the ring bond put upright or across');
  const b = first.axis[0], A = d.atoms[d.bonds[b].a], B = d.atoms[d.bonds[b].b];
  assert.ok(Math.abs(A.x - B.x) < 1e-6 || Math.abs(A.y - B.y) < 1e-6);
  let press = 1, ref;
  while ((ref = cleanUp(d, null, { press }).ref).length !== 2) press++;
  assert.deepEqual(ref.sort(), [c.id, o.id].sort());
  assert.ok(Math.abs(d.atoms[c.id].y - d.atoms[o.id].y) < 1e-6, 'the C=O across');
  // the cycle never settles on an end atom: to work around one atom you select it (see the next test)
  for (let p = 0; p < 12; p++) assert.notEqual(cleanUp(d, null, { press: p }).ref.length, 1);
});

test('clean up around one selected atom spreads its bonds and lays out the chains on them', () => {
  const d = newDoc(), c = addAtom(d, 100, 100); // a central carbon with three chains at careless angles
  const arms = [[0.2, 2], [1.1, 3], [2.4, 2]].map(([t, n]) => {
    let from = c.id;
    for (let i = 0; i < n; i++) {
      const a = addAtom(d, 100 + (i + 1) * 14 * Math.cos(t + i * 0.3), 100 + (i + 1) * 14 * Math.sin(t + i * 0.3));
      addBond(d, from, a.id);
      from = a.id;
    }
    return from;
  });
  const marks = spreadAtom(d, c.id);
  assert.deepEqual(marks.ref, [c.id]);
  assert.equal(marks.link.length, 3, 'all three bonds of the centre can move');
  const away = id => Math.atan2(d.atoms[id].y - 100, d.atoms[id].x - 100) * 180 / Math.PI;
  const dirs = Object.values(d.bonds).filter(b => b.a === c.id || b.b === c.id).map(b => away(b.a === c.id ? b.b : b.a)).sort((p, q) => p - q);
  for (let i = 0; i < 3; i++) { // 120° apart, and every one on a multiple of 15°
    const gap = ((dirs[(i + 1) % 3] - dirs[i] + 360) % 360);
    assert.ok(Math.abs(gap - 120) < 1e-6, `bonds 120° apart, not ${gap}`);
    assert.ok(Math.abs(dirs[i] / 15 - Math.round(dirs[i] / 15)) < 1e-6);
  }
  for (const end of arms) { // the chains beyond follow the 30° directions too
    const t = away(end);
    assert.ok(Object.keys(d.atoms).length === 8 && Number.isFinite(t));
  }
  const steps = Object.values(d.bonds).map(b => Math.atan2(d.atoms[b.b].y - d.atoms[b.a].y, d.atoms[b.b].x - d.atoms[b.a].x) * 12 / Math.PI);
  for (const s of steps) assert.ok(Math.abs(s - Math.round(s)) < 1e-6, 'every bond on a multiple of 15°');
  assert.equal(spreadAtom(d, arms[0]), null, 'an end atom has nothing to spread');
});

test('straightening keeps the drawing: a ring bond goes upright or across, odd side chains turn to 30° steps', () => {
  const d = newDoc(), r = ring(d, 6, 100, 100, 14.4, 0.37), a = addAtom(d, 0, 0), b = addAtom(d, 0, 0);
  const u = d.atoms[r[0]], t = 0.37 + 0.2; // a chain leaving at an odd angle
  Object.assign(a, { x: u.x + 14.4 * Math.cos(t), y: u.y + 14.4 * Math.sin(t) });
  Object.assign(b, { x: a.x + 14.4 * Math.cos(t - 1), y: a.y + 14.4 * Math.sin(t - 1) });
  addBond(d, r[0], a.id);
  addBond(d, a.id, b.id);
  const ab = Math.hypot(b.x - a.x, b.y - a.y), lined = cleanUp(d, null, {});
  assert.ok(lined.odd && !lined.link.length, 'a tilted ring: first only lined up');
  const marks = cleanUp(d, null, { press: 1, odd: true });
  const angle = (p, q) => Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
  const axis = d.bonds[marks.axis[0]];
  assert.ok(Math.abs(angle(d.atoms[axis.a], d.atoms[axis.b]) % 90) < 1e-6 || Math.abs(Math.abs(angle(d.atoms[axis.a], d.atoms[axis.b]) % 90) - 90) < 1e-6);
  const link = angle(d.atoms[r[0]], d.atoms[a.id]);
  assert.ok(Math.abs(link / 30 - Math.round(link / 30)) < 1e-6, 'the side chain on a 30° step');
  assert.ok(Math.abs(Math.hypot(d.atoms[b.id].x - d.atoms[a.id].x, d.atoms[b.id].y - d.atoms[a.id].y) - ab) < 1e-6, 'the chain itself unchanged');
  assert.equal(marks.link.length, 1);
  assert.ok(marks.chain.includes(b.id));
});

test('clean up from one selected bond, and a selected chain put at good angles with the rest kept', () => {
  const d = newDoc(), r = ring(d, 6, 100, 100, 14.4);
  let prev = r[0];
  const chain = [];
  for (let i = 0; i < 3; i++) { const a = addAtom(d, d.atoms[prev].x + 14.4 * Math.cos(0.3 + i), d.atoms[prev].y + 14.4 * Math.sin(0.5 * i + 0.2)); addBond(d, prev, a.id); chain.push(a.id); prev = a.id; }
  const ringAt = r.map(id => ({ ...d.atoms[id] }));
  const marks = straightenChain(d, new Set(chain));
  assert.ok(marks.chain.length === 3);
  r.forEach((id, i) => assert.equal(d.atoms[id].x, ringAt[i].x), 'the ring stays');
  const deg2 = (p, q) => Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
  const t1 = deg2(d.atoms[r[0]], d.atoms[chain[0]]);
  assert.ok(Math.abs(t1 / 30 - Math.round(t1 / 30)) < 1e-6, 'first bond on 30°');
  const turnAt = (p, q, s) => Math.abs(((deg2(q, s) - deg2(p, q)) % 360 + 540) % 360 - 180);
  assert.ok(Math.abs(turnAt(d.atoms[r[0]], d.atoms[chain[0]], d.atoms[chain[1]]) - 60) < 1e-6, 'zig-zag');
  const one = Object.values(d.bonds).find(b => b.a === chain[0] && b.b === chain[1]);
  const res = cleanUp(d, null, { refBond: [one.a, one.b] });
  const t = deg2(d.atoms[one.a], d.atoms[one.b]);
  assert.ok(Math.abs(t / 90 - Math.round(t / 90)) < 1e-6, 'the selected bond across or upright');
  assert.deepEqual(res.axis, [one.id]);
});

test('import from text: the format is guessed, and SMILES are drawn with their rings', async () => {
  const { guessFormat, smilesDoc } = await import('../plugins/import-text.js');
  assert.equal(guessFormat('CCCCCCC12C(C1)C4=C3C2=CC=CC3=CC=C4'), 'smiles');
  assert.equal(guessFormat('InChI=1S/CH4/h1H4'), 'inchi');
  assert.equal(guessFormat('67-64-1'), 'name');
  assert.equal(guessFormat('acetic acid'), 'name');
  const core = { model: await import('../src/core/model.js'), edit: await import('../src/core/edit.js'), smiles: await import('../src/core/smiles.js'), abbreviations: await import('../src/core/abbreviations.js') };
  const d = smilesDoc({ core }, 'CCCCCCC12C(C1)C4=C3C2=CC=CC3=CC=C4');
  assert.equal(Object.keys(d.atoms).length, 19);
  assert.equal(core.model.findRings(d).length, 4);
  assert.equal(Object.keys(smilesDoc({ core }, 'CCO.c1ccccc1').atoms).length, 9);
});
