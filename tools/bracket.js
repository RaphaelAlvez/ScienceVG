// Brackets around a structure, with optional subscript and superscript. Click beside them with the text tool to type those.
import { dragBox, selectMade } from '../src/app/box-drawing.js';

const button = (kind, name) => ({ id: 'bracket.' + kind, name: name + ' brackets', short: name, icon: 'bracket-' + kind, options: { kind, sides: 'both' } });
// One bracket on its own: the left one opens, the right one closes.
const single = (kind, sides, name) => ({ id: `bracket.${kind}-${sides}`, name, short: name, icon: `bracket-${kind}-${sides}`, options: { kind, sides } });

export default {
  id: 'bracket',
  hint: 'Drag around a structure',
  buttons: [button('square', 'Square'), button('round', 'Round'), button('curly', 'Curly'), // [ ( {
    single('round', 'left', 'Left parenthesis'), single('round', 'right', 'Right parenthesis'), single('square', 'left', 'Left square bracket'), single('square', 'right', 'Right square bracket')],
  drag: g => dragBox(g, { type: 'bracket', kind: g.options.kind, sides: g.options.sides || 'both', sub: '', sup: '' }),
  finished: selectMade,
};
