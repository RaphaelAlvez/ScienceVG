// Tables in a drawing: a grid of plain-text cells.
//
// A table is an object like any other, so it moves, copies, scales, groups and exports with the rest of the drawing:
//   { id, type: 'table', x1, y1, x2, y2, cols: [width…], rows: [height…], cells: [[text…]…], head, align, rules, … }
// x2 and y2 are kept in step with the columns and rows, so the usual box, selection and hit testing work unchanged.
// Cells hold plain text; with `chem` on, the digits of a formula are written small by themselves, as in captions.
// Plugins build tables with the same functions, so a reagent table is an ordinary table once it is in the drawing.

/** How the rules are drawn. `book` is the three-rule style of a printed table; `grid` rules every cell. */
export const TABLE_RULES = ['book', 'grid', 'rows', 'none'];

/**
 * The ready-made styles the gallery offers: rules, shaded heading rows and shaded alternate rows, together.
 * They only set the fields below, so anything set by hand afterwards stands.
 */
export const TABLE_STYLES = [
  { id: 'plain', name: 'Plain', rules: 'none', band: false, headFill: null },
  { id: 'book', name: 'Three rules', rules: 'book', band: false, headFill: null },
  { id: 'rows', name: 'Every row', rules: 'rows', band: false, headFill: null },
  { id: 'grid', name: 'Every cell', rules: 'grid', band: false, headFill: null },
  { id: 'banded', name: 'Shaded rows', rules: 'rows', band: true, headFill: null },
  { id: 'heading', name: 'Shaded heading', rules: 'book', band: false, headFill: '#e8eef2' },
  { id: 'boxed', name: 'Boxed and shaded', rules: 'grid', band: true, headFill: '#e8eef2' },
];
export const styleOf = o => (TABLE_STYLES.find(s => s.rules === o.rules && !!s.band === !!o.band && !!s.headFill === !!o.headFill) || {}).id || null;
export const applyStyle = (o, id) => {
  const s = TABLE_STYLES.find(x => x.id === id);
  if (s) Object.assign(o, { rules: s.rules, band: s.band, headFill: s.headFill });
  return o;
};
export const ALIGNMENTS = ['left', 'center', 'right'];
export const MAX_COLS = 24;
export const MAX_ROWS = 400;

/** Where each column and row edge sits, and the size of the whole. */
export function tableGrid(o) {
  const xs = [o.x1], ys = [o.y1];
  for (const w of o.cols) xs.push(xs[xs.length - 1] + w);
  for (const h of o.rows) ys.push(ys[ys.length - 1] + h);
  return { xs, ys, w: xs[xs.length - 1] - o.x1, h: ys[ys.length - 1] - o.y1 };
}

/** Keep x2 and y2 in step with the columns and rows. Call after anything that changes them. */
export function fixBox(o) {
  const { w, h } = tableGrid(o);
  o.x2 = o.x1 + w;
  o.y2 = o.y1 + h;
  return o;
}

export const cellAt = (o, r, c) => o.cells[r]?.[c] ?? '';

/* =================== structures in cells =================== */
// A cell can hold a drawing instead of text: `parts` keys cells by "row,column" and each holds a whole little
// document, so anything that can be drawn can sit in a cell and is saved, copied and exported with the table.
export const partKey = (r, c) => `${r},${c}`;
export const partAt = (o, r, c) => o.parts?.[partKey(r, c)] || null;
export const hasParts = o => !!o.parts && Object.keys(o.parts).length > 0;
export function setPart(o, r, c, doc, tall = 0) {
  o.parts = { ...o.parts, [partKey(r, c)]: doc };
  if (tall > o.rows[r]) { o.rows[r] = tall; fixBox(o); }
  return o;
}
export function clearPart(o, r, c) {
  if (!o.parts) return o;
  const { [partKey(r, c)]: gone, ...rest } = o.parts;
  o.parts = rest;
  return o;
}
/** Move the keys of the parts when a row or column is added or taken away. */
function shiftParts(o, which, at, by) {
  if (!o.parts) return;
  const out = {};
  for (const [key, part] of Object.entries(o.parts)) {
    let [r, c] = key.split(',').map(Number);
    const n = which === 'row' ? r : c;
    if (by < 0 && n === at) continue;        // the row or column it was in has gone
    const moved = n >= at ? n + by : n;
    if (which === 'row') r = moved; else c = moved;
    out[partKey(r, c)] = part;
  }
  o.parts = out;
}
export const alignOf = (o, c) => lookAt(o, -1, c).align || o.align?.[c] || 'left';

/* =================== how one cell looks =================== */
// A cell can override the column's alignment and carry its own weight, slant, colour and fill. `look` keys them
// the same way as the drawings: "row,col", and also "*,col" for a whole column and "row,*" for a whole row.
export const CELL_LOOKS = ['align', 'bold', 'italic', 'underline', 'strike', 'color', 'fill', 'edges', 'heavy'];
/** The sides a cell can have a line on, as the letters of `edges`: top, right, bottom, left. */
export const SIDES = 'trbl';
/** What a cell looks like, the row's and the column's settings included; row -1 asks about the column alone. */
export function lookAt(o, r, c) {
  const look = o.look || {};
  return { ...(look[`*,${c}`] || {}), ...(r >= 0 ? look[`${r},*`] || {} : {}), ...(r >= 0 ? look[`${r},${c}`] || {} : {}) };
}
/** The side of the next cell that lies along the same line, and which way that cell is. */
const FACING = { t: 'b', r: 'l', b: 't', l: 'r' };
const NEXT = { t: [-1, 0], r: [0, 1], b: [1, 0], l: [0, -1] };

/**
 * Put borders on a block of cells, the way a spreadsheet does: `all` lines every cell of the block, `outside`
 * only the outer edge of the block as a whole, `thick` the same but heavier, a named side only that side of the
 * block, and `none` takes the lines away. The table's own style still draws whatever it draws.
 *
 * The line between two cells is one line, not two: whichever sides this block decides, the cell on the other
 * side of them gives up its matching side, so taking a border off a cell really takes it off. Sides the block
 * says nothing about are left alone — asking for a line along the top does not disturb the one down the side.
 */
export function setBorders(o, cells, how) {
  const inBlock = new Set(cells);
  const rc = cells.map(k => k.split(',').map(Number));
  const rows = rc.map(([r]) => r), cols = rc.map(([, c]) => c);
  const top = Math.min(...rows), bottom = Math.max(...rows), left = Math.min(...cols), right = Math.max(...cols);
  /** Does this block decide that side of that cell, and if so, is there to be a line? */
  const says = (r, c, side) => {
    if (how === 'all') return true;
    if (how === 'none') return false;
    if (how === 'outside' || how === 'thick') {
      const edge = (side === 't' && r === top) || (side === 'b' && r === bottom) || (side === 'l' && c === left) || (side === 'r' && c === right);
      return edge ? true : null; // nothing to say about the lines inside the block
    }
    const asked = { top: 't', bottom: 'b', left: 'l', right: 'r' }[how];
    if (side !== asked) return null;
    return (side === 't' && r === top) || (side === 'b' && r === bottom) || (side === 'l' && c === left) || (side === 'r' && c === right) ? true : null;
  };
  const sidesOf = key => ((o.look || {})[key] || {}).edges || '';
  const write = (key, edges, heavy) => {
    setLook(o, [key], 'edges', edges || undefined);
    setLook(o, [key], 'heavy', edges && heavy ? true : undefined);
  };
  for (const [r, c] of rc) {
    const key = partKey(r, c);
    let edges = sidesOf(key);
    for (const side of SIDES) {
      const want = says(r, c, side);
      if (want === null) continue;
      edges = edges.split('').filter(s => s !== side).join('') + (want ? side : '');
      const [dr, dc] = NEXT[side], nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= o.rows.length || nc >= o.cols.length) continue;
      const next = partKey(nr, nc);
      if (inBlock.has(next)) continue; // the other cell of the block settles its own side
      write(next, sidesOf(next).split('').filter(s => s !== FACING[side]).join(''), ((o.look || {})[next] || {}).heavy);
    }
    const heavy = how === 'thick' ? true : how === 'none' ? false : ((o.look || {})[key] || {}).heavy;
    write(key, [...SIDES].filter(s => edges.includes(s)).join(''), heavy);
  }
  return o;
}

/** Set or clear one part of how the given cells look. Pass undefined to let the column or row decide again. */
export function setLook(o, cells, what, value) {
  const look = { ...(o.look || {}) };
  for (const key of cells) {
    const now = { ...(look[key] || {}) };
    if (value === undefined || value === null) delete now[what]; else now[what] = value;
    if (Object.keys(now).length) look[key] = now; else delete look[key];
  }
  o.look = look;
  return o;
}
/** Move the keys of the cell looks when a row or column is added or taken away. */
function shiftLooks(o, which, at, by) {
  if (!o.look) return;
  const out = {};
  for (const [key, one] of Object.entries(o.look)) {
    const [r, c] = key.split(',');
    const n = which === 'row' ? r : c;
    if (n === '*') { out[key] = one; continue; }
    if (by < 0 && +n === at) continue;
    const moved = +n >= at ? +n + by : +n;
    out[which === 'row' ? `${moved},${c}` : `${r},${moved}`] = one;
  }
  o.look = out;
}

/* =================== the edges, for dragging a column or row wider =================== */
/** The column or row edge within `reach` of a point: { kind: 'col' | 'row', index }, or null. */
export function edgeHit(o, p, reach) {
  const { xs, ys } = tableGrid(o);
  if (p.x < xs[0] - reach || p.x > xs[xs.length - 1] + reach || p.y < ys[0] - reach || p.y > ys[ys.length - 1] + reach) return null;
  for (let i = 1; i < xs.length; i++) if (Math.abs(p.x - xs[i]) <= reach) return { kind: 'col', index: i - 1 };
  for (let i = 1; i < ys.length; i++) if (Math.abs(p.y - ys[i]) <= reach) return { kind: 'row', index: i - 1 };
  return null;
}
/** The cells of the block between two cells, as keys. */
export function cellsBetween(a, b) {
  const out = [];
  for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++)
    for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) out.push(partKey(r, c));
  return out;
}

/** Which cell a point is in, or null when it is outside the table. */
export function cellHit(o, p) {
  const { xs, ys } = tableGrid(o);
  if (p.x < xs[0] || p.x > xs[xs.length - 1] || p.y < ys[0] || p.y > ys[ys.length - 1]) return null;
  let col = -1, row = -1;
  for (let i = 0; i < o.cols.length; i++) if (p.x >= xs[i] && p.x <= xs[i + 1]) { col = i; break; }
  for (let i = 0; i < o.rows.length; i++) if (p.y >= ys[i] && p.y <= ys[i + 1]) { row = i; break; }
  return row < 0 || col < 0 ? null : { row, col, box: [xs[col], ys[row], xs[col + 1], ys[row + 1]] };
}

/** A new table of empty cells, ready to be put in the drawing. */
export function blankTable(x, y, columns, lines, { size = 10, font = 'Arial', width = 54, height = 16 } = {}) {
  const o = {
    type: 'table', x1: x, y1: y, x2: x, y2: y,
    cols: Array.from({ length: columns }, () => width),
    rows: Array.from({ length: lines }, () => height),
    cells: Array.from({ length: lines }, () => Array.from({ length: columns }, () => '')),
    head: lines > 1 ? 1 : 0, align: Array.from({ length: columns }, () => 'left'),
    rules: 'book', band: false, headFill: null, look: {}, size, font, chem: true, pad: Math.max(3, size * 0.45),
  };
  return fixBox(o);
}

/* =================== rows and columns =================== */

export function addRow(o, at = o.rows.length, height = o.rows[Math.min(at, o.rows.length - 1)] ?? 16) {
  if (o.rows.length >= MAX_ROWS) return false;
  const where = Math.max(0, Math.min(at, o.rows.length));
  o.rows.splice(where, 0, height);
  o.cells.splice(where, 0, o.cols.map(() => ''));
  shiftParts(o, 'row', where, 1);
  shiftLooks(o, 'row', where, 1);
  if (where < o.head) o.head++;
  return fixBox(o);
}

export function addCol(o, at = o.cols.length, width = o.cols[Math.min(at, o.cols.length - 1)] ?? 54) {
  if (o.cols.length >= MAX_COLS) return false;
  const where = Math.max(0, Math.min(at, o.cols.length));
  o.cols.splice(where, 0, width);
  o.align.splice(where, 0, 'left');
  shiftParts(o, 'col', where, 1);
  shiftLooks(o, 'col', where, 1);
  for (const row of o.cells) row.splice(where, 0, '');
  return fixBox(o);
}

export function removeRow(o, at) {
  if (o.rows.length < 2 || at < 0 || at >= o.rows.length) return false;
  o.rows.splice(at, 1);
  o.cells.splice(at, 1);
  shiftParts(o, 'row', at, -1);
  shiftLooks(o, 'row', at, -1);
  if (at < o.head) o.head--;
  return fixBox(o);
}

export function removeCol(o, at) {
  if (o.cols.length < 2 || at < 0 || at >= o.cols.length) return false;
  o.cols.splice(at, 1);
  o.align.splice(at, 1);
  shiftParts(o, 'col', at, -1);
  shiftLooks(o, 'col', at, -1);
  for (const row of o.cells) row.splice(at, 1);
  return fixBox(o);
}

/** Write into a cell, growing the table if the row or column is past its edge. */
export function setCell(o, r, c, text) {
  while (o.rows.length <= r) addRow(o);
  while (o.cols.length <= c) addCol(o);
  o.cells[r][c] = String(text ?? '');
  return o;
}

/** Fill a table from rows of text, replacing what is there. The table grows or shrinks to fit the rows given. */
export function fillTable(o, rows) {
  const wide = Math.min(MAX_COLS, Math.max(1, ...rows.map(r => r.length)));
  const width = o.cols[o.cols.length - 1] ?? 54, height = o.rows[o.rows.length - 1] ?? 16;
  o.cols = Array.from({ length: wide }, (_, c) => o.cols[c] ?? width);
  o.align = Array.from({ length: wide }, (_, c) => o.align?.[c] || 'left');
  o.rows = rows.map((_, i) => o.rows[i] ?? height);
  o.cells = rows.map(row => o.cols.map((_, c) => String(row[c] ?? '')));
  o.head = Math.min(o.head, o.rows.length);
  return fixBox(o);
}

/**
 * Make every column just wide enough for the widest thing in it, and every row for its text.
 * `measure(text, size)` gives the width of a piece of text; pass the renderer's own measurer.
 */
export function fitTable(o, measure, sizeOfPart = () => null) {
  const pad = o.pad * 2;
  o.cols = o.cols.map((w, c) => {
    const text = pad + Math.max(...o.cells.map(row => measure(row[c] ?? '', o.size)), 0);
    const parts = o.rows.map((_, r) => sizeOfPart(partAt(o, r, c))).filter(Boolean).map(s => s.w + pad);
    return Math.max(o.size * 1.5, text, ...parts);
  });
  o.rows = o.rows.map((_, r) => {
    const parts = o.cols.map((_, c) => sizeOfPart(partAt(o, r, c))).filter(Boolean).map(s => s.h + pad);
    return Math.max(o.size * 1.6, ...parts);
  });
  return fixBox(o);
}

/** Scale a table about its top-left corner: the columns, rows, text and padding all follow. */
export function scaleTable(o, by) {
  o.cols = o.cols.map(w => w * by);
  o.rows = o.rows.map(h => h * by);
  o.size *= by;
  o.pad *= by;
  return fixBox(o);
}
