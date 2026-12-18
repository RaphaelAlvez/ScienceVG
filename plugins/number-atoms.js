// Example plugin: a command with a shortcut.
// Writes a small number beside every atom, or beside the selected ones. The numbers belong to their atoms, so they move
// with the structure, and can still be dragged somewhere else on their own.
export default {
  id: 'number-atoms',
  name: 'Number atoms',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Writes a number beside each atom, as used in NMR assignments.',

  setup(app) {
    const { addObject, adjacency } = app.core.model, { labelVisible } = app.core.render;

    /** The direction (in radians) with the most room between an atom's bonds. */
    function freeDirection(atom, neighbours, labelled) {
      const bonds = neighbours.map(({ o }) => Math.atan2(o.y - atom.y, o.x - atom.x));
      const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); // angle between two directions
      let best = -Math.PI / 2, most = -1;
      for (let i = 0; i < 24; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 12; // try every 15°, starting straight up
        const sideways = labelled ? Math.abs(Math.cos(angle)) : 0; // labels are wide, so stay above or below them
        const room = Math.min(Math.PI, ...bonds.map(b => turn(b, angle))) - sideways;
        if (room > most + 0.01) { most = room; best = angle; }
      }
      return best;
    }

    app.addCommand({
      id: 'number-atoms.run',
      name: 'Number atoms',
      icon: '<path d="M4 17l8-10 8 10"/><text x="9" y="22" font-size="9" fill="currentColor" stroke="none">1</text>',
      run() {
        const { editor } = app, selected = editor.selected('atoms');
        const atoms = selected.length ? selected : Object.values(editor.doc.atoms);
        if (!atoms.length) return app.ui.toast('Draw a structure first.');

        // editor.change() makes the whole edit one undo step.
        editor.change(doc => {
          const numbered = new Set(atoms.map(a => a.id)); // numbering again replaces the old numbers
          for (const o of Object.values(doc.objects)) if (numbered.has(o.on) && /^\d+'*$/.test(o.text)) delete doc.objects[o.id];
          const neighbours = adjacency(doc), size = doc.style.fontSize * 0.65;
          atoms.forEach((atom, i) => {
            const labelled = labelVisible(doc, atom, neighbours[atom.id]);
            const angle = freeDirection(atom, neighbours[atom.id], labelled);
            const distance = doc.style.bondLength * (labelled ? 0.75 : 0.5);
            addObject(doc, {
              type: 'text', text: String(i + 1), font: doc.style.font, size,
              align: 'center', bold: false, italic: false, chem: false, color: '#0b6b70', on: atom.id,
              x: atom.x + Math.cos(angle) * distance,
              y: atom.y + Math.sin(angle) * distance - size * 0.6,
            });
          });
        });
      },
    });
    app.addShortcut('Ctrl+Shift+N', 'number-atoms.run');
  },
};
