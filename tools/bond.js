// Draw bonds, or change the bond that is clicked.
import { addAtom, addBond, findRings, centreAtom } from '../src/core/model.js';
import { atomNear, sprout, dist, cycleBond } from '../src/core/edit.js';
import { letterAt } from '../src/core/render.js';

/**
 * The middle of a ring, of a delocalized row (allyl curve) or, with `bonds`, of a double or triple bond near a point:
 * the atoms it is the middle of, or null. Bonds to it are η bonds, or substituents at any position of a ring (GR-9.4).
 */
export function middleAt(doc, p, reach, bonds = false) {
  const mid = ids => { const P = ids.map(i => doc.atoms[i]); return { x: P.reduce((s, q) => s + q.x, 0) / P.length, y: P.reduce((s, q) => s + q.y, 0) / P.length }; };
  const near = ids => { const m = mid(ids); return Math.hypot(m.x - p.x, m.y - p.y) < reach; };
  const open = Object.values(doc.rings).filter(r => r.open && r.circle).map(r => r.atoms);
  for (const ids of [...findRings(doc), ...open]) if (near(ids)) return ids;
  if (bonds) for (const b of Object.values(doc.bonds)) if (b.order > 1 && near([b.a, b.b])) return [b.a, b.b];
  return null;
}
/** A bond from the middle of a ring out through one of its sides, towards angle t, at a bond length beyond the side. */
function fromMiddle(doc, ring, t, L, options) {
  const c = centreAtom(doc, ring), P = ring.map(i => doc.atoms[i]);
  const side = Math.min(...P.map((q, i) => { const r = P[(i + 1) % P.length]; return Math.hypot((q.x + r.x) / 2 - c.x, (q.y + r.y) / 2 - c.y); }));
  const to = addAtom(doc, c.x + Math.cos(t) * (side + L), c.y + Math.sin(t) * (side + L));
  addBond(doc, to.id, c.id, options);
}

const button = (id, name, type, order = 1) => ({ id: 'bond.' + id, name, icon: `bond-${type}-${order}`, options: { order, type } });

export default {
  id: 'bond',
  hint: 'Click an atom to grow a bond, a bond to change it, or drag to aim · Start on a letter of a label to bond from that letter · From or to the middle of a ring or a double bond for η and any-position bonds · Alt: free length',
  buttons: [
    button('single', 'Single bond', 'plain', 1),
    button('double', 'Double bond', 'plain', 2),
    button('triple', 'Triple bond', 'plain', 3),
    button('wedge', 'Wedge bond', 'wedge'),
    button('hash', 'Hashed wedge bond', 'hash'),
    button('hollow', 'Hollow wedge bond', 'hollow'),
    button('bold', 'Bold bond', 'bold'),
    button('dash', 'Dashed bond', 'dash'),
    button('dot', 'Dotted bond (hydrogen and partial bonds)', 'dot'),
    button('wavy', 'Wavy bond', 'wavy'),
    button('dative', 'Dative bond', 'dative'),
  ],
  click(g) {
    const { order, type } = g.options, letter = g.atom && letterAt(g.doc, g.start);
    if (letter) { // grow from this letter: the last one to the right, the first to the left, the others up
      const t = letter.last ? 0 : letter.index === 0 ? Math.PI : -Math.PI / 2, L = g.bondLength;
      const to = addAtom(g.doc, letter.x + Math.cos(t) * L, letter.y + Math.sin(t) * L);
      addBond(g.doc, letter.atom, to.id, { order, type, pin: { [letter.atom]: letter.index } });
      return;
    }
    const ring = !g.hit && middleAt(g.doc, g.start, g.bondLength * 0.3);
    if (ring) { // a substituent at any position: up from the middle, through the top side of the ring
      const P = ring.map(i => g.doc.atoms[i]), top = P.map((q, i) => [q, P[(i + 1) % P.length]]).sort((u, v) => (u[0].y + u[1].y) - (v[0].y + v[1].y))[0];
      const c = { x: P.reduce((s, q) => s + q.x, 0) / P.length, y: P.reduce((s, q) => s + q.y, 0) / P.length };
      fromMiddle(g.doc, ring, Math.atan2((top[0].y + top[1].y) / 2 - c.y, (top[0].x + top[1].x) / 2 - c.x), g.bondLength, { order, type });
      return;
    }
    if (g.bond) cycleBond(g.doc, g.doc.bonds[g.bond], { order, type });
    else if (g.atom || !g.hit) sprout(g.doc, g.atom || addAtom(g.doc, g.start.x, g.start.y).id, { order, type });
  },
  drag(g) {
    if (g.hit && !g.atom) return;
    const { order, type } = g.options;
    const ring = !g.hit && middleAt(g.doc, g.start, g.bondLength * 0.3);
    g.preview(doc => {
      if (ring) return fromMiddle(doc, ring, g.snap(Math.atan2(g.now.y - g.start.y, g.now.x - g.start.x)), g.bondLength, { order, type });
      const letter = g.atom && letterAt(doc, g.start), from = g.atom ? doc.atoms[g.atom] : addAtom(doc, g.start.x, g.start.y);
      const start = letter || from, pin = letter ? { [from.id]: letter.index } : {};
      const onto = atomNear(doc, g.now, g.bondLength * 0.35, new Set([from.id])), ontoLetter = !onto && letterAt(doc, g.now);
      if (onto) { addBond(doc, from.id, onto.id, { order, type, ...(letter && { pin }) }); return; }
      const ontoMiddle = !onto && !ontoLetter && middleAt(doc, g.now, g.bondLength * 0.25, true);
      if (ontoMiddle && !ontoMiddle.includes(from.id)) { addBond(doc, from.id, centreAtom(doc, ontoMiddle).id, { order, type }); return; } // an η bond
      if (ontoLetter && ontoLetter.atom !== from.id) { addBond(doc, from.id, ontoLetter.atom, { order, type, pin: { ...pin, [ontoLetter.atom]: ontoLetter.index } }); return; }
      const length = g.event.altKey ? Math.max(2, dist(start, g.now)) : g.bondLength;
      if (letter) { // from a letter of the label: the bond starts there
        const t = g.snap(Math.atan2(g.now.y - start.y, g.now.x - start.x));
        const to = addAtom(doc, start.x + Math.cos(t) * length, start.y + Math.sin(t) * length);
        addBond(doc, from.id, to.id, { order, type, pin });
        return;
      }
      sprout(doc, from.id, { order, type }, g.snap(g.angleFrom(from)), length);
    });
  },
};
