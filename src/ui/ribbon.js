// The ribbon: which buttons are on which tab. What they do is in src/app/commands.js and tools/.
import { PRESETS, PAGES, FONTS } from '../core/model.js';
import { esc } from '../core/render.js';
import { icon } from './icons.js';
import { $, h, withKeys } from './dom.js';
import { captionStyle, setCaptionStyle } from '../app/caption-style.js';
import { elementChips, groupChips, elementEvents } from '../app/elements.js';
import { copyAsItems } from './copy-as.js';
import { symbolPanel } from './symbols.js';
import { itemMenu, menu, colorMenu, popup, periodicMenu, inkActions, highlightActions, SOFT } from './menus.js';
import { TABLE_STYLES, styleOf } from '../core/table.js';
import { styleSample } from './thumbnails.js';
import { showStyleDialog } from './style-dialog.js';
import { showFileScreen } from './file-screen.js';

/** The colour of the selection, when everything in it has the same one. */
function selectionColor(editor) {
  const colors = new Set([...editor.picked()].map(id => (editor.doc.atoms[id] || editor.doc.bonds[id] || editor.doc.objects[id])?.color || '#000000'));
  return colors.size === 1 ? [...colors][0] : null;
}
const FONT_SIZES = [6, 7, 8, 9, 10, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48];
const ALIGNMENTS = [['Left', 'left'], ['Centre', 'center'], ['Right', 'right'], ['Top', 'top'], ['Middle', 'middle'], ['Bottom', 'bottom'], ['Distribute across', 'distH'], ['Distribute down', 'distV']];

export function buildRibbon(app) {
  const { editor, registry } = app;
  let tab = 'Home', updaters = []; // functions that bring the visible buttons up to date

  /* =================== building blocks =================== */
  /** Run `update(el)` now and whenever the selection, tool or drawing changes. */
  const live = (el, update) => { updaters.push(() => update(el)); return el; };
  const group = (title, ...kids) => h('div', { className: 'group', role: 'group', ariaLabel: title }, h('div', { className: 'body' }, ...kids), h('h3', { textContent: title }));
  const stack = (...kids) => h('div', { className: 'stack', style: '--rows:2' }, ...kids);
  const row = (...kids) => h('div', { className: 'row' }, ...kids);

  /** A button for a command. `look`: big, small (default) or bare (no text). */
  function command(id, { look = 'small', label } = {}) {
    const c = registry.action(id), text = label || c.name;
    const el = h('button', { className: look === 'big' ? 'big' : 'small', title: withKeys(text, registry.keysFor(id)), ariaLabel: text, html: icon(c.icon) + (look === 'bare' ? '' : `<span>${esc(text)}</span>`), onclick: e => app.run(id, { el: e.currentTarget }) });
    return live(el, () => {
      if (c.active) el.setAttribute('aria-pressed', c.active(app));
      if (c.enabled) el.disabled = !c.enabled(app);
    });
  }
  /** A button that picks a drawing tool. */
  function tool(id, look = 'small') {
    const b = registry.buttons.get(id);
    const el = h('button', { className: look, title: withKeys(b.name, registry.keysFor(id)), html: `${icon(b.icon)}<span>${esc(b.short || b.name)}</span>`, onclick: () => app.run(id) });
    return live(el, () => el.setAttribute('aria-pressed', isCurrentTool(app, b)));
  }
  /** A button with its own action, for things that open a menu. */
  const special = (label, ic, run, { look = 'small', active } = {}) => {
    const el = h('button', { className: look === 'big' ? 'big' : 'small', title: label, ariaLabel: label, html: icon(ic) + (look === 'bare' ? '' : `<span>${esc(label)}</span>`), onclick: () => run(el) });
    return active ? live(el, () => el.setAttribute('aria-pressed', !!active())) : el;
  };
  const chips = (labels, rows = 2) => h('div', { className: 'stack', style: `--rows:${rows}` }, ...labels.map(label => {
    const el = h('button', { className: 'chip', textContent: label, title: `Place or apply ${label}`, onclick: () => app.run(`atom.label ${label}`, { button: true }) });
    return live(el, () => el.setAttribute('aria-pressed', editor.tool.t === 'atom' && editor.tool.el === label));
  }));
  const dropdown = (label, options, get, set, width) => live(
    h('select', { ariaLabel: label, title: label, style: `width:${width}px`, onchange: e => set(e.target.value) }, ...options.map(o => h('option', { value: o, textContent: o }))),
    el => { el.value = get(); });
  /** A button that shows the current colour and opens a colour menu. */
  const colorButton = (label, commandId, kind, current, options) => {
    const el = h('button', { className: 'big', title: label, html: `${icon(registry.action(commandId).icon)}<span>${label}</span><i class="swatch"></i>`, onclick: () => colorMenu(el, c => app.run(commandId, c), { ...(typeof options === 'function' ? options() : options), value: current() }) });
    return live(el, () => {
      el.querySelector('i').style.background = current();
      el.setAttribute('aria-pressed', editor.tool.t === 'paint' && editor.tool.kind === kind);
    });
  };

  /* =================== captions and page =================== */
  const caption = () => captionStyle(editor);
  const pageName = () => {
    const { w, h: tall } = editor.doc.page, near = (a, b) => Math.abs(a - b) < 1;
    return Object.keys(PAGES).find(k => { const [a, b] = PAGES[k]; return (near(a, w) && near(b, tall)) || (near(b, w) && near(a, tall)); }) || 'Custom';
  };
  const setPage = (w, tall) => editor.change(doc => { doc.page = { ...doc.page, w, h: tall }; });
  const isWide = () => editor.doc.page.w > editor.doc.page.h;
  function choosePage(name) {
    if (!PAGES[name]) return;
    const [a, b] = PAGES[name], wide = name.startsWith('Slide') ? a > b : isWide(); // slides have their own orientation
    setPage(...(wide === a > b ? [a, b] : [b, a]));
  }
  const labelled = (text, control) => row(h('span', { textContent: text, style: 'width:62px' }), control);
  const toggleClass = (id, name) => () => { $(id).classList.toggle(name); app.ui.refresh(); };
  const lacksClass = (id, name) => () => !$(id).classList.contains(name);

  /* =================== the tabs =================== */
  const TABS = {
    Home: () => [
      group('Clipboard', command('edit.paste', { look: 'big' }), h('div', { className: 'stack', style: '--rows:3' }, command('edit.cut'), command('edit.copy'), special('Copy as', 'copy-as', el => itemMenu(el, copyAsItems(app))))),
      group('Text', stack(
        row(dropdown('Caption font', FONTS, () => caption().font, v => setCaptionStyle(app, { font: v }), 124),
          dropdown('Caption size', FONT_SIZES.map(String), () => String(Math.round(caption().size)), v => setCaptionStyle(app, { size: +v }), 50),
          ...['left', 'center', 'right'].map(a => special(`Align text ${a}`, a, () => setCaptionStyle(app, { align: a }), { look: 'bare', active: () => caption().align === a }))),
        row(...['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'formula'].map(f => command('text.' + f, { look: 'bare' }))))),
      group('Colour',
        colorButton('Colour', 'style.color', 'color', () => selectionColor(editor) || editor.color || '#000000', { actions: inkActions(app) }),
        colorButton('Highlight', 'style.highlight', 'highlight', () => editor.brush.highlight, () => ({ none: 'No highlight', colors: SOFT, actions: highlightActions(app) })),
        colorButton('Fill', 'style.ringFill', 'ring', () => editor.brush.ring, { none: 'No fill', colors: SOFT })),
      group('Structure', command('structure.clean', { look: 'big' }),
        stack(command('structure.check'), command('structure.formula'), command('structure.compound', { label: 'Compound' }), command('structure.circle', { label: 'Delocalize' }))),
      group('Arrange',
        h('div', { className: 'stack', style: '--rows:3' },
          command('arrange.rotateLeft'), command('arrange.rotateRight'), command('arrange.rotateBy'),
          command('arrange.flipHorizontal', { label: 'Flip across' }), command('arrange.flipVertical', { label: 'Flip down' }), command('arrange.front', { label: 'To front' }),
          command('arrange.back', { label: 'To back' }), command('arrange.group'), command('arrange.ungroup')),
        special('Align', 'align', el => menu(el, ALIGNMENTS.map(([label, how]) => [label, () => app.run(`arrange.align ${how}`)])), { look: 'big' })),
      group('Select', stack(command('edit.selectAll'), command('edit.delete'))),
    ],
    Insert: () => [
      group('Text', tool('text', 'big'), special('Symbol', 'symbol', el => symbolPanel(app, el), { look: 'big' })),
      group('Pictures', command('picture.insert', { look: 'big' })),
      group('Table', command('insert.table', { look: 'big' })),
      group('Arrows', stack(...['forward', 'open', 'resonance', 'equilibrium', 'reversible', 'retro', 'dashed', 'failed', 'curved', 'fishhook'].map(k => tool('arrow.' + k)))),
      group('Shapes', stack(...['shape.circle', 'shape.ellipse', 'shape.rect', 'shape.round', 'arrow.line'].map(k => tool(k)))),
      group('Brackets', ...['square', 'round', 'curly'].map(k => tool('bracket.' + k, 'big'))),
      group('Orbitals', h('div', { className: 'stack', style: '--rows:3' }, ...['s', 'p', 'sp3', 'lobe', 'd', 'dz2'].map(k => tool('orbital.' + k)))),
    ],
    Structure: () => [
      group('Elements', chips(elementChips(), 3), special('All', 'periodic', el => periodicMenu(el, symbol => app.run(`atom.label ${symbol}`, { button: true })), { look: 'big' })),
      group('Groups', chips(groupChips(), 3),
        command('abbreviation.library', { look: 'big', label: 'Browse' }),
        h('div', { className: 'stack', style: '--rows:3' },
          command('abbreviation.expand', { label: 'Expand' }), command('abbreviation.contract', { label: 'Shorten' }), command('atom.attach', { label: 'Open end' }))),
      group('Rings', h('div', { className: 'stack', style: '--rows:3' }, ...['benzene', 'chair', '3', '4', '5', '6', '7', '8'].map(k => tool('ring.' + k)))),
      group('Electrons', stack(...['plus', 'minus', 'circledPlus', 'circledMinus'].map(k => tool('charge.' + k)), tool('electrons.radical'), tool('electrons.lone'))),
      group('Orbitals', h('div', { className: 'stack', style: '--rows:3' },
        ...['p', 'sp3', 'lobe', 's', 'd', 'dz2'].map(k => tool('orbital.' + k)))),
    ],
    Design: () => [
      group('Drawing style',
        ...Object.keys(PRESETS).map(name => live(
          h('button', { className: 'preset', title: `Apply the ${name} style`, html: `${styleSample(name)}<span>${name}</span>`, onclick: () => app.run(`style.preset ${name}`) }),
          el => el.setAttribute('aria-pressed', editor.doc.preset === name))),
        special('Customise', 'settings', () => showStyleDialog(app), { look: 'big' })),
      group('Page', stack(
        labelled('Size', dropdown('Page size', [...Object.keys(PAGES), 'Custom'], pageName, choosePage, 110)),
        labelled('Orientation', dropdown('Orientation', ['Portrait', 'Landscape'], () => isWide() ? 'Landscape' : 'Portrait', v => {
          const { w, h: tall } = editor.doc.page;
          if ((v === 'Landscape') !== isWide()) setPage(tall, w);
        }, 110))),
        stack(command('page.add'), command('page.delete'), live(h('span', { className: 'note-text' }), el => { el.textContent = `${editor.doc.page.count} page${editor.doc.page.count > 1 ? 's' : ''}`; }))),
      group('Labels', command('style.endCarbons', { look: 'big' })),
    ],
    View: () => [
      group('Zoom', ...['zoomIn', 'zoomOut', 'zoom100', 'fitWidth', 'fitPage'].map(id => command('view.' + id, { look: 'big' }))),
      group('Show', stack(
        special('Rulers', 'ruler', toggleClass('#stagewrap', 'noruler'), { active: lacksClass('#stagewrap', 'noruler') }),
        command('view.grid'),
        special('Properties pane', 'pane', toggleClass('#work', 'nopane'), { active: lacksClass('#work', 'nopane') }),
        command('structure.check', { label: 'Structure check' }))),
      group('Help', command('help.shortcuts', { look: 'big' }), command('app.settings', { look: 'big' })),
    ],
    Plugins: () => [
      group('Manage', command('plugins.install', { look: 'big', label: 'Install' }), command('plugins.manage', { look: 'big', label: 'Manage' })),
      // One group for every plugin that adds buttons. Buttons that are on a tab of the plugin stay there.
      ...app.plugins.list.filter(p => p.on && !p.error).map(p => {
        const onTab = new Set([...registry.tabs.values()].filter(t => t.source === p.id).flatMap(t => t.groups.flatMap(g => g.items.map(i => (typeof i === 'string' ? i : i.id)))));
        const mine = map => [...map.values()].filter(x => x.source === p.id && !onTab.has(x.id));
        const buttons = [...mine(registry.commands).map(c => command(c.id, { look: 'big' })), ...mine(registry.buttons).map(b => tool(b.id, 'big'))];
        return buttons.length ? group(p.name, ...buttons) : null;
      }).filter(Boolean),
    ],
  };

  /* =================== tabs that come with the selection =================== */
  const pictureSelected = () => editor.selected('objects').some(o => o.kind === 'image');
  const tableSelected = () => editor.selected('objects').some(o => o.type === 'table');
  const theTable = () => editor.selected('objects').find(o => o.type === 'table');
  const cellLook = what => { const held = editor.cellsHeld?.(); if (!held) return null; const [r, c] = held.keys[0].split(',').map(Number); return (held.table.look?.[`${r},${c}`] || {})[what]; };
  /** A little picture of what each ready-made style looks like, in a gallery like the ones in a word processor. */
  const stylePicture = s => {
    const w = 46, h = 30, rows = 4, step = h / rows, line = (y, heavy) => `<path d="M1 ${y}H${w - 1}" stroke="currentColor" stroke-width="${heavy ? 1.4 : 0.7}"/>`;
    let bg = '', rules = '', text = '';
    if (s.headFill) bg += `<rect x="1" y="1" width="${w - 2}" height="${step - 1}" fill="#cfdde6"/>`;
    if (s.band) for (let r = 1; r < rows; r += 2) bg += `<rect x="1" y="${1 + r * step}" width="${w - 2}" height="${step - 1}" fill="#eef2f4"/>`;
    if (s.rules === 'grid') { for (let r = 0; r <= rows; r++) rules += line(1 + r * step); for (let c = 0; c <= 3; c++) rules += `<path d="M${1 + c * (w - 2) / 3} 1V${1 + rows * step}" stroke="currentColor" stroke-width="0.7"/>`; }
    else if (s.rules === 'rows') for (let r = 0; r <= rows; r++) rules += line(1 + r * step);
    else if (s.rules === 'book') { rules += line(1, true) + line(1 + step) + line(1 + rows * step, true); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++)
      text += `<rect x="${4 + c * (w - 8) / 3}" y="${1 + r * step + step / 2 - 1.2}" width="${(w - 8) / 3 - 4}" height="2.4" rx="1" fill="currentColor" opacity="${r === 0 ? 0.75 : 0.35}"/>`;
    return `<svg viewBox="0 0 ${w} ${h + 2}" width="${w}" height="${h + 2}" aria-hidden="true">${bg}${rules}${text}</svg>`;
  };
  /** A little picture of one border choice, as a spreadsheet draws them: the block, with the sides it would add. */
  const borderPicture = sides => {
    const w = 20, h = 16, g = `stroke="currentColor" stroke-width="${sides.includes('!') ? 2.6 : 1.4}"`;
    const faint = `<path d="M1 1h${w - 2}v${h - 2}h${-(w - 2)}z" stroke="currentColor" stroke-width="0.6" stroke-dasharray="1.5 1.5" fill="none" opacity="0.45"/><path d="M${w / 2} 1V${h - 1}M1 ${h / 2}H${w - 1}" stroke="currentColor" stroke-width="0.5" stroke-dasharray="1.5 1.5" opacity="0.45"/>`;
    let on = '';
    if (sides.includes('t')) on += `<path d="M1 1H${w - 1}" ${g}/>`;
    if (sides.includes('b')) on += `<path d="M1 ${h - 1}H${w - 1}" ${g}/>`;
    if (sides.includes('l')) on += `<path d="M1 1V${h - 1}" ${g}/>`;
    if (sides.includes('r')) on += `<path d="M${w - 1} 1V${h - 1}" ${g}/>`;
    if (sides.includes('+')) on += `<path d="M${w / 2} 1V${h - 1}M1 ${h / 2}H${w - 1}" ${g}/>`;
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${faint}${on}</svg>`;
  };
  const BORDERS = [
    ['none', '', 'No borders', 'Take the lines off these cells, and off the sides they share with their neighbours'],
    ['all', 'trbl+', 'Every cell', 'A line round every cell of the block'],
    ['outside', 'trbl', 'Outside', 'A line round the outside of the block, leaving the lines inside it alone'],
    ['thick', 'trbl!', 'Thick outside', 'A heavier line round the outside of the block'],
    ['top', 't', 'Top', 'Add a line along the top of the block'],
    ['bottom', 'b', 'Bottom', 'Add a line along the bottom of the block'],
    ['left', 'l', 'Left', 'Add a line down the left of the block'],
    ['right', 'r', 'Right', 'Add a line down the right of the block'],
  ];
  const borderButton = () => {
    const el = h('button', { className: 'small', title: 'Borders of the cells you hold', ariaLabel: 'Borders',
      html: borderPicture('trbl+') + '<span>Borders</span>',
      onclick: () => popup(el, h('div', { className: 'gallery-grid borders' }, ...BORDERS.map(([how, sides, label, says]) => h('button', {
        className: 'tile', title: says, html: borderPicture(sides) + `<span>${esc(label)}</span>`,
        onclick: () => app.run(`cell.border ${how}`),
      })))) });
    return live(el, () => { el.disabled = !editor.cellsHeld?.(); });
  };
  const styleGallery = () => {
    const el = h('button', { className: 'big gallery', title: 'How the whole table looks', html: '<span class="preview"></span><span>Styles</span>',
      onclick: () => popup(el, h('div', { className: 'gallery-grid' }, ...TABLE_STYLES.map(s => h('button', {
        className: 'tile', title: s.name, html: stylePicture(s) + `<span>${esc(s.name)}</span>`,
        'aria-pressed': styleOf(theTable() || {}) === s.id ? 'true' : 'false',
        onclick: () => app.run(`table.style ${s.id}`),
      })))) });
    return live(el, () => {
      const t = theTable();
      const now = TABLE_STYLES.find(s => s.id === styleOf(t || {})) || TABLE_STYLES[1];
      el.querySelector('.preview').innerHTML = stylePicture(now);
      el.title = `How the whole table looks — ${now.name}`;
    });
  };
  const CONTEXT = {
    Table: { when: tableSelected, build: () => [
      group('Style', styleGallery(), command('table.heading', { look: 'small' })),
      group('Styling', h('div', { className: 'stack', style: '--rows:2' },
        command('cell.align left', { look: 'bare' }), command('cell.bold', { look: 'bare' }),
        command('cell.align center', { look: 'bare' }), command('cell.italic', { look: 'bare' }),
        command('cell.align right', { look: 'bare' }), command('cell.plain', { look: 'bare' })),
        borderButton(), colorButton('Shade', 'cell.fill', 'cellfill', () => cellLook('fill') || '#e8eef2', { clear: 'No shading' })),
      group('Rows and columns', h('div', { className: 'stack', style: '--rows:2' },
        command('table.addRow'), command('table.removeRow'), command('table.addCol'), command('table.removeCol'))),
      group('Size', command('table.fit', { look: 'big' }), stack(command('table.size 1'), command('table.size -1'))),
    ] },
    Picture: { when: pictureSelected, build: () => [
      group('Adjust', command('picture.adjust', { look: 'big' }), stack(command('picture.grey'), command('picture.clearWhite'))),
      group('Crop', command('picture.crop', { look: 'big' })),
      group('Rotate', stack(command('picture.rotateLeft'), command('picture.rotateRight'), command('picture.flipHorizontal'), command('picture.flipVertical'))),
      group('Size', stack(command('picture.naturalSize'), command('picture.reset'))),
      group('Arrange', stack(command('arrange.front'), command('arrange.back'))),
    ] },
  };
  /** Built-in tabs and those of plugins, by name, for what is selected now. */
  function contextTabs() {
    const out = {};
    for (const [name, t] of Object.entries(CONTEXT)) if (t.when()) out[name] = t.build;
    for (const t of registry.tabs.values()) {
      let on = false;
      try { on = t.when(app); } catch { /* a plugin's test failed: leave its tab out */ }
      if (on) out[t.name] = () => t.groups.map(g => group(g.title, ...(typeof g.items === 'function' ? g.items() : g.items).map(item => {
        const { id, look = 'big' } = typeof item === 'string' ? { id: item } : item;
        return registry.buttons.has(id) ? tool(id, look) : registry.commands.has(id) ? command(id, { look }) : null;
      }).filter(Boolean)));
    }
    return out;
  }

  /* =================== switching tabs =================== */
  const refresh = () => updaters.forEach(update => update());
  let context = {}, shownContext = '', before = 'Home';
  function show(name) {
    if (!TABS[name] && !context[name]) name = before in TABS ? before : 'Home';
    if (TABS[name]) before = name;
    tab = name;
    updaters = [];
    $('#ribbon').replaceChildren(...(TABS[name] || context[name])());
    for (const b of document.querySelectorAll('#tabs [role=tab]')) {
      b.setAttribute('aria-selected', b.textContent === name);
      b.tabIndex = b.textContent === name ? 0 : -1;
    }
    refresh();
  }
  /** Bring the row of tab names up to date with the selection. */
  function tabRow() {
    context = contextTabs();
    const names = Object.keys(context).join('|');
    if (names === shownContext) return;
    shownContext = names;
    $('#tabs').replaceChildren(
      h('button', { className: 'file', textContent: 'File', onclick: () => showFileScreen(app) }),
      ...Object.keys(TABS).map(name => h('button', { role: 'tab', textContent: name, onclick: () => show(name) })),
      ...Object.keys(context).map(name => h('button', { role: 'tab', className: 'context', textContent: name, title: `Tools for the selected ${name.toLowerCase()}`, onclick: () => show(name) })));
    if (!TABS[tab] && !context[tab]) show(before); // the selection that brought this tab is gone
    else show(tab);
  }
  editor.addEventListener('select', tabRow);
  editor.addEventListener('change', tabRow);
  registry.addEventListener('change', () => { shownContext = null; tabRow(); });
  $('#tabs').addEventListener('keydown', e => { // arrow keys move between tabs
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], names = [...Object.keys(TABS), ...Object.keys(context)];
    if (!step || e.target.role !== 'tab') return;
    show(names[(names.indexOf(tab) + step + names.length) % names.length]);
    $('#tabs [aria-selected=true]').focus();
    e.stopPropagation();
  });
  // The text buttons act on the letters selected in an open text box, so a click must not take the cursor out of it.
  $('#ribbon').addEventListener('mousedown', e => { if (editor.box?.restyle && e.target.closest('button')) e.preventDefault(); });
  tabRow();
  show(tab);
  app.plugins.addEventListener('change', () => { if (tab === 'Plugins') show(tab); });
  elementEvents.addEventListener('change', () => { if (tab === 'Structure') show(tab); });
  return { refresh };
}

/** Is this button's tool the one in use? */
export function isCurrentTool({ editor, registry }, button) {
  const wanted = registry.toolOf(button, editor), keys = Object.keys(wanted);
  return keys.length === Object.keys(editor.tool).length && keys.every(k => wanted[k] === editor.tool[k]);
}
