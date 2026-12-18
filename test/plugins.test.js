// The HRMS, TLC and PubChem plugins: their calculations, without the window or the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENT_ISOTOPES, IONS, parseFormula, simulate, finePattern, formulaText, reportLine } from '../plugins/hrms.js';
import { parseSpots, plateObjects, addPlate, tidyPlates } from '../plugins/tlc.js';
import { newDoc, addObject, addAtom, addBond, normalize } from '../src/core/model.js';
import { monoMass } from '../src/core/chem.js';

const ion = id => IONS.find(i => i.id === id);
const near = (a, b, slack) => assert.ok(Math.abs(a - b) <= slack, `${a} is not within ${slack} of ${b}`);

test('isotope table: abundances add up, and masses agree with the rest of the program', () => {
  for (const [el, isotopes] of Object.entries(ELEMENT_ISOTOPES)) {
    near(isotopes.reduce((s, i) => s + i.p, 0), 1, 2e-3);
    for (const i of isotopes) near(i.m, i.a, 0.1); // a typo in a mass would show here
  }
  for (const el of ['H', 'C', 'N', 'O', 'F', 'P', 'S', 'Cl', 'Br', 'I', 'Na', 'K', 'Si', 'B', 'Pd', 'Pt', 'Ru', 'Fe', 'Cu']) near(ELEMENT_ISOTOPES[el][0].m, monoMass(el), 1e-5);
});

test('formulas', () => {
  assert.deepEqual(parseFormula('C10H14NO'), { C: 10, H: 14, N: 1, O: 1 });
  assert.deepEqual(parseFormula('(CH3)3SiCl'), { C: 3, H: 9, Si: 1, Cl: 1 });
  assert.deepEqual(parseFormula('CuSO4·5H2O'), { Cu: 1, S: 1, O: 9, H: 10 });
  assert.equal(formulaText(parseFormula('OHC2H3')), 'C2H4O');
  assert.throws(() => parseFormula('C6H5Xx'), /not an element/);
  assert.throws(() => parseFormula('C6(H5'), /not closed/);
});

test('known ions', () => {
  near(simulate(parseFormula('C8H10N4O2'), ion('M+H')).mz, 195.0877, 5e-5);  // caffeine
  near(simulate(parseFormula('C8H10N4O2'), ion('M+Na')).mz, 217.0696, 5e-5);
  near(simulate(parseFormula('C6H12O6'), ion('M-H')).mz, 179.0561, 5e-5);    // glucose
  near(simulate(parseFormula('C8H10N4O2'), ion('neutral')).mz, 194.0804, 5e-5);
  near(simulate(parseFormula('C8H10N4O2'), ion('M+2H')).mz, 98.0475, 5e-5);
  assert.equal(reportLine(simulate(parseFormula('C8H10N4O2'), ion('M+H')), ion('M+H'), '195.0880', true), 'HRMS (ESI) m/z: [M + H]+ calcd for C8H11N4O2+ 195.0877; found 195.0880 (1.8 ppm).');
});

test('isotope patterns', () => {
  const total = finePattern(parseFormula('C20H25NO')).reduce((s, p) => s + p[1], 0);
  near(total, 1, 1e-5);
  const br = simulate(parseFormula('C2H2Br4'), ion('M+H'), 10000).peaks.filter(p => p.i > 5).map(p => p.i);
  [17.6, 68.5, 100, 64.9, 15.8].forEach((v, k) => near(br[k], v, 1)); // roughly 1 : 4 : 6 : 4 : 1
  const c = simulate(parseFormula('C100H200'), ion('M+H'), 30000).peaks; // the 13C peak is the highest
  assert.equal(c.reduce((a, b) => b.i > a.i ? b : a).mz > c[0].mz, true);
  // At high resolving power the 34S and 13C2 peaks of a sulfur compound come apart.
  const s = mz => simulate(parseFormula('C10H10S'), ion('M+H'), mz).peaks.filter(p => p.mz > 164.5 && p.mz < 165.5).length;
  assert.ok(s(400000) >= 2 && s(10000) === 1);
});

test('TLC: Rf values and the plate', () => {
  assert.deepEqual(parseSpots('0.6; 0.6, 0.3?; 0.1-0.4', 3), [[{ from: 0.6, to: 0.6, faint: false }], [{ from: 0.6, to: 0.6, faint: false }, { from: 0.3, to: 0.3, faint: true }], [{ from: 0.1, to: 0.4, faint: false }]]);
  assert.throws(() => parseSpots('1.3', 1), /between 0 and 1/);
  assert.throws(() => parseSpots('abc', 1), /not an Rf/);
  const objects = plateObjects(100, 100, { lanes: ['SM', 'P'], spots: parseSpots('0.5; 0', 2), eluent: 'Hex/EtOAc' });
  const plate = objects[0], spots = objects.filter(o => o.kind === 'ellipse'), [base, front] = [objects[1].y1, objects[2].y1];
  near((spots[0].y1 + spots[0].y2) / 2, base - 0.5 * (base - front), 1e-9);
  near((spots[1].y1 + spots[1].y2) / 2, base, 1e-9);
  assert.ok(spots.every(o => o.x1 > plate.x1 && o.x2 < plate.x2));
});

test('TLC: the plate stays in order after edits', () => {
  const doc = newDoc(), ids = addPlate(doc, 100, 100, { lanes: ['SM', 'Co', 'P'], spots: parseSpots('0.6; 0.6, 0.3; 0.1-0.3', 3), showRf: true }, addObject);
  const again = normalize(JSON.parse(JSON.stringify(doc)));
  assert.equal(Object.keys(again.objects).length, ids.length, 'everything survives saving');
  assert.ok(Object.values(again.objects).filter(o => o.data?.tlc?.role !== 'plate').every(o => again.objects[o.link]), 'and stays linked');
  const roleOf = (r, d = doc) => Object.values(d.objects).filter(o => o.data?.tlc?.role === r);
  assert.equal(roleOf('tail').length, 1);
  assert.equal(roleOf('rf').length, 4);
  // drag a spot towards another lane and up: it snaps to that lane, and its Rf and label follow
  const before = JSON.parse(JSON.stringify(doc)), spot = roleOf('spot')[0], laneCentre = l => (roleOf('mark').find(m => m.data.tlc.lane === l).x1);
  spot.x1 += 20; spot.x2 += 20; spot.y1 -= 10; spot.y2 -= 10;
  tidyPlates(doc, before, addObject);
  near((spot.x1 + spot.x2) / 2, laneCentre(1), 1e-9);
  assert.equal(spot.data.tlc.lane, 1);
  assert.ok(spot.data.tlc.rf > 0.6);
  assert.equal(roleOf('rf').find(l => l.link === spot.id).text, spot.data.tlc.rf.toFixed(2));
  // reshape a spot from one corner: it stays centred at the same Rf
  const rf = spot.data.tlc.rf, again2 = JSON.parse(JSON.stringify(doc));
  spot.x2 += 6; spot.y2 += 4;
  tidyPlates(doc, again2, addObject);
  assert.equal(spot.data.tlc.rf, rf);
  near(spot.x2 - spot.x1, 15, 1e-9);
  near((spot.x1 + spot.x2) / 2, laneCentre(1), 1e-9);
  // make the plate taller: every spot keeps its Rf
  const rfs = roleOf('spot').map(s => s.data.tlc.rf), was = JSON.parse(JSON.stringify(doc)), plate = doc.objects[ids[0]];
  plate.y2 += 50;
  tidyPlates(doc, was, addObject);
  assert.deepEqual(roleOf('spot').map(s => s.data.tlc.rf), rfs);
  const base = roleOf('base')[0].y1, front = roleOf('front')[0].y1;
  for (const s of roleOf('spot')) near(base - (s.y1 + s.y2) / 2, s.data.tlc.rf * (base - front), 1e-6);
  // one lane fewer: what was in it goes, with its tail and labels
  plate.data.tlc.lanes = 2;
  plate.x2 -= 24;
  tidyPlates(doc, JSON.parse(JSON.stringify(doc)), addObject);
  assert.equal(roleOf('mark').length, 2);
  assert.equal(roleOf('tail').length, 0);
  assert.ok(roleOf('spot').every(s => s.data.tlc.lane < 2));
  // deleting the plate takes all its parts
  delete doc.objects[ids[0]];
  tidyPlates(doc, null, addObject);
  assert.equal(Object.keys(doc.objects).length, 0);
});

test('HRMS: each peak knows the isotopes that make it', async () => {
  const { isotopeFormula } = await import('../plugins/hrms.js');
  assert.equal(isotopeFormula({ C: 10, H: 15, N: 1, O: 1 }, { '13C': 1 }), 'C₉¹³CH₁₅NO');
  assert.equal(isotopeFormula({ C: 2, Cl: 2 }, { '37Cl': 2 }), 'C₂³⁷Cl₂');
  const result = simulate(parseFormula('C10H14ClNO'), IONS.find(i => i.id === 'M+H'), 60000);
  const near = m => result.peaks.reduce((a, b) => (Math.abs(b.mz - m) < Math.abs(a.mz - m) ? b : a));
  assert.equal(near(200.08).parts[0].formula, 'C₁₀H₁₅ClNO');
  assert.equal(near(201.09).parts[0].formula, 'C₉¹³CH₁₅ClNO');
  assert.equal(near(202.08).parts[0].formula, 'C₁₀H₁₅³⁷ClNO');
  const exact = simulate(parseFormula('CH4'), IONS.find(i => i.id === 'M+H'), 0);
  assert.ok(exact.peaks.every(p => p.parts.length === 1 && p.parts[0].share === 1));
});

test('PubChem: reading its answers', async () => {
  const { casNumber, pickTemperature, pickDensity, viewValues, molfileOf, cardLines } = await import('../plugins/pubchem.js');
  assert.equal(casNumber(['acetone', '2-propanone', '67-64-1', 'propan-2-one']), '67-64-1');
  assert.equal(casNumber(['67-64-2']), null, 'a wrong check digit is not a CAS number');
  assert.equal(pickTemperature(['133 °F at 760 mmHg (NTP, 1992)', '56.08 °C', '56 °C']), '56.08 °C');
  assert.equal(pickTemperature(['-137 °F (NTP, 1992)', '-94.9 °C']), '-94.9 °C');
  assert.equal(pickTemperature(['56.00 to 57.00 °C. @ 760.00 mm Hg']), '56–57 °C');
  assert.equal(pickTemperature(['212 °F']), '100 °C');
  assert.equal(pickTemperature(['decomposes']), null);
  assert.equal(pickDensity(['0.791 at 68 °F (USCG, 1999)', '0.7845 g/cu cm at 20 °C', '0.79']), '0.7845 g/mL (20 °C)');
  assert.equal(pickDensity(['1.049 g/mL']), '1.049 g/mL');
  assert.deepEqual(viewValues({ Record: { Section: [{ Information: [{ Value: { StringWithMarkup: [{ String: '56 °C' }] } }, { Value: { Number: [1.2], Unit: 'g/mL' } }] }] } }), ['56 °C', '1.2 g/mL']);
  assert.deepEqual(cardLines({ cas: '67-64-1', formula: 'C3H6O', weight: '58.08', boiling: '56.08 °C', melting: null, density: null }).map(l => l[0]), ['CAS', 'Formula', 'Molar Weight', 'Boiling Point', 'Melting Point', 'Density']);
  // the drawn structure as a Molfile: acetone, then a group that must be expanded first
  const doc = newDoc(), c = addAtom(doc, 0, 0), o = addAtom(doc, 0, -20, { el: 'O' });
  addBond(doc, c.id, o.id, { order: 2 }); addBond(doc, c.id, addAtom(doc, 17, 10).id); addBond(doc, c.id, addAtom(doc, -17, 10).id);
  const mol = molfileOf(doc, null, a => a.charge);
  assert.match(mol, /^\n  ScienceVG\n\n  4  3  0/);
  assert.match(mol, / O   0/);
  assert.match(mol, /  1  2  2  0/);
  // drawn hydrogens go; the program works them out again
  const { withoutHydrogens } = await import('../plugins/pubchem.js');
  const m = newDoc(), C = addAtom(m, 0, 0), O = addAtom(m, 20, 0, { el: 'O' });
  addBond(m, C.id, O.id);
  for (const [x, y] of [[-10, 0], [0, 10], [0, -10]]) addBond(m, C.id, addAtom(m, x, y, { el: 'H' }).id);
  addBond(m, O.id, addAtom(m, 30, 0, { el: 'H' }).id);
  withoutHydrogens(m);
  assert.deepEqual(Object.values(m.atoms).map(a => a.el).sort(), ['C', 'O']);
  assert.ok(Math.abs(m.atoms[O.id].x - m.atoms[C.id].x - m.style.bondLength) < 1e-9, 'the C–O bond gets the bond length of the style');
  addAtom(doc, 50, 50, { el: '*', label: 'OMe' });
  assert.throws(() => molfileOf(doc, null, a => a.charge), /Expand it first/);
});
