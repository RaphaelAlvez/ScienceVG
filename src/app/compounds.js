// What compound labels show that the core cannot work out by itself: an IUPAC name, asked of PubChem when the
// PubChem plugin is on. Answers are kept, so a label asks once for each structure.
import { compoundText } from '../core/compounds.js';
import { chemicalPart, toSmiles } from '../core/descriptors.js';

export function compoundTextFor(app) {
  const known = new Map(); // SMILES -> name, or a promise while PubChem is asked
  return (doc, ids, kind) => {
    const sure = compoundText(doc, ids, kind);
    if (sure !== null || kind !== 'iupac') return sure;
    const { part, error } = chemicalPart(doc, ids);
    if (error) return 'No IUPAC name: ' + error;
    const smiles = toSmiles(part), have = known.get(smiles);
    if (typeof have === 'string') return have;
    if (have) return 'Asking PubChem for the IUPAC name…';
    const lookup = app.registry.descriptors.get('pubchem.IUPACName');
    if (!lookup) return 'IUPAC name: turn on the PubChem plugin';
    known.set(smiles, Promise.resolve(lookup.text(app, part))
      .then(name => name, e => `No IUPAC name (${e.message || e})`)
      .then(name => { known.set(smiles, name); refreshLabels(app.editor); }));
    return 'Asking PubChem for the IUPAC name…';
  };
}

/** Write answers that came in into the labels, without an undo step of their own. */
function refreshLabels(editor) {
  if (!Object.values(editor.doc.objects).some(o => o.compound?.kind === 'iupac')) return;
  editor.applyCompounds();
}
