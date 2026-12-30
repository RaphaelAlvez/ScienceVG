// Orbitals: s, p, sp3, a single lobe, d and dz². Each is a shape with a direction of its own, so it can be turned
// to point along a bond. The fill colour (Home > Fill, or right-click > Fill) shades one phase and leaves the other
// white; with no fill the lobes are outlines.
// Start the drag on an atom and the orbital hooks onto it: it sits on the atom, points where you drag, and from then
// on moves, copies and is deleted with it. Start anywhere else and it is a free shape.
import { dragBox, selectMade } from '../src/app/box-drawing.js';
import { addObject } from '../src/core/model.js';

const button = (id, name, short) => ({ id: 'orbital.' + id, name, short, icon: 'orb-' + id, options: { kind: 'orb-' + id } });
const look = g => ({ type: 'shape', kind: g.options.kind, fill: null, dash: false, back: true, turn: 0 });

export default {
  id: 'orbital',
  hint: 'Drag to draw an orbital · Start on an atom to hook it there · Shift keeps it square · Alt turns it freely',
  buttons: [
    button('p', 'p orbital', 'p'), button('sp3', 'Hybrid orbital (sp³)', 'sp³'), button('lobe', 'One lobe', 'Lobe'),
    button('s', 's orbital', 's'), button('d', 'd orbital', 'd'), button('dz2', 'dz² orbital', 'dz²'),
  ],
  drag(g) {
    const atom = g.hit?.type === 'atom' && g.doc.atoms[g.hit.id];
    if (!atom) return dragBox(g, look(g), g.event.shiftKey);
    const dx = g.now.x - atom.x, dy = g.now.y - atom.y;
    const r = Math.max(Math.hypot(dx, dy), g.doc.style.bondLength * 0.25); // never so small it cannot be seen
    const aim = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const turn = g.event.altKey ? aim : Math.round(aim / 15) * 15; // steps of 15°, like charges and dots
    g.note = `${Math.round(turn)}°`;
    g.preview(doc => {
      g.made = addObject(doc, { ...look(g), turn, on: atom.id, x1: atom.x - r, y1: atom.y - r, x2: atom.x + r, y2: atom.y + r,
        w: doc.style.lineWidth, color: g.editor.color }).id;
    });
  },
  finished: selectMade,
};
