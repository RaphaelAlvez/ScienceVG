// Place rings, attach them to atoms, or fuse them to bonds.
import { addRing } from '../src/core/edit.js';

const button = (id, name, icon, options) => ({ id: 'ring.' + id, name, icon, options });

export default {
  id: 'ring',
  hint: 'Click empty space, an atom to attach, or a bond to fuse',
  buttons: [
    button('benzene', 'Benzene', 'ring-a', { n: 6, aromatic: true }),
    button('chair', 'Chair', 'ring-chair', { n: 6, chair: true }),
    button('3', 'Cyclopropane', 'ring-3', { n: 3 }),
    button('4', 'Cyclobutane', 'ring-4', { n: 4 }),
    button('5', 'Cyclopentane', 'ring-5', { n: 5 }),
    button('6', 'Cyclohexane', 'ring-6', { n: 6 }),
    button('7', 'Cycloheptane', 'ring-7', { n: 7 }),
    button('8', 'Cyclooctane', 'ring-8', { n: 8 }),
  ],
  click(g) {
    if (g.object) return;
    addRing(g.doc, g.options, g.atom ? { atom: g.atom } : g.bond ? { bond: g.bond, mouse: g.start } : { at: g.start });
  },
  drag(g) { // dragging turns the ring
    if (g.hit && !g.atom) return;
    const angle = g.snap(g.angleFrom(g.atom ? g.doc.atoms[g.atom] : g.start));
    g.preview(doc => addRing(doc, g.options, g.atom ? { atom: g.atom, angle } : { at: g.start, angle }));
  },
};
