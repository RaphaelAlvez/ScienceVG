// Finds and runs the shortcut for a key press. The key table itself is /shortcuts.js.
import { comboOf } from './key-names.js';
import { ELEMENTS } from '../core/chem.js';

/** Which shortcut applies now? What is selected or pointed at comes first, then the tools, then the general ones. */
export function findShortcut(app, combo) {
  const { always, onAtoms, onBonds, onCanvas } = app.registry.shortcuts, { atoms, bonds } = app.editor.targets();
  const forAtoms = atoms.length && onAtoms.get(combo), forBonds = bonds.length && onBonds.get(combo);
  // With both selected, digits change bonds and letters change atoms.
  const onThing = /^\d$/.test(combo) ? forBonds || forAtoms : forAtoms || forBonds;
  return onThing || (!atoms.length && !bonds.length && onCanvas.get(combo)) || always.get(combo) || null;
}

/**
 * Two letters typed quickly on the same atoms make a two-letter element: p then t gives Pt, m then n gives Mn.
 * The first letter does whatever it normally does; if the second arrives in time and the pair names an element,
 * that first step is taken back and the element put in its place. Longer than this apart they stay two presses.
 */
const PAIR_MS = 500;
/** The atoms a letter would act on, so the second letter has to land on the same ones. */
const targetsOf = app => app.editor.targets().atoms.join(',');

/** Handle a keydown event. Returns true when a shortcut used the key. */
export function runShortcut(app, event) {
  const { editor } = app;
  if (editor.gesture) { // in the middle of a drag only Escape does something
    if (event.key === 'Escape') editor.cancel();
    return event.key === 'Escape';
  }
  const combo = comboOf(event), letter = /^[A-Z]$/.test(combo) ? combo : null;
  const waiting = editor.typedLetter;
  editor.typedLetter = null; // any other key ends the wait
  if (letter && waiting && Date.now() - waiting.at < PAIR_MS && waiting.on === targetsOf(app)) {
    const symbol = waiting.letter + combo.toLowerCase();
    if (ELEMENTS[symbol]) {
      for (let i = 0; i < 8 && editor.undoStack.length > waiting.mark; i++) editor.undo(); // take back what the first letter did
      app.run(`atom.label ${symbol}`);
      return true;
    }
  }
  const before = letter ? targetsOf(app) : '', mark = editor.undoStack.length;
  const found = findShortcut(app, combo);
  const used = !!found && app.run(found.action) !== false;
  // only wait for a second letter while the first left the same atoms in hand, so the undo above can be trusted
  if (before && before === targetsOf(app)) editor.typedLetter = { letter: combo, on: before, at: Date.now(), mark };
  return used;
}
