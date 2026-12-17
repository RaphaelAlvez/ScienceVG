// Add lone pairs and radical electrons.
const MOST = { lone: 4, radical: 2 };

export default {
  id: 'electrons',
  hint: 'Click an atom to add · Shift-click to remove',
  buttons: [
    { id: 'electrons.radical', name: 'Radical', icon: 'radical', options: { kind: 'radical' } },
    { id: 'electrons.lone', name: 'Lone pair', icon: 'lone', options: { kind: 'lone' } },
  ],
  click(g) {
    if (!g.atom) return;
    const atom = g.doc.atoms[g.atom], { kind } = g.options;
    // Clicking past the maximum starts again at none.
    atom[kind] = g.event.shiftKey ? Math.max(0, atom[kind] - 1) : (atom[kind] + 1) % (MOST[kind] + 1);
  },
};
