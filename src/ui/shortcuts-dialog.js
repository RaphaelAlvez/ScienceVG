// The F1 window. It lists the registry's shortcuts, so it always matches shortcuts.js and the installed plugins.
import { h, prettyKeys } from './dom.js';
import { openDialog } from './dialogs.js';

const SECTIONS = {
  onAtoms: 'Atoms, pointed at or selected',
  onBonds: 'Bonds, pointed at or selected',
  onCanvas: 'Tools, on empty space',
  always: 'Anywhere',
};
const MOUSE = [['Paste', 'Ctrl+V'], ['Zoom', 'Ctrl+wheel'], ['Move the page', 'Middle drag'], ['Copy by dragging', 'Ctrl+drag'], ['Options of anything', 'Right-click'], ['Write above an arrow', 'Double-click it'], ['Text beside brackets', 'Double-click them'], ['More tools in a group', 'Right-click']]; // not in the key table

export function showShortcuts({ registry }) {
  const section = ([where, title]) => {
    const rows = new Map(); // one line per action, with all its keys
    for (const [keys, { action }] of registry.shortcuts[where]) {
      const name = registry.action(action)?.name ?? `${action} (missing)`;
      rows.set(name, [...(rows.get(name) || []), prettyKeys(keys)]);
    }
    const list = [...rows].map(([name, keys]) => [name, keys.slice(0, 4).join('  ')]);
    if (where === 'always') list.push(...MOUSE);
    return h('section', {}, h('h3', { textContent: title }), ...list.map(([name, keys]) => h('p', {}, h('span', { textContent: name }), h('kbd', { textContent: keys }))));
  };
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: 'Keyboard shortcuts' }),
    h('div', { className: 'keys' }, ...Object.entries(SECTIONS).map(section)),
    h('div', { className: 'actions' }, h('button', { className: 'btn primary', textContent: 'Close', onclick: () => dialog.close() })));
  openDialog(dialog);
}
