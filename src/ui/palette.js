// The tool palette on the left. Tools of plugins are on the Plugins tab instead. Each entry is the id of a tool button from tools/, or a group of them.
import { storage } from '../app/storage.js';
import { icon } from './icons.js';
import { $, h, withKeys } from './dom.js';
import { itemMenu } from './menus.js';
import { arrowFields } from './arrow-fields.js';
import { isCurrentTool } from './ribbon.js';

/** Several tools behind one button. It shows the one used last; a right-click, or a click while it is active, opens the rest. */
const group = (name, ...ids) => ({ name, ids });

const ROWS = [
  [group('Select', 'select', 'lasso'), group('Eraser', 'erase', 'erase.box', 'erase.free'), 'text', 'homolysis'],
  ['bond.single', 'bond.double', 'bond.triple', 'bond.dash', 'bond.dot', 'bond.wedge', 'bond.hash', 'bond.bold', 'bond.hollow', 'bond.wavy', 'bond.dative'],
  ['chain', 'ring.benzene', 'ring.3', 'ring.4', 'ring.5', 'ring.6', 'ring.7', 'ring.chair'],
  [
    group('Arrows', 'arrow.forward', 'arrow.open', 'arrow.resonance', 'arrow.equilibrium', 'arrow.reversible', 'arrow.retro', 'arrow.dashed', 'arrow.failed', 'arrow.curved', 'arrow.fishhook'),
    group('Charges and electrons', 'charge.plus', 'charge.minus', 'charge.circledPlus', 'charge.circledMinus', 'electrons.radical', 'electrons.lone', 'partial.plus', 'partial.minus'),
    group('Brackets', 'bracket.square', 'bracket.round', 'bracket.curly', 'bracket.round-left', 'bracket.round-right', 'bracket.square-left', 'bracket.square-right'),
    group('Shapes', 'shape.circle', 'shape.ellipse', 'shape.rect', 'shape.round', 'arrow.line'),
    group('Orbitals', 'orbital.p', 'orbital.sp3', 'orbital.lobe', 'orbital.s', 'orbital.d', 'orbital.dz2'),
  ],
];
const LAST_USED = 'sciencevg.palette'; // the last tool of each group, kept in this browser

export function buildPalette(app) {
  const { registry, editor } = app;
  const lastUsed = storage.getJSON(LAST_USED) || {};
  let buttons = []; // functions that bring the buttons up to date

  /* =================== one tool =================== */
  function single(id) {
    const b = registry.buttons.get(id);
    const el = h('button', { title: withKeys(b.name, registry.keysFor(id)), ariaLabel: b.name, html: icon(b.icon), onclick: () => app.run(id) });
    buttons.push(() => el.setAttribute('aria-pressed', isCurrentTool(app, b)));
    return el;
  }

  /* =================== a group of tools =================== */
  function grouped({ name, ids }) {
    const members = ids.map(id => registry.buttons.get(id)), arrows = name === 'Arrows';
    const memberOf = tool => members.find(b => isCurrentTool({ registry, editor: { tool } }, b));
    const isLine = tool => isCurrentTool({ registry, editor: { tool } }, registry.buttons.get('arrow.line'));
    /** Does this tool belong here? Arrows can also have settings that match none of the ready-made ones. */
    const belongs = tool => !!memberOf(tool) || (arrows && tool.t === 'arrow' && !isLine(tool));
    const saved = lastUsed[name]; // may come from an older version, so it has to match a known tool or be a complete arrow
    let tool = saved && belongs(saved) && Object.keys(members[0].tool).every(k => memberOf(saved) || k in saved) ? saved : members[0].tool;

    const el = h('button', { className: 'grouped', onclick: () => belongs(editor.tool) ? open() : editor.setTool({ ...tool }), oncontextmenu: e => { e.preventDefault(); open(); } });
    el.setAttribute('aria-haspopup', 'menu');
    const open = () => {
      itemMenu(el, [
        ...members.map(b => ({ label: b.name, icon: b.icon, checked: memberOf(tool) === b, run: () => app.run(b.id) })),
        ...(arrows ? [null, { label: 'Custom', items: () => [{ element: customArrow() }] }] : []),
      ]);
    };
    /** Any combination of heads and lines for the next arrows. */
    function customArrow() {
      const set = (key, value) => { tool = { ...tool, [key]: value }; editor.setTool({ ...tool }); };
      const bent = h('input', { type: 'checkbox', checked: !!tool.curve, onchange: e => set('curve', e.target.checked ? -0.3 : 0) });
      return h('div', { className: 'menu-field' }, ...arrowFields(tool, set), h('div', { className: 'field' }, h('label', { textContent: 'Curved' }), bent));
    }
    buttons.push(() => {
      const active = belongs(editor.tool);
      if (active && JSON.stringify(lastUsed[name]) !== JSON.stringify(editor.tool)) {
        tool = lastUsed[name] = { ...editor.tool };
        storage.setJSON(LAST_USED, lastUsed);
      }
      const known = memberOf(tool), label = known ? `${known.name} · Right-click for more ${name.toLowerCase()}` : `Custom arrow · Right-click for more`;
      el.innerHTML = icon(known?.icon || registry.tools.get(tool.t).iconOf(tool));
      el.title = label;
      el.ariaLabel = known ? `${name}: ${known.name}` : 'Arrows: custom';
      el.setAttribute('aria-pressed', active);
    });
    return el;
  }

  function rebuild() {
    buttons = [];
    $('#palette').replaceChildren(...ROWS.flatMap((entries, i) => [...(i ? [h('hr')] : []), ...entries.map(e => typeof e === 'string' ? single(e) : grouped(e))]));
  }
  rebuild();
  return { rebuild, refresh: () => buttons.forEach(update => update()) };
}
