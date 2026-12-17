// Registers everything that comes with the program, in the same way plugins do it.
import { addAbbreviations } from '../core/abbreviations.js';
import { commands } from './commands.js';

export function registerBuiltins(registry, { tools, importers, abbreviations }, shortcuts) {
  const api = registry.for('built-in');
  tools.forEach(api.addTool);
  commands.forEach(api.addCommand);
  for (const format of importers) {
    if (format.read) api.addImporter(format);
    if (format.write) api.addExporter(format);
  }
  addAbbreviations(abbreviations);
  for (const [where, keys] of Object.entries(shortcuts)) {
    for (const [key, action] of Object.entries(keys)) api.addShortcut(key, action, where);
  }
}
