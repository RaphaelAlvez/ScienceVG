// TLC: draws a thin-layer chromatography plate with lanes, spots, the baseline and the solvent front.
//
// A plate stays one thing after it is drawn. Each part is an ordinary rectangle, ellipse, curve or caption that keeps a
// note of its role (in `data.tlc`) and of the plate or spot it belongs to (in `link`). A rule run after every edit then
// keeps the plate in order: spots snap to the middle of their lane and get their Rf from their height, tails and Rf
// labels follow their spot, and everything follows the plate when it is moved or resized.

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

/* =================== the shape of a plate =================== */
const LANE = 24, SIDE = 5, BASE = 14, FRONT = 9, SPOT = [9, 6]; // in points
const FONT = { font: 'Arial', size: 7, chem: true, align: 'center', color: '#000000' };
const RF_FONT = { ...FONT, size: 5.5, align: 'left', color: '#444444', chem: false };
/** Where the lanes, the baseline and the front of a plate are. */
function geometry(plate) {
  const x = Math.min(plate.x1, plate.x2), y = Math.min(plate.y1, plate.y2), w = Math.abs(plate.x2 - plate.x1), h = Math.abs(plate.y2 - plate.y1);
  const lanes = Math.max(1, plate.data.tlc.lanes), lane = (w - 2 * SIDE) / lanes, base = y + h - BASE, front = y + FRONT;
  return { x, y, w, h, lanes, centre: i => x + SIDE + lane * (i + 0.5), base, front, travel: base - front };
}
/** The tail of a spot, as a curve that narrows to a point: x, y pairs in its box, from 0 to 1. */
const TAIL = [0, 0, 0, 0.55, 0.3, 1, 0.5, 1, 0.7, 1, 1, 0.55, 1, 0];
const line = (x1, y1, x2, y2, extra) => ({ type: 'arrow', x1, y1, x2, y2, w: 0.5, head: 'none', tail: 'none', shaft: 'single', color: '#7a7a7a', ...extra });
const role = o => o?.data?.tlc?.role;
const tlc = (r, more = {}) => ({ data: { tlc: { role: r, ...more } } });
const spotFill = (plate, faint) => faint ? lighter(plate.data.tlc.color, 0.6) : plate.data.tlc.color;

/**
 * The parts of a new plate whose top left corner is at (x, y), as objects. Parts that belong to another part name it
 * by its place in the list, in `linkTo`; addPlate() turns that into ids.
 * settings: { lanes: ['SM', 'Co', 'P'], spots: [[{ from, to, faint }]], eluent, showRf, color, height }
 */
export function plateObjects(x, y, { lanes, spots, eluent = '', showRf = false, color = '#5b4a8a', height = 110 }) {
  const n = Math.max(1, lanes.length), width = n * LANE + 2 * SIDE;
  const plate = { type: 'shape', kind: 'rect', x1: x, y1: y, x2: x + width, y2: y + height, w: 0.8, fill: '#ffffff', color: '#000000', back: true, ...tlc('plate', { lanes: n, color, showRf }) };
  const g = geometry(plate), out = [plate];
  const part = (o, linkTo = 0) => { out.push({ ...o, linkTo }); return out.length - 1; };
  part({ ...line(x + 3, g.base, x + width - 3, g.base, { dash: true }), ...tlc('base') }); // baseline, in pencil
  part({ ...line(x + 3, g.front, x + width - 3, g.front), ...tlc('front') });            // solvent front
  lanes.forEach((name, i) => {
    const cx = g.centre(i);
    part({ ...line(cx, g.base - 0.8, cx, g.base + 0.8, { color: '#000000', w: 0.6 }), ...tlc('mark', { lane: i }) }); // where the sample was put on
    part({ type: 'text', ...FONT, text: name || '', x: cx, y: y + height + 3, ...tlc('name', { lane: i }) });
    for (const s of spots[i] || []) {
      const fill = spotFill(plate, s.faint), cy = g.base - s.to * g.travel;
      const spot = part({ type: 'shape', kind: 'ellipse', x1: cx - SPOT[0] / 2, y1: cy - SPOT[1] / 2, x2: cx + SPOT[0] / 2, y2: cy + SPOT[1] / 2, w: 0.4, fill, color: fill, ...tlc('spot', { lane: i, rf: s.to, faint: s.faint }) });
      if (s.to > s.from) { // a streak: a spot with a tail down to where it starts
        const bottom = g.base - s.from * g.travel;
        part({ type: 'shape', kind: 'path', pts: TAIL, closed: true, x1: cx - SPOT[0] * 0.4, y1: cy, x2: cx + SPOT[0] * 0.4, y2: Math.max(cy + 2, bottom), w: 0.4, fill, color: fill, ...tlc('tail') }, spot);
      }
      if (showRf) part({ type: 'text', ...RF_FONT, text: s.to.toFixed(2), x: cx + SPOT[0] / 2 + 1, y: cy - 3.3, ...tlc('rf') }, spot);
    }
  });
  if (eluent) part({ type: 'text', ...FONT, text: eluent, x: x + width / 2, y: y - 11, ...tlc('eluent') });
  return out;
}

/** Add a new plate to a drawing. Returns the ids of its parts, the plate first. */
export function addPlate(doc, x, y, settings, addObject) {
  const ids = [];
  for (const { linkTo, ...o } of plateObjects(x, y, settings)) ids.push(addObject(doc, linkTo === undefined ? o : { ...o, link: ids[linkTo] }).id);
  return ids;
}

/* =================== keeping plates in order =================== */
/** The plate a part belongs to, through its spot if it has one. */
function plateOf(doc, o) {
  for (let k = 0; o && k < 3; k++, o = doc.objects[o.link]) if (role(o) === 'plate') return o;
  return null;
}
const boxOf = o => o && [o.x1, o.y1, o.x2, o.y2].map(v => +v.toFixed(3)).join();

/** Run after every edit, and while dragging. `before` is the drawing before the edit, or null to keep every Rf. */
export function tidyPlates(doc, before, addObject) {
  const all = () => Object.values(doc.objects);
  // parts whose plate or spot is gone go too
  for (let gone = true; gone;) {
    gone = false;
    for (const o of all()) if (role(o) && role(o) !== 'plate' && !doc.objects[o.link]) { delete doc.objects[o.id]; gone = true; }
  }
  for (const plate of all().filter(o => role(o) === 'plate')) {
    const g = geometry(plate), mine = all().filter(o => o.link === plate.id), info = plate.data.tlc;
    const moved = !before || boxOf(before.objects[plate.id]) !== boxOf(plate); // then spots keep their Rf
    for (const o of mine) {
      const r = role(o), lane = o.data.tlc.lane;
      if (r === 'base' || r === 'front') Object.assign(o, { x1: g.x + 3, x2: g.x + g.w - 3, y1: g[r], y2: g[r] });
      else if (r === 'eluent') Object.assign(o, { x: g.x + g.w / 2, y: g.y - 11 });
      else if (r === 'mark' || r === 'name') {
        if (lane >= g.lanes) { delete doc.objects[o.id]; continue; }
        if (r === 'mark') Object.assign(o, { x1: g.centre(lane), x2: g.centre(lane), y1: g.base - 0.8, y2: g.base + 0.8 });
        else Object.assign(o, { x: g.centre(lane), y: g.y + g.h + 3 });
      } else if (r === 'spot') {
        const w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1), was = before?.objects[o.id];
        let { lane: at, rf } = o.data.tlc;
        const resized = was && (Math.abs(Math.abs(was.x2 - was.x1) - w) > 1e-6 || Math.abs(Math.abs(was.y2 - was.y1) - h) > 1e-6);
        if (!moved && !resized && boxOf(was) !== boxOf(o)) { // the spot was moved: nearest lane, and its height gives the Rf
          const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
          at = [...Array(g.lanes).keys()].reduce((a, b) => (Math.abs(g.centre(b) - cx) < Math.abs(g.centre(a) - cx) ? b : a), 0);
          rf = Math.min(1, Math.max(0, (g.base - cy) / g.travel));
        }
        if (at >= g.lanes) { delete doc.objects[o.id]; continue; }
        const cx = g.centre(at), cy = g.base - rf * g.travel;
        Object.assign(o, { x1: cx - w / 2, x2: cx + w / 2, y1: cy - h / 2, y2: cy + h / 2 });
        Object.assign(o.data.tlc, { lane: at, rf: +rf.toFixed(3) });
      }
    }
    // tails and Rf labels follow their spot (the parts of a removed spot went at the top of the next run)
    for (const spot of mine.filter(o => role(o) === 'spot' && doc.objects[o.id])) {
      const cx = (spot.x1 + spot.x2) / 2, cy = (spot.y1 + spot.y2) / 2, w = Math.abs(spot.x2 - spot.x1), hers = all().filter(o => o.link === spot.id);
      for (const tail of hers.filter(o => role(o) === 'tail')) {
        const length = Math.min(Math.max(2, Math.abs(tail.y2 - tail.y1)), Math.max(2, g.base + 2 - cy));
        Object.assign(tail, { x1: cx - w * 0.4, x2: cx + w * 0.4, y1: cy, y2: cy + length });
      }
      const label = hers.find(o => role(o) === 'rf');
      if (info.showRf && !label && addObject) addObject(doc, { type: 'text', ...RF_FONT, text: '', x: 0, y: 0, link: spot.id, ...tlc('rf') });
      if (!info.showRf && label) delete doc.objects[label.id];
      for (const l of all().filter(o => o.link === spot.id && role(o) === 'rf')) Object.assign(l, { text: spot.data.tlc.rf.toFixed(2), x: spot.x2 + 1, y: cy - 3.3 });
    }
  }
  for (const o of all()) if (role(o) && role(o) !== 'plate' && !doc.objects[o.link]) delete doc.objects[o.id]; // parts of removed lanes
  tailsUnder(doc);
}

/** Draw every tail just under its spot, so a spot without fill still looks right. */
function tailsUnder(doc) {
  const keys = Object.keys(doc.objects), at = new Map(keys.map((k, i) => [k, i]));
  const tails = keys.filter(k => role(doc.objects[k]) === 'tail' && at.has(doc.objects[k].link));
  if (tails.every(k => at.get(k) < at.get(doc.objects[k].link))) return;
  const skip = new Set(tails), order = [];
  for (const k of keys) {
    if (skip.has(k)) continue;
    for (const t of tails) if (doc.objects[t].link === k) order.push(t);
    order.push(k);
  }
  doc.objects = Object.fromEntries(order.map(k => [k, doc.objects[k]]));
}

/* =================== the plugin =================== */
const ICON = '<path d="M6 3h12v18H6zM8 17h8M8 6h8"/><ellipse cx="10" cy="13" rx="1.5" ry="1"/><ellipse cx="14" cy="9" rx="1.5" ry="1"/>';
const COLOURS = [['#5b4a8a', 'Purple (anisaldehyde, KMnO4)'], ['#3a3a3a', 'Dark grey (UV)'], ['#8a5a2b', 'Brown (iodine, CAM)'], ['#2b5fa8', 'Blue (CAM, PMA)'], ['#c0392b', 'Red'], ['#c77d0a', 'Orange (ninhydrin)']];

export default {
  id: 'tlc',
  name: 'TLC plate',
  version: '2.0.0',
  author: 'ScienceVG',
  description: 'Draws a TLC plate. Spots stay in their lane and show their Rf as you drag them; lanes and tails can be added.',

  setup(app) {
    const { editor } = app, { addObject } = app.core.model;
    const picked = () => editor.selected('objects').filter(o => role(o));
    const plates = () => [...new Set(picked().map(o => plateOf(editor.doc, o)).filter(Boolean))];
    const spots = () => picked().filter(o => role(o) === 'spot');
    const needPlate = run => () => (plates().length ? run() : app.ui.toast('Select a TLC plate, or a part of one.'));
    const edit = fn => editor.change(doc => { fn(doc); tidyPlates(doc, null, addObject); });

    app.addRule({ id: 'tlc.tidy', fix: (doc, before) => tidyPlates(doc, before, addObject) });
    app.addCommand({ id: 'tlc.plate', name: 'TLC plate', icon: ICON, run: () => openWindow(app) });
    app.addCommand({
      id: 'tlc.addLane', name: 'Add lane', icon: '<path d="M5 4h14v16H5zM12 9v6M9 12h6"/>', run: needPlate(() => edit(doc => {
        for (const p of plates()) {
          const plate = doc.objects[p.id], n = plate.data.tlc.lanes;
          plate.data.tlc.lanes = n + 1;
          plate.x2 += LANE;
          addObject(doc, { ...line(0, 0, 0, 0, { color: '#000000', w: 0.6 }), link: plate.id, ...tlc('mark', { lane: n }) });
          addObject(doc, { type: 'text', ...FONT, text: String(n + 1), x: 0, y: 0, link: plate.id, ...tlc('name', { lane: n }) });
        }
      })),
    });
    app.addCommand({
      id: 'tlc.removeLane', name: 'Remove lane', icon: '<path d="M5 4h14v16H5zM9 12h6"/>', run: needPlate(() => edit(doc => {
        for (const p of plates()) {
          const plate = doc.objects[p.id];
          if (plate.data.tlc.lanes < 2) continue;
          plate.data.tlc.lanes -= 1;
          plate.x2 -= LANE; // the parts of the last lane go with the tidying
        }
      })),
    });
    app.addCommand({
      id: 'tlc.addSpot', name: 'Add spot', icon: '<path d="M5 4h14v16H5z"/><ellipse cx="12" cy="11" rx="3" ry="2" fill="currentColor"/>', run: needPlate(() => {
        const lane = picked().find(o => o.data.tlc.lane !== undefined)?.data.tlc.lane ?? 0;
        const ids = editor.change(doc => plates().map(p => {
          const plate = doc.objects[p.id], g = geometry(plate), at = Math.min(lane, g.lanes - 1);
          const cx = g.centre(at), cy = g.base - 0.5 * g.travel, fill = spotFill(plate, false);
          const id = addObject(doc, { type: 'shape', kind: 'ellipse', x1: cx - SPOT[0] / 2, y1: cy - SPOT[1] / 2, x2: cx + SPOT[0] / 2, y2: cy + SPOT[1] / 2, w: 0.4, fill, color: fill, link: plate.id, ...tlc('spot', { lane: at, rf: 0.5, faint: false }) }).id;
          tidyPlates(doc, null, addObject);
          return id;
        }));
        editor.select(ids);
      }),
    });
    app.addCommand({
      id: 'tlc.tail', name: 'Tail', icon: '<ellipse cx="12" cy="7" rx="4" ry="3" fill="currentColor"/><path d="M8.5 8.5Q10 18 12 21q2-3 3.5-12.5" fill="currentColor" opacity=".45"/>',
      active: () => spots().length > 0 && spots().every(s => Object.values(editor.doc.objects).some(o => o.link === s.id && role(o) === 'tail')),
      run: () => {
        if (!spots().length) return app.ui.toast('Select one or more spots first.');
        edit(doc => {
          const has = s => Object.values(doc.objects).find(o => o.link === s.id && role(o) === 'tail');
          const on = !spots().every(has);
          for (const s of spots()) {
            const old = has(s), g = geometry(plateOf(doc, s));
            if (!on && old) delete doc.objects[old.id];
            if (on && !old) addObject(doc, { type: 'shape', kind: 'path', pts: TAIL, closed: true, x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y1 + 0.25 * g.travel, w: 0.4, fill: s.fill, color: s.fill, link: s.id, ...tlc('tail') });
          }
        });
      },
    });
    app.addCommand({
      id: 'tlc.faint', name: 'Faint', icon: '<ellipse cx="12" cy="12" rx="6" ry="4" stroke-dasharray="2 2"/>',
      active: () => spots().length > 0 && spots().every(s => s.data.tlc.faint),
      run: () => {
        if (!spots().length) return app.ui.toast('Select one or more spots first.');
        edit(doc => {
          const on = !spots().every(s => s.data.tlc.faint);
          for (const s of spots()) {
            const spot = doc.objects[s.id], fill = spotFill(plateOf(doc, spot), on);
            spot.data.tlc.faint = on;
            for (const o of [spot, ...Object.values(doc.objects).filter(o => o.link === spot.id && role(o) === 'tail')]) Object.assign(o, { fill, color: fill });
          }
        });
      },
    });
    app.addCommand({
      id: 'tlc.showRf', name: 'Rf values', icon: '<text x="12" y="16" font-size="10" text-anchor="middle" fill="currentColor" stroke="none" font-family="Arial">Rf</text>',
      active: () => plates().length > 0 && plates().every(p => p.data.tlc.showRf),
      run: needPlate(() => edit(doc => {
        const on = !plates().every(p => p.data.tlc.showRf);
        for (const p of plates()) doc.objects[p.id].data.tlc.showRf = on;
      })),
    });
    app.addCommand({
      id: 'tlc.stain', name: 'Stain colour', icon: '<path d="M12 3c3 4 6 7.5 6 11a6 6 0 01-12 0c0-3.5 3-7 6-11z"/>',
      run: needPlate(() => {
        const now = plates()[0].data.tlc.color, next = COLOURS[(COLOURS.findIndex(([c]) => c === now) + 1) % COLOURS.length];
        edit(doc => {
          for (const p of plates()) {
            const plate = doc.objects[p.id];
            plate.data.tlc.color = next[0];
            for (const o of Object.values(doc.objects)) {
              const spot = role(o) === 'spot' ? o : role(o) === 'tail' ? doc.objects[o.link] : null;
              if (spot && plateOf(doc, o) === plate) { const fill = spotFill(plate, spot.data.tlc.faint); Object.assign(o, { fill, color: fill }); }
            }
          }
        });
        app.ui.toast(`Stain: ${next[1]}.`);
      }),
    });
    app.addCommand({
      id: 'tlc.selectPlate', name: 'Select plate', icon: 'select',
      run: needPlate(() => editor.select(plates().flatMap(p => Object.values(editor.doc.objects).filter(o => plateOf(editor.doc, o) === p).map(o => o.id)))),
    });
    app.addTab({
      id: 'tlc.tab', name: 'TLC', when: () => picked().length > 0,
      groups: [
        { title: 'Lanes', items: ['tlc.addLane', 'tlc.removeLane'] },
        { title: 'Spots', items: ['tlc.addSpot', 'tlc.tail', 'tlc.faint'] },
        { title: 'Plate', items: ['tlc.showRf', 'tlc.stain', 'tlc.selectPlate'] },
      ],
    });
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
  let ok = false;

  function settings() {
    const names = lanes.value.split(',').map(s => s.trim());
    return { lanes: names, spots: parseSpots(spots.value, names.length), eluent: eluent.value.trim(), showRf: showRf.checked, color: color.value };
  }
  function update() {
    try {
      problem.textContent = '';
      const doc = core.model.newDoc();
      addPlate(doc, 0, 0, settings(), core.model.addObject);
      preview.src = 'data:image/svg+xml,' + encodeURIComponent(core.svg.toSVG(doc));
      ok = true;
    } catch (e) { ok = false; problem.textContent = e.message; }
    add.disabled = !ok;
  }
  for (const c of [lanes, spots, eluent]) c.oninput = update;
  for (const c of [color, showRf]) c.onchange = update;

  const add = h('button', { className: 'btn primary', textContent: 'Add to drawing', onclick() {
    const c = editor.viewCentre(), s = settings(), w = Math.max(1, s.lanes.length) * LANE + 2 * SIDE;
    const ids = editor.change(doc => addPlate(doc, c.x - w / 2, c.y - 55, s, core.model.addObject));
    editor.setTool({ t: 'select' });
    editor.select([ids[0]]);
    dialog.close();
    ui.toast('Drag a spot to move it; its Rf follows. Select any part of the plate for the TLC tab.');
  } });
  const dialog = h('dialog', {},
    h('h2', { textContent: 'TLC plate' }),
    ui.field('Lanes', lanes), ui.field('Rf values', spots),
    h('p', { className: 'note-text', textContent: 'Lanes are separated by ";" and spots by ",". 0.1-0.4 is a spot with a tail, 0.3? a faint spot.' }),
    ui.field('Eluent', eluent), ui.field('Stain', color), ui.field('Write Rf values', showRf),
    problem, h('div', { className: 'tlc-box' }, preview),
    h('div', { className: 'actions' }, h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }), add));
  if (!document.querySelector('#tlc-style')) document.head.append(h('style', { id: 'tlc-style', textContent: '.tlc-box { display: flex; justify-content: center; background: #f4f7f7; border-radius: 6px; padding: 10px; margin-top: 8px; } .tlc-preview { max-height: 260px; max-width: 100%; }' }));
  update();
  ui.openDialog(dialog);
}
