// Like Select, but you draw a free outline around what you want.
import { pressSelection, dragSelection, releaseSelection, selectMoleculeAt } from '../src/app/selecting.js';

export default {
  id: 'lasso',
  hint: 'Draw around what you want to select',
  cursor: 'default',
  keepsSelection: true,
  buttons: [{ id: 'lasso', name: 'Lasso', icon: 'lasso' }],
  press: g => pressSelection(g, { lasso: true }),
  drag: dragSelection,
  release: releaseSelection,
  doubleClick: selectMoleculeAt,
};
