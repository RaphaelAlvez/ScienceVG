// The user's settings, kept in this browser: Clean up, what new drawings look like, and backups.
import { CLEAN_UP } from '../core/edit.js';
import { newDoc, PRESETS, PAGES } from '../core/model.js';
import { storage } from './storage.js';

const KEY = 'sciencevg.settings', BACKUPS = 'sciencevg.backups';

export const DEFAULTS = {
  cleanUp: { ...CLEAN_UP },
  // style: exact sizes (as in Design > Customise) that replace those of the preset, or null
  newDrawing: { preset: 'ACS Document 1996', page: 'A4', landscape: false, showTerminalC: false, linearC: 'C', style: null },
  // recovery: keep the open drawings so they come back after the window closes; every: minutes between backups (0: never)
  backup: { recovery: true, every: 0, keep: 10 },
  // online services the user said may get data without asking each time (their addresses)
  online: { allowed: [] },
};

export class Settings extends EventTarget {
  constructor() {
    super();
    const saved = storage.getJSON(KEY) || {};
    this.values = Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, { ...v, ...(saved[k] && typeof saved[k] === 'object' ? saved[k] : {}) }]));
  }
  get(section) { return { ...this.values[section] }; }
  set(section, change) {
    this.values[section] = { ...this.values[section], ...change };
    storage.setJSON(KEY, this.values);
    this.dispatchEvent(new CustomEvent('change', { detail: section }));
  }
  reset(section) { this.set(section, DEFAULTS[section]); }

  /** An empty drawing as the settings say. */
  newDoc() {
    const n = this.values.newDrawing, doc = newDoc(PRESETS[n.preset] ? n.preset : 'ACS Document 1996', PAGES[n.page] ? n.page : 'A4');
    if (n.style) { Object.assign(doc.style, n.style); doc.preset = 'Custom'; }
    doc.style.showTerminalC = !!n.showTerminalC;
    doc.style.linearC = n.linearC === 'dot' ? 'dot' : 'C';
    if (!!n.landscape !== doc.page.w > doc.page.h) [doc.page.w, doc.page.h] = [doc.page.h, doc.page.w];
    return doc;
  }

  /* =================== backups =================== */
  /** Saved copies of drawings: [{ time, name, doc }], newest first. */
  backups() { const list = storage.getJSON(BACKUPS); return Array.isArray(list) ? list : []; }
  /** Keep a copy of a drawing. Returns false when the browser has no room left. */
  addBackup(name, doc) {
    const keep = Math.max(1, this.values.backup.keep || 10);
    let list = [{ time: Date.now(), name, doc }, ...this.backups()].slice(0, keep);
    while (list.length) {
      if (storage.setJSON(BACKUPS, list)) return true;
      list = list.slice(0, -1); // full: let the oldest go
    }
    return false;
  }
  removeBackup(time) { storage.setJSON(BACKUPS, this.backups().filter(b => b.time !== time)); }
  clearBackups() { storage.setJSON(BACKUPS, []); }
}
