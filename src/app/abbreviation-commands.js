// Expanding labels into structures and shortening structures into labels, with the messages the user sees.
import { parseLabel, hillText } from '../core/chem.js';
import { addAbbreviation, getAbbreviation, expandAtom, selectedFragment, findAbbreviation, contractAtoms, fragmentToSmiles } from '../core/abbreviations.js';
import { smilesFormula } from '../core/smiles.js';
import { storage } from './storage.js';

const KEY = 'sciencevg.abbreviations';

/* =================== the user's own abbreviations, kept in this browser =================== */
export const ownAbbreviations = () => storage.getJSON(KEY) || [];
export function loadOwnAbbreviations() {
  for (const a of ownAbbreviations()) if (!getAbbreviation(a.name)) try { addAbbreviation(a, 'yours'); } catch (e) { console.warn(e.message); }
}
export function forgetAbbreviation(name) { storage.setJSON(KEY, ownAbbreviations().filter(a => a.name !== name)); }

/* =================== commands =================== */
/** Replace the selected labels, or the one under the pointer, by their structures. */
export function expand(app) {
  const { editor, ui } = app;
  const { atoms } = editor.targets(), labels = atoms.filter(id => editor.doc.atoms[id].label);
  if (!labels.length) return ui.toast('Select or point at a label such as Boc, then expand it.');
  const unknown = [], made = [];
  editor.change(doc => {
    for (const id of labels) {
      const { label } = doc.atoms[id], ids = expandAtom(doc, id);
      if (ids) made.push(...ids); else unknown.push(label);
    }
  });
  if (made.length) { editor.setTool({ t: 'select' }); editor.select(made); editor.select(editor.full()); } // stays selected, ready to be shortened again
  if (unknown.length) ui.toast(`No structure is known for ${[...new Set(unknown)].join(', ')}.`);
}

/** Replace the selected part of a molecule by a label. */
export async function contract(app) {
  const { editor, ui } = app, part = selectedFragment(editor.doc, editor.full());
  if (part.error) return ui.toast(part.error);
  const known = findAbbreviation(part.graph);
  if (known) return apply(app, part, known);

  const smiles = fragmentToSmiles(part.graph), before = editor.doc;
  const answer = await ui.ask({
    title: 'New abbreviation',
    text: `There is no abbreviation for this part (${hillText(smilesFormula(smiles))}) yet. Give it one, and it can be reused in other drawings.`,
    fields: [{ id: 'name', label: 'Short label', required: true, maxLength: 15 }, { id: 'title', label: 'Full name' }],
    action: 'Save and shorten',
    check: ({ name }) => nameProblem(name, smiles),
  });
  if (!answer || editor.doc !== before) return;
  const entry = { name: answer.name, title: answer.title || answer.name, category: 'Yours', smiles };
  const item = addAbbreviation(entry, 'yours');
  storage.setJSON(KEY, [...ownAbbreviations().filter(a => a.name !== entry.name), entry]);
  apply(app, part, item);
}

function apply({ editor }, part, item) {
  const ids = [...editor.full()].filter(id => editor.doc.atoms[id]);
  // Someone else's copy may not know your own abbreviations, so those carry their structure with them.
  editor.change(doc => contractAtoms(doc, ids, part.root, item.name, item.source === 'built-in' ? null : item.smiles));
  editor.setTool({ t: 'select' });
  editor.select([part.root]);
}

/** Why a name cannot be used, or null. A label must never mean two different things. */
function nameProblem(name, smiles) {
  if (!/^[A-Za-z][A-Za-z0-9-]{0,14}$/.test(name)) return 'Use letters, digits and hyphens, starting with a letter.';
  if (getAbbreviation(name)) return `${name} is already used for ${getAbbreviation(name).title}.`;
  const reading = parseLabel(name);
  if (!reading.ok) return null;
  if (!reading.f) return `${name} already stands for a variable group.`;
  return hillText(reading.f) === hillText(smilesFormula(smiles)) ? null : `${name} already reads as ${hillText(reading.f)}.`;
}
