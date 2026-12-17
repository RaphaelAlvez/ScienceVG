// Built-in commands. Each can be started from a button, from shortcuts.js, or by a plugin with app.run('id').
//   run(app, value, extra): `value` is the text after the id, as in 'atom.label OMe'; `extra` is passed by buttons.
//   enabled(app), active(app): optional, for greying out or pressing in a button.
//   Returning false means "nothing to do here", which lets the browser handle the key.
import { PRESETS, setAtomText, fillRing, ringsWithin, analyse, addObject } from '../core/model.js';
import * as edit from '../core/edit.js';
import { bounds } from '../core/render.js';
import { hillText } from '../core/chem.js';
import { contract, expand } from './abbreviation-commands.js';

const hasSelection = app => app.editor.sel.size > 0;
const hasBonds = app => Object.keys(app.editor.doc.bonds).length > 0;
const BONDS = {
  single: [1, 'plain'], double: [2, 'plain'], triple: [3, 'plain'], wedge: [1, 'wedge'], hash: [1, 'hash'],
  hollow: [1, 'hollow'], bold: [1, 'bold'], dash: [1, 'dash'], wavy: [1, 'wavy'], dative: [1, 'dative'],
};
const RINGS = { benzene: { n: 6, aromatic: true }, chair: { n: 6, chair: true } };

export const commands = [
  /* =================== file =================== */
  { id: 'file.open', name: 'Open', icon: 'open', run: app => { app.files.open(); } },
  { id: 'file.save', name: 'Save', icon: 'save', run: app => { app.files.save(); } },
  { id: 'file.saveAs', name: 'Save as', icon: 'save', run: app => { app.files.save(true); } },
  { id: 'file.print', name: 'Print', icon: 'print', run: app => { app.files.print(); } },

  /* =================== edit =================== */
  { id: 'edit.undo', name: 'Undo', icon: 'undo', enabled: app => app.editor.undoStack.length > 0, run: app => app.editor.undo() },
  { id: 'edit.redo', name: 'Redo', icon: 'redo', enabled: app => app.editor.redoStack.length > 0, run: app => app.editor.redo() },
  { id: 'edit.cut', name: 'Cut', icon: 'cut', enabled: hasSelection, run: app => copy(app, true) },
  { id: 'edit.copy', name: 'Copy', icon: 'copy', enabled: hasSelection, run: app => copy(app, false) },
  { id: 'edit.paste', name: 'Paste', icon: 'paste', run: app => app.files.paste() },
  { id: 'edit.selectAll', name: 'Select all', icon: 'all', run: app => app.editor.selectAll() },
  {
    id: 'edit.duplicate', name: 'Duplicate', icon: 'copy', enabled: hasSelection,
    run({ editor }) {
      if (!editor.sel.size) return;
      const ids = editor.full();
      editor.select(editor.change(doc => edit.insert(doc, edit.extract(doc, ids), 12, 12)));
    },
  },
  {
    id: 'edit.delete', name: 'Delete', icon: 'trash', enabled: hasSelection,
    run({ editor }) { // the selection, or whatever is under the pointer
      const ids = new Set(editor.sel.size ? editor.sel : editor.hover ? [editor.hover.id] : []);
      if (ids.size) editor.change(doc => edit.removeIds(doc, ids));
    },
  },
  {
    id: 'edit.escape', name: 'Clear the selection, then pick the Select tool', icon: 'close',
    run({ editor }) { if (editor.sel.size) editor.select([]); else editor.setTool({ t: 'select' }); },
  },
  {
    id: 'edit.nudge', name: 'Move the selection a little', icon: 'select',
    run({ editor }, value) {
      if (!editor.sel.size) return false;
      const [dx, dy] = value.split(' ').map(Number), ids = editor.full();
      editor.change(doc => edit.transform(doc, ids, p => ({ x: p.x + dx, y: p.y + dy })));
    },
  },

  /* =================== atoms, bonds and rings =================== */
  {
    // Selected atoms, the atom under the pointer (shortcuts only), or else arm the tool that places this label.
    id: 'atom.label', name: label => `Label ${label}`, icon: 'text',
    run({ editor }, label, extra) {
      const { atoms, own } = editor.targets();
      if (atoms.length && (own || !extra?.button)) editor.change(doc => atoms.forEach(id => setAtomText(doc, id, label)));
      else editor.setTool({ t: 'atom', el: label });
    },
  },
  { id: 'atom.edit', name: 'Type a label', icon: 'text', run: ({ editor }) => { const { atoms } = editor.targets(); if (!atoms.length) return false; editor.editAtom(atoms[0], atoms); } },
  {
    id: 'atom.charge', name: q => +q > 0 ? 'Raise the charge' : 'Lower the charge', icon: 'plus',
    run({ editor }, q) { const { atoms } = editor.targets(); editor.change(doc => atoms.forEach(id => edit.addCharge(doc.atoms[id], +q))); },
  },
  {
    id: 'atom.grow', name: order => `Grow a ${['', 'single', 'double', 'triple'][order]} bond`, icon: 'bond-plain-1',
    run({ editor }, order) {
      const { atoms, own } = editor.targets();
      const made = editor.change(doc => atoms.map(id => edit.sprout(doc, id, { order: +order }).id));
      if (own) editor.select(made);
      else if (made.length) { editor.hover = { type: 'atom', id: made[0] }; editor.drawOverlay(); } // so the next key continues from here
    },
  },
  {
    id: 'bond.set', name: kind => kind[0].toUpperCase() + kind.slice(1) + ' bond', icon: 'bond-plain-1',
    run({ editor }, kind) {
      const [order, type] = BONDS[kind], { bonds } = editor.targets();
      editor.change(doc => edit.setBonds(doc, bonds, { order, type }));
    },
  },
  {
    id: 'ring.attach', name: ring => ring in RINGS ? `Attach ${ring}` : `Attach a ${ring}-membered ring`, icon: 'ring-6',
    run({ editor }, name) {
      const ring = RINGS[name] || { n: +name }, { atoms, bonds } = editor.targets();
      if (atoms.length && bonds.length) return; // a whole molecule is selected: where the ring should go is unclear
      const mouse = editor.pointer;
      editor.change(doc => {
        for (const id of atoms) edit.addRing(doc, ring, { atom: edit.sprout(doc, id).id });
        for (const id of bonds) edit.addRing(doc, ring, { bond: id, mouse });
      });
    },
  },

  /* =================== abbreviations =================== */
  { id: 'abbreviation.expand', name: 'Expand a label', icon: 'expand', run: expand },
  { id: 'abbreviation.contract', name: 'Shorten to a label', icon: 'contract', run: contract },
  { id: 'abbreviation.library', name: 'Abbreviations', icon: 'library', run: app => app.ui.showAbbreviations() },

  /* =================== structure and arrangement =================== */
  {
    id: 'structure.clean', name: 'Clean up', icon: 'clean',
    run(app) {
      if (!hasBonds(app)) return app.ui.toast('Draw a structure first.');
      const { editor } = app;
      editor.change(doc => edit.cleanUp(doc, editor.sel.size ? editor.full() : null));
    },
  },
  {
    id: 'structure.formula', name: 'Formula', icon: 'formula',
    run(app) { // a caption with the formula and weight under the structure
      const { editor } = app, ids = editor.sel.size ? [...editor.full()] : null, result = analyse(editor.doc, ids);
      if (!result.atoms) return app.ui.toast('Draw a structure first.');
      const atoms = (ids || Object.keys(editor.doc.atoms)).filter(id => editor.doc.atoms[id]), box = bounds(editor.doc, new Set(atoms));
      const text = `${hillText(result.f)}\nMW ${result.mw.toFixed(2)}`;
      const caption = editor.change(doc => addObject(doc, { type: 'text', ...editor.text, align: 'center', chem: true, x: (box[0] + box[2]) / 2, y: box[3] + editor.text.size, text }).id);
      editor.setTool({ t: 'select' });
      editor.select([caption]);
    },
  },
  { id: 'structure.check', name: 'Check', icon: 'check', active: app => app.editor.check, run: app => { app.editor.check = !app.editor.check; app.editor.render(); app.ui.refresh(); } },
  { id: 'arrange.rotateLeft', name: 'Rotate left', icon: 'rotl', run: app => app.editor.turn(-90) },
  { id: 'arrange.rotateRight', name: 'Rotate right', icon: 'rotr', run: app => app.editor.turn(90) },
  { id: 'arrange.flipHorizontal', name: 'Flip horizontal', icon: 'fliph', run: app => app.editor.flip('h') },
  { id: 'arrange.flipVertical', name: 'Flip vertical', icon: 'flipv', run: app => app.editor.flip('v') },
  { id: 'arrange.front', name: 'Bring forward', icon: 'front', run: app => order(app, true) },
  { id: 'arrange.back', name: 'Send backward', icon: 'back', run: app => order(app, false) },
  {
    // value: left, center, right, top, middle, bottom, distH or distV
    id: 'arrange.align', name: 'Align', icon: 'align',
    run(app, how) {
      const { editor } = app;
      if (edit.unitsOf(editor.doc, editor.scope()).length < 2) return app.ui.toast('Align needs two or more molecules or objects.');
      editor.change(doc => edit.align(doc, editor.scope(), how));
    },
  },

  /* =================== style =================== */
  {
    id: 'style.preset', name: name => `${name} style`, icon: 'settings',
    run({ editor }, name) { editor.change(doc => { edit.applyStyle(doc, PRESETS[name], name); editor.text.size = doc.style.fontSize; }); },
  },
  { id: 'style.colorByElement', name: 'By element', icon: 'element', active: app => app.editor.doc.style.colorByElement, run: app => app.editor.change(doc => { doc.style.colorByElement = !doc.style.colorByElement; }) },
  { id: 'style.outlineHighlights', name: 'Outline', icon: 'outline', active: app => app.editor.doc.style.highlightStyle !== 'solid', run: app => app.editor.change(doc => { doc.style.highlightStyle = doc.style.highlightStyle === 'solid' ? 'outline' : 'solid'; }) },
  { id: 'style.endCarbons', name: 'End carbons', icon: 'name', active: app => app.editor.doc.style.showTerminalC, run: app => app.editor.change(doc => { doc.style.showTerminalC = !doc.style.showTerminalC; }) },
  {
    id: 'style.color', name: 'Colour', icon: 'color',
    run({ editor, ui }, value, color) {
      const ink = color === '#000000' ? null : color;
      editor.color = ink;
      if (!editor.sel.size) return editor.setTool({ t: 'paint', kind: 'color', color: ink });
      const ids = editor.picked();
      editor.change(doc => { for (const id of ids) { const x = doc.atoms[id] || doc.bonds[id] || doc.objects[id]; if (x) x.color = ink; } });
      ui.refresh();
    },
  },
  {
    id: 'style.highlight', name: 'Highlight', icon: 'highlight',
    run({ editor }, value, color) {
      if (color) editor.brush.highlight = color;
      if (!editor.sel.size) return editor.setTool({ t: 'paint', kind: 'highlight', color });
      const ids = editor.picked();
      editor.change(doc => { for (const id of ids) { const x = doc.atoms[id] || doc.bonds[id]; if (x) x.hl = color; } });
    },
  },
  {
    id: 'style.ringFill', name: 'Ring fill', icon: 'fill',
    run({ editor, ui }, value, color) {
      if (color) editor.brush.ring = color;
      const rings = editor.sel.size ? ringsWithin(editor.doc, editor.full()) : [];
      if (rings.length) return editor.change(doc => rings.forEach(ring => fillRing(doc, ring, color)));
      if (editor.sel.size) ui.toast('No whole ring is selected. Click inside a ring to fill it.');
      editor.setTool({ t: 'paint', kind: 'ring', color });
    },
  },

  /* =================== view and help =================== */
  { id: 'view.zoomIn', name: 'Zoom in', icon: 'zoomin', run: app => app.editor.setZoom(app.editor.zoom * 1.25) },
  { id: 'view.zoomOut', name: 'Zoom out', icon: 'zoomout', run: app => app.editor.setZoom(app.editor.zoom / 1.25) },
  { id: 'view.zoom100', name: '100%', icon: 'full', run: app => app.editor.setZoom(1) },
  { id: 'view.fitWidth', name: 'Page width', icon: 'fitw', run: app => app.editor.fitWidth() },
  { id: 'view.fitPage', name: 'Whole page', icon: 'fitp', run: app => app.editor.fitPage() },
  { id: 'view.grid', name: 'Grid', icon: 'grid', active: app => app.editor.grid, run: app => { app.editor.grid = !app.editor.grid; app.editor.render(); app.ui.refresh(); } },
  { id: 'help.shortcuts', name: 'Shortcuts', icon: 'help', run: app => app.ui.showShortcuts() },
  { id: 'plugins.manage', name: 'Manage plugins', icon: 'plugin', run: app => app.ui.showPlugins() },
  { id: 'plugins.install', name: 'Install plugin', icon: 'open', run: app => app.plugins.chooseFile() },
];

/** Copy or cut, unless the user is copying ordinary text somewhere in the window. */
function copy(app, cut) {
  if (!app.editor.sel.size || app.files.editing()) return false;
  app.files.copy(cut);
}
/** Draw objects after (in front of) or before (behind) the others. */
function order(app, front) {
  const { editor } = app, ids = editor.selected('objects').map(o => o.id);
  if (!ids.length) return app.ui.toast('Select a shape, arrow or caption first.');
  editor.change(doc => {
    for (const id of ids) {
      const { [id]: o, ...others } = doc.objects;
      o.back = !front;
      doc.objects = front ? { ...others, [id]: o } : { [id]: o, ...others };
    }
  });
}
