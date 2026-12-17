// Select, move, copy, resize and rotate.
import { pressSelection, dragSelection, releaseSelection, selectMoleculeAt } from '../src/app/selecting.js';

export default {
  id: 'select',
  hint: 'Drag to move or marquee · Double-click selects the molecule · Ctrl-drag copies',
  cursor: 'default',
  keepsSelection: true,
  buttons: [{ id: 'select', name: 'Select', icon: 'select' }],
  press: g => pressSelection(g),
  drag: dragSelection,
  release: releaseSelection,
  doubleClick: selectMoleculeAt,
};
