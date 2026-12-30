// The canvas: holds the drawing, the selection, the zoom and the undo history, and passes mouse input to the current tool.
// What each tool does lives in the tools/ folder.
// Events: 'change' (drawing), 'select', 'tool', 'view' (zoom), 'pointer' (mouse position).
import { newDoc, pruneRings, placeCentres, pruneCaptions, captionsOn, components, pageTop, pagesHeight, pageAt } from '../core/model.js';
import { transform, followHosts, withGroups, DEG, respot } from '../core/edit.js';
import { placeCompounds } from '../core/compounds.js';
import { renderDoc, bounds } from '../core/render.js';
import { arrowMiddle } from '../core/arrow.js';
import { edgeHit } from '../core/table.js';
import { Gesture } from './gesture.js';
import { middle, rotation } from './geometry.js';
import { hitTest } from './hit-testing.js';
import { overlayMarkup } from './overlay.js';
import { editAtomLabel, editCaption, editArrowText, editBracketText, editTableCell } from './text-box.js';

const PX = 96 / 72;        // screen pixels per point at 100 %
const CLICK_LIMIT = 4;     // a press that moves less than this many pixels is a click
const UNDO_LIMIT = 200;

export class Editor extends EventTarget {
  doc = newDoc();
  sel = new Set();         // ids of selected atoms, bonds and objects
  hover = null;            // what the pointer is on: { type, id }
  cells = null;            // cells taken hold of inside a table: { id, keys: ['row,col'…] }
  tool = { t: 'select' }; // t = tool id, the rest are its options
  undoStack = [];
  redoStack = [];
  zoom = 1.5;
  check = true;            // mark atoms with too many bonds
  grid = false;
  gesture = null;          // the mouse press in progress
  box = null;              // the open text box
  color = null;            // ink for new objects; null is black
  brush = { highlight: '#ffd43b', ring: '#74c0fc' }; // last colours used for highlights and ring fills
  text = { font: 'Arial', size: 10, bold: false, italic: false, underline: false, strike: false, align: 'left', chem: true }; // style for new captions

  constructor(svg, scroller, registry) {
    super();
    Object.assign(this, { svg, scroller, registry });
    svg.innerHTML = `<defs><pattern id="gridp" width="14.4" height="14.4" patternUnits="userSpaceOnUse"><path d="M14.4 0H0V14.4" fill="none" stroke="#dbe3e6" stroke-width=".5"/></pattern></defs>
      <g class="sheets"></g><rect class="grid" width="100%" height="100%" fill="url(#gridp)" visibility="hidden"/><g class="content"></g><g class="overlay"></g>`;
    this.content = svg.querySelector('.content');
    this.overlay = svg.querySelector('.overlay');
    svg.addEventListener('pointerdown', e => this.down(e));
    svg.addEventListener('pointermove', e => this.move(e));
    svg.addEventListener('pointerup', e => this.up(e));
    svg.addEventListener('pointercancel', () => this.cancel());
    svg.addEventListener('pointerleave', () => { if (!this.gesture) { this.hover = null; this.drawOverlay(); } });
    svg.addEventListener('dblclick', e => this.toolDef?.doubleClick?.(this, hitTest(this.doc, this.point(e), this.k), e));
    scroller.addEventListener('wheel', e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0015), e);
    }, { passive: false });
    this.render();
  }
  emit(name) { this.dispatchEvent(new Event(name)); }
  /** Screen pixels per point. */
  get k() { return this.zoom * PX; }
  /** Definition of the current tool, from the registry. */
  get toolDef() { return this.registry.tools.get(this.tool.t); }
  get hint() { const h = this.toolDef?.hint; return (typeof h === 'function' ? h(this.tool) : h) || ''; }

  /* =================== document and history =================== */
  load(doc) {
    this.closeText(false);
    this.doc = doc;
    this.sel.clear();
    this.hover = null;
    this.undoStack = [];
    this.redoStack = [];
    this.text.size = doc.style.fontSize;
    this.render();
    this.emit('change');
    this.emit('select');
  }
  /** Everything about the drawing on the screen, to put it aside while another drawing is shown. */
  snapshot() {
    this.closeText();
    return { doc: this.doc, undoStack: this.undoStack, redoStack: this.redoStack, sel: [...this.sel], zoom: this.zoom, scroll: [this.scroller.scrollLeft, this.scroller.scrollTop] };
  }
  /** Bring back a drawing put aside with snapshot(). */
  restore(s) {
    this.closeText(false);
    Object.assign(this, { doc: s.doc, undoStack: s.undoStack, redoStack: s.redoStack, sel: new Set(s.sel), zoom: s.zoom, hover: null });
    this.text.size = s.doc.style.fontSize;
    this.render();
    [this.scroller.scrollLeft, this.scroller.scrollTop] = s.scroll;
    this.emit('view');
    this.emit('change');
    this.emit('select');
  }
  /** Run an edit as one undo step: editor.change(doc => { ... }). Returns what the function returns. */
  change(edit) {
    this.closeText();
    const base = JSON.stringify(this.doc);
    let result;
    try { result = edit(this.doc); } catch (e) { this.doc = JSON.parse(base); this.render(); throw e; } // never leave a half-made edit
    this.record(base);
    return result;
  }
  /** Finish an edit that started from `base`. */
  record(base) {
    this.applyRules(base);
    placeCentres(this.doc);
    respot(JSON.parse(base), this.doc);
    pruneRings(this.doc);
    pruneCaptions(this.doc);
    if (Object.values(this.doc.objects).some(o => o.on)) followHosts(JSON.parse(base), this.doc);
    if (Object.values(this.doc.objects).some(o => o.compound)) placeCompounds(this.doc, JSON.parse(base), this.compoundText);
    const changed = JSON.stringify(this.doc) !== base;
    if (changed) {
      this.undoStack.push(base);
      if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
      this.redoStack = [];
    }
    this.prune();
    this.render();
    this.emit('select');
    if (changed) this.emit('change');
  }
  /** Let plugins tidy the drawing (see registry.rules). A rule that fails is skipped. */
  applyRules(base) {
    if (!this.registry?.rules.size) return;
    const before = JSON.parse(base);
    for (const rule of this.registry.rules.values()) {
      try { rule.fix(this.doc, before); } catch (e) { console.error(`The rule ${rule.id} failed:`, e); }
    }
  }
  /** Bring compound labels up to date outside an edit, such as when PubChem answers. */
  applyCompounds() {
    placeCompounds(this.doc, null, this.compoundText);
    this.render();
    this.emit('change');
  }
  /** Make atoms and their bonds blink for a moment, such as the ring system Clean up kept straight. */
  flash(ids, ms = 1800) {
    // ids, or { ref, axis, link, chain }: the reference (orange), a bond put across or upright (red), bonds side chains
    // turned about (blue) and those chains (green). Bonds between atoms of a group blink with them.
    const groups = Array.isArray(ids) ? { ref: ids } : ids;
    this.flashing = new Map();
    for (const kind of ['chain', 'ref', 'link', 'axis']) {
      const set = new Set(groups[kind] || []);
      for (const b of Object.values(this.doc.bonds)) if (set.has(b.a) && set.has(b.b)) set.add(b.id);
      for (const id of set) this.flashing.set(id, kind);
    }
    this.drawOverlay();
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => { this.flashing = null; this.drawOverlay(); }, ms);
  }
  has(id) { return !!(this.doc.atoms[id] || this.doc.bonds[id] || this.doc.objects[id] || this.doc.rings[id]?.circle); } // rings: circles and curves
  /** Forget selected or hovered things that no longer exist. */
  prune() {
    for (const id of this.sel) if (!this.has(id)) this.sel.delete(id);
    if (this.hover && !this.has(this.hover.id)) this.hover = null;
  }
  step(from, to) {
    this.closeText();
    if (!from.length) return;
    to.push(JSON.stringify(this.doc));
    this.doc = JSON.parse(from.pop());
    this.prune();
    this.render();
    this.emit('change');
    this.emit('select');
  }
  undo() { this.step(this.undoStack, this.redoStack); }
  redo() { this.step(this.redoStack, this.undoStack); }

  setTool(tool) {
    this.closeText();
    this.tool = tool;
    if (!this.toolDef?.keepsSelection) this.sel.clear();
    this.svg.dataset.tool = tool.t;
    this.svg.style.cursor = this.toolDef?.cursor || '';
    this.drawOverlay();
    this.emit('tool');
    this.emit('select');
  }

  /* =================== selection =================== */
  /** What the user picked, plus bonds whose two atoms are both picked. Use this for restyling. */
  picked() {
    const s = new Set(this.sel);
    for (const b of Object.values(this.doc.bonds)) if (this.sel.has(b.a) && this.sel.has(b.b)) s.add(b.id);
    return s;
  }
  /** Everything that moves with the selection: also the ends of selected bonds, the bonds between them, and attached captions. */
  full(sel = this.sel) {
    const s = new Set(sel);
    for (const id of sel) { const b = this.doc.bonds[id]; if (b) s.add(b.a).add(b.b); }
    for (const b of Object.values(this.doc.bonds)) if (s.has(b.a) && s.has(b.b)) s.add(b.id);
    for (const o of captionsOn(this.doc, s)) s.add(o.id);
    return withGroups(this.doc, s);
  }
  everything() { const d = this.doc; return new Set([...Object.keys(d.atoms), ...Object.keys(d.bonds), ...Object.keys(d.objects)]); }
  /** The selection, or everything when nothing is selected. */
  scope() { return this.sel.size ? this.full() : this.everything(); }
  /** Selected things of one kind: 'atoms', 'bonds' or 'objects'. */
  selected(kind) { return [...this.sel].map(id => this.doc[kind][id]).filter(Boolean); }
  select(ids) { this.cells = null; this.sel = withGroups(this.doc, [...ids].filter(id => this.has(id))); this.drawOverlay(); this.emit('select'); }
  /** The line between two columns or rows of the selected table that the pointer is on, ready to be dragged. */
  tableEdgeAt(p) {
    if (this.sel.size !== 1 || this.toolDef?.id !== 'select') return null;
    const t = this.doc.objects[[...this.sel][0]];
    if (t?.type !== 'table') return null;
    const edge = edgeHit(t, p, 4 / this.k);
    return edge && { ...edge, id: t.id };
  }

  /** The table whose cells are held, and those cells, once both still exist. */
  cellsHeld() {
    const t = this.cells && this.doc.objects[this.cells.id];
    if (!t || t.type !== 'table' || !this.sel.has(t.id)) return null;
    const keys = this.cells.keys.filter(k => { const [r, c] = k.split(',').map(Number); return r < t.rows.length && c < t.cols.length; });
    return keys.length ? { table: t, keys } : null;
  }
  selectAll() { this.setTool({ t: 'select' }); this.select(this.everything()); }
  selectMolecule(id, add = false) {
    const atom = this.doc.atoms[id] ? id : this.doc.bonds[id].a;
    const molecule = components(this.doc).find(c => c.includes(atom));
    const bonds = Object.values(this.doc.bonds).filter(b => molecule.includes(b.a)).map(b => b.id);
    this.select([...(add ? this.sel : []), ...molecule, ...bonds]);
  }
  /** What a keyboard shortcut should act on. A selection wins over whatever the pointer happens to be on. */
  targets() {
    // While drawing, a selected arrow or shape does not stop shortcuts from reaching the atom under the pointer.
    const own = this.sel.size > 0 && (this.toolDef?.keepsSelection || [...this.sel].some(id => !this.doc.objects[id])), ids = own ? [...this.picked()] : this.hover ? [this.hover.id] : [];
    return { own, atoms: (own ? [...this.sel] : ids).filter(i => this.doc.atoms[i]), bonds: ids.filter(i => this.doc.bonds[i]) };
  }

  /* =================== view =================== */
  /** Page coordinates of a mouse event. */
  point(e) { const r = this.svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.k, y: (e.clientY - r.top) / this.k }; }
  /** Zoom around the pointer, or around the middle of the window. */
  setZoom(zoom, event) {
    const s = this.scroller, view = s.getBoundingClientRect();
    const at = { clientX: event?.clientX ?? view.left + view.width / 2, clientY: event?.clientY ?? view.top + view.height / 2 }, p = this.point(at);
    this.closeText();
    this.zoom = Math.max(0.25, Math.min(8, zoom));
    this.render();
    const page = this.svg.getBoundingClientRect();
    s.scrollLeft += page.left + p.x * this.k - at.clientX;
    s.scrollTop += page.top + p.y * this.k - at.clientY;
    this.emit('view');
  }
  fitWidth() { this.setZoom((this.scroller.clientWidth - 60) / this.doc.page.w / PX); }
  fitPage() {
    const page = this.currentPage();
    this.setZoom(Math.min((this.scroller.clientWidth - 60) / this.doc.page.w, (this.scroller.clientHeight - 60) / this.doc.page.h) / PX);
    this.showPage(page);
  }
  /** The page in the middle of the view, counted from 0. */
  currentPage() { return pageAt(this.doc, this.viewCentre().y); }
  /** Scroll so that the top of a page is at the top of the view. */
  showPage(i) {
    const page = this.svg.getBoundingClientRect(), view = this.scroller.getBoundingClientRect();
    this.scroller.scrollTop += page.top + pageTop(this.doc, i) * this.k - view.top - 12;
  }
  /** Bring the whole drawing into view, or its top left corner when it is too big to read whole. */
  fitContent() {
    const b = bounds(this.doc), s = this.scroller;
    if (!b || !s.clientWidth) return;
    const fit = Math.min((s.clientWidth - 60) / (b[2] - b[0]), (s.clientHeight - 60) / (b[3] - b[1])) / PX;
    this.setZoom(Math.max(0.6, Math.min(1.5, fit)));
    const page = this.svg.getBoundingClientRect(), view = s.getBoundingClientRect(), k = this.k;
    const place = (lo, hi, at, size) => (hi - lo) * k < size ? at + (size - (hi - lo) * k) / 2 : at + 30;
    s.scrollLeft += page.left + b[0] * k - place(b[0], b[2], view.left, s.clientWidth);
    s.scrollTop += page.top + b[1] * k - place(b[1], b[3], view.top, s.clientHeight);
  }
  /** Middle of the visible part of the page. */
  viewCentre() {
    const page = this.svg.getBoundingClientRect(), view = this.scroller.getBoundingClientRect();
    const centre = (a0, a1, b0, b1) => ((Math.max(a0, b0) + Math.min(a1, b1)) / 2 - a0) / this.k;
    return { x: centre(page.left, page.right, view.left, view.right), y: centre(page.top, page.bottom, view.top, view.bottom) };
  }

  /* =================== drawing =================== */
  render() {
    placeCentres(this.doc); // centre atoms follow their ring while it is dragged
    const { w, h: one, count } = this.doc.page, h = pagesHeight(this.doc);
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.querySelector('.sheets').innerHTML = Array.from({ length: count }, (_, i) => `<rect class="sheet" x="0" y="${pageTop(this.doc, i)}" width="${w}" height="${one}"/>`).join('');
    this.svg.style.width = w * this.k + 'px';
    this.svg.style.height = h * this.k + 'px';
    this.svg.querySelector('.grid').setAttribute('visibility', this.grid ? 'visible' : 'hidden');
    this.content.innerHTML = renderDoc(this.doc);
    this.drawOverlay();
  }
  drawOverlay() { this.overlay.innerHTML = overlayMarkup(this); }
  /** Box around the selection: [x0, y0, x1, y1] or null. */
  selBox() {
    const s = this.full();
    for (const id of [...s]) if (this.doc.bonds[id]) s.delete(id);
    return s.size ? bounds(this.doc, s) : null;
  }
  /** The single selected arrow or line, which gets handles on its ends and middle instead of a box. */
  lineSel() { const o = this.sel.size === 1 && this.doc.objects[[...this.sel][0]]; return o?.type === 'arrow' ? o : null; }
  /** The single selected caption. Its handles change the width of the box. */
  textSel() { const o = this.sel.size === 1 && this.doc.objects[[...this.sel][0]]; return o?.type === 'text' ? o : null; }
  /** Drag handles of the selection: [name, x, y]. */
  handles() {
    const o = this.lineSel();
    if (o) {
      const b = this.selBox(), m = arrowMiddle(o);
      return [['p1', o.x1, o.y1], ['p2', o.x2, o.y2], ['bend', m.x, m.y], ['rot', (b[0] + b[2]) / 2, b[1] - 18 / this.k]];
    }
    const b = this.selBox();
    if (!b) return [];
    const pad = 5 / this.k, [x0, y0, x1, y1] = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
    if (this.textSel()) return [['w', x0, (y0 + y1) / 2], ['e', x1, (y0 + y1) / 2]]; // only the width of a caption can be changed
    return [['nw', x0, y0], ['ne', x1, y0], ['sw', x0, y1], ['se', x1, y1], ['rot', (x0 + x1) / 2, y0 - 18 / this.k]];
  }

  /* =================== mouse: the current tool decides =================== */
  /** What the current tool would act on at a point. */
  probe(p) { return this.toolDef?.probe ? this.toolDef.probe(this, p) : hitTest(this.doc, p, this.k); }
  hit(p) { return hitTest(this.doc, p, this.k); }
  down(e) {
    if (e.button === 1) { // the middle button moves the page
      e.preventDefault();
      this.gesture = { pan: [e.clientX, e.clientY, this.scroller.scrollLeft, this.scroller.scrollTop] };
      this.svg.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || !this.toolDef) return;
    if (e.ctrlKey && /Mac/.test(navigator.platform)) return; // Ctrl-click is a right click there
    const wasEditing = !!this.box;
    this.closeText();
    document.activeElement?.blur?.();
    this.svg.setPointerCapture(e.pointerId);
    this.gesture = new Gesture(this, e, this.point(e));
    this.gesture.wasEditing = wasEditing;
    this.toolDef.press?.(this.gesture);
  }
  move(e) {
    const g = this.gesture, p = this.point(e);
    this.pointer = p;
    if (!g) {
      const hover = this.probe(p);
      const edge = this.tableEdgeAt(p);
      const moved = hover?.id !== this.hover?.id || `${edge?.kind}${edge?.index}` !== `${this.edgeHover?.kind}${this.edgeHover?.index}`;
      this.hover = hover;
      this.edgeHover = edge;
      this.svg.style.cursor = edge ? (edge.kind === 'col' ? 'col-resize' : 'row-resize') : (this.toolDef?.cursor || '');
      if (moved) this.drawOverlay();
      this.emit('pointer');
      return;
    }
    if (g.pan) {
      this.scroller.scrollLeft = g.pan[2] - (e.clientX - g.pan[0]);
      this.scroller.scrollTop = g.pan[3] - (e.clientY - g.pan[1]);
      return;
    }
    g.now = p;
    g.event = e;
    if (!g.moved && Math.hypot(e.clientX - g.screenStart[0], e.clientY - g.screenStart[1]) < CLICK_LIMIT) return;
    g.moved = true;
    this.emit('pointer');
    this.toolDef.drag?.(g);
  }
  up(e) {
    const g = this.gesture;
    if (!g) return;
    this.gesture = null;
    if (g.pan) return;
    g.event = e;
    const tool = this.toolDef;
    // A click handler returns true when it opened a text box instead of changing the drawing.
    if (!g.drawn && tool.click?.(g)) return;
    tool.release?.(g);
    this.record(g.base);
    tool.finished?.(g);
    this.hover = this.probe(this.point(e));
    this.drawOverlay();
  }
  /** Give up the press in progress and put the drawing back. */
  cancel() {
    const g = this.gesture;
    if (!g) return;
    this.gesture = null;
    if (g.base) { this.doc = JSON.parse(g.base); this.prune(); this.render(); }
  }

  /* =================== text boxes =================== */
  /** `extra` can add read(), for an element without a value, and what the text buttons need; see text-box.js. */
  openBox(element, done, extra = {}) {
    this.svg.parentElement.append(element);
    this.box = { element, done, ...extra };
    element.focus({ preventScroll: true }); // it is not in its place yet
    if (element.select) element.select(); else getSelection().selectAllChildren(element);
  }
  closeText(save = true) {
    const box = this.box;
    if (!box) return;
    this.box = null;
    const text = box.read ? box.read() : box.element.value;
    box.element.remove();
    box.done(save ? text : null);
  }
  editAtom(id, ids) { editAtomLabel(this, id, ids); }
  editText(id, point) { editCaption(this, id, point); }
  /** Write above (side 1) or below (side -1) an arrow. Opens the text that is already there. */
  editArrowText(id, side) { editArrowText(this, id, side); }
  /** Type the subscript (which = 'sub') or superscript ('sup') of brackets. */
  editBracketText(id, which) { editBracketText(this, id, which); }
  editTableCell(id, row, col) { editTableCell(this, id, row, col); }

  /* =================== arrange =================== */
  turn(degrees) {
    const s = this.scope(), b = bounds(this.doc, s);
    if (b) this.change(d => transform(d, s, rotation(middle(b), degrees * DEG)));
  }
  flip(axis) {
    const s = this.scope(), b = bounds(this.doc, s);
    if (!b) return;
    const c = middle(b);
    this.change(d => transform(d, s, p => axis === 'h' ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y }, { mirror: true }));
  }
}
