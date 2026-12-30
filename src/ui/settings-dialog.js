// Settings (the gear in the title bar): Clean up, this drawing, new drawings, page, and backups in this browser.
import { PRESETS, PAGES, FONTS } from '../core/model.js';
import { applyStyle } from '../core/edit.js';
import { h, field } from './dom.js';
import { openDialog } from './dialogs.js';
import { serviceName } from '../app/outside.js';

const SIZES = [
  ['bondLength', 'Bond length (pt)'], ['lineWidth', 'Line width (pt)'], ['boldWidth', 'Bold width (pt)'], ['bondSpacing', 'Double bond spacing (% of bond)'],
  ['hashSpacing', 'Hash spacing (pt)'], ['margin', 'Space around labels (pt)'], ['fontSize', 'Label size (pt)'],
];

const check = (label, checked, set, note) => h('label', { className: 'check' },
  h('input', { type: 'checkbox', checked, onchange: e => set(e.target.checked) }), h('span', {}, label, note ? h('small', { textContent: note }) : null));
const choose = (options, value, set) => {
  const el = h('select', { onchange: e => set(e.target.value) }, ...options.map(([v, t]) => h('option', { value: v, textContent: t })));
  el.value = String(value);
  return el;
};
const number = (value, set, min, max, step = 1) => h('input', {
  type: 'number', value, min, max, step,
  onchange: e => { const n = +e.target.value; if (e.target.value !== '' && n >= min && n <= max) set(n); else e.target.value = value; },
});
const heading = (text, note) => [h('h3', { textContent: text }), note ? h('p', { className: 'note-text', textContent: note }) : null];

export function showSettings(app, start = 'Clean up') {
  const { settings, editor, files } = app;

  /* ---------- Clean up ---------- */
  function cleanUp() {
    const c = settings.get('cleanUp'), set = change => settings.set('cleanUp', change);
    return [
      ...heading('Clean up', 'How Home > Clean up (Ctrl+K) redraws structures. It follows the IUPAC recommendations for structure diagrams (2008); the codes refer to them.'),
      h('p', { className: 'note-text', textContent: 'Always: all bonds the same length, chains as a 120° zig-zag (GR-4.1), triple bonds and C=C=C straight (GR-1.2), four branches at 120°, 60° and 90° (GR-4.1.3), and substituents on rings in the widest gap outside (GR-4.2.1, GR-4.2.2).' }),
      field('Bond directions', choose([[15, 'Multiples of 15°'], [30, 'Multiples of 30° (IUPAC)']], c.step, v => set({ step: +v }))),
      field('Snap when within', h('span', { className: 'row' }, number(c.tolerance, v => set({ tolerance: v }), 0, 15, 0.5), h('span', { className: 'note-text', textContent: '° (IUPAC: 5°)' }))),
      h('p', { className: 'note-text', textContent: 'With 15° steps, 7.5° or more snaps every direction.' }),
      check('Rings as exact regular polygons, fused rings sharing their bonds', c.regularRings, v => set({ regularRings: v })),
      check('Two substituents on one ring atom 60° apart', c.ringPairs60, v => set({ ringPairs60: v }), 'GR-4.2.3. Off: they share the outside angle evenly.'),
      check('Turn the molecule so its long axis is horizontal', c.horizontal, v => set({ horizontal: v }), 'GR-3.1.1. A lone ring gets upright sides and C=O groups go above the chain. What Clean up went by blinks: the reference in orange and the bond put across or upright in red. Press Clean up again on an unchanged drawing to go by the next one (each ring, then a double or triple bond), and then to straighten (side chains turned in blue and green). To work around one atom instead, select it and press Clean up. Off: it keeps the way it was drawn.'),
      check('Side chains bend away from the molecule', c.outward, v => set({ outward: v }), 'Off: each keeps the side it was drawn on.'),
      check('Move apart bonds that cross and atoms that touch', c.untangle, v => set({ untangle: v }), 'By turning side chains over. Bonds that already crossed before Clean up are left crossing.'),
      field('First Clean up', choose([['layout', 'Lay out again'], ['straighten', 'Only straighten (rings across or upright, side chains on 30°)']], c.first || 'layout', v => set({ first: v }))),
      field('Rings of 9 or more atoms', choose([['cycle', 'Polygon, then puckered on the next Clean up'], ['polygon', 'Always a polygon']], c.largeRings, v => set({ largeRings: v }))),
      h('div', { className: 'row end' }, h('button', { className: 'btn', textContent: 'Back to the defaults', onclick: () => { settings.reset('cleanUp'); show('Clean up'); } })),
    ];
  }

  /* ---------- this drawing ---------- */
  function drawing() {
    const { style } = editor.doc;
    const inputs = SIZES.map(([key, label]) => [key, label, h('input', { type: 'number', value: +(+style[key]).toFixed(2), min: 0.1, max: 200, step: 0.1 })]);
    const font = choose(FONTS.map(f => [f, f]), style.font, () => {});
    const sizes = () => ({ ...Object.fromEntries(inputs.map(([key, , input]) => [key, Math.max(0.1, +input.value || style[key])])), font: font.value });
    const preset = choose([...Object.keys(PRESETS).map(p => [p, p]), ['', 'Choose a style…']], '', name => {
      if (!name) return;
      editor.change(doc => applyStyle(doc, PRESETS[name], name));
      show('This drawing');
    });
    return [
      ...heading('This drawing', `Style: ${editor.doc.preset}. Sizes are in points (1 pt = 1/72 inch).`),
      field('Start from', preset),
      field('Label font', font), ...inputs.map(([, label, input]) => field(label, input)),
      check('Show C at the ends of chains', editor.doc.style.showTerminalC, v => editor.change(doc => { doc.style.showTerminalC = v; })),
      field('Carbons a corner can’t show', choose([['C', 'C, as in O=C=O'], ['dot', 'A dot']], editor.doc.style.linearC || 'C', v => editor.change(doc => { doc.style.linearC = v; }))),
      field('Highlight', choose([['outline', 'Outline around atoms and bonds'], ['solid', 'Solid colour behind them']], editor.doc.style.highlightStyle, v => editor.change(doc => { doc.style.highlightStyle = v; }))),
      h('div', { className: 'row end' },
        h('button', { className: 'btn', textContent: 'Use for new drawings', onclick: () => { settings.set('newDrawing', { style: sizes(), showTerminalC: editor.doc.style.showTerminalC, linearC: editor.doc.style.linearC }); app.ui.toast('New drawings will use this style.'); } }),
        h('button', { className: 'btn primary', textContent: 'Apply', onclick: () => { editor.change(doc => applyStyle(doc, sizes(), 'Custom')); app.ui.toast('The style is applied to this drawing.'); } })),
    ];
  }

  /* ---------- page ---------- */
  function page() {
    const { page } = editor.doc, near = (a, b) => Math.abs(a - b) < 1;
    const size = Object.keys(PAGES).find(k => { const [a, b] = PAGES[k]; return (near(a, page.w) && near(b, page.h)) || (near(b, page.w) && near(a, page.h)); }) || '';
    const setPage = (w, tall) => { editor.change(doc => { doc.page = { ...doc.page, w, h: tall }; }); show('Page'); };
    const wide = page.w > page.h, n = settings.get('newDrawing'), mm = pt => Math.round(pt / 72 * 25.4);
    const w = number(Math.round(page.w), v => setPage(v, page.h), 72, 20000), tall = number(Math.round(page.h), v => setPage(page.w, v), 72, 20000);
    return [
      ...heading('Page', `This drawing has ${page.count} page${page.count > 1 ? 's' : ''} of ${mm(page.w)} × ${mm(page.h)} mm.`),
      field('Size', choose([...Object.keys(PAGES).map(k => [k, k]), ['', 'Custom']], size, k => {
        if (!PAGES[k]) return;
        const [a, b] = PAGES[k], land = k.startsWith('Slide') ? a > b : wide;
        setPage(...(land === a > b ? [a, b] : [b, a]));
      })),
      field('Orientation', choose([['portrait', 'Portrait'], ['landscape', 'Landscape']], wide ? 'landscape' : 'portrait', v => { if ((v === 'landscape') !== wide) setPage(page.h, page.w); })),
      field('Width × height', h('span', { className: 'row' }, w, h('span', { textContent: '×' }), tall, h('span', { className: 'note-text', textContent: 'pt' }))),
      ...heading('New drawings'),
      field('Style', choose([...Object.keys(PRESETS).map(p => [p, p]), ...(n.style ? [['custom', 'Custom (saved from a drawing)']] : [])], n.style ? 'custom' : n.preset, v => {
        settings.set('newDrawing', v === 'custom' ? {} : { preset: v, style: null });
      })),
      field('Page size', choose(Object.keys(PAGES).map(k => [k, k]), n.page, v => settings.set('newDrawing', { page: v }))),
      field('Orientation', choose([['portrait', 'Portrait'], ['landscape', 'Landscape']], n.landscape ? 'landscape' : 'portrait', v => settings.set('newDrawing', { landscape: v === 'landscape' }))),
      check('Show C at the ends of chains', n.showTerminalC, v => settings.set('newDrawing', { showTerminalC: v })),
      field('Carbons a corner can’t show', choose([['C', 'C, as in O=C=O'], ['dot', 'A dot']], n.linearC || 'C', v => settings.set('newDrawing', { linearC: v }))),
      h('div', { className: 'row end' }, h('button', { className: 'btn', textContent: 'Back to the defaults', onclick: () => { settings.reset('newDrawing'); show('Page'); } })),
    ];
  }

  /* ---------- backups ---------- */
  function backups() {
    const b = settings.get('backup'), list = settings.backups();
    const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    const size = list.reduce((s, x) => s + JSON.stringify(x).length, 0);
    return [
      ...heading('Backups in this browser', 'Kept in this browser’s local storage, on this computer only. They are lost when the browser’s site data is cleared, so save important drawings as files too.'),
      check('Bring back the open drawings after the window closes', b.recovery, v => { settings.set('backup', { recovery: v }); files.remember(); }, 'Also after a crash. Off: nothing of your drawings is kept in the browser.'),
      field('Save a backup', choose([[0, 'Only when I ask'], [2, 'Every 2 minutes'], [5, 'Every 5 minutes'], [10, 'Every 10 minutes'], [30, 'Every 30 minutes']], b.every, v => settings.set('backup', { every: +v }))),
      field('Keep', choose([[5, 'The last 5'], [10, 'The last 10'], [20, 'The last 20'], [50, 'The last 50']], b.keep, v => settings.set('backup', { keep: +v }))),
      h('div', { className: 'row end' },
        h('button', { className: 'btn', textContent: 'Delete all backups', disabled: !list.length, onclick: async () => {
          if (await app.ui.confirm('Delete all backups?', 'They cannot be brought back.', [['yes', 'Delete', true], ['cancel', 'Cancel']]) === 'yes') settings.clearBackups();
          show('Backups');
        } }),
        h('button', { className: 'btn primary', textContent: 'Save a backup now', onclick: () => { app.ui.toast(files.backup() ? 'Backup saved.' : 'The browser has no room left for backups.'); show('Backups'); } })),
      h('p', { className: 'note-text', textContent: list.length ? `${list.length} backup${list.length > 1 ? 's' : ''}, about ${Math.max(1, Math.round(size / 1024))} kB:` : 'No backups yet.' }),
      h('div', { className: 'entries' }, ...list.map(x => h('div', { className: 'entry' },
        h('div', {}, h('b', { textContent: x.name }), h('span', { className: 'note-text', textContent: ` · ${when(x.time)} · ${Object.keys(x.doc?.atoms || {}).length} atoms, ${Object.keys(x.doc?.objects || {}).length} other objects` })),
        h('div', { className: 'row' },
          h('button', { className: 'btn', textContent: 'Open', ariaLabel: `Open the backup of ${x.name} from ${when(x.time)}`, onclick: () => { files.restoreBackup(x); dialog.close(); } }),
          h('button', { className: 'btn', textContent: 'Delete', ariaLabel: `Delete the backup of ${x.name} from ${when(x.time)}`, onclick: () => { settings.removeBackup(x.time); show('Backups'); } }))))),
    ];
  }

  /* ---------- online services ---------- */
  function online() {
    const allowed = settings.get('online').allowed || [];
    const forget = host => { settings.set('online', { allowed: allowed.filter(x => x !== host) }); show('Online services'); };
    return [
      ...heading('Online services', 'Some commands and plugins send data to services outside ScienceVG, such as PubChem. Before the first time each service gets data, ScienceVG asks. These services may get data without asking:'),
      allowed.length ? h('div', { className: 'entries' }, ...allowed.map(host => h('div', { className: 'entry' },
        h('div', {}, h('b', { textContent: serviceName(host) }), serviceName(host) === host ? null : h('div', { className: 'note-text', textContent: host })),
        h('button', { className: 'btn', textContent: 'Ask again', ariaLabel: `Ask again before sending data to ${serviceName(host)}`, onclick: () => forget(host) }))))
        : h('p', { className: 'note-text', textContent: 'None. ScienceVG asks every time a service is first used after starting.' }),
      allowed.length > 1 ? h('div', { className: 'row end' }, h('button', { className: 'btn', textContent: 'Ask again for all', onclick: () => { settings.set('online', { allowed: [] }); show('Online services'); } })) : null,
    ];
  }

  const SECTIONS = { 'Clean up': cleanUp, 'This drawing': drawing, Page: page, Backups: backups, 'Online services': online };
  const body = h('div', { className: 'settings-body' }), nav = h('div', { className: 'settings-nav', role: 'tablist', ariaLabel: 'Settings' });
  function show(name) {
    body.replaceChildren(...SECTIONS[name]().filter(Boolean));
    for (const b of nav.children) b.setAttribute('aria-selected', b.textContent === name);
  }
  nav.append(...Object.keys(SECTIONS).map(name => h('button', { role: 'tab', textContent: name, onclick: () => show(name) })));
  const dialog = h('dialog', { className: 'wide settings' },
    h('h2', { textContent: 'Settings' }),
    h('div', { className: 'settings-grid' }, nav, body),
    h('div', { className: 'actions' }, h('button', { className: 'btn primary', textContent: 'Close', onclick: () => dialog.close() })));
  show(SECTIONS[start] ? start : 'Clean up');
  openDialog(dialog);
}

