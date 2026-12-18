// One press of the mouse on the canvas, from button down to button up. Every tool handler receives this object.
import { DEG, followHosts } from '../core/edit.js';
import { placeCompounds } from '../core/compounds.js';

export class Gesture {
  moved = false;  // has the pointer really moved, or is this still a click?
  drawn = false;  // set by a tool once dragging has changed something; its click handler is then skipped
  note = '';      // short text shown beside the pointer, such as "45°"

  constructor(editor, event, point) {
    this.editor = editor;
    this.event = event;
    this.start = this.now = point;               // page coordinates, in points
    this.hit = editor.probe(point);              // { type: 'atom' | 'bond' | 'obj' | 'ring', id } or null
    this.base = JSON.stringify(editor.doc);      // the drawing as it was, for previews and undo
    this.wasEditing = !!editor.box;              // did this press only close a text box?
    this.screenStart = [event.clientX, event.clientY];
  }
  get doc() { return this.editor.doc; }
  /** Options of the button that was chosen, for example { order: 2, type: 'plain' }. */
  get options() { return this.editor.tool; }
  get bondLength() { return this.doc.style.bondLength; }
  /** The id that was pressed on, if it is of this kind. */
  get atom() { return this.hit?.type === 'atom' ? this.hit.id : null; }
  get bond() { return this.hit?.type === 'bond' ? this.hit.id : null; }
  get object() { return this.hit?.type === 'obj' ? this.hit.id : null; }

  /** Show a change while dragging. Each call starts again from the original drawing, so previews never pile up. */
  preview(change) {
    this.drawn = true;
    this.editor.doc = JSON.parse(this.base);
    change(this.editor.doc);
    this.editor.applyRules(this.base);
    if (Object.values(this.editor.doc.objects).some(o => o.on)) followHosts(JSON.parse(this.base), this.editor.doc);
    if (Object.values(this.editor.doc.objects).some(o => o.compound)) placeCompounds(this.editor.doc, JSON.parse(this.base), this.editor.compoundText);
    this.editor.render();
  }
  /** Round an angle to 15° steps. Holding Alt leaves it free. */
  snap(angle) { return this.event.altKey ? angle : Math.round(angle / (15 * DEG)) * 15 * DEG; }
  angleFrom(p) { return Math.atan2(this.now.y - p.y, this.now.x - p.x); }
}
