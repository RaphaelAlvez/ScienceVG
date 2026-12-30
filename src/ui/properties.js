// The pane on the right: settings of whatever is selected, then formula and mass.
import { setAtomText, atomText, adjacency, setBond, ringsWithin, ringFill, analyse, problems, problemOf, fontProblems } from '../core/model.js';
import { hill, hillText } from '../core/chem.js';
import { chargeOf } from '../core/render.js';
import { arrowKind, setArrowKind, ARROW_KINDS, reverseArrow } from '../core/arrow.js';
import { setCharge } from '../core/edit.js';
import { getAbbreviation } from '../core/abbreviations.js';
import { $, h, field, selectField, numberField } from './dom.js';
import { colorMenu, inkActions, highlightActions, SOFT } from './menus.js';
import { arrowFields } from './arrow-fields.js';
import { setCaptionStyle } from '../app/caption-style.js';

const BOND_KINDS = [
  ['1 plain', 'Single'], ['2 plain', 'Double'], ['3 plain', 'Triple'], ['1 wedge', 'Wedge'], ['1 hash', 'Hashed wedge'], ['1 hollow', 'Hollow wedge'],
  ['1 bold', 'Bold'], ['1 dash', 'Dashed'], ['1 wavy', 'Wavy'], ['1 dative', 'Dative'], ['2 dash', 'Double, one dashed'], ['2 bold', 'Double, one bold'], ['2 cross', 'Double, crossed'],
];
const OBJECT_NAMES = { text: 'Caption', arrow: 'Arrow', shape: 'Shape', bracket: 'Brackets' };

const heading = text => h('h2', { textContent: text });
const checkbox = (checked, set) => h('input', { type: 'checkbox', checked, onchange: e => set(e.target.checked) });
const kindOf = b => `${b.order} ${b.type}`;
const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
/** The value all items share, or null when they differ. */
const shared = (items, get) => items.every(x => get(x) === get(items[0])) ? get(items[0]) : null;

export function drawPane(app) {
  const { editor } = app, atoms = editor.selected('atoms'), bonds = editor.selected('bonds'), objects = editor.selected('objects');
  let top = [];
  if (atoms.length === 1 && !bonds.length && !objects.length) top = atomFields(app, atoms[0]);
  else if (bonds.length && !atoms.length && !objects.length) top = bondFields(app, bonds);
  else if (objects.length === 1 && !atoms.length) top = objectFields(app, objects[0]);
  else if (editor.selected('rings').length && !atoms.length && !bonds.length && !objects.length) top = markFields(app, editor.selected('rings'));
  else if (editor.sel.size) top = mixedFields(app, atoms, bonds, objects);
  $('#pane').replaceChildren(...top, ...highlightFields(app), ...analysis(app));
}

/** A button that shows a colour and opens the colour menu. */
function colorField(value, choose, options = {}) {
  const el = h('button', {
    className: 'colorbtn',
    html: `<i style="background:${value || (options.none ? 'transparent' : '#000000')}"></i>${value || (options.none ? 'None' : 'Black')}`,
    onclick: () => colorMenu(el, choose, options),
  });
  return el;
}
const inkField = (app, value) => field('Colour', colorField(value, c => app.run('style.color', c), { actions: app.editor.selected('atoms').length ? inkActions(app) : [] }));

/* =================== one atom =================== */
function atomFields(app, atom) {
  const { editor } = app, set = (key, value) => editor.change(doc => { doc.atoms[atom.id][key] = value; });
  const out = [heading('Atom'), field('Label', h('input', {
    type: 'text', value: atomText(atom, adjacency(editor.doc)[atom.id]), placeholder: 'C',
    onchange: e => editor.change(doc => setAtomText(doc, atom.id, e.target.value)),
  }))];
  const problem = problemOf(atom, adjacency(editor.doc)[atom.id]);
  if (problem) {
    out.push(h('p', { className: 'flag', textContent: problem.text }));
    if (problem.fix) out.push(h('button', { className: 'btn', textContent: `Write ${problem.fix}`, onclick: () => editor.change(doc => setAtomText(doc, atom.id, problem.fix)) }));
  }
  if (atom.label) {
    const known = getAbbreviation(atom.label);
    if (known) out.push(h('p', { className: 'note-text', textContent: known.title }));
    out.push(h('button', { className: 'btn', textContent: 'Expand', onclick: () => app.run('abbreviation.expand') }));
  } else {
    out.push(
      field('Charge', numberField(atom.charge, v => editor.change(doc => setCharge(doc.atoms[atom.id], v)), { min: -4, max: 8 })),
      field('Hydrogens', selectField([['auto', 'Automatic'], ...[0, 1, 2, 3, 4].map(n => [n, n])], atom.h ?? 'auto', v => set('h', v === 'auto' ? null : +v))),
      field('Isotope', numberField(atom.isotope || '', v => set('isotope', v), { max: 300 })));
    if (atom.isotope) out.push(field('In brackets', checkbox(atom.brackets, v => set('brackets', v))));
    out.push(field('Oxidation no.', h('input', { type: 'text', value: atom.ox || '', placeholder: 'IV', onchange: e => { const v = e.target.value.trim().toUpperCase().replace('-', '−'); set('ox', /^−?([IVX]{1,6}|0)$/.test(v) ? v : null); } })));
    if (atom.el === 'C') out.push(field('Show as', selectField([['auto', 'Automatic'], ['c', 'C'], ['dot', 'Dot'], ['hide', 'Corner']], atom.show === true ? 'c' : atom.show || 'auto', v => set('show', { auto: false, c: true, dot: 'dot', hide: 'hide' }[v]))));
  }
  if (chargeOf(atom)) out.push(field('Circled', checkbox(atom.circled, v => set('circled', v))));
  out.push(
    field('Radical', selectField([[0, 'None'], [1, 'One electron'], [2, 'Two electrons']], atom.radical, v => set('radical', +v))),
    field('Lone pairs', numberField(atom.lone, v => set('lone', v), { max: 4 })),
    inkField(app, atom.color));
  return out;
}

/* =================== bonds =================== */
/** A menu of bond types for one or more bonds. */
function bondTypeField(editor, bonds) {
  const now = shared(bonds, kindOf);
  return selectField(now === null ? [['', 'Mixed'], ...BOND_KINDS] : BOND_KINDS, now ?? '', value => {
    if (!value) return;
    const [order, type] = value.split(' ');
    editor.change(doc => bonds.forEach(b => setBond(doc.bonds[b.id], { order: +order, type })));
  });
}
function bondFields(app, bonds) {
  const { editor } = app, first = bonds[0], each = fn => editor.change(doc => bonds.forEach(b => fn(doc.bonds[b.id])));
  const out = [heading(bonds.length > 1 ? `${bonds.length} bonds` : 'Bond'), field('Type', bondTypeField(editor, bonds))];
  if (first.order === 2 && first.type !== 'cross') {
    out.push(field('Second line', selectField([['', 'Automatic'], ['c', 'Centred'], ['l', 'Left'], ['r', 'Right']], first.pos || '', v => each(b => { b.pos = v || null; }))));
  }
  if (['wedge', 'hash', 'hollow', 'dative'].includes(first.type)) {
    out.push(h('button', { className: 'btn', textContent: 'Reverse direction', onclick: () => each(b => { [b.a, b.b] = [b.b, b.a]; }) }));
  }
  out.push(inkField(app, first.color));
  return out;
}

/** Ring circles and delocalized curves selected on their own. */
function markFields(app, marks) {
  const { editor } = app, each = fn => editor.change(doc => marks.forEach(r => fn(doc.rings[r.id])));
  const open = marks.every(r => r.open);
  const out = [heading(marks.length > 1 ? count(marks.length, 'delocalization') : open ? 'Delocalized curve' : 'Aromatic circle')];
  out.push(field('Line', selectField([['', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']], shared(marks, r => r.line || '') ?? '', v => each(r => { if (v) r.line = v; else delete r.line; }))));
  if (open) out.push(field('Side', selectField([['', 'Automatic'], ['flip', 'Other side']], shared(marks, r => r.flip ? 'flip' : '') ?? '', v => each(r => { if (v) r.flip = true; else delete r.flip; }))));
  out.push(field('Colour', colorField(shared(marks, r => r.ink || '#000000'), c => app.run('style.color', c))));
  out.push(h('button', { className: 'btn', textContent: 'Delete', onclick: () => app.run('edit.delete') }));
  return out;
}

/* =================== one caption, arrow, shape or bracket =================== */
function objectFields(app, o) {
  const { editor, registry } = app, set = (key, value) => editor.change(doc => { doc.objects[o.id][key] = value; });
  const isPicture = o.kind === 'image', isPath = o.kind === 'path';
  /** The kinds a tool offers, as menu entries. */
  const kinds = toolId => registry.tools.get(toolId).buttons.map(b => [b.options.kind, b.short || b.name]);
  const out = [heading(isPicture ? 'Picture' : isPath ? 'Curve' : OBJECT_NAMES[o.type])];

  if (o.type === 'text') {
    out.push(
      field('Size', numberField(+o.size.toFixed(1), v => setCaptionStyle(app, { size: v }), { min: 1, max: 400, step: 0.5 })),
      field('Formula', checkbox(o.chem, v => setCaptionStyle(app, { chem: v }))),
      h('div', { className: 'row' }, h('button', { className: 'btn', textContent: 'Edit text', onclick: () => editor.editText(o.id) }),
        o.width ? h('button', { className: 'btn', textContent: 'Fit box to text', onclick: () => app.run('text.fit') }) : null),
      h('p', { className: 'note-text', textContent: 'Drag a handle to change the width of the box. While typing, select letters to format only those.' }));
    if (o.on) out.push(h('p', { className: 'note-text', textContent: `Attached to ${editor.doc.atoms[o.on] ? 'an atom' : 'an arrow'}, and moves with it.` }));
  }
  if (o.type === 'arrow') {
    const change = edit => editor.change(doc => edit(doc.objects[o.id])), now = arrowKind(o);
    const names = Object.keys(ARROW_KINDS).map(k => [k, registry.buttons.get('arrow.' + k).name]);
    out.push(field('Type', selectField(now === 'custom' ? [['custom', 'Custom'], ...names] : names, now, kind => kind !== 'custom' && change(arrow => setArrowKind(arrow, kind)))), ...arrowFields(o, set), h('div', { className: 'row' },
      h('button', { className: 'btn', textContent: 'Swap direction', onclick: () => change(reverseArrow) }),
      o.bend ? h('button', { className: 'btn', textContent: 'Straighten', onclick: () => set('bend', 0) }) : null),
      h('div', { className: 'row' }, ...['above', 'below'].map(side => h('button', { className: 'btn', textContent: `Text ${side}`, onclick: () => app.run(`arrow.text ${side}`) }))));
  }
  if (o.type === 'shape' && !isPicture) {
    if (!isPath) out.push(field('Type', selectField([['ellipse', 'Ellipse or circle'], ['rect', 'Rectangle'], ['round', 'Rounded rectangle']], o.kind, v => set('kind', v))));
    if (o.kind === 'round') out.push(field('Corner', numberField(Number.isFinite(o.round) ? o.round : 18, v => set('round', v), { min: 0, max: 50, step: 1 })));
    if (!isPath || o.closed) out.push(field('Fill', colorField(o.fill, c => set('fill', c), { none: 'No fill' })));
    out.push(field('Dashed', checkbox(o.dash, v => set('dash', v))));
  }
  if (o.type === 'bracket') {
    const script = (label, key) => field(label, h('input', { type: 'text', value: o[key], onchange: e => set(key, e.target.value.slice(0, 40)) }));
    out.push(field('Type', selectField(kinds('bracket'), o.kind, v => set('kind', v))), field('Sides', selectField([['both', 'Both'], ['left', 'Left only'], ['right', 'Right only']], o.sides, v => set('sides', v))), script('Subscript', 'sub'), script('Superscript', 'sup'),
      h('p', { className: 'note-text', textContent: 'Or click beside the brackets with the text tool, or double-click them.' }));
  }
  if (o.type !== 'text' && !isPicture) out.push(field('Line width', numberField(+o.w.toFixed(2), v => set('w', v), { min: 0.1, max: 40, step: 0.1 })));
  if (!isPicture) out.push(inkField(app, o.color));
  return out;
}

/* =================== several things =================== */
function mixedFields(app, atoms, bonds, objects) {
  const { editor } = app, out = [heading('Selection')];
  const allBonds = [...editor.picked()].map(id => editor.doc.bonds[id]).filter(Boolean); // also those between selected atoms
  if (atoms.length) {
    const label = shared(atoms, a => a.label || a.el);
    out.push(field(count(atoms.length, 'atom'), h('input', {
      type: 'text', value: label ?? '', placeholder: label === null ? 'Mixed' : '', title: 'Type an element or group to apply to every selected atom',
      onchange(e) { if (e.target.value.trim()) editor.change(doc => atoms.forEach(a => setAtomText(doc, a.id, e.target.value))); },
    })));
  }
  if (allBonds.length) out.push(field(count(allBonds.length, 'bond'), bondTypeField(editor, allBonds)));
  out.push(inkField(app, (atoms[0] || bonds[0] || objects[0]).color));
  return out;
}
function highlightFields(app) {
  const { editor } = app, { doc } = editor;
  const items = [...editor.picked()].map(id => doc.atoms[id] || doc.bonds[id] || doc.objects[id]).filter(Boolean);
  if (!items.length) return [];
  const out = [field('Highlight', colorField(shared(items, x => x.hl), c => app.run('style.highlight', c), { none: 'No highlight', colors: SOFT, actions: highlightActions(app) }))];
  const rings = ringsWithin(doc, editor.full());
  if (rings.length) out.push(field('Fill', colorField(shared(rings, r => ringFill(doc, r)?.color ?? null), c => app.run('style.ringFill', c), { none: 'No fill', colors: SOFT })));
  return out;
}

/* =================== formula and mass =================== */
function analysis({ editor }) {
  const ids = editor.sel.size ? [...editor.full()] : null, result = analyse(editor.doc, ids);
  const out = [heading(ids ? 'Analysis of selection' : 'Analysis')];
  $('#sum').textContent = result.atoms ? `${hillText(result.f)}  ·  ${result.mw.toFixed(2)} g/mol` : '';
  if (!result.atoms) return [...out, h('p', { className: 'note-text', textContent: ids ? 'No atoms are selected.' : 'Draw a structure to see its formula and mass.' })];

  const { charge, exact } = result, size = Math.abs(charge);
  const chargeMark = charge ? `<sup>${size > 1 ? size : ''}${charge > 0 ? '+' : '−'}</sup>` : '';
  const rows = [
    ['Formula', hill(result.f).map(([el, n]) => el + (n > 1 ? `<sub>${n}</sub>` : '')).join('<wbr>') + chargeMark],
    ['Mol. weight', result.mw.toFixed(3)],
    ['Exact mass', Number.isFinite(exact) ? exact.toFixed(4) : 'Not available'],
  ];
  if (size > 1 && Number.isFinite(exact)) rows.push(['m/z', (exact / size).toFixed(4)]);
  rows.push(['Elements', result.percent.map(([el, p]) => `${el} ${p.toFixed(2)}%`).join('<br>')]);
  out.push(h('dl', { className: 'dl', html: rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('') }));

  if (result.unknown.length) out.push(h('p', { className: 'flag', textContent: `Not counted: ${[...new Set(result.unknown)].join(', ')}` }));
  const fonts = fontProblems(editor.doc);
  if (fonts.odd.length) {
    out.push(h('p', { className: 'flag', textContent: `${fonts.odd.length === 1 ? '1 caption is' : fonts.odd.length + ' captions are'} in another font or size than the rest (${fonts.font}, ${fonts.size ?? editor.doc.style.fontSize} pt). IUPAC GR-0.3: one font, and as few sizes as possible.` }));
    out.push(h('div', { className: 'row' },
      h('button', { className: 'btn', textContent: `Use ${fonts.font}${fonts.size ? ', ' + fonts.size + ' pt' : ''}`, onclick: () => editor.change(doc => fonts.odd.forEach(id => { const o = doc.objects[id]; o.font = fonts.font; if (fonts.size && (!o.on || o.compound)) o.size = fonts.size; })) }),
      h('button', { className: 'btn', textContent: 'Ignore', onclick: () => editor.change(doc => fonts.odd.forEach(id => { doc.objects[id].quiet = true; })) })));
  }
  const bad = problems(editor.doc).length;
  if (bad) out.push(h('p', { className: 'flag', textContent: (bad === 1 ? '1 atom needs' : `${bad} atoms need`) + ' a look: too many bonds, a label ScienceVG can’t read, or a numbered R written low. Select one to see what is wrong.' }));
  return out;
}
