// Opening, saving, exporting, printing, clipboard and crash recovery, and the drawings open side by side in tabs.
// The file formats themselves live in the importers/ folder.
import { toSVG, toPortableSVG, readSVG, isDrawing, toPNG } from '../core/svgfile.js';
import { newDoc, normalize, addObject, pagesHeight } from '../core/model.js';
import { restoreImages } from '../core/images.js';
import { extract, insert, removeIds } from '../core/edit.js';
import { bounds, layoutText } from '../core/render.js';
import { storage } from './storage.js';
import { isMolfile } from '../../importers/molfile.js';
import { cdxInRTF } from '../core/ole.js';
import { insertPicture } from './picture.js';
import { chemicalPart } from '../core/descriptors.js';

const FOREIGN = 'What was copied cannot be edited here: the browser only gets a picture, or nothing. Copy a drawing from a Word file, or copy it as CDXML or Molfile text in the program it came from.';
const RECOVERY = 'sciencevg.recovery', CLIPBOARD = 'sciencevg.clipboard', COPY_AS = 'sciencevg.copyAs';
// Where these were kept before the project was renamed. Only read, never written.
const OLD = { [RECOVERY]: 'valence.recovery', [CLIPBOARD]: 'valence.clipboard' };
const stored = key => storage.get(key) ?? storage.get(OLD[key]);

const withoutExtension = name => name.replace(/\.[^.]+$/, '');
const cancelled = e => e.name === 'AbortError';

export class Files extends EventTarget {
  // The drawing on the screen. The other open drawings wait in `tabs`, each with these three and an editor snapshot.
  name = 'Drawing1';
  handle = null;  // the file on disk that Save writes to
  dirty = false;  // are there unsaved changes?
  tabs = [{}];    // open drawings; the current one is filled in when another is shown
  current = 0;
  clip = null;    // the last copied drawing
  pastes = 1;     // how often it was pasted, so copies do not land on top of each other
  picture = null; // size { w, h } of the picture our last copy put on the system clipboard: a picture of that size is ours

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
    // backups every few minutes, when the settings ask for them and the drawing changed
    this.backedUp = null;
    setInterval(() => this.autoBackup(), 30000);
    addEventListener('beforeunload', e => { if (this.dirty || this.tabs.some((t, i) => i !== this.current && t.dirty)) e.preventDefault(); });
    document.addEventListener('copy', e => this.onCopy(e, false));
    document.addEventListener('cut', e => this.onCopy(e, true));
    document.addEventListener('paste', e => this.onPaste(e));
  }
  get editor() { return this.app.editor; }
  toast(message) { this.app.ui.toast(message); }
  setDirty(dirty) { this.dirty = dirty; this.dispatchEvent(new Event('state')); }

  /* =================== tabs =================== */
  /** The open drawings: [{ name, dirty, current }]. */
  list() { return this.tabs.map((t, i) => i === this.current ? { name: this.name, dirty: this.dirty, current: true } : { name: t.name, dirty: t.dirty, current: false }); }
  stash() { this.tabs[this.current] = { name: this.name, handle: this.handle, dirty: this.dirty, view: this.editor.snapshot() }; }
  /** Show another open drawing. */
  switchTo(i) {
    if (i === this.current || !this.tabs[i]) return;
    this.stash();
    this.current = i;
    const t = this.tabs[i];
    Object.assign(this, { name: t.name, handle: t.handle, dirty: t.dirty });
    this.loading = true;
    this.editor.restore(t.view);
    this.loading = false;
    this.dispatchEvent(new Event('state'));
    this.remember();
  }
  /** Is the current drawing an empty one that was never touched? Then a file opens in its place. */
  untouched() { return !this.dirty && !this.handle && !this.editor.undoStack.length && !Object.keys(this.editor.doc.atoms).length && !Object.keys(this.editor.doc.objects).length; }
  /** Make room for another drawing: a new tab, unless the current one is still empty. */
  newTab(always = false) {
    if (!always && this.untouched()) return;
    this.stash();
    this.tabs.push({});
    this.current = this.tabs.length - 1;
  }
  /** Close a drawing, after asking about unsaved changes. */
  async closeTab(i) {
    this.switchTo(i);
    if (!await this.mayDiscard()) return false;
    this.tabs.splice(this.current, 1);
    if (!this.tabs.length) { this.tabs = [{}]; this.current = 0; this.show(this.app.settings.newDoc(), this.freeName()); return true; }
    this.current = Math.min(this.current, this.tabs.length - 1);
    const t = this.tabs[this.current];
    Object.assign(this, { name: t.name, handle: t.handle, dirty: t.dirty });
    this.loading = true;
    this.editor.restore(t.view);
    this.loading = false;
    this.dispatchEvent(new Event('state'));
    this.remember();
    return true;
  }
  /** Drawing1, Drawing2, ...: the first name no open drawing has. */
  freeName() {
    const names = new Set(this.list().map(t => t.name));
    let n = 1;
    while (names.has('Drawing' + n)) n++;
    return 'Drawing' + n;
  }

  /* =================== crash recovery and backups =================== */
  /** Keep a copy of the current drawing among the backups in this browser. */
  backup() {
    const ok = this.app.settings.addBackup(this.name, JSON.parse(JSON.stringify(this.editor.doc)));
    this.backedUp = { doc: this.editor.doc, time: Date.now() };
    return ok;
  }
  autoBackup() {
    const { every } = this.app.settings.get('backup');
    if (!every || !this.dirty) return;
    if (this.backedUp && (this.backedUp.doc === this.editor.doc || Date.now() - this.backedUp.time < every * 60000)) return;
    this.backup();
  }
  /** Open a backup as a new drawing. */
  restoreBackup(b) {
    this.newTab();
    const time = new Date(b.time).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    this.show(normalize(b.doc), `${b.name} (backup ${time})`);
    this.setDirty(true);
    restoreImages(JSON.stringify(b.doc)).then(count => count && this.editor.render());
  }
  remember() {
    if (!this.app.settings.get('backup').recovery) { storage.set(RECOVERY, 'null'); return; }
    const tabs = this.tabs.map((t, i) => i === this.current ? { name: this.name, dirty: this.dirty, doc: this.editor.doc } : { name: t.name, dirty: t.dirty, doc: t.view.doc });
    storage.setJSON(RECOVERY, { tabs, current: this.current });
  }
  /** Bring back the drawings that were open when the window closed. */
  recover() {
    if (!this.app.settings.get('backup').recovery) return false;
    try {
      const last = JSON.parse(stored(RECOVERY));
      if (!last) return false;
      const used = stored(RECOVERY) + (stored(CLIPBOARD) || '');
      const tabs = last.tabs || [last]; // older versions kept one drawing
      tabs.forEach((t, i) => {
        if (i) this.newTab(true);
        this.show(normalize(t.doc), String(t.name || 'Drawing1'));
        this.setDirty(!!t.dirty);
      });
      this.switchTo(Math.min(tabs.length - 1, last.current || 0));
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
  /** A new drawing in a new tab: in a style and page size, or else as the settings say. */
  async create(preset, page) {
    const replace = this.untouched();
    this.newTab();
    this.show(preset ? newDoc(preset, page) : this.app.settings.newDoc(), replace ? this.name : this.freeName());
    return true;
  }
  async open() {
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
    // Only our own format keeps its handle: saving never overwrites a file from another program.
    this.newTab(); // each file opens in a tab of its own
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
    const { doc } = this.editor; // each page on its own sheet of paper
    document.getElementById('print').innerHTML = Array.from({ length: doc.page.count }, (_, i) => toSVG(doc, { page: i }).replace(/^<\?xml[^>]*>\s*/, '')).join('');
    window.print();
  }

  /* =================== clipboard =================== */
  /** Is the user busy with ordinary text, so copy and paste should behave as usual? */
  editing() {
    return /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || !!document.activeElement?.isContentEditable || !!document.querySelector('dialog[open]') || String(getSelection()).length > 0;
  }
  onCopy(event, cut) {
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
    this.picture = null;
    storage.setJSON(CLIPBOARD, part);
    if (cut) {
      editor.change(doc => {
        for (const id of ids) { delete doc.atoms[id]; delete doc.objects[id]; }
        for (const b of Object.values(doc.bonds)) if (!doc.atoms[b.a] || !doc.atoms[b.b]) delete doc.bonds[b.id];
      });
    }
    try {
      const png = toPNG(part, { dpi: 192 }), data = { 'image/png': png };
      if (ClipboardItem.supports?.('image/svg+xml')) data['image/svg+xml'] = toPortableSVG(part).then(svg => new Blob([svg], { type: 'image/svg+xml' }));
      await navigator.clipboard.write([new ClipboardItem(data)]);
      this.picture = await sizeOf(await png);
      this.toast(cut ? 'Cut' : 'Copied. You can also paste it into other programs as a picture.');
    } catch { this.toast('Copied inside ScienceVG only: the browser blocked the system clipboard.'); }
  }
  /** Settings of "Copy as": the resolution and background of pictures. Kept in this browser. */
  copyOptions() {
    return { dpi: 300, transparent: false, ...(storage.getJSON(COPY_AS) || {}) };
  }
  setCopyOptions(change) { storage.setJSON(COPY_AS, { ...this.copyOptions(), ...change }); }
  /**
   * Copy the selection, or everything, in one format for other programs:
   * png (a picture), cdxml (CDXML text, which other chemistry editors turn into editable structures on paste) or svg (its code).
   * ScienceVG keeps its own editable copy as well, so pasting here still works.
   */
  /** Copy a description of the selected structures, or of all of them, such as SMILES. `id` is a registered descriptor. */
  async copyDescriptor(id) {
    const d = this.app.registry.descriptors.get(id), { editor } = this;
    if (!d) return;
    const found = chemicalPart(editor.doc, editor.sel.size ? editor.full() : null);
    if (found.error) return this.toast(found.error);
    let text;
    try { text = await d.text(this.app, found.part); } catch (e) { return this.toast(e.message || `The ${d.name} could not be made.`); }
    if (!text) return this.toast(`There is no ${d.name} for this drawing.`);
    try {
      await navigator.clipboard.writeText(text);
      this.toast(`Copied the ${d.name}: ${text.length > 80 ? text.slice(0, 77) + '…' : text.split('\n')[0]}`);
    } catch { this.toast('The browser blocked the system clipboard. Allow this page to use it and try again.'); }
  }
  async copyAs(kind) {
    if (this.app.registry.descriptors.has(kind)) return this.copyDescriptor(kind);
    const { editor } = this, ids = editor.sel.size ? editor.full() : new Set([...Object.keys(editor.doc.atoms), ...Object.keys(editor.doc.bonds), ...Object.keys(editor.doc.objects)]);
    if (!ids.size) return this.toast('There is nothing to copy yet.');
    const part = this.clip = extract(editor.doc, ids);
    this.pastes = 1;
    storage.setJSON(CLIPBOARD, part);
    const what = editor.sel.size ? 'the selection' : 'the whole drawing', { dpi, transparent } = this.copyOptions();
    try {
      if (kind === 'png') {
        const png = toPNG(part, { dpi, background: transparent ? null : '#ffffff' });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        this.picture = await sizeOf(await png);
        return this.toast(`Copied ${what} as a ${dpi} dpi picture${transparent ? ' with a transparent background' : ''}.`);
      }
      const text = kind === 'cdxml' ? await this.app.registry.exporters.get('cdxml').write(part, { title: this.name }) : await toPortableSVG(part);
      this.picture = null;
      await navigator.clipboard.writeText(text);
      this.toast(kind === 'cdxml' ? `Copied ${what} as CDXML. Paste it into a chemistry editor to get editable structures.` : `Copied the SVG code of ${what}.`);
    } catch { this.toast('The browser blocked the system clipboard. Allow this page to use it and try again.'); }
  }
  onPaste(event) {
    if (this.editing()) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain') || '', rtf = event.clipboardData.getData('text/rtf') || '';
    const embedded = rtf.includes('\\objdata') ? cdxInRTF(rtf) : [];
    if (embedded.length) this.pasteEmbeddedCDX(embedded); // chemical drawings copied in Word
    else if (text.trim()) this.pasteText(text);
    else if (!event.clipboardData.types.length) this.toast(FOREIGN); // only formats a browser cannot read, such as a chemistry editor's own
    else this.paste([...event.clipboardData.files].find(f => f.type.startsWith('image/')));
  }
  pasteText(text) {
    if (isDrawing(text)) this.pasteDrawing(text); // the source of one of our own files
    else if (/^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE CDXML[^>]*>\s*)?<CDXML[\s>]/.test(text)) this.pasteFormat('cdxml', text); // CDXML text, from another chemistry editor or "Copy as"
    else if (isMolfile(text)) this.pasteFormat('molfile', text); // a structure copied as Molfile text
    else this.pasteCaption(text);
  }
  /** Insert a drawing that comes from another program, such as a picture copied in Word. */
  async pasteDrawing(svg) {
    let part;
    try { part = await readSVG(svg); } catch (e) { return this.toast(e.message); }
    const json = JSON.stringify(part);
    let last = null;
    try { last = JSON.stringify(normalize(JSON.parse(stored(CLIPBOARD)))); } catch { /* nothing was copied before */ }
    if (json === last) return this.pasteCopy();
    this.clip = part;
    this.pastes = 1;
    storage.setJSON(CLIPBOARD, part);
    this.place(part);
    this.toast('Pasted as an editable drawing. When you are done, copy it and paste it over the old picture.');
  }
  /** Insert the chemical drawings (.cdx files) taken from Word's clipboard, side by side. */
  async pasteEmbeddedCDX(files) {
    const reader = this.app.registry.importers.get('cdxml');
    let part = null;
    try {
      for (const bytes of files) {
        const { doc } = await reader.read(bytes), b = bounds(doc);
        if (!b) continue;
        if (!part) { part = doc; continue; }
        const k = part.style.bondLength / doc.style.bondLength, end = bounds(part);
        insert(part, doc, end[2] + 24 - b[0] * k, (end[1] + end[3]) / 2 - (b[1] + b[3]) / 2 * k, k);
      }
    } catch (e) { return this.toast('The drawing could not be read: ' + e.message); }
    if (!part) return this.toast('The drawing copied in Word is empty.');
    this.clip = part;
    this.pastes = 1;
    storage.setJSON(CLIPBOARD, part);
    this.place(part);
    this.toast(files.length > 1 ? `Pasted ${files.length} drawings from Word, ready to edit.` : 'Pasted the drawing from Word, ready to edit.');
  }
  /** Insert a drawing that came as text in another format: CDXML (id cdxml) or a Molfile (molfile). */
  async pasteFormat(id, text) {
    let part;
    try { part = (await this.app.registry.importers.get(id).read(new TextEncoder().encode(text))).doc; } catch (e) { return this.toast('This could not be read: ' + e.message); }
    this.clip = part;
    this.pastes = 1;
    storage.setJSON(CLIPBOARD, part);
    this.place(part);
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
  /**
   * Paste what is on the system clipboard. `picture` is the image a paste event brought, if any, for when the
   * browser does not let this page read the clipboard itself.
   */
  async paste(picture = null) {
    let items = null;
    try { items = await navigator.clipboard.read(); } catch { /* not allowed: decide from the paste event alone */ }
    const blob = async type => items && await items.find(i => i.types.includes(type))?.getType(type);
    const get = async type => (await blob(type))?.text();
    const svg = await get('image/svg+xml');
    if (svg && isDrawing(svg)) return this.pasteDrawing(svg);
    const text = await get('text/plain') || '';
    if (text.trim()) return this.pasteText(text);
    picture = await blob('image/png') || picture;
    if (picture) {
      // the picture our own copy put there: paste the editable copy kept with it
      const size = await sizeOf(picture);
      if (size && this.picture && size.w === this.picture.w && size.h === this.picture.h) return this.pasteCopy();
      await insertPicture(this.app, picture); // a picture from another program: insert it as a picture
      return this.toast('Pasted as a picture. Select it for the Picture tab. Structures copied as pictures cannot be edited as chemistry.');
    }
    if (items) return items.length ? this.toast(FOREIGN) : this.toast('The clipboard is empty.');
    if (!items && !stored(CLIPBOARD) && !this.clip) return this.toast('There is nothing to paste yet. To paste from other programs, use Ctrl+V.');
    if (!items) this.toast('Pasted the last copy made in ScienceVG. To paste from other programs, use Ctrl+V.'); // the page may not read the clipboard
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
    const inPlace = offset !== null && Math.abs(k - 1) < 1e-6 && b[2] < doc.page.w && b[3] < pagesHeight(doc), centre = editor.viewCentre();
    const dx = inPlace ? offset : centre.x - (b[0] + b[2]) / 2 * k, dy = inPlace ? offset : centre.y - (b[1] + b[3]) / 2 * k;
    const ids = editor.change(d => insert(d, part, dx, dy, k));
    editor.setTool({ t: 'select' });
    editor.select(ids);
  }
}

/** Width and height in pixels of a picture, or null if it cannot be read. */
async function sizeOf(blob) {
  try {
    const b = await createImageBitmap(blob), size = { w: b.width, h: b.height };
    b.close();
    return size;
  } catch { return null; }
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
