// The "Copy as" menu, shared by the ribbon and the right-click menu.
import { chooseItem } from './menus.js';

const RESOLUTIONS = [150, 300, 600, 1200];

/** Menu items: the formats, then the picture settings, which are remembered. */
export function copyAsItems(app) {
  const { files } = app, { dpi, transparent } = files.copyOptions();
  return [
    { label: `Picture (PNG, ${dpi} dpi)`, icon: 'image', run: () => app.run('edit.copyAs png') },
    { label: 'ChemDraw (editable structures)', icon: 'ring-a', run: () => app.run('edit.copyAs chemdraw') },
    { label: 'SVG code', icon: 'code', run: () => app.run('edit.copyAs svg') },
    { label: 'Structure as text', icon: 'formula', items: () => [...app.registry.descriptors.values()].map(d => ({ label: d.name, run: () => app.run(`edit.copyAs ${d.id}`) })) },
    null,
    { label: 'Picture resolution', items: () => RESOLUTIONS.map(d => ({ label: `${d} dpi`, checked: d === dpi, run: () => files.setCopyOptions({ dpi: d }) })) },
    { label: 'Transparent picture background', checked: transparent, run: () => files.setCopyOptions({ transparent: !transparent }) },
  ];
}
