// Stereochemistry from SMILES: turns the marks that parseSmiles() reads (@, @@, / and \) into wedges and hashes, and
// into double bonds drawn the right way round. Use it after the structure has its final shape: moving atoms later may
// change what a wedge means. No DOM in this file.
import { addAtom, addBond, adjacency, hCount } from './model.js';
import { handedness } from './descriptors.js';

/** The ids on the far side of the bond from `from` to `to`, or null when the bond is part of a ring. */
function branchOf(adj, from, to) {
  const seen = new Set([to]);
  for (const id of seen) for (const n of adj[id]) {
    if (n.o.id === from) { if (id !== to) return null; continue; }
    seen.add(n.o.id);
  }
  return seen;
}

/** Which side of the line A→B a point is on: 1, -1, or 0 when it is on the line. */
const sideOf = (A, B, p) => Math.sign(Math.round(((B.x - A.x) * (p.y - A.y) - (B.y - A.y) * (p.x - A.x)) * 1e3));

/**
 * Draw the stereochemistry of `graph` (from parseSmiles) on the atoms `ids`, which are in the same order as graph.atoms.
 * Returns notes about anything that could not be drawn, and about double bonds whose geometry the SMILES leaves open.
 */
export function drawStereo(doc, ids, graph) {
  const notes = [];
  drawGeometry(doc, ids, graph, notes);
  drawCentres(doc, ids, graph, notes);
  return notes;
}

/** Mirror one end of each double bond that is drawn E but written Z, or the reverse. */
function drawGeometry(doc, ids, graph, notes) {
  const adj = adjacency(doc);
  for (const b of graph.bonds) {
    if (b.order !== 2) continue;
    const beside = i => graph.bonds.filter(n => n !== b && (n.a === i || n.b === i)).map(n => ({ n, i: n.a === i ? n.b : n.a }));
    /** A marked neighbour of atom i, and whether it is written above (1) or below (-1) it. */
    const marked = i => beside(i).filter(({ n }) => n.mark).map(({ n, i: o }) => ({ o, up: (n.mark === '/') === (n.a === i) ? 1 : -1 }))[0];
    const p = marked(b.a), q = marked(b.b), A = doc.atoms[ids[b.a]], B = doc.atoms[ids[b.b]];
    const branches = [branchOf(adj, A.id, B.id), branchOf(adj, B.id, A.id)];
    if (branches.includes(null)) { // in a ring, which decides the geometry unless it is a large one
      if (p && q && sideOf(A, B, doc.atoms[ids[p.o]]) * sideOf(A, B, doc.atoms[ids[q.o]]) !== p.up * q.up) notes.push('A double bond in a ring is drawn with the wrong E/Z geometry; correct it by hand.');
      continue;
    }
    if (!p || !q) {
      if (beside(b.a).length === 1 && beside(b.b).length === 1 && [b.a, b.b].every(i => ['C', 'N'].includes(graph.atoms[i].el)) && beside(b.a)[0].n.order === 1 && beside(b.b)[0].n.order === 1)
        notes.push('The SMILES does not say whether a double bond is E or Z; check how it is drawn.');
      continue;
    }
    const drawn = sideOf(A, B, doc.atoms[ids[p.o]]) * sideOf(A, B, doc.atoms[ids[q.o]]);
    if (!drawn) { notes.push('A double bond is drawn in a line, so its E/Z geometry does not show.'); continue; }
    if (drawn === p.up * q.up) continue;
    const d = { x: B.x - A.x, y: B.y - A.y }, len2 = d.x * d.x + d.y * d.y;
    for (const id of branches.sort((s, t) => s.size - t.size)[0]) {
      const a = doc.atoms[id], t = ((a.x - A.x) * d.x + (a.y - A.y) * d.y) / len2;
      Object.assign(a, { x: 2 * (A.x + d.x * t) - a.x, y: 2 * (A.y + d.y * t) - a.y });
    }
  }
}

/** The direction between two bonds of an atom in which a new atom at distance L has the most room. */
function roomiest(doc, atom, links, L) {
  const angles = links.map(n => Math.atan2(n.o.y - atom.y, n.o.x - atom.x)).sort((p, q) => p - q);
  const room = t => Math.min(...Object.values(doc.atoms).filter(a => a !== atom).map(a => Math.hypot(atom.x + Math.cos(t) * L - a.x, atom.y + Math.sin(t) * L - a.y)));
  return angles.map((t, i) => (t + (angles[i + 1] ?? angles[0] + 2 * Math.PI)) / 2).reduce((p, q) => room(q) > room(p) + 0.01 ? q : p);
}

/** Give every stereocentre one wedge or hash. */
function drawCentres(doc, ids, graph, notes) {
  const centres = new Set(ids.filter((_, i) => graph.atoms[i].chiral));
  graph.atoms.forEach((g, i) => {
    if (!g.chiral) return;
    const atom = doc.atoms[ids[i]], order = g.near.map(n => n === 'H' ? 'H' : ids[n]);
    const fail = () => notes.push(`The stereocentre at ${g.el} (atom ${i + 1} of the SMILES) could not be drawn; no wedge is shown there.`);
    if (order.length === 3) order.splice(graph.bonds.some(b => b.b === i && b.a < i) ? 1 : 0, 0, 'H'); // a lone pair, as in a sulfoxide
    if (order.length !== 4) return fail();
    let adj = adjacency(doc);
    const cost = n => (branchOf(adj, atom.id, n.o.id) ? 0 : 10) + (centres.has(n.o.id) ? 5 : 0) + Math.min(3, adj[n.o.id].length - 1);
    const free = () => adj[atom.id].filter(n => n.b.order === 1 && n.b.type === 'plain').sort((p, q) => cost(p) - cost(q));
    let link = free()[0];
    if ((!link || cost(link) >= 5) && hCount(atom, adj[atom.id]) === 1) { // only ring bonds left: write out the hydrogen, as at a ring fusion
      const L = doc.style.bondLength * 0.85, t = roomiest(doc, atom, adj[atom.id], L);
      const h = addAtom(doc, atom.x + Math.cos(t) * L, atom.y + Math.sin(t) * L, { el: 'H' });
      atom.h = null;
      addBond(doc, atom.id, h.id);
      order[order.indexOf('H')] = h.id;
      adj = adjacency(doc);
      link = adj[atom.id].find(n => n.o === h);
    }
    if (!link) return fail();
    if (link.b.a !== atom.id) [link.b.a, link.b.b] = [link.b.b, link.b.a]; // a wedge starts at its centre
    for (const type of ['wedge', 'hash']) {
      link.b.type = type;
      if (handedness(atom, order, adj[atom.id]) === g.chiral) return;
    }
    link.b.type = 'plain';
    fail();
  });
}
