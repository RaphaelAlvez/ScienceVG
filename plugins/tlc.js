// TLC: draws a thin-layer chromatography plate with lanes, spots, the baseline and the solvent front.
// Everything it draws is an ordinary rectangle, ellipse, line or caption, so it can be changed afterwards.

/**
 * Read the spots of each lane: lanes are separated by ";", spots by ",".
 * A spot is an Rf value (0.35), a streak from one value to another (0.1-0.4), and "?" after it makes it faint.
 * Example: "0.62; 0.62, 0.35; 0.35?" for starting material, co-spot and product.
 */
export function parseSpots(text, lanes) {
  const out = String(text).split(';').map(lane => lane.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^(\d*\.?\d+)(?:\s*[-–]\s*(\d*\.?\d+))?\s*(\?)?$/);
    if (!m) throw new Error(`"${s}" is not an Rf value. Write numbers between 0 and 1, such as 0.35 or 0.1-0.4.`);
    const a = +m[1], b = m[2] === undefined ? a : +m[2];
    if (a > 1 || b > 1) throw new Error(`Rf values are between 0 and 1; "${s}" is not.`);
    return { from: Math.min(a, b), to: Math.max(a, b), faint: !!m[3] };
  }));
  while (out.length < lanes) out.push([]);
  return out.slice(0, Math.max(lanes, 1));
}

/** Mix a colour with white: amount 0 keeps it, 1 is white. */
const lighter = (hex, amount) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + 255 * amount).toString(16).padStart(2, '0')).join('');

/**
 * The objects of a plate whose top left corner is at (x, y). Sizes are in points.
 * settings: { lanes: ['SM', 'Co', 'P'], spots: [[{ from, to, faint }]], eluent, showRf, color, height }
 */
export function plateObjects(x, y, { lanes, spots, eluent = '', showRf = false, color = '#5b4a8a', height = 110 }) {
  const lane = 24, width = Math.max(1, lanes.length) * lane + 10, base = y + height - 14, front = y + 9, travel = base - front;
  const font = { font: 'Arial', size: 7, chem: true, align: 'center', color: '#000000' };
  const line = (x1, y1, x2, y2, extra) => ({ type: 'arrow', x1, y1, x2, y2, w: 0.5, head: 'none', tail: 'none', shaft: 'single', color: '#7a7a7a', ...extra });
  const out = [
    { type: 'shape', kind: 'rect', x1: x, y1: y, x2: x + width, y2: y + height, w: 0.8, fill: '#ffffff', color: '#000000', back: true },
    line(x + 3, base, x + width - 3, base, { dash: true }),     // baseline, in pencil
    line(x + 3, front, x + width - 3, front),                   // solvent front
  ];
  lanes.forEach((name, i) => {
    const cx = x + 5 + lane * (i + 0.5);
    out.push(line(cx, base - 0.8, cx, base + 0.8, { color: '#000000', w: 0.6 })); // where the sample was put on
    if (name) out.push({ type: 'text', ...font, text: name, x: cx, y: y + height + 3 });
    for (const s of spots[i] || []) {
      const fill = s.faint ? lighter(color, 0.6) : color, top = base - s.to * travel, bottom = base - s.from * travel;
      out.push(s.to > s.from
        ? { type: 'shape', kind: 'round', x1: cx - 3.5, y1: top - 2.5, x2: cx + 3.5, y2: bottom + 2.5, w: 0.4, fill, color: fill } // a streak
        : { type: 'shape', kind: 'ellipse', x1: cx - 4.5, y1: top - 3, x2: cx + 4.5, y2: top + 3, w: 0.4, fill, color: fill });
      if (showRf) out.push({ type: 'text', ...font, size: 5.5, align: 'left', color: '#444444', x: cx + 5.5, y: (top + bottom) / 2 - 3.3, text: s.to > s.from ? `${s.from}–${s.to}` : String(s.from) });
    }
  });
  if (eluent) out.push({ type: 'text', ...font, text: eluent, x: x + width / 2, y: y - 11 });
  return out;
}

const ICON = '<path d="M6 3h12v18H6zM8 17h8M8 6h8"/><ellipse cx="10" cy="13" rx="1.5" ry="1"/><ellipse cx="14" cy="9" rx="1.5" ry="1"/>';
const COLOURS = [['#5b4a8a', 'Purple (anisaldehyde, KMnO4)'], ['#3a3a3a', 'Dark grey (UV)'], ['#8a5a2b', 'Brown (iodine, CAM)'], ['#2b5fa8', 'Blue (CAM, PMA)'], ['#c0392b', 'Red'], ['#c77d0a', 'Orange (ninhydrin)']];

export default {
  id: 'tlc',
  name: 'TLC plate',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Draws a TLC plate with lanes and spots at the Rf values you type.',

  setup(app) {
    app.addCommand({ id: 'tlc.plate', name: 'TLC plate', icon: ICON, run: () => openWindow(app) });
  },
};

function openWindow(app) {
  const { ui, editor, core } = app, h = ui.h;
  const input = (value, placeholder) => h('input', { type: 'text', value, placeholder, autocomplete: 'off', spellcheck: false });
  const lanes = input('SM, Co, P', 'SM, Co, P'), spots = input('0.62; 0.62, 0.35; 0.35, 0.1?', '0.62; 0.62, 0.35; 0.35');
  const eluent = input('Hexane/EtOAc 3:1', 'Hexane/EtOAc 3:1');
  const color = h('select', {}, ...COLOURS.map(([v, t]) => h('option', { value: v, textContent: t })));
  const showRf = h('input', { type: 'checkbox' });
  const preview = h('img', { alt: 'Preview of the plate', className: 'tlc-preview' }), problem = h('p', { className: 'flag', role: 'alert' });
  let parts = null;

  function settings() {
    const names = lanes.value.split(',').map(s => s.trim());
    return { lanes: names, spots: parseSpots(spots.value, names.length), eluent: eluent.value.trim(), showRf: showRf.checked, color: color.value };
  }
  function update() {
    try {
      problem.textContent = '';
      parts = plateObjects(0, 0, settings());
      const doc = core.model.newDoc();
      for (const o of parts) core.model.addObject(doc, o);
      preview.src = 'data:image/svg+xml,' + encodeURIComponent(core.svg.toSVG(doc));
    } catch (e) { parts = null; problem.textContent = e.message; }
    add.disabled = !parts;
  }
  for (const c of [lanes, spots, eluent]) c.oninput = update;
  for (const c of [color, showRf]) c.onchange = update;

  const add = h('button', { className: 'btn primary', textContent: 'Add to drawing', onclick() {
    const c = editor.viewCentre(), objects = plateObjects(0, 0, settings()), b = bounds(objects);
    const dx = c.x - (b[0] + b[2]) / 2, dy = c.y - (b[1] + b[3]) / 2;
    const ids = editor.change(doc => objects.map(o => core.model.addObject(doc, move(o, dx, dy)).id));
    editor.setTool({ t: 'select' });
    editor.select(ids);
    dialog.close();
  } });
  const dialog = h('dialog', {},
    h('h2', { textContent: 'TLC plate' }),
    ui.field('Lanes', lanes), ui.field('Rf values', spots),
    h('p', { className: 'note-text', textContent: 'Lanes are separated by ";" and spots by ",". 0.1-0.4 is a streak, 0.3? a faint spot.' }),
    ui.field('Eluent', eluent), ui.field('Stain', color), ui.field('Write Rf values', showRf),
    problem, h('div', { className: 'tlc-box' }, preview),
    h('div', { className: 'actions' }, h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }), add));
  if (!document.querySelector('#tlc-style')) document.head.append(h('style', { id: 'tlc-style', textContent: '.tlc-box { display: flex; justify-content: center; background: #f4f7f7; border-radius: 6px; padding: 10px; margin-top: 8px; } .tlc-preview { max-height: 260px; max-width: 100%; }' }));
  update();
  ui.openDialog(dialog);
}

function move(o, dx, dy) {
  if (o.type === 'text') return { ...o, x: o.x + dx, y: o.y + dy };
  return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
}
function bounds(objects) {
  const xs = objects.flatMap(o => o.type === 'text' ? [o.x] : [o.x1, o.x2]), ys = objects.flatMap(o => o.type === 'text' ? [o.y] : [o.y1, o.y2]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
