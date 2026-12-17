// Finds and runs the shortcut for a key press. The key table itself is /shortcuts.js.
import { comboOf } from './key-names.js';

/** Which shortcut applies now? What is selected or pointed at comes first, then the tools, then the general ones. */
export function findShortcut(app, combo) {
  const { always, onAtoms, onBonds, onCanvas } = app.registry.shortcuts, { atoms, bonds } = app.editor.targets();
  const forAtoms = atoms.length && onAtoms.get(combo), forBonds = bonds.length && onBonds.get(combo);
  // With both selected, digits change bonds and letters change atoms.
  const onThing = /^\d$/.test(combo) ? forBonds || forAtoms : forAtoms || forBonds;
  return onThing || (!atoms.length && !bonds.length && onCanvas.get(combo)) || always.get(combo) || null;
}

/** Handle a keydown event. Returns true when a shortcut used the key. */
export function runShortcut(app, event) {
  if (app.editor.gesture) { // in the middle of a drag only Escape does something
    if (event.key === 'Escape') app.editor.cancel();
    return event.key === 'Escape';
  }
  const found = findShortcut(app, comboOf(event));
  return !!found && app.run(found.action) !== false;
}
