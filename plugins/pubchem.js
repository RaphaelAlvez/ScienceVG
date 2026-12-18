// PubChem: look up a compound by name, CAS number or the structure in the drawing, and show a card with its main data.
//
// The data comes from PubChem (National Center for Biotechnology Information, US National Library of Medicine),
// https://pubchem.ncbi.nlm.nih.gov, through its public PUG REST and PUG View interfaces. What you search for is sent there.
// Measured values (boiling and melting point, density) are taken from the experimental properties PubChem collects
// from its sources; when there are several, the first one written plainly in °C or g/mL is used.

const REST = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const VIEW = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound';
const PAGE = cid => `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`;

/* =================== reading PubChem's answers =================== */
/** A CAS registry number among synonyms, with its check digit right. */
export function casNumber(synonyms) {
  for (const s of synonyms || []) {
    const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(s.trim());
    if (!m) continue;
    const digits = (m[1] + m[2]).split('').reverse();
    if (digits.reduce((sum, d, i) => sum + d * (i + 1), 0) % 10 === +m[3]) return s.trim();
  }
  return null;
}

/** Every text value in a PUG View answer, in order. */
export function viewValues(json) {
  const out = [];
  const walk = x => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    if (x.Value) {
      const v = x.Value, text = (v.StringWithMarkup || []).map(m => m.String).join(' ');
      out.push(text || (v.Number ? `${v.Number.join(', ')} ${v.Unit || ''}`.trim() : ''));
    }
    for (const [k, y] of Object.entries(x)) if (k !== 'Value') walk(y);
  };
  walk(json);
  return out.filter(Boolean);
}

const round = (v, places = 1) => String(+v.toFixed(places));
/** A temperature in °C from texts such as "56.08 °C", "56.00 to 57.00 °C. @ 760.00 mm Hg" or "133 °F at 760 mmHg". */
export function pickTemperature(values) {
  for (const v of values) { // a plain value in °C first
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*°\s*C\b/.exec(v);
    if (m) return `${m[1]} °C`;
  }
  for (const v of values) { // then a range or a value with a note
    const m = /(-?\d+(?:\.\d+)?)(?:\s*(?:to|-|–)\s*(-?\d+(?:\.\d+)?))?\s*°\s*C\b/.exec(v);
    if (m) return m[2] ? `${round(+m[1], 2)}–${round(+m[2], 2)} °C` : `${m[1]} °C`;
  }
  for (const v of values) { // last, a value in °F
    const m = /(-?\d+(?:\.\d+)?)\s*°\s*F\b/.exec(v);
    if (m) return `${round((+m[1] - 32) * 5 / 9)} °C`;
  }
  return null;
}
/** A density in g/mL from texts such as "0.7845 g/cu cm at 20 °C" or "1.049 g/mL". */
export function pickDensity(values) {
  for (const v of values) {
    const m = /(\d+(?:\.\d+)?)\s*(?:g\s*\/\s*(?:cu\s*cm|cm\s*3|cm³|cc|mL|ml))(.*)$/i.exec(v);
    if (m) {
      const at = /at\s+(-?\d+(?:\.\d+)?)\s*°\s*C/i.exec(m[2]);
      return `${m[1]} g/mL${at ? ` (${at[1]} °C)` : ''}`;
    }
  }
  return null;
}

async function json(url, init) {
  let response;
  try { response = await fetch(url, init); } catch (e) { throw e.declined ? e : new Error('PubChem could not be reached. Check the internet connection.'); }
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(response.status === 503 ? 'PubChem is busy. Try again in a moment.' : `PubChem answered with an error (${response.status}).`);
  return response.json();
}

/** Look up compound ids by name (or CAS number), or by a Molfile of a structure. */
async function findCids({ name, molfile }) {
  const answer = name
    ? await json(`${REST}/compound/name/${encodeURIComponent(name)}/cids/JSON`)
    : await json(`${REST}/compound/sdf/cids/JSON`, { method: 'POST', body: new URLSearchParams({ sdf: molfile }) });
  return (answer?.IdentifierList?.CID || []).filter(Boolean);
}

/** The card's data for one compound. Measured values that are missing are null. */
export async function compoundCard(cid) {
  const props = await json(`${REST}/compound/cid/${cid}/property/Title,MolecularFormula,MolecularWeight,IUPACName/JSON`);
  const p = props?.PropertyTable?.Properties?.[0];
  if (!p) throw new Error('PubChem has no data for this compound.');
  const view = heading => json(`${VIEW}/${cid}/JSON?heading=${encodeURIComponent(heading)}`).then(viewValues).catch(() => []);
  const [synonyms, boiling, melting, density] = await Promise.all([
    json(`${REST}/compound/cid/${cid}/synonyms/JSON`).then(j => j?.InformationList?.Information?.[0]?.Synonym || []).catch(() => []),
    view('Boiling Point'), view('Melting Point'), view('Density'),
  ]);
  return {
    cid, name: p.Title || p.IUPACName || `CID ${cid}`, iupac: p.IUPACName || null, cas: casNumber(synonyms),
    formula: p.MolecularFormula, weight: p.MolecularWeight != null ? (+p.MolecularWeight).toFixed(2) : null,
    boiling: pickTemperature(boiling), melting: pickTemperature(melting), density: pickDensity(density),
  };
}

/** The lines of a card, as label and value. */
export const cardLines = c => [
  ['CAS', c.cas], ['Formula', c.formula], ['Molar Weight', c.weight && `${c.weight} g/mol`],
  ['Boiling Point', c.boiling], ['Melting Point', c.melting], ['Density', c.density],
];

/* =================== the structure in the drawing, as a Molfile =================== */
/**
 * A V2000 Molfile of the selected structure, or of the whole drawing. Throws when a label is a group such as OMe.
 * `chargeOf(atom)` gives an atom's charge, also one written in its label.
 */
export function molfileOf(doc, ids, chargeOf) {
  const atoms = Object.values(doc.atoms).filter(a => !ids || ids.has(a.id));
  if (!atoms.length) throw new Error('Draw or select a structure first.');
  const index = new Map(atoms.map((a, i) => [a.id, i + 1]));
  const bonds = Object.values(doc.bonds).filter(b => index.has(b.a) && index.has(b.b));
  const charges = [], L = doc.style.bondLength;
  const lines = atoms.map((a, i) => {
    const el = a.el, q = chargeOf(a) || 0;
    if (el === '*') throw new Error(`"${a.label}" is a group. Expand it first (right-click it, then Expand) so PubChem can read the structure.`);
    if (q) charges.push(`${String(i + 1).padStart(4)}${String(q).padStart(4)}`);
    return `${(a.x / L * 1.5).toFixed(4).padStart(10)}${(-a.y / L * 1.5).toFixed(4).padStart(10)}    0.0000 ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`;
  });
  const order = b => (b.type === 'plain' || b.type === 'wedge' || b.type === 'hash' || b.type === 'bold' || b.type === 'hollow' || b.type === 'wavy' ? Math.min(3, b.order) : 1);
  return ['', '  ScienceVG', '', `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...lines,
    ...bonds.map(b => `${String(index.get(b.a)).padStart(3)}${String(index.get(b.b)).padStart(3)}${String(order(b)).padStart(3)}  0`),
    ...(charges.length ? [`M  CHG${String(charges.length).padStart(3)}${charges.join('')}`] : []), 'M  END', '$$$$'].join('\n');
}

/**
 * PubChem's 2D structures draw every hydrogen. Take away the plain ones, as structures are usually drawn: ScienceVG
 * works them out again, and writes them in labels such as OH. Hydrogens with a charge, an isotope or a wedge stay.
 */
export function withoutHydrogens(doc) {
  for (const h of Object.values(doc.atoms)) {
    if (h.el !== 'H' || h.label || h.charge || h.isotope) continue;
    const bonds = Object.values(doc.bonds).filter(b => b.a === h.id || b.b === h.id);
    if (bonds.length !== 1 || bonds[0].order !== 1 || bonds[0].type !== 'plain') continue;
    const other = doc.atoms[bonds[0].a === h.id ? bonds[0].b : bonds[0].a];
    if (other.el === 'H') continue; // H2
    delete doc.bonds[bonds[0].id];
    delete doc.atoms[h.id];
  }
  return toBondLength(doc);
}

/** Scale the drawing so its median bond has the style's bond length (the bonds to H, which are drawn short, are gone now). */
export function toBondLength(doc) {
  const lengths = Object.values(doc.bonds).map(b => Math.hypot(doc.atoms[b.a].x - doc.atoms[b.b].x, doc.atoms[b.a].y - doc.atoms[b.b].y)).filter(d => d > 1e-6).sort((p, q) => p - q);
  if (!lengths.length) return doc;
  const k = doc.style.bondLength / lengths[lengths.length >> 1];
  for (const a of Object.values(doc.atoms)) { a.x *= k; a.y *= k; }
  return doc;
}

/** One property (InChI, InChIKey, IUPACName) of the compounds of a SMILES, as PubChem has them. */
export async function fromPubChem(smiles, key) {
  const out = [];
  for (const one of smiles.split('.')) {
    const r = await fetch(`${REST}/compound/smiles/property/${key}/JSON`, { method: 'POST', body: new URLSearchParams({ smiles: one }) });
    const value = r.ok ? (await r.json())?.PropertyTable?.Properties?.[0]?.[key] : null;
    if (!value) throw new Error(`PubChem does not know ${smiles.includes('.') ? 'one of these compounds' : 'this compound'}, so it has no ${key === 'IUPACName' ? 'IUPAC name' : key} for it.`);
    out.push(value);
  }
  return out.join(key === 'IUPACName' ? '; ' : '\n');
}

/* =================== the plugin =================== */
const ICON = '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20"/><path d="M8 8.5h4M8 11.5h3"/>';

export default {
  id: 'pubchem',
  name: 'PubChem lookup',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Looks up a compound on PubChem by name, CAS number or drawn structure, and shows its formula, weight, boiling and melting point and density. Searches are sent to PubChem.',

  setup(app) {
    app.addCommand({ id: 'pubchem.lookup', name: 'PubChem', icon: ICON, run: () => openWindow(app) });
    // InChI, InChIKey and the IUPAC name of a drawn structure, as PubChem knows them (the SMILES is sent there)
    for (const [key, name] of [['InChI', 'InChI'], ['InChIKey', 'InChIKey'], ['IUPACName', 'IUPAC name']]) {
      app.addDescriptor({ id: 'pubchem.' + key, name: `${name} (from PubChem)`, text: (app, part) => fromPubChem(app.core.descriptors.toSmiles(part), key) });
    }
  },
};

function openWindow(app) {
  const { ui, editor, core } = app, h = ui.h;
  const query = h('input', { type: 'search', placeholder: 'Name or CAS number, such as acetone or 67-64-1', autocomplete: 'off', spellcheck: false });
  const card = h('div', { className: 'pc-card', ariaLive: 'polite' }), status = h('p', { className: 'note-text' });
  let current = null, busy = false;

  async function search(what) {
    if (busy) return;
    busy = true;
    current = null;
    status.textContent = 'Looking it up on PubChem…';
    card.replaceChildren();
    buttons.forEach(b => { b.disabled = true; });
    try {
      const cids = await findCids(what);
      if (!cids.length) throw new Error(what.name ? `PubChem has no compound called "${what.name}".` : 'PubChem does not know this structure.');
      current = await compoundCard(cids[0]);
      showCard(current, cids.length);
      status.textContent = '';
    } catch (e) { status.textContent = e.message; }
    busy = false;
    buttons.forEach(b => { b.disabled = !current; });
  }
  function showCard(c, matches) {
    const formula = h('span', {});
    formula.innerHTML = (c.formula || '').replace(/(\d+)/g, '<sub>$1</sub>');
    card.replaceChildren(
      h('img', { className: 'pc-picture', alt: `Structure of ${c.name}`, src: `${REST}/compound/cid/${c.cid}/PNG?image_size=300x300` }),
      h('div', { className: 'pc-data' },
        h('h3', { textContent: c.name }),
        c.iupac && c.iupac.toLowerCase() !== c.name.toLowerCase() ? h('p', { className: 'pc-iupac', textContent: c.iupac }) : null,
        h('dl', {}, ...cardLines(c).flatMap(([label, value]) => [h('dt', { textContent: label }), label === 'Formula' && value ? h('dd', {}, formula) : h('dd', { textContent: value || '—', className: value ? '' : 'pc-none' })])),
        h('p', { className: 'note-text' }, 'Source: ', h('a', { href: PAGE(c.cid), target: '_blank', rel: 'noopener', textContent: `PubChem CID ${c.cid}` }),
          matches > 1 ? ` · the first of ${matches} matches` : '')));
  }

  /** The card as a caption in the drawing, with the formula's numbers lowered. */
  function insertCard() {
    const c = current, lines = [`\\b{${c.name}}`, ...cardLines(c).filter(([, v]) => v).map(([label, v]) => `${label}: ${label === 'Formula' ? v.replace(/(\d+)/g, '_{$1}') : v}`)];
    const at = editor.viewCentre(), id = editor.change(doc => core.model.addObject(doc, { type: 'text', text: lines.join('\n'), x: at.x, y: at.y, size: 9, font: 'Arial', align: 'left', chem: false, color: '#000000' }).id);
    editor.setTool({ t: 'select' });
    editor.select([id]);
    dialog.close();
  }
  /** The structure from PubChem, with its 2D layout, as an editable drawing. */
  async function insertStructure() {
    try {
      const r = await fetch(`${REST}/compound/cid/${current.cid}/SDF?record_type=2d`);
      if (!r.ok) throw new Error('PubChem has no 2D structure for this compound.');
      const { doc } = await app.registry.importers.get('molfile').read(new Uint8Array(await r.arrayBuffer()));
      app.files.place(core.model.normalize(withoutHydrogens(doc)));
      dialog.close();
    } catch (e) { status.textContent = e.declined || e.message.startsWith('PubChem') ? e.message : 'The structure could not be read: ' + e.message; }
  }
  async function copyCard() {
    const text = [current.name, ...cardLines(current).filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`)].join('\n');
    try { await navigator.clipboard.writeText(text); ui.toast('Copied.'); } catch { ui.toast('The browser did not allow copying.'); }
  }

  const fromDrawing = h('button', { className: 'btn', textContent: 'Use the drawn structure', title: 'Look up the selected structure, or the whole drawing', onclick() {
    try { search({ molfile: molfileOf(editor.doc, editor.sel.size ? editor.full() : null, core.render.chargeOf) }); } catch (e) { status.textContent = e.message; }
  } });
  const buttons = [
    h('button', { className: 'btn', textContent: 'Copy as text', onclick: copyCard }),
    h('button', { className: 'btn', textContent: 'Add card to drawing', onclick: insertCard }),
    h('button', { className: 'btn', textContent: 'Add structure', onclick: insertStructure }),
  ];
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: 'PubChem' }),
    h('form', { className: 'pc-search', onsubmit: e => { e.preventDefault(); const name = query.value.trim(); if (name) search({ name }); } },
      query, h('button', { className: 'btn primary', type: 'submit', textContent: 'Search' }), fromDrawing),
    status, card,
    h('p', { className: 'note-text', textContent: 'What you search for is sent to PubChem (US National Library of Medicine).' }),
    h('div', { className: 'actions' }, ...buttons, h('button', { className: 'btn', textContent: 'Close', onclick: () => dialog.close() })));
  buttons.forEach(b => { b.disabled = true; });
  if (!document.querySelector('#pubchem-style')) document.head.append(h('style', { id: 'pubchem-style', textContent: STYLE }));
  ui.openDialog(dialog);
  // start with the selected caption's text, or the structure, when there is one
  const caption = editor.selected('objects').find(o => o.type === 'text');
  if (caption) { query.value = caption.text.replace(/\\[a-z]+\{|[{}_^]/g, '').split('\n')[0].trim(); search({ name: query.value }); }
  query.focus();
}

const STYLE = `
.pc-search { display: flex; gap: 8px; } .pc-search input { flex: 1; }
.pc-card { display: flex; gap: 18px; align-items: flex-start; margin-top: 6px; }
.pc-card:empty { display: none; }
.pc-picture { width: 170px; height: 170px; object-fit: contain; border: 1px solid #dfe6e6; border-radius: 8px; background: #fff; flex: none; }
.pc-data { flex: 1; min-width: 0; }
.pc-data h3 { margin: 0 0 2px; font-size: 18px; }
.pc-iupac { margin: 0 0 8px; color: #666; font-size: 12px; overflow-wrap: anywhere; }
.pc-data dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 14px; margin: 8px 0; font-size: 13px; }
.pc-data dt { color: #555; } .pc-data dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; } .pc-data dd.pc-none { color: #aaa; font-weight: 400; }
`;
