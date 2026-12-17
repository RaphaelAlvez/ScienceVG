// Brackets around a structure, with optional subscript and superscript.
import { dragBox, selectMade } from '../src/app/box-drawing.js';

const button = (kind, name) => ({ id: 'bracket.' + kind, name: name + ' brackets', short: name, icon: 'bracket-' + kind, options: { kind } });

export default {
  id: 'bracket',
  hint: 'Drag around a structure',
  buttons: [button('square', 'Square'), button('round', 'Round'), button('curly', 'Curly')], // [ ( {,
  drag: g => dragBox(g, { type: 'bracket', kind: g.options.kind, sub: '', sup: '' }),
  finished: selectMade,
};
