// Shared by the select and lasso tools: picking, moving, resizing and rotating.
import { extract, insert, transform, mergeOverlaps, DEG } from '../core/edit.js';
import { middle, rotation } from './geometry.js';
import { idsInside } from './hit-testing.js';

const HANDLE_REACH = 9; // pixels

/** Button down: grab a handle, grab what is under the pointer, or start a marquee. */
export function pressSelection(g, { lasso = false } = {}) {
  const { editor, start, hit, event } = g;
  const handle = editor.sel.size && editor.handles().find(([, x, y]) => Math.hypot(x - start.x, y - start.y) * editor.k < HANDLE_REACH);
  if (handle) {
    g.handle = handle[0];
    g.ids = editor.full();
    g.box = editor.selBox();
    return;
  }
  if (hit) {
    const already = editor.picked().has(hit.id);
    if (event.shiftKey) { // Shift adds to or removes from the selection
      if (already) editor.sel.delete(hit.id); else editor.sel.add(hit.id);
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
  if (g.moving) return moveSelection(g);
  const a = g.start, b = g.now;
  if (g.lasso) g.polygon.push(b);
  else g.polygon = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  g.editor.sel = new Set([...g.keep, ...idsInside(g.doc, g.polygon)]);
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
}

function dragHandle(g) {
  const { editor, now: p } = g, line = editor.lineSel();
  if (line) return dragLineEnd(g, line.id);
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
  if (only && (only.type === 'shape' || only.type === 'bracket') && !g.event.shiftKey) { // boxes may change proportions
    return g.preview(doc => Object.assign(doc.objects[only.id], { x1: fixed.x, y1: fixed.y, x2: p.x, y2: p.y }));
  }
  const w = corner.x - fixed.x, h = corner.y - fixed.y;
  const scale = Math.max(0.05, ((p.x - fixed.x) * w + (p.y - fixed.y) * h) / (w * w + h * h || 1));
  g.note = Math.round(scale * 100) + '%';
  g.preview(doc => transform(doc, g.ids, q => ({ x: fixed.x + (q.x - fixed.x) * scale, y: fixed.y + (q.y - fixed.y) * scale }), { scale }));
}

/** Drag an end of an arrow or line, or the bend of a curved arrow. */
function dragLineEnd(g, id) {
  const p = g.now;
  g.preview(doc => {
    const o = doc.objects[id];
    if (g.handle === 'bend') {
      const length = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1;
      o.bend = ((p.x - (o.x1 + o.x2) / 2) * -(o.y2 - o.y1) + (p.y - (o.y1 + o.y2) / 2) * (o.x2 - o.x1)) / length;
      return;
    }
    const [fixed, moving] = g.handle === 'p1' ? [2, 1] : [1, 2];
    const from = { x: o['x' + fixed], y: o['y' + fixed] };
    let to = p;
    if (o.kind !== 'curved' && o.kind !== 'fishhook') {
      const length = Math.hypot(p.x - from.x, p.y - from.y), angle = g.snap(g.angleFrom(from));
      to = { x: from.x + length * Math.cos(angle), y: from.y + length * Math.sin(angle) };
    }
    o['x' + moving] = to.x;
    o['y' + moving] = to.y;
  });
}

/** Button up: atoms dropped on top of other atoms join them. */
export function releaseSelection(g) {
  if (g.moving && g.moved && !g.copy) mergeOverlaps(g.doc, new Set([...g.ids].filter(id => g.doc.atoms[id])));
}

/** Double-click: edit a caption, or select the whole molecule. */
export function selectMoleculeAt(editor, hit, event) {
  if (!hit) return;
  if (hit.type === 'obj') { if (editor.doc.objects[hit.id].type === 'text') editor.editText(hit.id); }
  else editor.selectMolecule(hit.id, event.shiftKey);
}
