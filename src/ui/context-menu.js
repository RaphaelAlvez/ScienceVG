// The right-click menus of the drawing. What is in them is listed here, one function per kind of thing.
//
// A menu is a list of items; see itemMenu() in menus.js:
//   { label, run, icon, keys, checked, disabled }   does something
//   { label, items }                                opens a submenu; `items` is a list, or a function that returns one
//   { element }                                     anything else, such as a colour table
//   null                                            a line between groups
// Items that are `false` are left out, which keeps conditions short: isCarbon && { label: ... }
import { copyAsItems } from './copy-as.js';
import { COMPOUND_KINDS, typedKinds, nextCompoundNumber } from '../core/compounds.js';
import { addCompoundLabels } from '../app/commands.js';
import { captionStyle, setCaptionStyle } from '../app/caption-style.js';
import { elementChips } from '../app/elements.js';
import { BOND_TYPES, FONTS, components, adjacency, setAtomText, setBond, ringsWithin, ringFill } from '../core/model.js';
import { SHAFTS, HEADS, ARROW_KINDS, arrowKind, setArrowKind, reverseArrow } from '../core/arrow.js';
import { setCharge, unitsOf, sideOf } from '../core/edit.js';
import { cellHit, lookAt, TABLE_STYLES, styleOf } from '../core/table.js';
import { chargeOf, labelVisible } from '../core/render.js';
import { hitTest, ringAt } from '../app/hit-testing.js';
import { $, h, field, numberField } from './dom.js';
import { itemMenu, chooseItem, menuIsOpen, periodicMenu, colorPanel, inkActions, highlightActions, SOFT } from './menus.js';
import { HEAD_NAMES, SHAFT_NAMES } from './arrow-fields.js';

/* =================== helpers =================== */
/** The value that all things share, or undefined when they differ. */
const shared = (things, get) => things.length && things.every(x => get(x) === get(things[0])) ? get(things[0]) : undefined;
const plural = (n, word) => n === 1 ? word[0].toUpperCase() + word.slice(1) : `${n} ${word}s`;

/** Helpers for one kind of thing ('atoms', 'bonds' or 'objects'), applied to every selected one. */
function forEachOf({ editor }, kind, things) {
  const ids = things.map(x => x.id);
  const change = edit => editor.change(doc => ids.forEach(id => edit(doc[kind][id], doc)));
  return {
    change,
    /** Choices of which one is ticked: options are [value, label, keys]. */
    choices: (options, get, set) => options.map(([value, label, keys]) => ({ label, keys, checked: shared(things, get) === value, run: () => change((x, doc) => set(x, value, doc)) })),
    /** An on/off item. */
    toggle(label, key) {
      const on = things.every(x => x[key]);
      return { label, checked: on, run: () => change(x => { x[key] = !on; }) };
    },
  };
}
/** An item for a command from src/app/commands.js, with its shortcut. */
function command(app, id, label) {
  const c = app.registry.action(id);
  return { label: label || c.name, icon: c.icon, keys: app.registry.keysFor(id), disabled: !!c.enabled && !c.enabled(app), run: () => app.run(id) };
}
/** A box for typing a number; Enter applies it. */
function numberItem(label, value, limits, set) {
  const input = numberField(value ?? '', v => chooseItem(() => set(v)), limits);
  return { element: h('div', { className: 'menu-field' }, field(label, input)) };
}
const colorItem = (label, icon, value, choose, options) => ({ label, icon, swatch: value, items: () => [{ element: colorPanel(c => chooseItem(() => choose(c)), { ...options, value, actions: options?.actions?.map(a => ({ ...a, run: () => chooseItem(a.run) })) }) }] });

/* =================== atoms =================== */
/** Isotopes that chemists often draw. Others can be typed. */
const ISOTOPES = { H: [2, 3], B: [10, 11], C: [11, 13, 14], N: [13, 15], O: [15, 17, 18], F: [18, 19], Si: [29], P: [31, 32, 33], S: [33, 34, 35], Cl: [35, 36, 37], Br: [76, 77, 79, 81], I: [123, 124, 125, 131] };
const signed = q => q > 0 ? `+${q}` : q < 0 ? `−${-q}` : 'None';

function atomItems(app, atoms, at) {
  const { editor } = app, { change, choices, toggle } = forEachOf(app, 'atoms', atoms);
  const ids = atoms.map(a => a.id), plain = atoms.filter(a => !a.label), element = shared(plain, a => a.el);
  const adj = adjacency(editor.doc), label = a => a.label || a.el;
  return [
    {
      label: 'Element', items: [
        ...elementChips().map(el => ({ label: el, checked: shared(atoms, label) === el, keys: app.registry.keysFor(`atom.label ${el}`), run: () => change((a, doc) => setAtomText(doc, a.id, el)) })),
        null,
        { label: 'All elements…', run: () => periodicMenu(at, el => editor.change(doc => ids.forEach(id => setAtomText(doc, id, el)))) },
      ],
    },
    { label: 'Type a label…', keys: app.registry.keysFor('atom.edit'), run: () => editor.editAtom(ids[0], ids) },
    atoms.some(a => a.label) && command(app, 'abbreviation.expand'),
    null,
    {
      label: 'Charge', items: [
        ...choices([2, 1, 0, -1, -2].map(q => [q, signed(q)]), chargeOf, setCharge),
        null,
        numberItem('Other', undefined, { min: -4, max: 8 }, v => change(a => setCharge(a, v))),
        { ...toggle('Draw in a circle', 'circled'), disabled: atoms.every(a => !chargeOf(a)) },
      ],
    },
    { label: 'Radical', items: choices([[0, 'None'], [1, 'One electron'], [2, 'Two electrons']], a => a.radical, (a, v) => { a.radical = v; }) },
    { label: 'Lone pairs', items: choices([0, 1, 2, 3, 4].map(n => [n, n ? String(n) : 'None']), a => a.lone, (a, v) => { a.lone = v; }) },
    plain.length > 0 && {
      label: 'Isotope', items: [
        ...choices([[0, 'Natural'], ...(ISOTOPES[element] || []).map(n => [n, `${n}${element}`])], a => a.isotope, (a, v) => { if (!a.label) a.isotope = v; }),
        null,
        numberItem('Mass', undefined, { max: 300 }, v => change(a => { if (!a.label) a.isotope = v; })),
      ],
    },
    plain.length > 0 && { label: 'Hydrogens', items: choices([[null, 'Automatic'], ...[0, 1, 2, 3, 4].map(n => [n, String(n)])], a => a.h, (a, v) => { if (!a.label) a.h = v; }) },
    element === 'C' && { label: 'Show the carbon as', items: choices([[false, 'Automatic'], [true, 'C', app.registry.keysFor('atom.label C')], ['dot', 'Dot'], ['hide', 'Corner']], a => a.show || false, (a, v) => { a.show = v; }) },
    null,
    plain.length > 0 && toggle('Attachment point (wavy line)', 'attach'),
  ];
}

/* =================== bonds =================== */
const ORDERS = [[1, 'Single', 'single'], [2, 'Double', 'double'], [3, 'Triple', 'triple']];
const STYLE_NAMES = { plain: 'Plain', wedge: 'Wedge', hash: 'Hashed wedge', hollow: 'Hollow wedge', bold: 'Bold', dash: 'Dashed', dot: 'Dotted', wavy: 'Wavy', dative: 'Dative', cross: 'Crossed' };
/** The styles that exist for each bond order. */
const STYLES = { 1: BOND_TYPES.filter(t => t !== 'cross'), 2: ['plain', 'dash', 'dot', 'bold', 'cross'], 3: ['plain'] };
const ONE_WAY = ['wedge', 'hash', 'hollow', 'dative'];

function bondItems(app, bonds) {
  const { change, choices } = forEachOf(app, 'bonds', bonds), keys = kind => app.registry.keysFor(`bond.set ${kind}`);
  const order = shared(bonds, b => b.order);
  return [
    { label: 'Bond type', items: choices(ORDERS.map(([n, label, kind]) => [n, label, keys(kind)]), b => b.order, (b, n) => setBond(b, { order: n, type: STYLES[n].includes(b.type) ? b.type : 'plain' })) },
    order !== 3 && { label: 'Bond style', items: choices((STYLES[order] || ['plain']).map(t => [t, STYLE_NAMES[t], keys(t)]), b => b.type, (b, type) => setBond(b, { order: b.order, type })) },
    order === 2 && { label: 'Second line', items: choices([[null, 'Automatic'], ['c', 'Centred'], ['l', 'Left'], ['r', 'Right']], b => b.pos, (b, pos) => { b.pos = pos; }) },
    bonds.some(b => ONE_WAY.includes(b.type)) && { label: 'Reverse direction', run: () => change(b => { if (ONE_WAY.includes(b.type)) [b.a, b.b] = [b.b, b.a]; }) },
  ];
}

/* =================== arrows, shapes, brackets and captions =================== */
function arrowItems(app, arrows) {
  const { change, choices, toggle } = forEachOf(app, 'objects', arrows), kind = shared(arrows, arrowKind);
  const heads = key => choices(HEADS.map(v => [v, HEAD_NAMES[v]]), o => o[key], (o, v) => { o[key] = v; });
  const bent = arrows.some(o => o.bend), chord = o => Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
  const texts = Object.values(app.editor.doc.objects).filter(o => o.on === arrows[0].id), has = side => texts.some(o => sideOf(arrows[0], o) === side);
  return [
    arrows.length === 1 && { label: has(1) ? 'Edit the text above…' : 'Add text above…', icon: 'text', run: () => app.run('arrow.text above') },
    arrows.length === 1 && { label: has(-1) ? 'Edit the text below…' : 'Add text below…', icon: 'text', run: () => app.run('arrow.text below') },
    command(app, 'arrow.break'),
    arrows.length === 1 && command(app, 'structure.reaction'),
    null,
    {
      label: 'Arrow type', items: Object.keys(ARROW_KINDS).map(k => {
        const { name, icon } = app.registry.buttons.get('arrow.' + k);
        return { label: name, icon, checked: kind === k, run: () => change(o => setArrowKind(o, k)) };
      }),
    },
    { label: 'End', items: heads('head') },
    { label: 'Start', items: heads('tail') },
    { label: 'Line', items: [...choices(SHAFTS.map(v => [v, SHAFT_NAMES[v]]), o => o.shaft, (o, v) => { o.shaft = v; }), null, toggle('Dashed', 'dash'), toggle('Crossed out', 'cross')] },
    { label: bent ? 'Straighten' : 'Bend', run: () => change(o => { o.bend = bent ? 0 : -0.3 * chord(o); }) },
    { label: 'Swap direction', run: () => change(reverseArrow) },
  ];
}
function shapeItems(app, shapes) {
  const { change, choices, toggle } = forEachOf(app, 'objects', shapes), drawn = shapes.filter(o => o.kind !== 'image');
  if (!drawn.length) return [];
  return [
    drawn.every(o => o.kind !== 'path') && { label: 'Shape', items: choices([['ellipse', 'Ellipse or circle'], ['rect', 'Rectangle'], ['round', 'Rounded rectangle']], o => o.kind, (o, v) => { if (o.kind !== 'image') o.kind = v; }) },
    colorItem('Fill', 'fill', shared(drawn, o => o.fill), c => change(o => { if (o.kind !== 'image') o.fill = c; }), { none: 'No fill' }),
    toggle('Dashed', 'dash'),
    drawn.every(o => o.kind === 'ellipse') && { label: 'Break into two arrows', icon: 'cut', run: () => app.run('arrow.break') },
  ];
}
function tableItems(app, tables) {
  const one = tables.length === 1 && tables[0];
  if (!one) return [{ label: 'Fit the columns', icon: 'full', run: () => app.run('table.fit') }];
  const here = app.editor.lastPoint && cellHit(one, app.editor.lastPoint); // the cell the menu was opened on
  const where = here ? ` (row ${here.row + 1}, column ${here.col + 1})` : '';
  // the menu was opened over a cell, so that cell is the one its cell items work on, unless a block is held
  const held = app.editor.cellsHeld();
  if (here && (!held || !held.keys.includes(`${here.row},${here.col}`))) {
    app.editor.cells = { id: one.id, keys: [`${here.row},${here.col}`] };
    app.editor.drawOverlay();
  }
  const many = (app.editor.cellsHeld()?.keys.length ?? 1) > 1;
  const these = many ? 'these cells look' : 'this cell looks';
  return [
    { label: many ? 'Type in the first of them' : 'Type in this cell', icon: 'text', run: () => here && app.editor.editTableCell(one.id, here.row, here.col) },
    ...(here && one.parts?.[`${here.row},${here.col}`] ? [command(app, 'table.liftPart')] : []),
    { label: `Add${where}`, items: () => [command(app, `table.addRow${here ? ' ' + here.row : ''}`), command(app, `table.addCol${here ? ' ' + here.col : ''}`)] },
    { label: `Delete${where}`, items: () => [command(app, `table.removeRow${here ? ' ' + here.row : ''}`), command(app, `table.removeCol${here ? ' ' + here.col : ''}`)] },
    {
      label: `How ${these}`,
      items: () => [
        ...['left', 'center', 'right'].map(a => ({ ...command(app, `cell.align ${a}`), icon: null, checked: onCells(app, l => l.align === a) })),
        { ...command(app, 'cell.bold'), icon: null, checked: onCells(app, l => l.bold === true) },
        { ...command(app, 'cell.italic'), icon: null, checked: onCells(app, l => l.italic === true) },
        { label: 'Borders', icon: null, items: () => ['none', 'all', 'outside', 'thick', 'top', 'bottom', 'left', 'right'].map(how => ({ ...command(app, `cell.border ${how}`), icon: null })) },
        colorItem('Shade…', null, null, c => app.run(`cell.fill ${c || ''}`), { none: 'No shading' }),
        colorItem('Colour of the writing…', null, null, c => app.run(`cell.color ${c || ''}`), { none: 'As the table is' }),
        command(app, 'cell.plain'),
      ],
    },
    { label: 'Table style', items: () => TABLE_STYLES.map(s => ({ ...command(app, `table.style ${s.id}`), icon: null, checked: styleOf(one) === s.id })) },
    { label: here ? `Line up column ${here.col + 1}` : 'Line up', items: () => ['left', 'center', 'right'].map(a => ({ ...command(app, `table.align ${a}${here ? ' ' + here.col : ''}`), icon: null, checked: here ? one.align[here.col] === a : one.align.every(x => x === a) })) },
    { ...command(app, 'table.heading'), checked: one.head > 0 },
    command(app, 'table.fit'),
  ];
}
/** Is this true of every cell held? */
const onCells = (app, test) => {
  const held = app.editor.cellsHeld();
  return !!held && held.keys.every(key => { const [r, c] = key.split(',').map(Number); return test(lookAt(held.table, r, c)); });
};
function bracketItems(app, brackets) {
  const { change, choices } = forEachOf(app, 'objects', brackets);
  return [
    { label: 'Bracket type', items: choices([['square', '[  ]   Square'], ['round', '(  )   Round'], ['curly', '{  }   Curly']], o => o.kind, (o, v) => { o.kind = v; }) },
    { label: 'Sides', items: choices([['both', 'Both'], ['left', 'Left only'], ['right', 'Right only']], o => o.sides, (o, v) => { o.sides = v; }) },
    {
      label: 'Subscript and superscript…', async run() {
        const { doc } = app.editor, [first] = brackets;
        const answer = await app.ui.ask({ title: 'Text beside the bracket', fields: [{ id: 'sub', label: 'Subscript', value: first.sub, maxLength: 40 }, { id: 'sup', label: 'Superscript', value: first.sup, maxLength: 40 }] });
        if (answer && app.editor.doc === doc) change(o => Object.assign(o, answer));
      },
    },
  ];
}
const SIZES = [6, 7, 8, 9, 10, 12, 14, 18, 24, 36];
/** Change what a compound label shows. A custom name is typed straight away. */
function showKind(app, id, kind) {
  app.editor.change(doc => {
    const o = doc.objects[id];
    o.compound.kind = kind;
    o.bold = kind === 'number';
    o.chem = kind === 'formula';
    if (kind === 'number') o.text = nextCompoundNumber(doc);
    if (kind === 'name') o.text = 'Name';
  });
  if (kind === 'name') app.editor.editText(id);
}
function textItems(app, captions) {
  const set = style => setCaptionStyle(app, style), value = key => shared(captions, o => o[key]);
  const toggle = key => { const c = app.registry.action('text.' + key); return { label: c.name, icon: c.icon, checked: !!captionStyle(app.editor)[key === 'formula' ? 'chem' : key], run: () => app.run(c.id) }; };
  const pick = (key, options) => options.map(([v, label]) => ({ label, checked: value(key) === v, run: () => set({ [key]: v }) }));
  const label = captions.length === 1 && captions[0].compound ? captions[0] : null;
  return [
    label && { label: 'Show', items: Object.entries(COMPOUND_KINDS).map(([kind, name]) => ({ label: name, checked: label.compound.kind === kind, run: () => showKind(app, label.id, kind) })) },
    label && { label: 'Add a label below', items: Object.entries(COMPOUND_KINDS).map(([kind, name]) => ({ label: name, run: () => addCompoundLabels(app, [kind]) })) },
    label && null,
    captions.length === 1 && { label: label && typedKinds.has(label.compound.kind) ? (label.compound.kind === 'number' ? 'Edit the number…' : 'Edit the name…') : 'Edit text…', icon: 'text', run: () => app.editor.editText(captions[0].id) },
    { label: 'Format', items: ['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'formula'].map(toggle) },
    { label: 'Font', items: pick('font', FONTS.map(f => [f, f])) },
    { label: 'Size', items: [...pick('size', SIZES.map(n => [n, String(n)])), null, numberItem('Other', undefined, { min: 1, max: 400, step: 0.5 }, v => set({ size: v }))] },
    { label: 'Text alignment', items: pick('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]) },
    captions.some(o => o.width) && command(app, 'text.fit'),
    captions.some(o => o.on) ? { label: 'Detach', run: () => app.run('text.detach') } : Object.keys(app.editor.doc.atoms).length > 0 && { label: 'Attach to the nearest atom', run: () => app.run('text.attach') },
  ];
}
function lineWidthItem(app, objects) {
  const { change, choices } = forEachOf(app, 'objects', objects), { lineWidth, boldWidth } = app.editor.doc.style;
  const widths = [[lineWidth, `Normal (${lineWidth})`], [boldWidth, `Bold (${boldWidth})`], ...[1, 1.5, 3].filter(w => w !== lineWidth && w !== boldWidth).map(w => [w, String(w)])];
  return { label: 'Line width', items: [...choices(widths, o => o.w, (o, v) => { o.w = v; }), null, numberItem('Other', undefined, { min: 0.1, max: 40, step: 0.1 }, v => change(o => { o.w = v; }))] };
}

/* =================== everything =================== */
const ALIGNMENTS = [['left', 'Left edges'], ['center', 'Centres'], ['right', 'Right edges'], null, ['top', 'Top edges'], ['middle', 'Middles'], ['bottom', 'Bottom edges'], null, ['distH', 'Distribute across'], ['distV', 'Distribute down']];

function selectionItems(app, at) {
  const { editor } = app, { doc } = editor, things = kind => [...editor.picked()].map(id => doc[kind][id]).filter(Boolean);
  const atoms = things('atoms'), bonds = things('bonds'), objects = things('objects'), marks = things('rings').filter(r => r.circle);
  const all = [...atoms, ...bonds, ...objects, ...marks.map(r => ({ color: r.ink }))];
  const ofType = type => objects.filter(o => o.type === type);
  // One section for each kind of thing. With several kinds selected, each becomes a submenu.
  const sections = [
    [atoms, 'atom', atomItems], [bonds, 'bond', bondItems], [ofType('arrow'), 'arrow', arrowItems],
    [ofType('shape'), 'shape', shapeItems], [ofType('table'), 'table', tableItems], [ofType('bracket'), 'bracket', bracketItems], [ofType('text'), 'caption', textItems],
  ].filter(([list]) => list.length);
  const own = sections.length === 1 ? sections[0][2](app, sections[0][0], at) : sections.map(([list, word, make]) => ({ label: plural(list.length, word), items: () => make(app, list, at) }));

  const lines = objects.filter(o => o.type !== 'text' && o.kind !== 'image'), rings = ringsWithin(doc, editor.full());
  const molecule = atoms[0] || bonds[0], several = unitsOf(doc, editor.full()).length > 1;
  return [
    ...own,
    null,
    colorItem('Colour', 'color', shared(all, x => x.color) || '#000000', c => app.run('style.color', c), { actions: atoms.length ? inkActions(app) : [] }),
    colorItem('Highlight', 'highlight', shared(all, x => x.hl), c => app.run('style.highlight', c), { none: 'No highlight', colors: SOFT, actions: highlightActions(app) }),
    rings.length > 0 && colorItem('Fill', 'fill', shared(rings, r => ringFill(doc, r)?.color), c => app.run('style.ringFill', c), { none: 'No fill', colors: SOFT }),
    lines.length > 0 && lineWidthItem(app, lines),
    (() => { // the line of circles and curves among the selection
      const full = editor.full(), inside = Object.values(doc.rings).filter(r => r.circle && !marks.includes(r) && r.atoms.every(a => full.has(a)));
      if (!marks.length && !inside.length) return false;
      const all = [...marks, ...inside];
      const set = line => editor.change(d => all.forEach(r => { if (line) d.rings[r.id].line = line; else delete d.rings[r.id].line; }));
      return { label: atoms.length || bonds.length ? 'Delocalization line' : 'Line', items: [[null, 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']].map(([v, label]) => ({ label, checked: all.every(r => (r.line || null) === v), run: () => set(v) })) };
    })(),
    (rings.length > 0 || bonds.length > 1) && { ...command(app, 'structure.circle', rings.length ? 'Aromatic circle' : 'Delocalized curve (allyl)'), checked: rings.length > 0 && rings.every(r => ringFill(doc, r)?.circle) },
    null,
    command(app, 'edit.cut'), command(app, 'edit.copy'), { label: 'Copy as', icon: 'copy-as', items: () => copyAsItems(app) }, command(app, 'edit.duplicate'), command(app, 'edit.delete'),
    null,
    command(app, 'arrange.front'), command(app, 'arrange.back'),
    all.length > 1 && command(app, 'arrange.group'), all.some(x => x.group || doc.atoms[x.a]?.group) && command(app, 'arrange.ungroup'),
    several && { label: 'Align', icon: 'align', items: ALIGNMENTS.map(a => a && { label: a[1], run: () => app.run(`arrange.align ${a[0]}`) }) },
    (several || !ofType('text').length) && { label: 'Rotate and flip', icon: 'rotr', items: ['rotateLeft', 'rotateRight', 'flipHorizontal', 'flipVertical'].map(id => command(app, 'arrange.' + id)) },
    molecule && null,
    molecule && (() => { // warnings of the structure check
      const ids = components(doc).filter(c => c.some(id => editor.full().has(id))).flat(), quiet = ids.every(id => doc.atoms[id].quiet);
      return { label: quiet ? 'Show warnings on this molecule again' : 'Ignore warnings on this molecule', run: () => editor.change(d => ids.forEach(id => { if (quiet) delete d.atoms[id].quiet; else d.atoms[id].quiet = true; })) };
    })(),
    ofType('text').length > 0 && { label: 'Ignore font warnings', checked: ofType('text').every(o => o.quiet), run: () => { const on = !ofType('text').every(o => o.quiet); editor.change(d => ofType('text').forEach(o => { if (on) d.objects[o.id].quiet = true; else delete d.objects[o.id].quiet; })); } },
    molecule && { label: 'Compound label', icon: 'compound', items: Object.entries(COMPOUND_KINDS).map(([kind, name]) => ({ label: name, run: () => addCompoundLabels(app, [kind]) })) },
    molecule && { label: 'Select the molecule', run: () => { editor.setTool({ t: 'select' }); editor.selectMolecule(molecule.id); } },
    atoms.length > 1 && command(app, 'structure.clean'),
    atoms.length === 2 && command(app, 'structure.join'),
    atoms.length > 1 && command(app, 'abbreviation.contract', 'Shorten to a label'),
  ];
}
const pageItems = app => [
  command(app, 'edit.paste'), command(app, 'edit.selectAll'),
  null,
  command(app, 'edit.undo'), command(app, 'edit.redo'),
  null,
  { label: 'Show the whole drawing', icon: 'fitp', run: () => app.editor.fitContent() },
  command(app, 'page.add'), app.editor.doc.page.count > 1 && command(app, 'page.delete'),
  { ...command(app, 'view.grid'), icon: null, checked: app.editor.grid },
];

/* =================== opening the menu =================== */
export function listenToRightClicks(app) {
  const { editor } = app, stage = $('#stage');
  addEventListener('contextmenu', e => {
    // Text boxes and the rest of the window keep the menu of the browser. The menu key acts on the selection.
    const byKey = e.target === document.body && editor.sel.size > 0;
    if (!byKey && !stage.contains(e.target)) return;
    e.preventDefault();
    if (document.querySelector('dialog[open]') || !$('#backstage').hidden || (byKey && menuIsOpen())) return;
    editor.cancel(); // a long press on a touch screen has already started a gesture
    editor.closeText();
    if (byKey) {
      const b = editor.selBox(), page = stage.getBoundingClientRect(), at = { x: page.left + b[2] * editor.k, y: page.top + b[1] * editor.k };
      return itemMenu(at, selectionItems(app, at));
    }
    openAt(app, editor.point(e), { x: e.clientX, y: e.clientY });
  });
}

/** `p` is the place on the page, `at` the same place in the window. */
function openAt(app, p, at) {
  const { editor } = app, { doc } = editor, before = new Set(editor.sel), ring = ringAt(doc, p);
  editor.lastPoint = p; // so a table command knows which cell the menu was opened on
  let hit = hitTest(doc, p, editor.k);
  if (ring && hit?.type === 'obj' && doc.objects[hit.id].back) hit = null; // the ring is in front of that object
  // Inside the selection the menu is about all of it. Anywhere else, what is clicked gets selected first.
  const box = before.size ? editor.selBox() : null, inside = box && p.x > box[0] && p.x < box[2] && p.y > box[1] && p.y < box[3];
  const target = hit ? [hit.id] : ring ? editor.full(new Set(ring.atoms)) : [];
  if (hit ? !editor.picked().has(hit.id) : !inside) {
    if (!target.length && !target.size) return itemMenu(at, pageItems(app));
    editor.select(target);
  }
  const chosen = editor.sel, tool = editor.tool;
  itemMenu(at, selectionItems(app, at), () => {
    // While drawing, what was selected only for this menu is let go again.
    if (!editor.toolDef?.keepsSelection && editor.tool === tool && editor.sel === chosen && !before.size) editor.select([]);
  });
}
