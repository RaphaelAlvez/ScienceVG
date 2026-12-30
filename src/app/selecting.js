// Shared by the select and lasso tools: picking, moving, resizing and rotating.
import { extract, insert, transform, mergeOverlaps, withGroups, DEG, removeIds } from '../core/edit.js';
import { bendTo, slideEnd, moveEnd, arrowCurve } from '../core/arrow.js';
import { objectBox } from '../core/render.js';
import { ORBITALS } from '../core/model.js';
import { cellHit, setPart, clearPart, partAt, edgeHit, cellsBetween, fixBox, partKey } from '../core/table.js';
import { middle, rotation } from './geometry.js';
import { idsInside, bracketTextAt } from './hit-testing.js';
import { snapPoint } from './snapping.js';

const HANDLE_REACH = 9; // pixels

/** Take hold of a handle of the selection, if the press is on one. */
export function grabHandle(g) {
  const { editor, start } = g;
  const handle = editor.sel.size && editor.handles().find(([, x, y]) => Math.hypot(x - start.x, y - start.y) * editor.k < HANDLE_REACH);
  if (!handle) return false;
  g.handle = handle[0];
  g.ids = editor.full();
  g.box = editor.selBox();
  return true;
}

/** Button down: grab a handle, grab what is under the pointer, or start a marquee. */
export function pressSelection(g, { lasso = false } = {}) {
  const { editor, start, hit, event } = g;
  if (grabHandle(g)) return;
  if (pressInTable(g)) return;
  if (hit?.type === 'deloc') { // a circle or curve: selected on its own, to restyle or delete
    editor.select(event.shiftKey ? [...editor.sel, hit.id] : [hit.id]);
    g.moving = true;
    g.ids = new Set(); // dragging it moves nothing
    return;
  }
  if (hit) {
    const already = editor.picked().has(hit.id);
    if (event.ctrlKey || event.metaKey) { // Ctrl takes one atom or bond at a time, leaving groups alone
      g.ctrlPick = hit.id;
      g.ctrlWas = editor.sel.has(hit.id); // decided on release: a drag from here copies instead
      if (!g.ctrlWas) { editor.sel.add(hit.id); editor.emit('select'); }
    } else if (event.shiftKey) { // Shift adds to or removes from the selection
      for (const id of withGroups(editor.doc, [hit.id])) if (already) editor.sel.delete(id); else editor.sel.add(id);
      editor.emit('select');
    } else if (!already) editor.select([hit.id]);
    g.moving = true;
    g.ids = editor.full();
    editor.drawOverlay();
    return;
  }
  if (!event.shiftKey) editor.select([]);
  g.keep = new Set(editor.sel);
  g.lasso = lasso;
  g.polygon = lasso ? [start] : [];
}

export function dragSelection(g) {
  if (g.handle) return dragHandle(g);
  if (g.edge) return dragEdge(g);
  if (g.cellFrom) return dragCells(g);
  if (g.moving) return moveSelection(g);
  const a = g.start, b = g.now;
  if (g.lasso) g.polygon.push(b);
  else g.polygon = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  g.editor.sel = withGroups(g.doc, [...g.keep, ...idsInside(g.doc, g.polygon)]);
  g.drawn = true;
  g.editor.drawOverlay();
}

function moveSelection(g) {
  const { editor, event } = g;
  let dx = g.now.x - g.start.x, dy = g.now.y - g.start.y;
  if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } // straight across or down
  g.copy = event.ctrlKey || event.metaKey;
  g.hideBox = true;
  g.preview(doc => {
    if (g.copy) editor.sel = insert(doc, extract(doc, g.ids), dx, dy);
    else { editor.sel = new Set(g.ids); transform(doc, g.ids, p => ({ x: p.x + dx, y: p.y + dy })); }
  });
  g.dropCell = dropTarget(g); // the cell this would land in, shown on the overlay
}

/* =================== working inside a table =================== */

/** The table and cell a dragged structure is over, when it is a structure and the table is not part of it. */
function dropTarget(g) {
  if (![...g.ids].some(id => g.doc.atoms[id])) return null;
  for (const o of Object.values(g.doc.objects)) {
    if (o.type !== 'table' || g.ids.has(o.id)) continue;
    const cell = cellHit(o, g.now);
    if (cell) return { id: o.id, ...cell };
  }
  return null;
}

/**
 * A press on a table that is already selected works inside it: on the line between two columns or rows it drags
 * them wider or narrower, and anywhere else it takes hold of cells. A table not yet selected is selected first,
 * so one click still picks the whole table up and a second gets into it.
 */
function pressInTable(g) {
  const { editor, start, hit, event } = g;
  const table = hit?.id && editor.doc.objects[hit.id];
  if (table?.type !== 'table' || !editor.sel.has(table.id) || editor.sel.size !== 1) return false;
  const edge = edgeHit(table, start, 4 / editor.k);
  if (edge) {
    g.edge = { ...edge, id: table.id };
    g.edgeWas = (edge.kind === 'col' ? table.cols : table.rows)[edge.index];
    return true;
  }
  const cell = cellHit(table, start);
  if (!cell) return false;
  g.cellFrom = { id: table.id, row: cell.row, col: cell.col };
  g.cellPart = !!partAt(table, cell.row, cell.col);
  editor.cells = { id: table.id, keys: [partKey(cell.row, cell.col)] };
  if (!event.shiftKey) editor.emit('select');
  editor.drawOverlay();
  return true;
}

/** Drag across cells to take hold of a block of them, or drag a cell's drawing into another cell. */
function dragCells(g) {
  const { editor } = g, table = g.doc.objects[g.cellFrom.id];
  const cell = cellHit(table, g.now) || g.cellFrom;
  if (g.cellPart) { // a drawing being carried to another cell
    g.dropCell = { id: table.id, row: cell.row, col: cell.col };
    editor.cells = { id: table.id, keys: [partKey(g.cellFrom.row, g.cellFrom.col)] };
  } else {
    editor.cells = { id: table.id, keys: cellsBetween(g.cellFrom, cell) };
  }
  g.drawn = true;
  editor.drawOverlay();
}

/** Drag the line between two columns or rows to make the one before it wider or taller. */
function dragEdge(g) {
  const { kind, index, id } = g.edge;
  g.hideBox = true;
  g.preview(doc => {
    const t = doc.objects[id];
    if (!t) return;
    const by = kind === 'col' ? g.now.x - g.start.x : g.now.y - g.start.y;
    const list = kind === 'col' ? t.cols : t.rows;
    list[index] = Math.max(t.size * 0.8, g.edgeWas + by);
    fixBox(t);
    g.note = `${Math.round(list[index])} pt`;
  });
}

function dragHandle(g) {
  const { editor, now: p } = g, line = editor.lineSel();
  if (line && g.handle !== 'rot') return dragArrow(g, line.id);
  const [x0, y0, x1, y1] = g.box, centre = middle(g.box);
  if (g.handle === 'rot') {
    const angle = g.snap(Math.atan2(p.y - centre.y, p.x - centre.x) + Math.PI / 2);
    g.note = Math.round(angle / DEG) + '°';
    g.hideBox = true;
    return g.preview(doc => transform(doc, g.ids, rotation(centre, angle)));
  }
  // A corner: `fixed` is the opposite corner, `corner` the one being dragged.
  const west = g.handle.includes('w'), north = g.handle.includes('n');
  const fixed = { x: west ? x1 : x0, y: north ? y1 : y0 }, corner = { x: west ? x0 : x1, y: north ? y0 : y1 };
  const only = editor.sel.size === 1 && editor.doc.objects[[...editor.sel][0]];
  const hook = only && ORBITALS.includes(only.kind) && editor.doc.atoms[only.on];
  if (hook) { // an orbital hooked to an atom grows and shrinks about that atom, so it never slides off it
    const dx = Math.max(2, Math.abs(p.x - hook.x)), dy = Math.max(2, Math.abs(p.y - hook.y));
    const w = g.event.shiftKey ? Math.max(dx, dy) : dx, h = g.event.shiftKey ? Math.max(dx, dy) : dy;
    g.note = `${Math.round(w * 2)} × ${Math.round(h * 2)}`;
    return g.preview(doc => Object.assign(doc.objects[only.id], { x1: hook.x - w, y1: hook.y - h, x2: hook.x + w, y2: hook.y + h }));
  }
  if (only && (only.type === 'shape' || only.type === 'bracket') && !g.event.shiftKey) { // boxes may change proportions
    return g.preview(doc => Object.assign(doc.objects[only.id], { x1: fixed.x, y1: fixed.y, x2: p.x, y2: p.y }));
  }
  if (only?.type === 'text') return resizeTextBox(g, only.id, west);
  const w = corner.x - fixed.x, h = corner.y - fixed.y;
  const scale = Math.max(0.05, ((p.x - fixed.x) * w + (p.y - fixed.y) * h) / (w * w + h * h || 1));
  g.note = Math.round(scale * 100) + '%';
  g.preview(doc => transform(doc, g.ids, q => ({ x: fixed.x + (q.x - fixed.x) * scale, y: fixed.y + (q.y - fixed.y) * scale }), { scale }));
}

/** Make a caption wider or narrower. The text is wrapped to fit; the size of the letters stays the same. */
function resizeTextBox(g, id, west) {
  const [x0, , x1] = objectBox(JSON.parse(g.base).objects[id]), dx = g.now.x - g.start.x;
  g.preview(doc => {
    const o = doc.objects[id], width = o.width = Math.max(o.size, x1 - x0 + (west ? -dx : dx)), left = west ? x1 - width : x0;
    o.x = left + { left: 0, center: width / 2, right: width }[o.align];
    g.note = (width / 72 * 2.54).toFixed(1) + ' cm';
  });
}

/**
 * Drag an end of an arrow along its line or circle (shown faintly), or its middle to bend it. Alt, or taking the end
 * well away from the line or circle, moves it freely: then it turns in 15° steps and hooks onto other lines.
 */
function dragArrow(g, id) {
  const { handle, now, event } = g;
  g.slide ||= {}; // how far round the circle the pointer has gone
  g.preview(doc => {
    const arrow = doc.objects[id];
    const onto = handle !== 'bend' && snapPoint(doc, now, g.editor.k, id); // the end or middle of another line
    g.snapMarks = onto ? [onto] : [];
    g.guide = null;
    if (onto) { g.note = ''; return moveEnd(arrow, handle, onto); }
    if (handle !== 'bend') {
      const c = arrowCurve(arrow), off = c.sweep ? Math.abs(Math.hypot(now.x - c.centre.x, now.y - c.centre.y) - c.radius)
        : Math.abs((now.x - arrow.x1) * (arrow.y2 - arrow.y1) - (now.y - arrow.y1) * (arrow.x2 - arrow.x1)) / (c.length || 1);
      if (off * g.editor.k > 16) g.free = true; // well away from the line: it no longer has to follow it
      if (event.altKey) { g.note = ''; return moveEnd(arrow, handle, now); }
      if (g.free) {
        const fixed = handle === 'p1' ? { x: arrow.x2, y: arrow.y2 } : { x: arrow.x1, y: arrow.y1 }, t = g.snap(Math.atan2(now.y - fixed.y, now.x - fixed.x)), l = Math.hypot(now.x - fixed.x, now.y - fixed.y);
        g.note = Math.round(t / DEG) + '°';
        return moveEnd(arrow, handle, { x: fixed.x + l * Math.cos(t), y: fixed.y + l * Math.sin(t) });
      }
      g.guide = c.sweep ? { cx: c.centre.x, cy: c.centre.y, r: c.radius } : { x1: arrow.x1, y1: arrow.y1, x2: arrow.x2, y2: arrow.y2 }; // the path to follow
    }
    const arc = handle === 'bend' ? bendTo(arrow, now, event.altKey) : slideEnd(arrow, handle, now, g.slide);
    g.note = arc || handle === 'bend' ? Math.round(arc / DEG) + '°' : '';
  });
}

/** Button up: atoms dropped on top of other atoms join them. */
export function releaseSelection(g) {
  if (g.ctrlPick && !g.moved) { // a Ctrl-click, not a copy: that one thing goes out of the selection again
    if (g.ctrlWas) g.editor.sel.delete(g.ctrlPick);
    g.editor.emit('select');
    g.editor.drawOverlay();
  }
  if (g.cellFrom) return releaseCells(g);
  if (g.edge) return;
  if (g.moving && g.moved && dropInCell(g)) return;
  if (g.moving && g.moved && !g.copy) mergeOverlaps(g.doc, new Set([...g.ids].filter(id => g.doc.atoms[id])));
}

/** A drawing carried from one cell to another; a plain cell drag only leaves the block of cells taken hold of. */
function releaseCells(g) {
  const { row, col, id } = g.cellFrom, to = g.dropCell;
  if (!g.moved || !g.cellPart || !to || (to.row === row && to.col === col)) return;
  const table = g.doc.objects[id], part = partAt(table, row, col);
  clearPart(table, row, col);
  setPart(table, to.row, to.col, part);
  g.editor.cells = { id, keys: [partKey(to.row, to.col)] };
}

/**
 * A structure let go over a table cell goes into that cell. The cell holds a whole little document, so the
 * structure keeps its bonds, labels and colours; what was dropped leaves the page, since it now lives in the cell.
 */
function dropInCell(g) {
  const doc = g.doc, ids = new Set(g.ids);
  if (![...ids].some(id => doc.atoms[id])) return false;              // only a structure goes in a cell
  const target = g.dropCell || dropTarget(g);
  const table = target && doc.objects[target.id];
  if (!table) return false;
  const { row, col } = target;
  const part = extract(doc, ids);
  removeIds(doc, ids);
  g.editor.sel = new Set([table.id]);
  setPart(table, row, col, part, Math.max(16, (part.style?.bondLength ?? 20) * 2));
  table.cells[row][col] = '';
  g.editor.cells = { id: table.id, keys: [partKey(row, col)] }; // held at once, so it can be moved on or deleted
  return true;
}

/** Double-click: edit a caption, write above an arrow, or select the whole molecule. */
export function selectMoleculeAt(editor, hit, event) {
  if (!hit) return;
  if (hit.type === 'obj') {
    const { type } = editor.doc.objects[hit.id];
    if (type === 'table') { const cell = cellHit(editor.doc.objects[hit.id], editor.point(event)); if (cell) editor.editTableCell(hit.id, cell.row, cell.col); }
    if (type === 'text') editor.editText(hit.id);
    if (type === 'arrow') editor.editArrowText(hit.id, 1);
    if (type === 'bracket') { const o = editor.doc.objects[hit.id], p = editor.point(event); editor.editBracketText(hit.id, bracketTextAt(editor.doc, o, p, 4 / editor.k) || (p.y < (o.y1 + o.y2) / 2 ? 'sup' : 'sub')); }
  }
  else editor.selectMolecule(hit.id, event.shiftKey);
}
