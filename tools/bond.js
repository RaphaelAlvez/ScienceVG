// Draw bonds, or change the bond that is clicked.
import { addAtom, addBond } from '../src/core/model.js';
import { atomNear, sprout, dist, cycleBond } from '../src/core/edit.js';

const button = (id, name, type, order = 1) => ({ id: 'bond.' + id, name, icon: `bond-${type}-${order}`, options: { order, type } });

export default {
  id: 'bond',
  hint: 'Click an atom to grow a bond, a bond to change it, or drag to aim · Alt: free length',
  buttons: [
    button('single', 'Single bond', 'plain', 1),
    button('double', 'Double bond', 'plain', 2),
    button('triple', 'Triple bond', 'plain', 3),
    button('wedge', 'Wedge bond', 'wedge'),
    button('hash', 'Hashed wedge bond', 'hash'),
    button('hollow', 'Hollow wedge bond', 'hollow'),
    button('bold', 'Bold bond', 'bold'),
    button('dash', 'Dashed bond', 'dash'),
    button('wavy', 'Wavy bond', 'wavy'),
    button('dative', 'Dative bond', 'dative'),
  ],
  click(g) {
    const { order, type } = g.options;
    if (g.bond) cycleBond(g.doc, g.doc.bonds[g.bond], { order, type });
    else if (g.atom || !g.hit) sprout(g.doc, g.atom || addAtom(g.doc, g.start.x, g.start.y).id, { order, type });
  },
  drag(g) {
    if (g.hit && !g.atom) return;
    const { order, type } = g.options;
    g.preview(doc => {
      const from = g.atom ? doc.atoms[g.atom] : addAtom(doc, g.start.x, g.start.y);
      const onto = atomNear(doc, g.now, g.bondLength * 0.35, new Set([from.id]));
      if (onto) { addBond(doc, from.id, onto.id, { order, type }); return; }
      const length = g.event.altKey ? Math.max(2, dist(from, g.now)) : g.bondLength;
      sprout(doc, from.id, { order, type }, g.snap(g.angleFrom(from)), length);
    });
  },
};
