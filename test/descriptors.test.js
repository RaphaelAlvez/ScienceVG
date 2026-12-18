// SMILES, Molfile and formula of drawn structures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addAtom, addBond } from '../src/core/model.js';
import { chemicalPart, toSmiles, toMolfile, formulaOf } from '../src/core/descriptors.js';
import { addAbbreviations } from '../src/core/abbreviations.js';
import { builtins } from '../src/generated/contents.js';

addAbbreviations(builtins.abbreviations);

const L = 14.4, c30 = L * Math.cos(Math.PI / 6), s30 = L / 2;
/** A zig-zag chain of `els` along x. */
function chain(doc, els, orders = []) {
  const ids = els.map((el, i) => addAtom(doc, i * c30, i % 2 ? -s30 : 0, el === 'C' ? {} : { el }).id);
  for (let i = 1; i < ids.length; i++) addBond(doc, ids[i - 1], ids[i], { order: orders[i - 1] || 1 });
  return ids;
}
const smiles = doc => toSmiles(chemicalPart(doc).part);

test('SMILES of simple molecules', () => {
  let d = newDoc(); chain(d, ['C', 'C', 'O']);
  assert.equal(smiles(d), 'CCO');
  // benzene: a ring closure
  d = newDoc();
  const ring = [...Array(6).keys()].map(i => addAtom(d, L * Math.cos(i * Math.PI / 3), L * Math.sin(i * Math.PI / 3)).id);
  ring.forEach((id, i) => addBond(d, id, ring[(i + 1) % 6], { order: i % 2 ? 1 : 2 }));
  assert.equal(smiles(d), 'C1=CC=CC=C1');
  // charges, isotopes and other elements go in brackets
  d = newDoc(); const n = addAtom(d, 0, 0, { el: 'N', charge: 1 }); addBond(d, n.id, addAtom(d, L, 0).id);
  addAtom(d, 50, 50, { el: 'Na', charge: 1 }); addAtom(d, 80, 50, { el: 'Cl', charge: -1 });
  assert.equal(smiles(d), 'C[NH3+].[Na+].[Cl-]');
  d = newDoc(); addAtom(d, 0, 0, { isotope: 13 });
  assert.equal(smiles(d), '[13CH4]');
});

test('SMILES: groups are drawn out first', () => {
  const d = newDoc(), c = addAtom(d, 0, 0), g = addAtom(d, L, 0, { el: '*', label: 'CO2Me' });
  addBond(d, c.id, g.id);
  assert.equal(smiles(d), 'CC(=O)OC');
  const bad = newDoc(); addAtom(bad, 0, 0, { el: '*', label: 'Xyzzy' });
  assert.match(chemicalPart(bad).error, /Xyzzy/);
});

test('SMILES: double bond geometry', () => {
  // trans-but-2-ene drawn as a zig-zag; cis drawn as a U
  let d = newDoc(); chain(d, ['C', 'C', 'C', 'C'], [1, 2, 1]);
  assert.match(smiles(d), /^C\/C=C\/C$|^C\\C=C\\C$/);
  d = newDoc();
  const p = [[0, 0], [s30, -c30], [s30 + L, -c30], [2 * s30 + L, 0]].map(([x, y]) => addAtom(d, x, y).id);
  addBond(d, p[0], p[1]); addBond(d, p[1], p[2], { order: 2 }); addBond(d, p[2], p[3]);
  assert.match(smiles(d), /^C\/C=C\\C$|^C\\C=C\/C$/);
});

test('SMILES: wedges give the stereocentre', () => {
  // L-alanine, drawn as usual: N on the left, COOH on the right, CH3 on a wedge pointing up
  const d = newDoc(), ca = addAtom(d, 0, 0), n = addAtom(d, -c30, s30, { el: 'N' }), co = addAtom(d, c30, s30), me = addAtom(d, 0, -L);
  const o1 = addAtom(d, c30, s30 + L, { el: 'O' }), o2 = addAtom(d, 2 * c30, 0, { el: 'O' });
  addBond(d, ca.id, n.id); addBond(d, ca.id, co.id); addBond(d, co.id, o1.id, { order: 2 }); addBond(d, co.id, o2.id);
  const w = addBond(d, ca.id, me.id, { type: 'wedge' });
  const one = smiles(d);
  w.type = 'hash';
  const other = smiles(d);
  assert.equal(one, 'C[C@H](N)C(=O)O'); // the same as N[C@@H](C)C(=O)O: (S)-alanine
  assert.equal(other, 'C[C@@H](N)C(=O)O');
});

test('Molfile and formula', () => {
  const d = newDoc(); chain(d, ['C', 'C', 'O']);
  const mol = toMolfile(chemicalPart(d).part);
  assert.match(mol, /\n {2}3 {2}2 {2}0/);
  assert.match(mol, /M {2}END$/);
  const f = formulaOf(d);
  assert.equal(f.formula, 'C2H6O');
  assert.ok(Math.abs(f.weight - 46.07) < 0.01);
});
