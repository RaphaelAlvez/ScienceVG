// Circles and rectangles. Lines belong to the arrow tool: a line is an arrow without heads.
import { dragBox, selectMade } from '../src/app/box-drawing.js';

const button = (id, name, kind, equal = false) => ({ id: 'shape.' + id, name, icon: 'shape-' + id, options: { kind, equal } });

export default {
  id: 'shape',
  hint: 'Drag to draw · Shift keeps it square',
  buttons: [
    button('circle', 'Circle', 'ellipse', true), button('ellipse', 'Ellipse', 'ellipse'),
    button('rect', 'Rectangle', 'rect'), button('round', 'Rounded rectangle', 'round'),
  ],
  drag: g => dragBox(g, { type: 'shape', kind: g.options.kind, fill: null, dash: false, back: true }, g.options.equal),
  finished: selectMade,
};
