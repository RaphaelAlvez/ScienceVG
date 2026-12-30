// Registers everything that comes with the program, in the same way plugins do it.
import { addAbbreviations } from '../core/abbreviations.js';
import { commands } from './commands.js';
import { pictureCommands } from './picture-commands.js';
import { toSmiles, toMolfile, toMolfileV3000, formulaOf } from '../core/descriptors.js';

/** Descriptors in the Copy as menu. */
const DESCRIPTORS = [
  { id: 'smiles', name: 'SMILES', text: (app, part) => toSmiles(part) },
  { id: 'molfile', name: 'Molfile (V2000)', text: (app, part) => toMolfile(part, app.files.name) },
  { id: 'molfile3', name: 'Molfile (V3000)', text: (app, part) => toMolfileV3000(part, app.files.name) },
  { id: 'formula', name: 'Molecular formula', text: (app, part) => formulaOf(part).formula },
  { id: 'weight', name: 'Molecular weight', text: (app, part) => formulaOf(part).weight.toFixed(2) },
  { id: 'exact', name: 'Exact mass', text: (app, part) => formulaOf(part).exact.toFixed(4) },
];

export function registerBuiltins(registry, { tools, importers, abbreviations }, shortcuts) {
  const api = registry.for('built-in');
  tools.forEach(api.addTool);
  commands.forEach(api.addCommand);
  pictureCommands.forEach(api.addCommand);
  DESCRIPTORS.forEach(api.addDescriptor);
  for (const format of importers) {
    if (format.read) api.addImporter(format);
    if (format.write) api.addExporter(format);
  }
  addAbbreviations(abbreviations);
  for (const [where, keys] of Object.entries(shortcuts)) {
    for (const [key, action] of Object.entries(keys)) api.addShortcut(key, action, where);
  }
}
