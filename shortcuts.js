// Keyboard shortcuts. Add or change lines here, then run `npm run build`.
//
//   'keys': 'action'
//
// Keys:    letters, digits, or names such as Enter, Delete, F1 and ArrowLeft, with Ctrl+, Alt+ or Shift+ in front.
//          Write the + key as Plus. Ctrl also means Cmd on a Mac.
// Action:  the id of a command or tool button, with an optional value after a space.
//          'atom.label OMe' sets a label, 'bond.set wedge' a bond type, 'bond.single' picks the single bond tool.
//          Any label works, including every abbreviation in the abbreviations/ folder: 'Shift+G': 'atom.label Boc'
//
// Two letters typed quickly (under half a second) on the same atom make a two-letter element without being
// listed here: p then t gives Pt, m then n gives Mn, t then i gives Ti. What the first letter did on its own is
// taken back, so the pair is one step to undo.
//
// Paste (Ctrl+V) is missing here because the browser handles it.
// Press F1 in the program to see the result. Plugins can add shortcuts too, with app.addShortcut().
export default {
  // Always available.
  always: {
    'Ctrl+O': 'file.open',
    'Ctrl+S': 'file.save',
    'Ctrl+Shift+S': 'file.saveAs',
    'Ctrl+P': 'file.print',

    'Ctrl+Z': 'edit.undo',
    'Ctrl+Y': 'edit.redo',
    'Ctrl+Shift+Z': 'edit.redo',
    'Ctrl+X': 'edit.cut',
    'Ctrl+C': 'edit.copy',
    'Ctrl+D': 'edit.duplicate',
    'Ctrl+G': 'arrange.group',
    'Ctrl+Shift+G': 'arrange.ungroup',
    'Ctrl+A': 'edit.selectAll',
    'Ctrl+B': 'text.bold',
    'Ctrl+I': 'text.italic',
    'Ctrl+U': 'text.underline',
    'Delete': 'edit.delete',
    'Backspace': 'edit.delete',
    'Escape': 'edit.escape',

    'ArrowLeft': 'edit.nudge -1 0',
    'ArrowRight': 'edit.nudge 1 0',
    'ArrowUp': 'edit.nudge 0 -1',
    'ArrowDown': 'edit.nudge 0 1',
    'Shift+ArrowLeft': 'edit.nudge -10 0',
    'Shift+ArrowRight': 'edit.nudge 10 0',
    'Shift+ArrowUp': 'edit.nudge 0 -10',
    'Shift+ArrowDown': 'edit.nudge 0 10',

    'Ctrl+K': 'structure.clean',
    'Ctrl+R': 'arrange.rotateBy',
    'Ctrl+J': 'structure.join',
    'Ctrl+Plus': 'view.zoomIn',
    'Ctrl+=': 'view.zoomIn',
    'Ctrl+-': 'view.zoomOut',
    'Ctrl+0': 'view.zoom100',
    'F1': 'help.shortcuts',
  },

  // With atoms selected, or while pointing at an atom.
  onAtoms: {
    'C': 'atom.label C',
    'N': 'atom.label N',
    'O': 'atom.label O',
    'S': 'atom.label S',
    'P': 'atom.label P',
    'F': 'atom.label F',
    'H': 'atom.label H',
    'I': 'atom.label I',
    'B': 'atom.label Br',
    'L': 'atom.label Cl',
    'R': 'atom.label R',
    'Shift+B': 'atom.label B',
    'Shift+S': 'atom.label Si',

    'M': 'atom.label Me',
    'E': 'atom.label Et',
    'Shift+P': 'atom.label Ph',
    'Shift+A': 'atom.label Ac',
    'Shift+T': 'atom.label Ts',
    'Shift+M': 'atom.label OMe',

    '1': 'atom.grow 1',
    '2': 'atom.grow 2',
    '3': 'atom.grow 3',
    '5': 'ring.attach 5',
    '6': 'ring.attach 6',
    'A': 'ring.attach benzene',

    'Plus': 'atom.charge 1',
    '=': 'atom.charge 1',
    '-': 'atom.charge -1',
    'Enter': 'atom.edit',
    'X': 'abbreviation.expand',
    'Shift+X': 'abbreviation.contract',
  },

  // With bonds selected, or while pointing at a bond.
  onBonds: {
    '1': 'bond.set single',
    '2': 'bond.set double',
    '3': 'bond.set triple',
    'W': 'bond.set wedge',
    'H': 'bond.set hash',
    'B': 'bond.set bold',
    'D': 'bond.set dash',
    '.': 'bond.set dot',
    'Y': 'bond.set wavy',
    '5': 'ring.attach 5',
    '6': 'ring.attach 6',
    'A': 'ring.attach benzene',
  },

  // With nothing selected and the pointer on empty space: pick a tool.
  onCanvas: {
    'V': 'select',
    'L': 'lasso',
    'E': 'erase',
    'T': 'text',
    'C': 'chain',
    '1': 'bond.single',
    '2': 'bond.double',
    '3': 'bond.triple',
    'W': 'bond.wedge',
    'H': 'bond.hash',
    'A': 'ring.benzene',
    '5': 'ring.5',
    '6': 'ring.6',
    'R': 'arrow.forward',
  },
};
