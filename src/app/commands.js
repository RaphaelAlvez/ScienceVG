// Built-in commands. Each can be started from a button, from shortcuts.js, or by a plugin with app.run('id').
//   run(app, value, extra): `value` is the text after the id, as in 'atom.label OMe'; `extra` is passed by buttons.
//   enabled(app), active(app): optional, for greying out or pressing in a button.
//   Returning false means "nothing to do here", which lets the browser handle the key.
import { COMPOUND_KINDS, nextCompoundNumber } from '../core/compounds.js';
import { PRESETS, components, setAtomText, fillRing, ringsWithin, analyse, addObject, pageTop, PAGE_GAP, findBond, markRing, ringFill, kekulize, adjacency } from '../core/model.js';
import * as edit from '../core/edit.js';
import { splitArrow, ellipseToArrows } from '../core/arrow.js';
import { bounds, labelVisible, mustShowC } from '../core/render.js';
import { hillText, elementColor } from '../core/chem.js';
import { captionStyle, setCaptionStyle, toggleCaptionFormat } from './caption-style.js';
import { contract, expand } from './abbreviation-commands.js';

const hasSelection = app => app.editor.sel.size > 0;
/**
 * Put compound labels of these kinds under the selected structures (or all of them): GR-11.3. A structure keeps one
 * label of each kind. Numbers count on from the highest one in the drawing.
 */
export function addCompoundLabels(app, kinds) {
  const { editor } = app, doc0 = editor.doc, picked = editor.sel.size ? editor.full() : null;
  if (picked) for (const id of [...picked]) if (doc0.objects[id]?.compound) picked.add(doc0.objects[id].on); // a label stands for its structure
  const mols = components(doc0).filter(c => c.length && (!picked || c.some(id => picked.has(id))) && !c.every(id => doc0.atoms[id].centre));
  if (!mols.length) return app.ui.toast('Draw a structure first.');
  const made = editor.change(doc => mols.flatMap(ids => kinds.filter(kind => !Object.values(doc.objects).some(o => o.compound?.kind === kind && ids.includes(o.on))).map(kind => {
    const text = kind === 'number' ? nextCompoundNumber(doc) : kind === 'name' ? 'Name' : '';
    return addObject(doc, { type: 'text', ...editor.text, color: null, text, bold: kind === 'number', chem: kind === 'formula', align: 'center', width: null, x: 0, y: 0, on: ids[0], compound: { kind, gap: null } }).id;
  })));
  if (!made.length) return app.ui.toast('These structures have that label already.');
  editor.setTool({ t: 'select' });
  editor.select(made);
}
/** The atoms, in order, of bonds that form one unbranched open row, or null. */
function openPath(doc, bondIds) {
  if (bondIds.length < 2) return null;
  const deg = {}, next = {};
  for (const id of bondIds) {
    const b = doc.bonds[id];
    for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) { deg[p] = (deg[p] || 0) + 1; (next[p] ||= []).push(q); }
  }
  const ends = Object.keys(deg).filter(a => deg[a] === 1);
  if (ends.length !== 2 || Object.values(deg).some(n => n > 2)) return null;
  const path = [ends[0]];
  while (path.length <= bondIds.length) {
    const n = next[path.at(-1)].find(q => q !== path.at(-2));
    if (!n) break;
    path.push(n);
  }
  return path.length === bondIds.length + 1 ? path : null;
}
const hasBonds = app => Object.keys(app.editor.doc.bonds).length > 0;
const BONDS = {
  single: [1, 'plain'], double: [2, 'plain'], triple: [3, 'plain'], wedge: [1, 'wedge'], hash: [1, 'hash'],
  hollow: [1, 'hollow'], bold: [1, 'bold'], dash: [1, 'dash'], dot: [1, 'dot'], wavy: [1, 'wavy'], dative: [1, 'dative'],
};
const RINGS = { benzene: { n: 6, aromatic: true }, chair: { n: 6, chair: true } };

/** Shapes with an inside: boxes, ellipses and closed curves. */
export const canFill = o => o.type === 'shape' && o.kind !== 'image' && o.kind !== 'line' && (o.kind !== 'path' || o.closed);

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
  { id: 'edit.copyAs', name: 'Copy as', icon: 'copy-as', run: (app, kind) => app.files.copyAs(kind || 'png') },
  { id: 'file.exportChemDraw', name: 'Export to ChemDraw', icon: 'ring-a', run: app => app.files.export('chemdraw') },
  { id: 'file.exportPowerPoint', name: 'Export to PowerPoint', icon: 'slides', run: app => app.files.export('pptx') },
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
      const { atoms, own } = editor.targets(), doc0 = editor.doc;
      const carbons = label === 'C' && atoms.length && atoms.every(id => { const a = doc0.atoms[id]; return a.el === 'C' && !a.label && !a.charge && !a.isotope && !a.centre; });
      if (carbons && !extra?.button) { // C on a carbon shows its C, or hides it again
        const adj = adjacency(doc0), shown = atoms.every(id => labelVisible(doc0, doc0.atoms[id], adj[id]));
        return editor.change(doc => atoms.forEach(id => { doc.atoms[id].show = shown ? (mustShowC(doc, doc.atoms[id], adj[id]) ? 'hide' : false) : true; }));
      }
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
      const marks = [...editor.sel].filter(id => editor.doc.rings[id]?.circle), line = { single: null, dash: 'dash', dot: 'dot' }[kind];
      if (marks.length && line !== undefined) return editor.change(doc => marks.forEach(id => { if (line) doc.rings[id].line = line; else delete doc.rings[id].line; }));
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

  /* =================== captions =================== */
  ...[['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['strike', 'Strikethrough'], ['sub', 'Subscript'], ['sup', 'Superscript']].map(([format, name]) => ({
    id: 'text.' + format, name, icon: format, active: app => !!captionStyle(app.editor)[format], run: app => toggleCaptionFormat(app, format),
  })),
  { id: 'text.formula', name: 'Chemical formula', icon: 'chem', active: app => captionStyle(app.editor).chem, run: app => setCaptionStyle(app, { chem: !captionStyle(app.editor).chem }) },
  {
    id: 'text.fit', name: 'Fit the box to the text', icon: 'fitw',
    run({ editor }) { // the box gets as wide as its longest line again
      const ids = editor.selected('objects').filter(o => o.type === 'text' && o.width).map(o => o.id);
      editor.change(doc => ids.forEach(id => { const o = doc.objects[id], { align } = o; edit.alignText(o, 'left'); o.width = null; edit.alignText(o, align); }));
    },
  },
  {
    id: 'text.attach', name: 'Attach to the nearest atom', icon: 'text',
    run({ editor, ui }) { // it then moves with the structure
      const captions = editor.selected('objects').filter(o => o.type === 'text');
      let n = 0;
      editor.change(doc => captions.forEach(({ id }) => {
        const b = bounds(doc, new Set([id])), atom = edit.atomNear(doc, { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, doc.style.bondLength * 2);
        if (atom) { doc.objects[id].on = atom.id; n++; }
      }));
      ui.toast(n ? `Attached ${n} caption${n > 1 ? 's' : ''}. They now move with the structure.` : 'There is no atom close enough.');
    },
  },
  { id: 'text.detach', name: 'Detach', icon: 'text', run: ({ editor }) => { const ids = editor.selected('objects').map(o => o.id); editor.change(doc => ids.forEach(id => { if (doc.objects[id].on) doc.objects[id].on = null; })); } },
  {
    id: 'arrow.text', name: side => `Text ${side} the arrow`, icon: 'text', // value: above or below
    run({ editor, ui }, side) {
      const arrow = editor.selected('objects').find(o => o.type === 'arrow');
      if (!arrow) return ui.toast('Select an arrow first.');
      editor.editArrowText(arrow.id, side === 'below' ? -1 : 1);
    },
  },

  /* =================== structure and arrangement =================== */
  {
    id: 'structure.clean', name: 'Clean up', icon: 'clean',
    run(app) {
      if (!hasBonds(app)) return app.ui.toast('Draw a structure first.');
      const { editor } = app, { doc } = editor, last = editor.lastCleanUp, again = last && last.doc === JSON.stringify(doc), press = again ? last.press + 1 : 0;
      const full = editor.sel.size ? editor.full() : null, bonds = full ? [...full].filter(id => doc.bonds[id]) : [];
      const options = { ...app.settings.get('cleanUp'), press, ...(again && { odd: last.odd }) };
      if (bonds.length === 1 && [...full].every(id => doc.bonds[id] || doc.atoms[id] && (doc.bonds[bonds[0]].a === id || doc.bonds[bonds[0]].b === id) || doc.objects[id])) {
        options.refBond = [doc.bonds[bonds[0]].a, doc.bonds[bonds[0]].b]; // one bond: Clean up goes by it
      } else if (bonds.length > 1) { // a chain, part of a molecule: only that is put at good angles
        const atoms = new Set([...full].filter(id => doc.atoms[id])), mol = components(doc).find(c => c.some(id => atoms.has(id)));
        if (mol && mol.some(id => !atoms.has(id)) && components(doc).filter(c => c.some(id => atoms.has(id))).length === 1) {
          let marks;
          editor.change(d => { marks = edit.straightenChain(d, atoms); });
          if (marks) return editor.flash(marks);
        }
      }
      // a press that would give the same picture again goes on to the next one
      const where = d => JSON.stringify(Object.values(d.atoms).map(a => [Math.round(a.x * 100), Math.round(a.y * 100)]));
      for (let tries = 0; press > 0 && tries < 8; tries++) {
        const trial = JSON.parse(JSON.stringify(doc));
        edit.cleanUp(trial, full, options);
        if (where(trial) !== where(doc)) break;
        options.press++;
      }
      const ref = editor.change(d => edit.cleanUp(d, full, options));
      editor.lastCleanUp = { doc: JSON.stringify(editor.doc), press: options.press, odd: press === 0 ? !!ref?.odd : last.odd }; // the next Clean up in a row goes on from here
      if (ref) editor.flash(ref); // what Clean up went by
    },
  },
  {
    id: 'structure.join', name: 'Join atoms', icon: 'bond-plain-1',
    run({ editor, ui }) { // two selected atoms become one: joins two fragments or closes a ring
      const atoms = editor.selected('atoms');
      if (atoms.length !== 2) return ui.toast('Select exactly two atoms to join them into one.');
      if (findBond(editor.doc, atoms[0].id, atoms[1].id)) return ui.toast('These atoms are bonded to each other. Pick two atoms that are not.');
      editor.change(doc => edit.joinAtoms(doc, atoms[0].id, atoms[1].id));
      editor.select([...editor.sel].filter(id => editor.doc.atoms[id]));
    },
  },
  {
    id: 'structure.formula', name: 'Formula', icon: 'formula',
    run: app => addCompoundLabels(app, ['formula', 'weight']), // they follow the structure as it changes
  },
  {
    id: 'structure.compound', name: kind => kind && COMPOUND_KINDS[kind] ? `Label: ${COMPOUND_KINDS[kind].toLowerCase()}` : 'Compound label', icon: 'compound',
    run: (app, kind) => addCompoundLabels(app, [COMPOUND_KINDS[kind] ? kind : 'number']),
  },
  { id: 'structure.check', name: 'Check', icon: 'check', active: app => app.editor.check, run: app => { app.editor.check = !app.editor.check; app.editor.render(); app.ui.refresh(); } },
  { id: 'arrange.rotateLeft', name: 'Rotate left', icon: 'rotl', run: app => app.editor.turn(-90) },
  { id: 'arrange.rotateRight', name: 'Rotate right', icon: 'rotr', run: app => app.editor.turn(90) },
  {
    id: 'arrange.rotateBy', name: 'Rotate by…', icon: 'rotr',
    run({ editor, ui }, value) { // the selection, or everything, about its middle; clockwise in degrees
      if (Number.isFinite(+value) && value !== undefined && value !== '') return editor.turn(+value);
      const { h, field, openDialog } = ui;
      const input = h('input', { type: 'number', step: 'any', value: editor.lastTurn ?? 15, style: 'width:7em' });
      const preset = (deg, title) => h('button', { type: 'button', className: 'btn', textContent: deg + '°', title, onclick: () => { input.value = deg; input.focus(); } });
      const row = (label, ...buttons) => h('div', { className: 'field' }, h('label', { textContent: label }), h('div', { className: 'row' }, ...buttons));
      const dialog = h('dialog', {},
        h('h2', { textContent: 'Rotate by' }),
        field('Degrees, clockwise', input),
        h('p', { className: 'note', textContent: 'A negative angle turns the other way. Ring angles: a 6-membered ring repeats every 60°, and 30° turns it from a point on top to a side on top. A 5-membered ring repeats every 72° (inside angles 108°), and 36° turns it from point to side. A 7-membered ring repeats every 51.43° (inside angles 128.57°), and 25.71° turns it from point to side.' }),
        row('6-membered', preset(30, 'Point on top ↔ side on top'), preset(60, 'One ring step')),
        row('5-membered', preset(18, 'A side upright ↔ across'), preset(36, 'Point on top ↔ side on top'), preset(72, 'One ring step')),
        row('7-membered', preset(25.71, 'Point on top ↔ side on top'), preset(51.43, 'One ring step'), preset(12.86, 'A side upright ↔ across')),
        row('Other', preset(15, ''), preset(45, ''), preset(90, ''), preset(180, '')),
        h('div', { className: 'actions' },
          h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close('') }),
          h('button', { className: 'btn primary', textContent: 'Rotate', onclick: () => dialog.close('ok') })));
      dialog.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dialog.close('ok'); } });
      openDialog(dialog).then(answer => {
        const deg = parseFloat(input.value);
        if (answer !== 'ok' || !Number.isFinite(deg)) return;
        editor.lastTurn = deg;
        editor.turn(deg);
      });
      setTimeout(() => input.select(), 0);
    },
  },
  { id: 'arrange.flipHorizontal', name: 'Flip horizontal', icon: 'fliph', run: app => app.editor.flip('h') },
  { id: 'arrange.flipVertical', name: 'Flip vertical', icon: 'flipv', run: app => app.editor.flip('v') },
  {
    id: 'arrange.group', name: 'Group', icon: 'group',
    run({ editor, ui }) {
      const ids = editor.full();
      if (edit.unitsOf(editor.doc, ids).length < 2 && ![...ids].some(id => editor.doc.objects[id])) return ui.toast('Select two or more things to group.');
      editor.change(doc => edit.group(doc, ids));
      editor.select(ids);
      ui.toast('Grouped. Click any part to select the whole group.');
    },
  },
  { id: 'arrange.ungroup', name: 'Ungroup', icon: 'ungroup', run: ({ editor }) => { const ids = editor.full(); editor.change(doc => edit.ungroup(doc, ids)); } },
  {
    id: 'arrow.break', name: 'Break in two', icon: 'cut',
    run({ editor, ui }) { // arrows break at their middle; circles and ellipses become two curved arrows
      const ids = editor.selected('objects').filter(o => o.type === 'arrow' || (o.type === 'shape' && o.kind === 'ellipse')).map(o => o.id);
      if (!ids.length) return ui.toast('Select an arrow, a line or a circle first.');
      const made = editor.change(doc => ids.flatMap(id => {
        const o = doc.objects[id], parts = o.type === 'arrow' ? splitArrow(o) : ellipseToArrows(o);
        delete doc.objects[id];
        return parts.map(p => addObject(doc, p).id);
      }));
      editor.select(made);
    },
  },
  { id: 'arrange.front', name: 'Bring to front', icon: 'front', run: app => order(app, true) },
  { id: 'arrange.back', name: 'Send to back', icon: 'back', run: app => order(app, false) },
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
  {
    // Done once: each selected atom (or every atom) gets the colour of its element. Any atom can be recoloured afterwards.
    id: 'style.colorByElement', name: 'Colour by element', icon: 'element',
    run({ editor, ui }) {
      const atoms = [...(editor.sel.size ? editor.full() : Object.keys(editor.doc.atoms))].filter(id => editor.doc.atoms[id]);
      if (!atoms.length) return ui.toast(editor.sel.size ? 'No atoms are selected.' : 'Draw a structure first.');
      editor.change(doc => atoms.forEach(id => { doc.atoms[id].color = elementColor(doc.atoms[id]); }));
      ui.refresh();
    },
  },
  { id: 'style.outlineHighlights', name: 'Draw highlights as outlines', icon: 'outline', active: app => app.editor.doc.style.highlightStyle !== 'solid', run: app => app.editor.change(doc => { doc.style.highlightStyle = doc.style.highlightStyle === 'solid' ? 'outline' : 'solid'; }) },
  { id: 'style.endCarbons', name: 'End carbons', icon: 'name', active: app => app.editor.doc.style.showTerminalC, run: app => app.editor.change(doc => { doc.style.showTerminalC = !doc.style.showTerminalC; }) },
  {
    id: 'style.color', name: 'Colour', icon: 'color',
    run({ editor, ui }, value, color) {
      const ink = color === '#000000' ? null : color;
      editor.color = ink;
      if (editor.box?.restyle) return editor.box.restyle({ color: ink });
      if (!editor.sel.size) return editor.setTool({ t: 'paint', kind: 'color', color: ink });
      const ids = editor.picked();
      editor.change(doc => { for (const id of ids) { const x = doc.atoms[id] || doc.bonds[id] || doc.objects[id]; if (x) x.color = ink; else if (doc.rings[id]?.circle) { if (ink) doc.rings[id].ink = ink; else delete doc.rings[id].ink; } } });
      ui.refresh();
    },
  },
  {
    id: 'style.highlight', name: 'Highlight', icon: 'highlight',
    run({ editor }, value, color) {
      if (color) editor.brush.highlight = color;
      if (!editor.sel.size) return editor.setTool({ t: 'paint', kind: 'highlight', color });
      const ids = editor.picked();
      editor.change(doc => { for (const id of ids) { const x = doc.atoms[id] || doc.bonds[id] || doc.objects[id]; if (x) x.hl = color; } });
    },
  },
  {
    // Fills selected rings and shapes. Without a selection, a brush fills what is clicked.
    id: 'style.ringFill', name: 'Fill', icon: 'fill',
    run({ editor, ui }, value, color) {
      if (color !== undefined) editor.brush.ring = color;
      const rings = editor.sel.size ? ringsWithin(editor.doc, editor.full()) : [], shapes = editor.selected('objects').filter(canFill).map(o => o.id);
      if (rings.length || shapes.length) return editor.change(doc => { rings.forEach(ring => fillRing(doc, ring, color)); shapes.forEach(id => { doc.objects[id].fill = color; }); });
      if (editor.sel.size) ui.toast('Nothing that can be filled is selected: select a whole ring or a shape.');
      editor.setTool({ t: 'paint', kind: 'ring', color });
    },
  },

  {
    id: 'structure.circle', name: 'Delocalization', icon: 'ring-circle',
    run({ editor, ui }) {
      const { doc } = editor, ids = editor.full(), rings = ringsWithin(doc, ids);
      if (rings.length) { // a circle in each ring; drawn single bonds become a Kekulé structure underneath
        const on = !rings.every(r => ringFill(doc, r)?.circle);
        return editor.change(d => {
          for (const r of rings) {
            markRing(d, r, { circle: on, open: false });
            if (!on) continue;
            const adj = adjacency(d), bonds = r.map((a, i) => adj[a].find(n => n.o.id === r[(i + 1) % r.length]).b);
            if (bonds.every(b => b.order === 1 && b.type === 'plain') && r.every(a => adj[a].every(n => n.b.order === 1))) bonds.forEach(b => { b.half = true; });
          }
          kekulize(d);
        });
      }
      const path = openPath(doc, [...editor.picked()].filter(id => doc.bonds[id]));
      if (path) return editor.change(d => { const old = ringFill(d, path); markRing(d, path, { circle: !old?.circle, open: true }); });
      ui.toast('Select a whole ring for a circle, or a row of bonds (such as an allyl group) for a curve.');
    },
  },

  /* =================== pages =================== */
  {
    id: 'page.add', name: 'Add page', icon: 'page',
    run({ editor }) { editor.change(doc => { doc.page.count++; }); editor.showPage(editor.doc.page.count - 1); },
  },
  {
    id: 'page.delete', name: 'Delete page', icon: 'delete',
    async run({ editor, ui }) { // the page in view; what is on it is deleted, and the pages below move up
      const { doc } = editor;
      if (doc.page.count < 2) return ui.toast('A drawing has at least one page.');
      const page = editor.currentPage(), top = pageTop(doc, page), step = doc.page.h + PAGE_GAP, bottom = top + step;
      const on = [...editor.everything()].filter(id => { const b = bounds(doc, new Set([id])); return b && (b[1] + b[3]) / 2 >= top && (b[1] + b[3]) / 2 < bottom; });
      if (on.length && await ui.confirm(`Delete page ${page + 1}?`, 'What is on this page is deleted too.', [['delete', 'Delete', true], ['cancel', 'Cancel']]) !== 'delete') return;
      editor.change(doc => {
        edit.removeIds(doc, new Set(on));
        const below = [...Object.keys(doc.atoms), ...Object.keys(doc.objects)].filter(id => { const b = bounds(doc, new Set([id])); return b && (b[1] + b[3]) / 2 >= bottom; });
        edit.transform(doc, new Set(below), p => ({ x: p.x, y: p.y - step }));
        doc.page.count--;
      });
    },
  },
  {
    id: 'page.go', name: n => `Page ${n}`, icon: 'page',
    run({ editor }, n) { editor.showPage(Math.max(0, Math.min(editor.doc.page.count - 1, n - 1))); },
  },

  /* =================== view and help =================== */
  { id: 'view.zoomIn', name: 'Zoom in', icon: 'zoomin', run: app => app.editor.setZoom(app.editor.zoom * 1.25) },
  { id: 'view.zoomOut', name: 'Zoom out', icon: 'zoomout', run: app => app.editor.setZoom(app.editor.zoom / 1.25) },
  { id: 'view.zoom100', name: '100%', icon: 'full', run: app => app.editor.setZoom(1) },
  { id: 'view.fitWidth', name: 'Page width', icon: 'fitw', run: app => app.editor.fitWidth() },
  { id: 'view.fitPage', name: 'Whole page', icon: 'fitp', run: app => app.editor.fitPage() },
  { id: 'view.grid', name: 'Grid', icon: 'grid', active: app => app.editor.grid, run: app => { app.editor.grid = !app.editor.grid; app.editor.render(); app.ui.refresh(); } },
  { id: 'help.shortcuts', name: 'Shortcuts', icon: 'help', run: app => app.ui.showShortcuts() },
  { id: 'app.settings', name: 'Settings', icon: 'gear', run: app => app.ui.showSettings() },
  { id: 'app.github', name: 'ScienceVG on GitHub', icon: 'github', run: () => window.open('https://github.com/RaphaelAlvez/ScienceVG', '_blank', 'noopener') },
  { id: 'file.backup', name: 'Save a backup in this browser', icon: 'save', run: app => app.ui.toast(app.files.backup() ? 'A backup is kept in this browser. Find it in Settings > Backups.' : 'The browser has no room left for backups.') },
  { id: 'plugins.manage', name: 'Manage plugins', icon: 'plugin', run: app => app.ui.showPlugins() },
  { id: 'plugins.install', name: 'Install plugin', icon: 'open', run: app => app.plugins.chooseFile() },
];

/** Copy or cut, unless the user is copying ordinary text somewhere in the window. */
function copy(app, cut) {
  if (!app.editor.sel.size || app.files.editing()) return false;
  app.files.copy(cut);
}
/** Draw the selection in front of everything else, or behind it. */
function order(app, front) {
  const { editor } = app;
  if (!editor.sel.size) return app.ui.toast('Select something first.');
  const ids = editor.full();
  editor.change(doc => edit.stack(doc, ids, front));
}
