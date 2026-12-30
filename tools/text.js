// Label an atom, edit a caption or the text beside brackets, or start a new caption on empty space.
import { bracketTextAt } from '../src/app/hit-testing.js';
import { cellHit } from '../src/core/table.js';
/** Brackets whose subscript or superscript is at the pointer, or the brackets that were clicked: [id, 'sub' or 'sup']. */
function bracket(g) {
  const reach = 4 / g.editor.k, brackets = Object.values(g.doc.objects).filter(o => o.type === 'bracket');
  for (const o of brackets) { const which = bracketTextAt(g.doc, o, g.start, reach, true); if (which) return [o.id, which]; }
  const o = g.object && g.doc.objects[g.object];
  if (o?.type === 'bracket') return [o.id, g.start.y < (o.y1 + o.y2) / 2 ? 'sup' : 'sub'];
  return null;
}

export default {
  id: 'text',
  hint: 'Click an atom to label it, a table cell to type in it, beside brackets for their subscript, or empty space for a caption',
  cursor: 'text',
  buttons: [{ id: 'text', name: 'Text', icon: 'text' }],
  click(g) {
    const o = g.object && g.doc.objects[g.object];
    if (g.atom) g.editor.editAtom(g.atom);
    else if (o?.type === 'table') { const cell = cellHit(o, g.start); if (!cell) return false; g.editor.editTableCell(o.id, cell.row, cell.col); }
    else if (o?.type === 'text') g.editor.editText(g.object);
    else if (bracket(g)) g.editor.editBracketText(...bracket(g));
    else if (!g.hit && !g.wasEditing) g.editor.editText(null, g.start);
    else return false;
    return true; // a text box is open, so there is nothing to record yet
  },
};
