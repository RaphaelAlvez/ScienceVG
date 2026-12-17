// Rectangles, ellipses and lines.
import { dragBox, selectMade } from '../src/app/box-drawing.js';

const button = (kind, name) => ({ id: 'shape.' + kind, name, icon: 'shape-' + kind, options: { kind } });

export default {
  id: 'shape',
  hint: 'Drag to draw · Shift keeps it square',
  buttons: [button('rect', 'Rectangle'), button('round', 'Rounded'), button('ellipse', 'Ellipse'), button('line', 'Line')],
  drag: g => dragBox(g, { type: 'shape', kind: g.options.kind, fill: null, dash: false, back: true }),
  finished: selectMade,
};
