// A brush for atom colours, highlights, and fills of rings and shapes.
import { fillRing, ringFill } from '../src/core/model.js';
import { ringAt } from '../src/app/hit-testing.js';
import { canFill } from '../src/app/commands.js';

/** Colour one thing. With `toggle`, painting it the same colour again clears it. */
function paint(g, hit, toggle) {
  if (!hit) return;
  const { doc } = g, { kind, color } = g.options;
  if (hit.type === 'ring') {
    const again = toggle && ringFill(doc, hit.atoms)?.color === color;
    fillRing(doc, hit.atoms, again ? null : color);
    return;
  }
  const thing = doc.atoms[hit.id] || doc.bonds[hit.id] || doc.objects[hit.id];
  if (kind === 'ring') { if (thing && canFill(thing)) thing.fill = toggle && thing.fill === color ? null : color; return; }
  const field = kind === 'color' ? 'color' : 'hl';
  if (thing) thing[field] = toggle && thing[field] === color ? null : color;
}

export default {
  id: 'paint',
  hint: ({ kind }) => kind === 'ring' ? 'Click inside a ring or a shape to fill it · Click again to remove' : 'Click or drag over anything to colour it · Click again to remove',
  buttons: [
    { id: 'paint.highlight', name: 'Highlight', icon: 'highlight', options: { kind: 'highlight' } },
    { id: 'paint.ring', name: 'Fill', icon: 'fill', options: { kind: 'ring' } },
  ],
  // The palette buttons paint with the last colour that was used.
  liveOptions: ({ kind }, editor) => ({ color: editor.brush[kind] }),
  probe: (editor, p) => {
    if (editor.tool.kind !== 'ring') return editor.hit(p);
    const hit = editor.hit(p), o = hit?.type === 'obj' && editor.doc.objects[hit.id];
    return o && canFill(o) ? hit : ringAt(editor.doc, p);
  },
  click(g) { paint(g, g.hit, true); },
  drag(g) {
    g.drawn = true;
    paint(g, g.hit, false);
    paint(g, g.editor.probe(g.now), false);
    g.editor.render();
  },
};
