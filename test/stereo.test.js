// Stereo marks of SMILES drawn as wedges and E/Z double bonds, checked by reading the drawing back as SMILES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addAtom, adjacency } from '../src/core/model.js';
import { parseSmiles } from '../src/core/smiles.js';
import { drawFragment } from '../src/core/abbreviations.js';
import { cleanUp } from '../src/core/edit.js';
import { drawStereo } from '../src/core/stereo.js';
import { handedness, toSmiles, chemicalPart } from '../src/core/descriptors.js';

function draw(text) {
  const doc = newDoc(), graph = parseSmiles(text), ids = drawFragment(doc, { ...graph, root: 0 }, addAtom(doc, 0, 0), 0);
  cleanUp(doc, new Set(ids), {});
  const notes = drawStereo(doc, ids, graph);
  return { doc, ids, graph, notes, smiles: toSmiles(chemicalPart(doc).part) };
}

test('SMILES: numbers, stereo marks and the order of neighbours are read', () => {
  const g = parseSmiles('F[C@@H:7]1OC1');
  assert.deepEqual([g.atoms[1].map, g.atoms[1].chiral, g.atoms[1].near], [7, '@@', [0, 'H', 3, 2]]);
  assert.deepEqual(parseSmiles('F/C=C\\F').bonds.map(b => b.mark), ['/', undefined, '\\']);
  assert.deepEqual(Object.keys(parseSmiles('CC').atoms[0]), ['el', 'charge', 'isotope', 'h', 'aromatic'], 'nothing extra without marks');
});

test('each stereocentre gets one wedge or hash that means what the SMILES says', () => {
  for (const text of ['C[C@H](N)C(=O)O', 'C[C@@H](N)C(=O)O', 'C[C@](F)(Cl)Br', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O', 'C[C@@]1(O)CC[C@H]1F', 'C[S@](=O)c1ccccc1', 'C1CC[C@H]2CCCC[C@@H]2C1']) {
    const { doc, ids, graph, notes } = draw(text), adj = adjacency(doc);
    assert.deepEqual(notes, [], text);
    graph.atoms.forEach((a, i) => {
      if (!a.chiral) return;
      const links = adj[ids[i]], own = links.filter(n => n.b.a === ids[i] && ['wedge', 'hash'].includes(n.b.type));
      assert.equal(own.length, 1, text);
      const added = links.find(n => !ids.includes(n.o.id))?.o.id; // a hydrogen that was written out
      const order = a.near.map(n => n === 'H' ? added || 'H' : ids[n]);
      if (order.length === 3) order.splice(1, 0, 'H');
      assert.equal(handedness(doc.atoms[ids[i]], order, links), a.chiral, text);
    });
  }
});

test('mirror images are drawn differently, and the same molecule written two ways is drawn the same', () => {
  assert.notEqual(draw('C[C@H](N)C(=O)O').smiles, draw('C[C@@H](N)C(=O)O').smiles);
  assert.equal(draw('C[C@H](N)C(=O)O').smiles, draw('C[C@@H](C(=O)O)N').smiles.replace(/^(C\[C@+H\])\(C\(=O\)O\)N$/, (m, c) => (c.includes('@@') ? 'C[C@H]' : 'C[C@@H]') + '(N)C(=O)O'));
});

test('double bonds are drawn E or Z as written', () => {
  assert.match(draw('C/C=C/C').smiles, /^C([/\\])C=C\1C$/);
  assert.match(draw('C/C=C\\C').smiles, /^C(\/C=C\\|\\C=C\/)C$/);
  assert.match(draw('CC/C=C\\CCC').smiles, /(\/C=C\\|\\C=C\/)/);
  assert.equal(draw('CC=CC').notes.length, 1, 'an open geometry is mentioned');
  assert.deepEqual(draw('CC(C)=CC').notes, []);
});

test('caffeine: N-methyl nitrogens take no double bond', () => {
  const { doc } = draw('Cn1cnc2c1c(=O)n(C)c(=O)n2C'), adj = adjacency(doc);
  for (const a of Object.values(doc.atoms)) if (a.el === 'N' && adj[a.id].length === 3) assert.ok(adj[a.id].every(n => n.b.order === 1));
});
