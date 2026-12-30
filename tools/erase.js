// Delete atoms, bonds and objects. Three ways, chosen on the button (right-click it for the others):
//   rub   click or drag across things, rubbing them out as you go
//   box   drag a rectangle; everything inside it goes when you let go
//   free  the same, drawing the shape freehand
import { removeIds } from '../src/core/edit.js';
import { idsInside } from '../src/app/hit-testing.js';

function eraseAt(g, hit) {
  if (!hit) return;
  removeIds(g.doc, new Set([hit.id]));
  g.drawn = true;
  g.editor.prune();
  g.editor.render();
}

const button = (id, name, icon, mode) => ({ id, name, icon, options: { mode } });

export default {
  id: 'erase',
  hint: tool => tool.mode === 'box' ? 'Drag a box; everything inside it goes when you let go · Click one thing to delete just it'
    : tool.mode === 'free' ? 'Draw round what should go · Click one thing to delete just it'
      : 'Click or rub over atoms, bonds and objects to delete them',
  deletes: true, // the thing under the pointer is shown in red
  buttons: [
    button('erase', 'Eraser', 'erase', 'rub'),
    button('erase.box', 'Erase a box', 'erase-box', 'box'),
    button('erase.free', 'Erase a free shape', 'erase-free', 'free'),
  ],
  press: g => { if (g.options.mode === 'rub' || g.hit) eraseAt(g, g.hit); },
  drag(g) {
    const mode = g.options.mode || 'rub';
    if (mode === 'rub' || g.hit) return eraseAt(g, g.editor.hit(g.now)); // started on something: rub it out
    const a = g.start, b = g.now;
    g.erasing = true; // the overlay paints the shape red instead of the usual blue
    g.polygon = mode === 'free' ? [...(g.polygon || [a]), b] : [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
    g.editor.sel = new Set(idsInside(g.doc, g.polygon));
    g.drawn = true;
    g.editor.drawOverlay();
  },
  release(g) {
    if (!g.erasing) return;
    const ids = idsInside(g.doc, g.polygon);
    g.editor.sel = new Set();
    if (!ids.size) return;
    removeIds(g.doc, ids);
    g.editor.prune();
    g.editor.render();
  },
};
