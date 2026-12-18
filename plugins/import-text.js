// Import a structure written as text: SMILES (read here, nothing is sent anywhere), a Molfile or SD file, or a name,
// CAS number or InChI (looked up on PubChem, https://pubchem.ncbi.nlm.nih.gov, which gets what you typed).
// SMILES with several molecules (separated by dots) or several lines give several structures side by side.

const REST = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const ICON = '<path d="M4 6h9M4 10h7M4 14h5"/><path d="M15 9l5 3-5 3z"/><path d="M4 19h16"/>';

/** What a text most likely is: 'molfile', 'inchi', 'smiles' or 'name'. */
export function guessFormat(text) {
  const t = text.trim();
  if (/M {2}END|V2000|V3000/.test(t)) return 'molfile';
  if (/^InChI=/i.test(t)) return 'inchi';
  if (/^\d{2,7}-\d{2}-\d$/.test(t)) return 'name'; // a CAS number
  if (/\s/.test(t.split('\n')[0].trim()) || /[a-z]{4,}/.test(t.replace(/Cl|Br|\[[^\]]*\]/g, ''))) return 'name'; // words, not atoms
  return 'smiles';
}

/** A drawing of SMILES text, laid out with regular rings and zig-zag chains; molecules side by side. */
export function smilesDoc(app, text) {
  const { model, smiles, abbreviations, edit } = app.core;
  const doc = model.newDoc(), L = doc.style.bondLength;
  let x = 0;
  for (const part of text.split(/[\s.]+/).filter(Boolean)) {
    const graph = smiles.parseSmiles(part);
    const tmp = model.newDoc(), start = model.addAtom(tmp, 0, 0);
    abbreviations.drawFragment(tmp, { ...graph, root: 0 }, start, 0);
    const ids = new Set(Object.keys(tmp.atoms));
    if (Object.keys(tmp.bonds).length) edit.cleanUp(tmp, ids, {});
    const xs = Object.values(tmp.atoms).map(a => a.x), left = Math.min(...xs), right = Math.max(...xs);
    const ys = Object.values(tmp.atoms).map(a => a.y), mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    edit.insert(doc, tmp, x - left, -mid);
    x += right - left + L * 2;
  }
  return model.normalize(doc);
}

async function fromPubChem(app, text, kind) {
  const url = kind === 'inchi' ? `${REST}/compound/inchi/SDF?record_type=2d` : `${REST}/compound/name/${encodeURIComponent(text)}/SDF?record_type=2d`;
  const r = await fetch(url, kind === 'inchi' ? { method: 'POST', body: new URLSearchParams({ inchi: text }) } : undefined);
  if (!r.ok) throw new Error(r.status === 404 ? `PubChem does not know "${text}".` : `PubChem did not answer (${r.status}).`);
  return readMolfile(app, new Uint8Array(await r.arrayBuffer()));
}

async function readMolfile(app, bytes) {
  const { doc } = await app.registry.importers.get('molfile').read(bytes);
  for (const hyd of Object.values(doc.atoms)) { // plain hydrogens on other atoms stay implied
    if (hyd.el !== 'H' || hyd.label || hyd.charge || hyd.isotope) continue;
    const bonds = Object.values(doc.bonds).filter(b => b.a === hyd.id || b.b === hyd.id);
    if (bonds.length !== 1 || bonds[0].order !== 1 || bonds[0].type !== 'plain') continue;
    delete doc.bonds[bonds[0].id];
    delete doc.atoms[hyd.id];
  }
  return app.core.model.normalize(doc);
}

export default {
  id: 'import-text',
  name: 'Import from text',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Draws a structure from SMILES (read in the browser), a Molfile, or a name, CAS number or InChI (looked up on PubChem, which gets what you type).',

  setup(app) {
    app.addCommand({ id: 'import-text.open', name: 'From SMILES…', icon: ICON, run: () => openWindow(app) });
  },
};

function openWindow(app) {
  const { ui } = app, h = ui.h;
  const text = h('textarea', { rows: 5, spellcheck: false, placeholder: 'CC(=O)Oc1ccccc1C(=O)O\nor a Molfile, an InChI, a name or a CAS number', style: 'width:100%;font-family:Consolas,monospace' });
  const format = h('select', {},
    ...[['auto', 'Find out'], ['smiles', 'SMILES'], ['molfile', 'Molfile or SD file'], ['inchi', 'InChI (PubChem)'], ['name', 'Name or CAS number (PubChem)']].map(([value, label]) => h('option', { value, textContent: label })));
  const status = h('p', { className: 'note-text', ariaLive: 'polite' });
  const go = h('button', { className: 'btn primary', textContent: 'Draw' });
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: 'Import from text' }),
    text,
    ui.field('Format', format),
    h('p', { className: 'note-text', textContent: 'SMILES and Molfiles are read here. Names, CAS numbers and InChI are looked up on PubChem, which gets what you typed.' }),
    status,
    h('div', { className: 'actions' }, h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }), go));
  go.onclick = async () => {
    const value = text.value.trim();
    if (!value) return void (status.textContent = 'Type or paste something first.');
    const kind = format.value === 'auto' ? guessFormat(value) : format.value;
    go.disabled = true;
    status.textContent = kind === 'name' || kind === 'inchi' ? 'Looking it up on PubChem…' : '';
    try {
      const doc = kind === 'smiles' ? smilesDoc(app, value)
        : kind === 'molfile' ? await readMolfile(app, new TextEncoder().encode(value))
          : await fromPubChem(app, value, kind);
      app.files.place(doc);
      dialog.close();
    } catch (e) {
      status.textContent = e.message;
    } finally { go.disabled = false; }
  };
  ui.openDialog(dialog);
  setTimeout(() => text.focus(), 0);
}
