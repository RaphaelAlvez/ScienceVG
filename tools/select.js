// Select, move, copy, resize and rotate.
import { pressSelection, dragSelection, releaseSelection, selectMoleculeAt } from '../src/app/selecting.js';
import { hitTest } from '../src/app/hit-testing.js';
import { markAt, markSpots, layoutLabel } from '../src/core/render.js';
import { adjacency } from '../src/core/model.js';

export default {
  id: 'select',
  hint: 'Drag to move or marquee · Double-click selects the molecule · Ctrl-drag copies · Drag a lone pair or dot round its atom, a charge anywhere',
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
    if (it === 'q') return g.preview(doc => { // a charge goes anywhere; one written in a label leaves it
      const a = doc.atoms[id];
      a.qFree = true;
      a.qAt = { x: g.now.x - a.x, y: g.now.y - a.y };
    });
    g.preview(doc => { // round the atom, in steps of 15° (Alt: free)
      const a = doc.atoms[id], adj = adjacency(doc), now = markSpots(doc, a, adj[id], layoutLabel(doc, a, adj[id]));
      a.spots = now.map(s => Math.round(Math.atan2(s.y - a.y, s.x - a.x) * 1800 / Math.PI) / 10);
      a.spots[index] = Math.round(g.snap(Math.atan2(g.now.y - a.y, g.now.x - a.x)) * 1800 / Math.PI) / 10;
      g.note = '';
    });
  },
  release: releaseSelection,
  doubleClick: selectMoleculeAt,
};
