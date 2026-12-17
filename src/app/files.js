// Opening, saving, exporting, printing, clipboard and crash recovery.
// The file formats themselves live in the importers/ folder.
import { toSVG, toPortableSVG, readSVG, isDrawing, toPNG } from '../core/svgfile.js';
import { newDoc, normalize, addObject } from '../core/model.js';
import { restoreImages } from '../core/images.js';
import { extract, insert, removeIds } from '../core/edit.js';
import { bounds, layoutText } from '../core/render.js';
import { storage } from './storage.js';

const RECOVERY = 'sciencevg.recovery', CLIPBOARD = 'sciencevg.clipboard';
// Where these were kept before the project was renamed. Only read, never written.
const OLD = { [RECOVERY]: 'valence.recovery', [CLIPBOARD]: 'valence.clipboard' };
const stored = key => storage.get(key) ?? storage.get(OLD[key]);

const withoutExtension = name => name.replace(/\.[^.]+$/, '');
const cancelled = e => e.name === 'AbortError';

export class Files extends EventTarget {
  name = 'Drawing1';
  handle = null;  // the file on disk that Save writes to
  dirty = false;  // are there unsaved changes?
  clip = null;    // the last copied drawing
  pastes = 1;     // how often it was pasted, so copies do not land on top of each other
  ours = false;   // does the system clipboard certainly still hold that copy?

  constructor(app) {
    super();
    this.app = app;
    let timer;
    app.editor.addEventListener('change', () => {
      if (this.loading) return;
      this.setDirty(true);
      clearTimeout(timer);
      timer = setTimeout(() => this.remember(), 400);
    });
    addEventListener('pagehide', () => this.remember());
    addEventListener('beforeunload', e => { if (this.dirty) e.preventDefault(); });
    addEventListener('blur', () => { this.ours = false; }); // another program may copy something now
    document.addEventListener('copy', e => this.onCopy(e, false));
    document.addEventListener('cut', e => this.onCopy(e, true));
    document.addEventListener('paste', e => this.onPaste(e));
  }
  get editor() { return this.app.editor; }
  toast(message) { this.app.ui.toast(message); }
  setDirty(dirty) { this.dirty = dirty; this.dispatchEvent(new Event('state')); }

  /* =================== crash recovery =================== */
  remember() { storage.setJSON(RECOVERY, { name: this.name, dirty: this.dirty, doc: this.editor.doc }); }
  /** Bring back the drawing that was open when the window closed. */
  recover() {
    try {
      const last = JSON.parse(stored(RECOVERY));
      if (!last) return false;
      const used = stored(RECOVERY) + (stored(CLIPBOARD) || '');
      this.show(normalize(last.doc), String(last.name || 'Drawing1'));
      this.setDirty(!!last.dirty);
      this.remember();
      restoreImages(used).then(count => count && this.editor.render());
      return true;
    } catch { return false; } // nothing usable to recover
  }

  /* =================== opening =================== */
  /** Put a document on the screen. */
  show(doc, name, handle = null) {
    this.loading = true;
    this.editor.load(doc);
    this.loading = false;
    this.name = name;
    this.handle = handle;
    this.setDirty(false);
    this.remember();
  }
  async mayDiscard() {
    if (!this.dirty) return true;
    const answer = await this.app.ui.confirm(`Save changes to ${this.name}?`, 'Your changes will be lost if you don’t save them.', [['save', 'Save', true], ['drop', 'Don’t save'], ['cancel', 'Cancel']]);
    return answer === 'drop' || (answer === 'save' && await this.save());
  }
  async create(preset, page) {
    if (!await this.mayDiscard()) return false;
    this.show(newDoc(preset, page), 'Drawing1');
    return true;
  }
  async open() {
    if (!await this.mayDiscard()) return false;
    const extensions = [...this.app.registry.importers.values()].flatMap(i => i.extensions.map(e => '.' + e));
    if (!window.showOpenFilePicker) {
      const file = await chooseFile(extensions);
      return file ? this.read(file) : false;
    }
    try {
      const [handle] = await showOpenFilePicker({ types: [{ description: 'Drawings', accept: { 'application/octet-stream': extensions } }] });
      return await this.read(await handle.getFile(), handle);
    } catch (e) {
      if (!cancelled(e)) this.toast('The file could not be opened: ' + e.message);
      return false;
    }
  }
  /** Open a file with the importer for its extension. */
  async read(file, handle = null) {
    const importer = this.app.registry.importerFor(file.name);
    if (!importer) {
      const known = [...this.app.registry.importers.values()].flatMap(i => i.extensions.map(e => '.' + e)).join(', ');
      this.toast(`ScienceVG can’t open ${file.name} yet. It opens ${known} files.`);
      return false;
    }
    let result;
    try { result = await importer.read(new Uint8Array(await file.arrayBuffer()), { fileName: file.name }); }
    catch (e) { this.toast(`${file.name} could not be opened. ${e.message}`); return false; }
    if (result.drawings) { // a Word file can hold several
      result.doc = result.drawings.length > 1 ? await this.app.ui.chooseDrawing(file.name, result.drawings) : result.drawings[0];
      if (!result.doc) return false;
    }
    // Only our own format keeps its handle: saving never overwrites someone's ChemDraw file.
    this.show(normalize(result.doc), withoutExtension(file.name), importer.native ? handle : null);
    if (!importer.native) this.editor.fitContent();
    if (result.notes?.length) {
      const lines = result.notes.map(([first, ...rest]) => `• ${first.toUpperCase()}${rest.join('')}.`).join('\n');
      this.app.ui.confirm('Some things look different from the original', `${lines}\n\nYour file has not been changed.`, [['ok', 'OK', true]]);
    }
    return true;
  }

  /* =================== saving and exporting =================== */
  async save(as = false) {
    this.editor.closeText();
    try {
      if (window.showSaveFilePicker) {
        if (as || !this.handle) {
          this.handle = await showSaveFilePicker({ suggestedName: this.name + '.svg', types: [{ description: 'ScienceVG drawing (SVG)', accept: { 'image/svg+xml': ['.svg'] } }] });
          this.name = withoutExtension(this.handle.name);
        }
        const stream = await this.handle.createWritable();
        await stream.write(await toPortableSVG(this.editor.doc, { title: this.name }));
        await stream.close();
        this.toast(`Saved ${this.handle.name}`);
      } else this.download(await toPortableSVG(this.editor.doc, { title: this.name }), this.name + '.svg', 'image/svg+xml');
    } catch (e) {
      if (!cancelled(e)) this.toast('The file could not be saved: ' + e.message);
      return false;
    }
    this.setDirty(false);
    this.remember();
    return true;
  }
  download(content, name, type = 'application/octet-stream') {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  /** Export with one of the registered exporters. */
  async export(id, options = {}) {
    const exporter = this.app.registry.exporters.get(id);
    this.editor.closeText();
    if (!bounds(this.editor.doc)) return this.toast('There is nothing to export yet.');
    const name = `${this.name}.${exporter.extension}`;
    try {
      this.download(await exporter.write(this.editor.doc, { title: this.name, ...options }), name, exporter.type);
      this.toast(`Exported ${name}`);
    } catch (e) { this.toast('The export failed: ' + e.message); }
  }
  print() {
    this.editor.closeText();
    document.getElementById('print').innerHTML = toSVG(this.editor.doc, { page: true }).replace(/^<\?xml[^>]*>\s*/, '');
    window.print();
  }

  /* =================== clipboard =================== */
  /** Is the user busy with ordinary text, so copy and paste should behave as usual? */
  editing() {
    return /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || !!document.querySelector('dialog[open]') || String(getSelection()).length > 0;
  }
  onCopy(event, cut) {
    if (this.editing()) this.ours = false;
    if (this.editing() || !this.editor.sel.size) return;
    event.preventDefault();
    this.copy(cut);
  }
  /** Keeps an editable copy for ScienceVG and puts a picture on the system clipboard for other programs. */
  async copy(cut = false) {
    const { editor } = this, ids = editor.full();
    if (!ids.size) return this.toast('Select something to copy first.');
    const part = this.clip = extract(editor.doc, ids);
    this.pastes = cut ? 0 : 1;
    this.ours = true;
    storage.setJSON(CLIPBOARD, part);
    if (cut) {
      editor.change(doc => {
        for (const id of ids) { delete doc.atoms[id]; delete doc.objects[id]; }
        for (const b of Object.values(doc.bonds)) if (!doc.atoms[b.a] || !doc.atoms[b.b]) delete doc.bonds[b.id];
      });
    }
    try {
      const data = { 'image/png': toPNG(part, { dpi: 192 }) };
      if (ClipboardItem.supports?.('image/svg+xml')) data['image/svg+xml'] = toPortableSVG(part).then(svg => new Blob([svg], { type: 'image/svg+xml' }));
      await navigator.clipboard.write([new ClipboardItem(data)]);
      this.toast(cut ? 'Cut' : 'Copied. You can also paste it into other programs as a picture.');
    } catch { this.toast('Copied inside ScienceVG only: the browser blocked the system clipboard.'); }
  }
  onPaste(event) {
    if (this.editing()) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain') || '';
    if (text.trim()) this.pasteText(text);
    else this.paste();
  }
  pasteText(text) {
    if (isDrawing(text)) this.pasteDrawing(text); // the source of one of our own files
    else this.pasteCaption(text);
  }
  /** Insert a drawing that comes from another program, such as a picture copied in Word. */
  async pasteDrawing(svg) {
    let part;
    try { part = await readSVG(svg); } catch (e) { return this.toast(e.message); }
    const json = JSON.stringify(part);
    let last = null;
    try { last = JSON.stringify(normalize(JSON.parse(stored(CLIPBOARD)))); } catch { /* nothing was copied before */ }
    this.ours = true;
    if (json === last) return this.pasteCopy();
    this.clip = part;
    this.pastes = 1;
    storage.setJSON(CLIPBOARD, part);
    this.place(part);
    this.toast('Pasted as an editable drawing. When you are done, copy it and paste it over the old picture.');
  }
  pasteCaption(text) {
    const { editor } = this, centre = editor.viewCentre();
    const caption = { type: 'text', color: null, ...editor.text, text: text.replace(/\r/g, '').trim().slice(0, 2000) }, size = layoutText(caption);
    const x = { left: centre.x - size.w / 2, center: centre.x, right: centre.x + size.w / 2 }[caption.align];
    const id = editor.change(doc => addObject(doc, { ...caption, x, y: centre.y - size.h / 2 }).id);
    editor.setTool({ t: 'select' });
    editor.select([id]);
  }
  /** Paste what is on the system clipboard. Browsers ask for permission, so this only looks there when something may have changed. */
  async paste() {
    if (this.ours) return this.pasteCopy();
    let items;
    try { items = await navigator.clipboard.read(); } catch {
      if (stored(CLIPBOARD) || this.clip) this.toast('Pasted the last copy made in ScienceVG. To paste from other programs, allow this page to read the clipboard.');
      return this.pasteCopy();
    }
    const get = async type => (await items.find(i => i.types.includes(type))?.getType(type))?.text();
    const svg = await get('image/svg+xml'), text = svg ? '' : await get('text/plain') || '';
    if (svg && isDrawing(svg)) return this.pasteDrawing(svg);
    if (text.trim()) return this.pasteText(text);
    if (items.some(i => i.types.some(t => t.startsWith('image/')))) return this.toast('The copied picture has no ScienceVG drawing in it, so it cannot be edited here.');
    this.pasteCopy();
  }
  /** Paste the last copy made in ScienceVG. */
  pasteCopy() {
    let part = this.clip;
    try { part = normalize(JSON.parse(stored(CLIPBOARD))); } catch { /* keep the copy in memory */ } // may come from another window
    if (!part) return this.toast('There is nothing to paste yet.');
    this.place(part, this.pastes * 12);
    this.pastes++;
  }
  /** Insert a drawing into this one, scaled to the same bond length: moved by `offset`, or in the middle of the window. */
  place(part, offset = null) {
    const { editor } = this, { doc } = editor, k = doc.style.bondLength / part.style.bondLength, b = bounds(part);
    if (!b) return;
    const inPlace = offset !== null && Math.abs(k - 1) < 1e-6 && b[2] < doc.page.w && b[3] < doc.page.h, centre = editor.viewCentre();
    const dx = inPlace ? offset : centre.x - (b[0] + b[2]) / 2 * k, dy = inPlace ? offset : centre.y - (b[1] + b[3]) / 2 * k;
    const ids = editor.change(d => insert(d, part, dx, dy, k));
    editor.setTool({ t: 'select' });
    editor.select(ids);
  }
}

/** For browsers without the newer file window. */
function chooseFile(extensions) {
  return new Promise(done => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: extensions.join() });
    input.onchange = () => done(input.files[0]);
    input.oncancel = () => done(null);
    input.click();
  });
}
