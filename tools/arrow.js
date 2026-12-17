// Reaction arrows and curved electron-pushing arrows.
import { addObject } from '../src/core/model.js';
import { dist } from '../src/core/edit.js';

const KINDS = [
  ['forward', 'Reaction'], ['equilibrium', 'Equilibrium'], ['resonance', 'Resonance'], ['retro', 'Retrosynthetic'],
  ['dashed', 'Dashed'], ['failed', 'No reaction'], ['curved', 'Electron pair'], ['fishhook', 'Single electron'],
];
const isCurved = kind => kind === 'curved' || kind === 'fishhook';

function draw(g, doc, to) {
  const { kind } = g.options, from = g.start;
  return addObject(doc, {
    type: 'arrow', kind, x1: from.x, y1: from.y, x2: to.x, y2: to.y,
    w: doc.style.lineWidth, color: g.editor.color, bend: isCurved(kind) ? -dist(from, to) * 0.3 : 0,
  });
}

export default {
  id: 'arrow',
  hint: 'Drag to draw an arrow · Select it later to reshape it',
  buttons: KINDS.map(([kind, name]) => ({ id: 'arrow.' + kind, name: isCurved(kind) ? name : name + ' arrow', short: name, icon: 'arrow-' + kind, options: { kind } })),
  click(g) {
    draw(g, g.doc, { x: g.start.x + g.bondLength * (isCurved(g.options.kind) ? 1.5 : 3.5), y: g.start.y });
  },
  drag(g) {
    let to = g.now;
    if (!isCurved(g.options.kind)) { // straight arrows keep to 15° steps
      const angle = g.snap(g.angleFrom(g.start)), length = dist(g.start, g.now);
      to = { x: g.start.x + length * Math.cos(angle), y: g.start.y + length * Math.sin(angle) };
    }
    g.preview(doc => draw(g, doc, to));
  },
};
