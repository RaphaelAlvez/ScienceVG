// Drag out a zig-zag carbon chain.
import { addAtom } from '../src/core/model.js';
import { sprout, dist, DEG } from '../src/core/edit.js';

export default {
  id: 'chain',
  hint: 'Drag out a carbon chain',
  buttons: [{ id: 'chain', name: 'Chain', icon: 'chain' }],
  click(g) {
    if (g.atom || !g.hit) sprout(g.doc, g.atom || addAtom(g.doc, g.start.x, g.start.y).id);
  },
  drag(g) {
    const from = g.atom ? g.doc.atoms[g.atom] : g.start;
    const pointer = g.angleFrom(from), along = g.snap(pointer);
    const step = g.bondLength * Math.cos(30 * DEG); // how far one zig-zag bond gets
    const count = Math.max(1, Math.round(dist(from, g.now) * Math.cos(pointer - along) / step));
    const side = Math.sin(pointer - along) > 0 ? -1 : 1;
    g.note = count;
    g.preview(doc => {
      let id = g.atom || addAtom(doc, g.start.x, g.start.y).id;
      for (let i = 0; i < count; i++) id = sprout(doc, id, {}, along + (i % 2 ? 1 : -1) * side * 30 * DEG).id;
    });
  },
};
