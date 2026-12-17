// Shared by the shape and bracket tools: draw a box by dragging from corner to corner.
import { addObject } from '../core/model.js';

/** `equal` keeps width and height the same, as Shift does. */
export function dragBox(g, look, equal) {
  const from = g.start, dx = g.now.x - from.x, dy = g.now.y - from.y;
  let to = g.now;
  if (equal || g.event.shiftKey) { // keep it square
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    to = { x: from.x + size * (Math.sign(dx) || 1), y: from.y + size * (Math.sign(dy) || 1) };
  }
  g.preview(doc => {
    g.made = addObject(doc, { ...look, x1: from.x, y1: from.y, x2: to.x, y2: to.y, w: doc.style.lineWidth, color: g.editor.color }).id;
  });
}

/** After drawing, switch to Select with the new object selected, ready to be adjusted. */
export function selectMade(g) {
  if (!g.made || !g.editor.has(g.made)) return;
  g.editor.setTool({ t: 'select' });
  g.editor.select([g.made]);
}
