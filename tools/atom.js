// Place an element or group, or change the atom that is clicked.
// It has no buttons of its own: the element and group buttons in the Structure tab choose `el`.
import { addAtom, setAtomText } from '../src/core/model.js';

export default {
  id: 'atom',
  hint: ({ el }) => `Click an atom to change it to ${el}, or empty space to place it`,
  buttons: [],
  click(g) {
    if (g.atom || !g.hit) setAtomText(g.doc, g.atom || addAtom(g.doc, g.start.x, g.start.y).id, g.options.el);
  },
};
