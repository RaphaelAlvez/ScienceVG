// Design > Customise: exact sizes for the drawing style.
import { FONTS } from '../core/model.js';
import { applyStyle } from '../core/edit.js';
import { h, field, selectField } from './dom.js';
import { openDialog } from './dialogs.js';

const SIZES = [
  ['bondLength', 'Bond length (pt)'], ['lineWidth', 'Line width (pt)'], ['boldWidth', 'Bold width (pt)'], ['bondSpacing', 'Bond spacing (%)'],
  ['hashSpacing', 'Hash spacing (pt)'], ['margin', 'Label margin (pt)'], ['fontSize', 'Label size (pt)'],
];

export function showStyleDialog({ editor }) {
  const { style } = editor.doc, font = selectField(FONTS.map(f => [f, f]), style.font, () => {});
  const inputs = SIZES.map(([key, label]) => ({ key, label, input: h('input', { type: 'number', value: style[key], min: 0.1, max: 200, step: 0.1, required: true }) }));
  const apply = () => {
    const sizes = Object.fromEntries(inputs.map(({ key, input }) => [key, +input.value]));
    editor.change(doc => applyStyle(doc, { ...sizes, font: font.value }, 'Custom'));
  };
  const dialog = h('dialog', { className: 'narrow' }, h('form', { method: 'dialog', onsubmit: apply },
    h('h2', { textContent: 'Drawing style' }),
    field('Label font', font), ...inputs.map(({ label, input }) => field(label, input)),
    h('div', { className: 'actions' },
      h('button', { type: 'button', className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }),
      h('button', { className: 'btn primary', textContent: 'Apply' }))));
  openDialog(dialog);
}
