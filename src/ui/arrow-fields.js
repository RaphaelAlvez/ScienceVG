// The settings of an arrow as form fields, used by the pane on the right and by the arrow button of the palette.
import { SHAFTS, HEADS } from '../core/arrow.js';
import { h, field, selectField } from './dom.js';

export const HEAD_NAMES = { none: 'None', full: 'Full', open: 'Open', left: 'Half, left', right: 'Half, right' };
export const SHAFT_NAMES = { single: 'Single', double: 'Double', equilibrium: 'Two directions' };

/** `arrow` holds the present settings; `set(name, value)` changes one of them. */
export function arrowFields(arrow, set) {
  const choice = (label, key, values, names) => field(label, selectField(values.map(v => [v, names[v]]), arrow[key], v => set(key, v)));
  const check = (label, key) => field(label, h('input', { type: 'checkbox', checked: arrow[key], onchange: e => set(key, e.target.checked) }));
  return [
    choice('Start', 'tail', HEADS, HEAD_NAMES),
    choice('End', 'head', HEADS, HEAD_NAMES),
    choice('Line', 'shaft', SHAFTS, SHAFT_NAMES),
    check('Dashed', 'dash'),
    check('Crossed out', 'cross'),
  ];
}
