// The registry: every tool, command, importer, exporter, shortcut and abbreviation the program knows.
// Built-in features and plugins register here in exactly the same way. No DOM, so it can be tested in Node.
import { addAbbreviation } from '../core/abbreviations.js';
import { normalCombo } from './key-names.js';

export class Registry extends EventTarget {
  tools = new Map();      // id -> tool definition (see tools/README.md)
  buttons = new Map();    // id -> { id, name, icon, tool } shown in the palette and ribbon
  commands = new Map();   // id -> { id, name, icon, run }
  importers = new Map();  // id -> { id, name, extensions, read }
  exporters = new Map();  // id -> { id, name, extension, write }
  rules = new Map();      // id -> { id, fix(doc, before) } run after every edit, in the same undo step
  tabs = new Map();       // id -> { id, name, when(app), groups } ribbon tabs that show while something is selected
  descriptors = new Map(); // id -> { id, name, text(app, part) } text such as SMILES, offered in the Copy as menu
  shortcuts = { always: new Map(), onAtoms: new Map(), onBonds: new Map(), onCanvas: new Map() };

  /** The `add...` functions for one contributor. `source` is remembered so a plugin can be removed again. */
  for(source) {
    const put = (kind, def, needs) => {
      for (const key of ['id', ...needs]) if (def[key] === undefined) throw new Error(`${source}: every entry in ${kind} needs "${key}".`);
      const old = this[kind].get(def.id);
      if (old && old.source !== source) throw new Error(`${source}: the id "${def.id}" is already used by ${old.source}.`);
      this[kind].set(def.id, { ...def, source });
      this.changed();
    };
    return {
      addTool: def => {
        put('tools', def, ['buttons']);
        for (const b of def.buttons) put('buttons', { icon: 'plugin', ...b, tool: { t: def.id, ...b.options } }, ['name']);
      },
      addCommand: def => put('commands', def, ['name', 'run']),
      addImporter: def => put('importers', def, ['name', 'extensions', 'read']),
      addExporter: def => put('exporters', def, ['name', 'extension', 'write']),
      /** Text that describes the selected structures, such as SMILES. text(app, part) gets the structures with groups drawn out. */
      addDescriptor: def => put('descriptors', def, ['name', 'text']),
      /**
       * A ribbon tab that shows only while `when(app)` is true, such as when a plate is selected.
       * groups: [{ title, items: ['command.id', { id: 'tool.id', look: 'big' }] }]
       */
      addTab: def => put('tabs', def, ['name', 'when', 'groups']),
      /** A rule that tidies the drawing after every edit and while dragging: fix(doc, before) changes doc in place. */
      addRule: def => put('rules', def, ['fix']),
      addAbbreviation: def => { addAbbreviation(def, source); this.changed(); },
      /** Example: addShortcut('Ctrl+Shift+N', 'number.atoms') or addShortcut('Z', 'atom.label Zn', 'onAtoms') */
      addShortcut: (keys, action, where = 'always') => {
        if (!this.shortcuts[where]) throw new Error(`${source}: "${where}" is not a shortcut section.`);
        const combo = normalCombo(keys), old = this.shortcuts[where].get(combo);
        if (old && old.source !== source) { console.warn(`${source}: ${combo} is already used for ${old.action}.`); return; }
        this.shortcuts[where].set(combo, { action, source });
        this.changed();
      },
    };
  }
  /** Forget everything one plugin added. Abbreviations stay until the next start, so open drawings keep reading. */
  remove(source) {
    for (const map of [this.tools, this.buttons, this.commands, this.importers, this.exporters, this.tabs, this.rules, this.descriptors, ...Object.values(this.shortcuts)]) {
      for (const [key, value] of map) if (value.source === source) map.delete(key);
    }
    this.changed();
  }
  changed() { this.dispatchEvent(new Event('change')); }

  /** The command or tool button an action string such as "atom.label OMe" refers to: { name, run(app, extra) }. */
  action(text) {
    const [id, ...rest] = text.split(' '), arg = rest.join(' ');
    const button = this.buttons.get(id), command = this.commands.get(id);
    if (button) return { id, name: button.name, run: app => app.editor.setTool(this.toolOf(button, app.editor)) };
    if (!command) return null;
    const name = typeof command.name === 'function' ? command.name(arg) : command.name;
    const icon = typeof command.icon === 'function' ? command.icon(arg) : command.icon; // the argument can pick the icon too
    const bind = fn => fn && (app => fn(app, arg)); // whether it is on, or allowed, is asked of the argument too
    return { ...command, name, icon, active: bind(command.active), enabled: bind(command.enabled), run: (app, extra) => command.run(app, arg, extra) };
  }
  /** A button's tool setting. `liveOptions` fills in what changes over time, such as the last colour used. */
  toolOf(button, editor) {
    const def = this.tools.get(button.tool.t);
    return { ...button.tool, ...def?.liveOptions?.(button.tool, editor) };
  }
  /** The first shortcut for an action, as text for a tooltip. */
  keysFor(action) {
    for (const map of Object.values(this.shortcuts)) for (const [keys, s] of map) if (s.action === action) return keys;
    return '';
  }
  /** The importer for a file name, by its extension. */
  importerFor(name) {
    const ext = name.split('.').pop().toLowerCase();
    return [...this.importers.values()].find(i => i.extensions.includes(ext)) || null;
  }
}
