// Arrows and plain lines. They are all the same object with different settings; see src/core/arrow.js.
import { addObject } from '../src/core/model.js';
import { dist } from '../src/core/edit.js';
import { arrowSpec } from '../src/core/arrow.js';
import { arrowIcon } from '../src/core/render.js';
import { grabHandle, dragSelection } from '../src/app/selecting.js';
import { snapPoint } from '../src/app/snapping.js';

const NAMES = {
  forward: 'Reaction arrow', open: 'Open arrow', resonance: 'Double-headed arrow', equilibrium: 'Equilibrium arrow', reversible: 'Two-way arrows',
  retro: 'Retrosynthetic arrow', dashed: 'Dashed arrow', failed: 'No reaction', curved: 'Electron pair', fishhook: 'Single electron', line: 'Line',
};

function draw(g, doc, to) {
  const { t, curve, ...look } = g.options, from = g.from || g.start;
  g.made = addObject(doc, {
    type: 'arrow', ...look, x1: from.x, y1: from.y, x2: to.x, y2: to.y, bend: curve * dist(from, to), w: doc.style.lineWidth, color: g.editor.color,
  }).id;
}

export default {
  id: 'arrow',
  hint: 'Drag to draw · Ends snap to the ends and middles of other lines and arrows · Drag the middle dot to bend it, an end to make it longer (Alt: move the end freely)',
  buttons: Object.entries(NAMES).map(([kind, name]) => {
    const options = arrowSpec(kind);
    return { id: 'arrow.' + kind, name, icon: kind === 'line' ? 'shape-line' : arrowIcon(options), options };
  }),
  /** The picture for a combination of settings that has no button of its own. */
  iconOf: arrowIcon,

  // The arrow that was just drawn shows its handles, so it can be adjusted without changing tools.
  press: g => { if (g.editor.lineSel()) grabHandle(g); },
  click(g) {
    if (g.handle) return true;
    if (g.object && g.doc.objects[g.object].type === 'arrow') { g.editor.select([g.object]); return true; }
    draw(g, g.doc, { x: g.start.x + g.bondLength * (g.options.curve ? 1.5 : 3.5), y: g.start.y });
  },
  drag(g) {
    if (g.handle) return dragSelection(g);
    g.from ||= snapPoint(g.doc, g.start, g.editor.k) || g.start; // start on the end or middle of another line
    let to = g.now;
    const onto = snapPoint(g.doc, g.now, g.editor.k, g.made); // not the arrow being drawn
    if (onto) to = onto;
    else if (!g.options.curve) { // straight arrows keep to 15° steps
      const angle = g.snap(Math.atan2(g.now.y - g.from.y, g.now.x - g.from.x)), length = dist(g.from, g.now);
      to = { x: g.from.x + length * Math.cos(angle), y: g.from.y + length * Math.sin(angle) };
    }
    g.snapMarks = [g.from !== g.start && g.from, onto].filter(Boolean);
    g.preview(doc => draw(g, doc, to));
  },
  finished: g => { if (g.made && g.editor.has(g.made)) g.editor.select([g.made]); },
};
