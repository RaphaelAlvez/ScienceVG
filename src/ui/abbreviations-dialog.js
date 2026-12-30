// Structure > Abbreviations: every known abbreviation with a picture. Click one to use it.
import { listAbbreviations } from '../core/abbreviations.js';
import { ownAbbreviations, forgetAbbreviation } from '../app/abbreviation-commands.js';
import { groupChips, toggleGroupChip } from '../app/elements.js';
import { h } from './dom.js';
import { openDialog, toast } from './dialogs.js';
import { fragmentPicture } from './thumbnails.js';

export function showAbbreviations(app) {
  const list = h('div'), search = h('input', { type: 'text', placeholder: 'Search by name, such as Boc or silyl', ariaLabel: 'Search abbreviations', oninput: () => draw() });

  const card = a => h('button', {
    className: groupChips().includes(a.name) ? 'card fragment common' : 'card fragment',
    title: `${a.title} · Right-click to put it on the Groups buttons or take it off`,
    onclick: () => { dialog.close(); app.run(`atom.label ${a.name}`, { button: true }); },
    oncontextmenu: e => { e.preventDefault(); toggleGroupChip(a.name); draw(); },
  }, h('span', { className: 'thumb', html: fragmentPicture(a.smiles) }), h('b', { textContent: a.name }), h('span', { textContent: a.title }));

  const ownRow = a => h('div', { className: 'entry' },
    h('div', {}, h('b', { textContent: a.name }), h('p', { textContent: a.title })),
    h('div', { className: 'row' },
      h('button', { className: 'btn', textContent: 'Download', title: 'A file for the abbreviations folder', onclick: () => app.files.download(JSON.stringify(a, null, 2) + '\n', a.name + '.json', 'application/json') }),
      h('button', { className: 'btn', textContent: 'Forget', onclick: () => { forgetAbbreviation(a.name); draw(); toast(`${a.name} will be gone after the next start. Drawings that use it keep working.`); } })));

  function draw() {
    const words = search.value.trim().toLowerCase(), groups = new Map();
    for (const a of listAbbreviations()) {
      if (![a.name, a.title, a.category, ...a.aliases].some(t => t.toLowerCase().includes(words))) continue;
      groups.set(a.category, [...(groups.get(a.category) || []), a]);
    }
    const own = ownAbbreviations();
    list.replaceChildren(
      ...[...groups].sort().flatMap(([title, items]) => [h('h3', { textContent: title }), h('div', { className: 'cards' }, ...items.sort((p, q) => p.name.localeCompare(q.name)).map(card))]),
      ...(groups.size ? [] : [h('p', { className: 'note-text', textContent: 'Nothing matches. To add your own, draw the fragment, select it and choose Shorten.' })]),
      ...(own.length && !words ? [h('h3', { textContent: 'Manage yours' }), h('div', { className: 'entries' }, ...own.map(ownRow))] : []));
  }
  const dialog = h('dialog', { className: 'wide library' },
    h('h2', { textContent: 'Abbreviations' }),
    h('p', { className: 'note-text', textContent: 'Click one to use it. Right-click one to put it on the Groups buttons in the Structure tab, or take it off.' }),
    search, list,
    h('div', { className: 'actions' }, h('button', { className: 'btn', textContent: 'Close', onclick: () => dialog.close() })));
  draw();
  openDialog(dialog);
}
