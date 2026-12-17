// Label an atom, edit a caption, or start a new caption on empty space.
export default {
  id: 'text',
  hint: 'Click an atom to label it, or empty space for a caption',
  cursor: 'text',
  buttons: [{ id: 'text', name: 'Text', icon: 'text' }],
  click(g) {
    if (g.atom) g.editor.editAtom(g.atom);
    else if (g.object && g.doc.objects[g.object].type === 'text') g.editor.editText(g.object);
    else if (!g.hit && !g.wasEditing) g.editor.editText(null, g.start);
    else return false;
    return true; // a text box is open, so there is nothing to record yet
  },
};
