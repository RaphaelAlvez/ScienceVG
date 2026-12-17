// A brush for atom colours, highlights and ring fills.
import { fillRing, ringFill } from '../src/core/model.js';
import { ringAt } from '../src/app/hit-testing.js';

/** Colour one thing. With `toggle`, painting it the same colour again clears it. */
function paint(g, hit, toggle) {
  if (!hit) return;
  const { doc } = g, { kind, color } = g.options;
  if (hit.type === 'ring') {
    const again = toggle && ringFill(doc, hit.atoms)?.color === color;
    fillRing(doc, hit.atoms, again ? null : color);
    return;
  }
  const thing = doc.atoms[hit.id] || doc.bonds[hit.id] || (kind === 'color' ? doc.objects[hit.id] : null);
  const field = kind === 'color' ? 'color' : 'hl';
  if (thing) thing[field] = toggle && thing[field] === color ? null : color;
}

export default {
  id: 'paint',
  hint: ({ kind }) => kind === 'ring' ? 'Click inside a ring to fill it · Click again to remove' : 'Click or drag over atoms and bonds to colour them · Click again to remove',
  buttons: [
    { id: 'paint.highlight', name: 'Highlight atoms and bonds', icon: 'highlight', options: { kind: 'highlight' } },
    { id: 'paint.ring', name: 'Fill rings', icon: 'fill', options: { kind: 'ring' } },
  ],
  // The palette buttons paint with the last colour that was used.
  liveOptions: ({ kind }, editor) => ({ color: editor.brush[kind] }),
  probe: (editor, p) => editor.tool.kind === 'ring' ? ringAt(editor.doc, p) : editor.hit(p),
  click(g) { paint(g, g.hit, true); },
  drag(g) {
    g.drawn = true;
    paint(g, g.hit, false);
    paint(g, g.editor.probe(g.now), false);
    g.editor.render();
  },
};
