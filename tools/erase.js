// Delete atoms, bonds and objects by clicking or rubbing over them.
import { removeIds } from '../src/core/edit.js';

function eraseAt(g, hit) {
  if (!hit) return;
  removeIds(g.doc, new Set([hit.id]));
  g.drawn = true;
  g.editor.prune();
  g.editor.render();
}

export default {
  id: 'erase',
  hint: 'Click or drag over atoms, bonds and objects to delete them',
  deletes: true, // the thing under the pointer is shown in red
  buttons: [{ id: 'erase', name: 'Eraser', icon: 'erase' }],
  press: g => eraseAt(g, g.hit),
  drag: g => eraseAt(g, g.editor.hit(g.now)),
};
