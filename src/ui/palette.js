// The tool palette on the left. Each entry is the id of a tool button from tools/.
import { icon } from './icons.js';
import { $, h, withKeys } from './dom.js';
import { isCurrentTool } from './ribbon.js';

const ROWS = [
  ['select', 'lasso', 'text', 'erase'],
  ['bond.single', 'bond.double', 'bond.triple', 'bond.dash', 'bond.wedge', 'bond.hash', 'bond.bold', 'bond.hollow', 'bond.wavy', 'bond.dative'],
  ['chain', 'ring.benzene', 'ring.3', 'ring.4', 'ring.5', 'ring.6', 'ring.7', 'ring.chair'],
  ['arrow.forward', 'arrow.equilibrium', 'arrow.curved', 'arrow.fishhook', 'charge.plus', 'charge.minus', 'electrons.radical', 'electrons.lone', 'bracket.square', 'shape.rect'],
  ['paint.highlight', 'paint.ring'],
];

export function buildPalette(app) {
  const { registry } = app;
  let buttons = [];
  function rebuild() {
    const fromPlugins = [...registry.buttons.values()].filter(b => b.source !== 'built-in').map(b => b.id);
    const rows = fromPlugins.length ? [...ROWS, fromPlugins] : ROWS;
    buttons = [];
    $('#palette').replaceChildren(...rows.flatMap((ids, i) => [...(i ? [h('hr')] : []), ...ids.map(id => {
      const b = registry.buttons.get(id);
      const el = h('button', { title: withKeys(b.name, registry.keysFor(id)), ariaLabel: b.name, html: icon(b.icon), onclick: () => app.run(id) });
      buttons.push([el, b]);
      return el;
    })]));
  }
  rebuild();
  return { rebuild, refresh: () => { for (const [el, b] of buttons) el.setAttribute('aria-pressed', isCurrentTool(app, b)); } };
}
