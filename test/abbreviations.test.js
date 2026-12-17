// Checks every file in abbreviations/, and expanding and shortening in general.
import test from 'node:test';
import assert from 'node:assert/strict';
import { builtins } from '../src/generated/contents.js';
import { addAbbreviations, addAbbreviation, expandAtom, selectedFragment, findAbbreviation, contractAtoms, labelToSmiles } from '../src/core/abbreviations.js';
import { parseSmiles, parseFragment, smilesFormula, writeSmiles } from '../src/core/smiles.js';
import { parseLabel, hillText } from '../src/core/chem.js';
import { newDoc, addAtom, addBond, setAtomText, analyse, normalize } from '../src/core/model.js';

addAbbreviations(builtins.abbreviations);

/** A methyl group with the label attached to it. */
function labelled(label) {
  const doc = newDoc(), methyl = addAtom(doc, 100, 100), atom = addAtom(doc, 112.5, 92.8);
  addBond(doc, methyl.id, atom.id);
  setAtomText(doc, atom.id, label);
  return { doc, id: atom.id };
}
const formula = (doc, ids) => hillText(analyse(doc, ids).f);

for (const { name } of builtins.abbreviations) {
  test(`abbreviation ${name}`, () => {
    const { doc, id } = labelled(name), before = formula(doc);
    const ids = expandAtom(doc, id);
    assert.ok(ids, 'it can be expanded');
    assert.equal(formula(doc), before, 'the formula stays the same');
    const bonds = Object.values(doc.bonds).map(b => [doc.atoms[b.a], doc.atoms[b.b]]);
    for (const [a, b] of bonds) assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 14.4) < 0.3, 'bonds have the normal length');
    const atoms = ids.map(i => doc.atoms[i]);
    atoms.forEach((a, i) => atoms.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 8, 'atoms do not overlap')));

    const { graph, root, error } = selectedFragment(doc, ids);
    assert.equal(error, undefined);
    assert.equal(findAbbreviation(graph)?.name, name, 'it is recognised again (no second file has the same structure)');
    contractAtoms(doc, ids, root, name);
    assert.equal(Object.keys(doc.atoms).length, 2);
    assert.equal(formula(doc), before);
  });
}

test('combined labels expand', () => {
  for (const label of ['OTBS', 'NHBoc', 'BocHN', 'CO2tBu', 'CONH2', 'CH2OMe', 'SO2Me', 'SiMe3', 'NMe2', 'MeO2C', 'PPh2']) {
    const { doc, id } = labelled(label), before = formula(doc);
    assert.ok(expandAtom(doc, id), label);
    assert.equal(formula(doc), before, label);
  }
  for (const label of ['R', 'Ar', 'NHR', 'Xyz9']) assert.equal(labelToSmiles(label), null, label);
});

test('a benzene ring is recognised with its double bonds either way round', () => {
  const { doc, id } = labelled('Ph'), ids = expandAtom(doc, id);
  for (const b of Object.values(doc.bonds)) if (ids.includes(b.a) && ids.includes(b.b)) b.order = 3 - b.order;
  assert.equal(findAbbreviation(selectedFragment(doc, ids).graph).name, 'Ph');
});

test('parts that cannot be shortened are explained', () => {
  const { doc, id } = labelled('Bn'), ids = expandAtom(doc, id);
  assert.match(selectedFragment(doc, []).error, /Select the atoms/);
  assert.match(selectedFragment(doc, ids.slice(2, 4)).error, /one single bond/);
  Object.values(doc.bonds)[1].type = 'wedge';
  assert.match(selectedFragment(doc, ids).error, /stereo/);
});

test('your own abbreviations travel inside the drawing', () => {
  const { doc, id } = labelled('CH2CH2OH'), before = formula(doc), ids = expandAtom(doc, id), { graph, root } = selectedFragment(doc, ids);
  contractAtoms(doc, ids, root, 'Hye', writeSmiles(graph));
  const copy = normalize(JSON.parse(JSON.stringify(doc))); // as if opened on another computer, where Hye is unknown
  assert.equal(formula(copy), before);
  const label = Object.values(copy.atoms).find(a => a.label);
  assert.equal(expandAtom(copy, label.id).length, 3);
  assert.equal(formula(copy), before);
});

test('SMILES', () => {
  assert.equal(parseSmiles('c1ccccc1').bonds.length, 6);
  assert.equal(hillText(smilesFormula('*C(=O)OC(C)(C)C')), 'C5H9O2');
  assert.equal(hillText(smilesFormula('*c1ccc[nH]1')), 'C4H4N');
  for (const { smiles } of builtins.abbreviations.filter(a => !/c/.test(a.smiles))) { // writing and reading back
    assert.deepEqual(smilesFormula(writeSmiles(parseFragment(smiles))), smilesFormula(smiles));
  }
  for (const bad of ['', 'C(', 'C1CC', 'Cq', '[Xx]']) assert.throws(() => parseSmiles(bad));
  for (const bad of ['CC', '*C*', '*']) assert.throws(() => parseFragment(bad));
  assert.throws(() => addAbbreviation({ name: 'bad name', smiles: '*C' }));
  assert.equal(parseLabel('CN').units.length, 2, 'CN keeps reading as C and N');
});
