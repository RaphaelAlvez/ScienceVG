import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLabel, readAtomText, hillText, orientUnits } from '../src/core/chem.js';
import { newDoc, addAtom, addBond, analyse, normalize, adjacency, ringsWithin, fillRing, pruneRings } from '../src/core/model.js';
import { addRing, extract, insert } from '../src/core/edit.js';
import { renderDoc, textRuns, layoutLabel } from '../src/core/render.js';
import { builtins } from '../src/generated/contents.js';
import { addAbbreviations } from '../src/core/abbreviations.js';

addAbbreviations(builtins.abbreviations);

const ring = (d, orders, els = []) => {
  const a = orders.map((_, i) => addAtom(d, 100 + 14.4 * Math.cos(i * Math.PI / 3), 100 + 14.4 * Math.sin(i * Math.PI / 3), { el: els[i] || 'C' }));
  orders.forEach((o, i) => addBond(d, a[i].id, a[(i + 1) % a.length].id, { order: o }));
  return a;
};
const label = (text, dx) => { // label of an atom with one neighbour at dx
  const d = newDoc(), a = addAtom(d, 0, 0, readAtomText(text)), b = addAtom(d, dx, 0); addBond(d, a.id, b.id);
  return layoutLabel(d, a, adjacency(d)[a.id]).runs.map(r => r.t).join('');
};

test('formula and mass', () => {
  let d = newDoc(); ring(d, [2, 1, 2, 1, 2, 1]);
  let r = analyse(d); assert.equal(hillText(r.f), 'C6H6'); assert.ok(Math.abs(r.mw - 78.114) < 0.01); assert.ok(Math.abs(r.exact - 78.04695) < 1e-4);
  d = newDoc(); ring(d, [2, 1, 2, 1, 2, 1], ['N']); assert.equal(hillText(analyse(d).f), 'C5H5N');
  d = newDoc(); const a = addAtom(d, 0, 0, { el: 'N', charge: 1 }); assert.equal(hillText(analyse(d).f), 'H4N'); a.charge = 0; assert.equal(hillText(analyse(d).f), 'H3N');
});
test('labels', () => {
  assert.equal(hillText(parseLabel('CO2Me').f), 'C2H3O2');
  assert.equal(hillText(parseLabel('N(CH3)2').f), 'C2H6N');
  assert.equal(hillText(parseLabel('NHBoc').f), 'C5H10NO2');
  assert.equal(parseLabel('R').f, null);
  assert.equal(parseLabel('Fe2+').charge, 2);
  assert.deepEqual([readAtomText('NH3+').el, readAtomText('NH3+').charge], ['N', 1]);
  assert.equal(readAtomText('NH3+').h, 3); assert.equal(readAtomText('O-').charge, -1); assert.equal(readAtomText('H3N+').h, 3);
  assert.equal(readAtomText('OMe').el, '*');
  assert.equal(orientUnits(parseLabel('HO2C').units)[0].text, 'C');
});
test('labels flip away from their bond', () => {
  assert.equal(label('CO2H', -14), 'CO2H'); assert.equal(label('CO2H', 14), 'HO2C');
  assert.equal(label('OMe', 14), 'MeO'); assert.equal(label('NO2', 14), 'O2N'); assert.equal(label('N', 14), 'H2N'); assert.equal(label('N', -14), 'NH2');
});
test('caption formatting', () => {
  const t = s => textRuns(s, true).map(r => (r.k ? `<${r.k}:${r.t}>` : r.t)).join('');
  assert.equal(t('H2O, 25 C'), 'H<sub:2>O, 25 C'); assert.equal(t('K2CO3'), 'K<sub:2>CO<sub:3>'); assert.equal(t('NH4+'), 'NH<sub:4><sup:+>'); assert.equal(t('step 2'), 'step 2');
});
test('rendered markup is well formed and escaped; loaded files are sanitised', () => {
  const d = newDoc(); ring(d, [2, 1, 2, 1, 2, 1]); addAtom(d, 10, 10, { el: '*', label: '<b>&' });
  const s = renderDoc(d); assert.ok(!/NaN|undefined|<b>/.test(s)); assert.ok(s.includes('data-formula="C6H6"'));
  const bad = JSON.parse(JSON.stringify(d)); Object.values(bad.atoms)[0].color = '"/><script>'; Object.values(bad.atoms)[1].x = 'zz';
  assert.ok(!renderDoc(normalize(bad)).includes('script'));
  assert.throws(() => normalize({}));
});
test('rings, fills and highlights', () => {
  const d = newDoc(), hex = { n: 6, aromatic: true }, all = x => new Set(Object.keys(x.atoms));
  addRing(d, hex, { at: { x: 100, y: 100 } }); addRing(d, hex, { bond: Object.keys(d.bonds)[1] });
  assert.deepEqual(ringsWithin(d, all(d)).map(r => r.length), [6, 6]);
  const c = newDoc(); addRing(c, { n: 6 }, { at: { x: 100, y: 100 } }); // coronene: the centre ring only borders other rings
  for (const b of Object.keys(c.bonds)) addRing(c, { n: 6 }, { bond: b });
  assert.equal(Object.keys(c.atoms).length, 24); assert.equal(ringsWithin(c, all(c)).length, 7);
  ringsWithin(d, all(d)).forEach(r => fillRing(d, r, '#ffd43b'));
  Object.values(d.atoms)[0].hl = '#ff8787'; Object.values(d.bonds)[0].hl = '#ff8787';
  const back = normalize(JSON.parse(JSON.stringify(d))), s = renderDoc(back);
  assert.equal(s.match(/class="ring-fill"/g).length, 2); assert.equal(s.match(/class="highlight"/g).length, 4); assert.ok(!/NaN|undefined/.test(s));
  insert(d, extract(d, all(d)), 200, 0); assert.equal(Object.keys(d.rings).length, 4);
  delete d.bonds[Object.keys(d.bonds)[0]]; pruneRings(d); assert.equal(Object.keys(d.rings).length, 3);
  const old = JSON.parse(JSON.stringify(d)); delete old.rings; assert.doesNotThrow(() => renderDoc(normalize(old)));
});

test('a bond drawn over another leaves a gap in it', async () => {
  const { crossings } = await import('../src/core/render.js');
  const { toCDXML } = await import('../importers/chemdraw/write.js');
  const d = newDoc(), a = addAtom(d, 0, 0), b = addAtom(d, 0, 20), under = addBond(d, a.id, b.id, { order: 2 });
  const top = addBond(d, addAtom(d, -10, 10).id, addAtom(d, 10, 10).id);
  assert.deepEqual([...crossings(d)].map(([k, v]) => [k, v.map(q => q.id)]), [[under.id, [top.id]]]);
  const svg = renderDoc(d), drawn = svg.match(new RegExp(`<g id="${under.id}"[^]*?</g>`))[0];
  assert.equal((drawn.match(/M/g) || []).length, 4, 'both lines of the double bond are cut in two');
  assert.match(toCDXML(d), /CrossingBonds/);
  // bonds that only meet at an atom do not cross
  const e = newDoc(), c = addAtom(e, 0, 0);
  addBond(e, c.id, addAtom(e, 10, 0).id); addBond(e, c.id, addAtom(e, 0, 10).id);
  assert.equal(crossings(e).size, 0);
});
