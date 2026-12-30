// Select, move, copy, resize and rotate.
import { pressSelection, dragSelection, releaseSelection, selectMoleculeAt } from '../src/app/selecting.js';
import { hitTest } from '../src/app/hit-testing.js';
import { markAt, markSpots, layoutLabel } from '../src/core/render.js';
import { adjacency } from '../src/core/model.js';

export default {
  id: 'select',
  hint: 'Drag to move or marquee · Click to select, Ctrl-click for one atom or bond at a time, double-click for the molecule · Ctrl-drag copies · Drag a charge, dot or lone pair round its atom, Alt to place it anywhere',
  cursor: 'default',
  keepsSelection: true,
  buttons: [{ id: 'select', name: 'Select', icon: 'select' }],
  /** Dots, lone pairs and charges can be taken hold of; then the usual things. */
  probe(editor, p) {
    const mark = markAt(editor.doc, p, Math.max(editor.doc.style.fontSize * 0.3, 5 / editor.k));
    return mark ? { type: 'mark', id: mark.atom, index: mark.index, it: mark.it } : hitTest(editor.doc, p, editor.k);
  },
  press: g => { if (g.hit?.type !== 'mark') pressSelection(g); },
  drag(g) {
    if (g.hit?.type !== 'mark') return dragSelection(g);
    const { id, index, it } = g.hit;
    g.mark = { id, index }; // the overlay draws the link to the atom
    g.preview(doc => { // round the atom in steps of 15°; held free (Alt), it goes anywhere
      const a = doc.atoms[id], adj = adjacency(doc), now = markSpots(doc, a, adj[id], layoutLabel(doc, a, adj[id]));
      if (it === 'q') { // a charge written in a label leaves it as soon as it is dragged
        a.qFree = true;
        delete a.qAt;
      }
      a.spots = now.map(s => s.free ? { x: s.x - a.x, y: s.y - a.y } : Math.round(Math.atan2(s.y - a.y, s.x - a.x) * 1800 / Math.PI) / 10);
      a.spots[index] = g.event.altKey
        ? { x: g.now.x - a.x, y: g.now.y - a.y }
        : Math.round(Math.atan2(g.now.y - a.y, g.now.x - a.x) * 1800 / Math.PI / 150) * 15;
      g.note = '';
    });
  },
  release: releaseSelection,
  doubleClick: selectMoleculeAt,
};
