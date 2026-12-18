// The HRMS and TLC plugins: their calculations, without the window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENT_ISOTOPES, IONS, parseFormula, simulate, finePattern, formulaText, reportLine } from '../plugins/hrms.js';
import { parseSpots, plateObjects } from '../plugins/tlc.js';
import { newDoc, addObject, normalize } from '../src/core/model.js';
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
  const doc = newDoc();
  for (const o of objects) addObject(doc, o);
  const again = normalize(JSON.parse(JSON.stringify(doc)));
  assert.equal(Object.keys(again.objects).length, objects.length, 'everything survives saving');
  const plate = objects[0], spots = objects.filter(o => o.kind === 'ellipse'), [base, front] = [objects[1].y1, objects[2].y1];
  near((spots[0].y1 + spots[0].y2) / 2, base - 0.5 * (base - front), 1e-9);
  near((spots[1].y1 + spots[1].y2) / 2, base, 1e-9);
  assert.ok(spots.every(o => o.x1 > plate.x1 && o.x2 < plate.x2));
});
