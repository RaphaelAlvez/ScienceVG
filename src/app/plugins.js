// Loads plugins: the ones in the plugins/ folder, and .js files people install while the program is running.
// A plugin is a module with `export default { id, name, version, author, description, setup(app) {} }`.
import { storage } from './storage.js';

const KEY = 'sciencevg.plugins'; // installed plugins: [{ id, file, code, on }]
const OFF = 'sciencevg.plugins.off'; // ids of plugins that come with ScienceVG and were switched off

export class Plugins extends EventTarget {
  list = []; // { id, name, version, author, description, builtin, on, error }

  builtin = new Map(); // id -> module, so a plugin that comes with the program can be switched on again

  constructor(app) { super(); this.app = app; }

  async start(builtin) {
    const off = new Set(storage.getJSON(OFF) || []);
    for (const plugin of builtin) {
      this.builtin.set(plugin.id, plugin);
      if (off.has(plugin.id)) this.list.push({ ...describe(plugin), builtin: true, on: false, error: null });
      else this.activate(plugin, { builtin: true });
    }
    // Opening the page with #no-plugins skips installed ones, in case one of them breaks the program.
    if (location.hash === '#no-plugins') return;
    for (const saved of storage.getJSON(KEY) || []) {
      if (!saved.on) { this.list.push({ ...saved.info, id: saved.id, on: false }); continue; }
      try { this.activate(await importCode(saved.code), {}); }
      catch (e) { this.list.push({ ...saved.info, id: saved.id, on: true, error: e.message }); }
    }
    this.changed();
  }

  /** Run a plugin's setup with its own copy of the `add...` functions, so it can be removed cleanly. */
  activate(plugin, { builtin = false }) {
    const info = describe(plugin), api = this.app.registry.for(info.id);
    const entry = { ...info, builtin, on: true, error: null };
    try { plugin.setup({ ...this.app, ...api }); }
    catch (e) { this.app.registry.remove(info.id); entry.error = e.message; console.error(`Plugin ${info.name}:`, e); }
    this.list = [...this.list.filter(p => p.id !== info.id), entry];
    this.changed();
    return entry;
  }

  /* =================== installing =================== */
  chooseFile() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.js,.mjs' });
    input.onchange = () => input.files[0] && this.install(input.files[0]);
    input.click();
  }
  /** Ask first, because nothing can limit what a plugin does once it runs. */
  async install(file) {
    const { ui } = this.app, code = await file.text();
    const answer = await ui.confirm(`Install ${file.name}?`, 'A plugin is a program. It can read and change your drawings, and it can send data over the internet. Install it only if you trust the person who made it.', [['install', 'Install', true], ['cancel', 'Cancel']]);
    if (answer !== 'install') return false;
    try {
      const plugin = await importCode(code), info = describe(plugin), old = this.list.find(p => p.id === info.id);
      if (old?.builtin) throw new Error(`"${info.id}" is the id of a plugin that comes with ScienceVG.`);
      if (old) this.app.registry.remove(info.id); // an update
      const entry = this.activate(plugin, {});
      if (entry.error) { this.list = this.list.filter(p => p !== entry); this.changed(); throw new Error(entry.error); }
      const saved = [...this.saved().filter(p => p.id !== info.id), { id: info.id, info, code, on: true }];
      ui.toast(storage.setJSON(KEY, saved) ? `${info.name} is installed. Find it on the Plugins tab.` : `${info.name} works now, but could not be stored: the browser's storage is full or blocked.`);
      return true;
    } catch (e) { ui.toast(`${file.name} could not be installed. ${e.message}`); return false; }
  }
  saved() { return storage.getJSON(KEY) || []; }
  /** Switch a plugin on or off. It stays that way the next time the program starts. */
  async setOn(id, on) {
    if (this.builtin.has(id)) {
      const off = new Set(storage.getJSON(OFF) || []);
      if (on) off.delete(id); else off.add(id);
      storage.setJSON(OFF, [...off]);
      this.app.registry.remove(id);
      if (on) this.activate(this.builtin.get(id), { builtin: true });
      else Object.assign(this.list.find(p => p.id === id), { on, error: null });
      this.app.editor.setTool({ t: 'select' });
      return this.changed();
    }
    const saved = this.saved(), item = saved.find(p => p.id === id);
    if (!item) return;
    item.on = on;
    storage.setJSON(KEY, saved);
    this.app.registry.remove(id);
    if (on) {
      try { this.activate(await importCode(item.code), {}); } catch (e) { Object.assign(this.list.find(p => p.id === id), { on, error: e.message }); }
    } else Object.assign(this.list.find(p => p.id === id), { on, error: null });
    this.app.editor.setTool({ t: 'select' });
    this.changed();
  }
  remove(id) {
    storage.setJSON(KEY, this.saved().filter(p => p.id !== id));
    this.app.registry.remove(id);
    this.list = this.list.filter(p => p.id !== id);
    this.app.editor.setTool({ t: 'select' }); // the current tool may have belonged to the plugin
    this.changed();
  }
  changed() { this.dispatchEvent(new Event('change')); }
}

/** Turn the text of a .js file into a running module. */
async function importCode(code) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return (await import(/* @vite-ignore */ url)).default; } finally { URL.revokeObjectURL(url); }
}
/** Check the plugin's description and fill in what is missing. */
function describe(plugin) {
  if (!plugin || typeof plugin !== 'object') throw new Error('The file has no "export default { ... }".');
  if (!/^[\w-]+$/.test(plugin.id || '')) throw new Error('The plugin needs an id made of letters, digits and hyphens.');
  if (typeof plugin.setup !== 'function') throw new Error('The plugin needs a setup(app) function.');
  const text = (v, other) => typeof v === 'string' ? v : other;
  return { id: plugin.id, name: text(plugin.name, plugin.id), version: text(plugin.version, ''), author: text(plugin.author, ''), description: text(plugin.description, '') };
}
