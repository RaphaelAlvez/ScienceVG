// The full-window File screen: new, open, save, export, print.
import { icon } from './icons.js';
import { $, h, field, selectField } from './dom.js';
import { miniature, styleSample } from './thumbnails.js';

const TEMPLATES = [ // drawing style, page, description
  ['ACS Document 1996', 'A4', 'For journal figures'],
  ['Report', 'A4', 'Larger, for handouts'],
  ['Presentation', 'Slide 16:9', 'Bold lines on a slide'],
];

export function showFileScreen(app, page = 'New') {
  const { files } = app, screen = $('#backstage'), hide = () => { screen.hidden = true; };
  const thenHide = async work => { if (await work) hide(); }; // stay here when the user cancels

  const newPage = () => [
    h('h1', { textContent: 'New drawing' }),
    h('div', { className: 'cards' }, ...TEMPLATES.map(([style, size, text]) => h('button', { className: 'card', onclick: () => thenHide(files.create(style, size)) },
      h('span', { className: 'thumb', html: styleSample(style) }), h('b', { textContent: style }), h('span', { textContent: `${text} · ${size}` })))),
  ];

  /** One card for every registered export format, with its options. */
  const exportCard = format => {
    const values = {};
    const controls = (format.options || []).map(o => {
      values[o.id] = o.value;
      return field(o.label, o.choices
        ? selectField(o.choices, o.value, v => { values[o.id] = v; })
        : h('input', { type: 'checkbox', checked: o.value, onchange: e => { values[o.id] = e.target.checked; } }));
    });
    return h('div', { className: 'card export' },
      h('span', { className: 'thumb', html: miniature(app.editor.doc) }), h('b', { textContent: format.name }), h('span', { textContent: format.description || '' }), ...controls,
      h('button', { className: 'btn primary', textContent: `Export ${format.extension.toUpperCase()}`, onclick: () => files.export(format.id, values) }));
  };
  const exportPage = () => [
    h('h1', { textContent: 'Export' }),
    h('div', { className: 'cards' }, ...[...app.registry.exporters.values()].map(exportCard)),
    h('p', { className: 'note-text', style: 'max-width:46ch;margin-top:18px', textContent: 'For vector graphics, save the drawing. ScienceVG files are standard SVG, so Illustrator, Inkscape and browsers can open them directly.' }),
  ];

  const ENTRIES = [
    ['Back', 'close', hide],
    ['New', 'page', () => showFileScreen(app, 'New')],
    ['Open', 'open', () => thenHide(files.open())],
    ['Save', 'save', () => thenHide(files.save())],
    ['Save as', 'save', () => thenHide(files.save(true))],
    ['Export', 'image', () => showFileScreen(app, 'Export')],
    ['Print', 'print', () => { hide(); files.print(); }],
  ];
  screen.replaceChildren(
    h('nav', { ariaLabel: 'File' }, ...ENTRIES.map(([label, ic, run]) => h('button', { html: icon(ic) + label, onclick: run }))),
    h('div', { className: 'page' }, ...(page === 'Export' ? exportPage() : newPage())));
  screen.hidden = false;
  screen.querySelector('nav button').focus();
}
