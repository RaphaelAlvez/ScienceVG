// A reagent table for the reaction under an arrow.
//
// Molar weights come from the structures as drawn — nothing is guessed from a database, so a structure the program
// cannot read is left with no weight rather than a wrong one. Everything else follows from one amount per row:
// type into whichever column you actually measured (equivalents, mmol, mass, volume, or a yield for a product) and
// the rest of that row is worked out from it. The row you mark limiting sets the scale of the whole reaction.
//
// The table goes into the drawing as an ordinary table object, so it moves, scales and exports with everything
// else, and its settings ride along in its data. Select it and the Reagents tab appears, for the columns.
// A density can be looked up on PubChem, which sends the structure out of the browser and so asks first.

/** A number as a table shows it: short, but never so short that it loses the value. */
const show = (v, digits = 3) => {
  if (!Number.isFinite(v)) return '';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 10000) return v.toExponential(2);
  if (a >= 1000) return v.toFixed(0);
  if (a < 0.001) return v.toExponential(1);
  return String(+v.toPrecision(digits));
};
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

/**
 * Every column the table can show. `amount` marks the ones that can be typed into: whichever you fill in becomes
 * the one that row is worked out from. `own` ones are the reagent's own numbers, typed in and never worked out.
 */
const COLUMNS = [
  { key: 'name', title: 'Reagent', align: 'left', always: true },
  { key: 'structure', title: 'Structure', align: 'center', drawn: true },
  { key: 'formula', title: 'Formula', align: 'left', on: true },
  { key: 'cas', title: 'CAS', align: 'left', own: true },
  { key: 'mw', title: 'M (g/mol)', align: 'right', always: true },
  { key: 'equiv', title: 'Equiv.', align: 'right', on: true, amount: true },
  { key: 'mmol', title: 'mmol', align: 'right', on: true, amount: true },
  { key: 'mass', title: 'Mass (mg)', align: 'right', on: true, amount: true },
  { key: 'volume', title: 'Volume (µL)', align: 'right', on: true, amount: true },
  { key: 'density', title: 'Density (g/mL)', align: 'right', own: true },
  { key: 'conc', title: 'Stock (M)', align: 'right', own: true },
  { key: 'purity', title: 'Purity (%)', align: 'right', own: true },
  { key: 'yield', title: 'Yield (%)', align: 'right', amount: true, products: true },
];
const COLUMN = Object.fromEntries(COLUMNS.map(c => [c.key, c]));
const DEFAULT_SHOWN = COLUMNS.filter(c => c.always || c.on).map(c => c.key);
const inOrder = keys => COLUMNS.filter(c => c.always || keys.includes(c.key)).map(c => c.key);

/**
 * How much of a row there is, in mmol, worked out from the one quantity it was given. `scale` is the limiting
 * row's amount. Purity is what the bottle is, so a mass or volume of it holds that much less of the reagent.
 */
function mmolOf(row, scale) {
  const v = num(row.value);
  if (v === null) return null;
  const purity = num(row.purity), neat = purity > 0 ? purity / 100 : 1;
  switch (row.by) {
    case 'equiv': return scale === null ? null : scale * v;
    case 'mmol': return v;
    case 'mass': return row.mw ? v * neat / row.mw : null;                        // mg ÷ g/mol = mmol
    case 'volume': {
      const conc = num(row.conc);
      if (conc > 0) return v * conc / 1000;                                       // µL × mol/L = µmol
      const d = num(row.density);
      return d > 0 && row.mw ? v * d * neat / row.mw : null;                      // µL × g/mL = mg
    }
    case 'yield': return scale === null ? null : scale * (num(row.equiv) ?? 1) * v / 100;
    default: return null;
  }
}

/** Everything the table shows for one row, once the scale is known. */
function amounts(row, scale) {
  const mmol = mmolOf(row, scale);
  const purity = num(row.purity), neat = purity > 0 ? purity / 100 : 1;
  const mass = mmol !== null && row.mw ? mmol * row.mw / neat : null;             // what you weigh out, impurity and all
  const conc = num(row.conc), d = num(row.density);
  const volume = mmol === null ? null
    : conc > 0 ? mmol / conc * 1000                                               // from a stock solution
      : d > 0 && mass !== null ? mass / d : null;                                 // neat
  const theoretical = scale === null ? null : scale * (num(row.equiv) ?? 1);
  return {
    mmol, mass, volume,
    equiv: row.limiting ? 1 : scale ? (mmol === null ? null : mmol / scale) : null,
    yieldPc: row.side === 'after' && theoretical && mmol !== null ? mmol / theoretical * 100 : null,
  };
}

export default {
  id: 'reagent-table',
  name: 'Reagent table',
  version: '2.0.0',
  author: 'ScienceVG',
  description: 'Equivalents, amounts, masses, volumes and yields for the reaction an arrow points through.',

  setup(app) {
    /** The arrow to work from: the selected one, or the only one in the drawing. */
    const arrowOf = doc => {
      const picked = [...app.editor.sel].filter(id => doc.objects[id]?.type === 'arrow');
      if (picked.length === 1) return picked[0];
      const all = Object.values(doc.objects).filter(o => o.type === 'arrow');
      return all.length === 1 ? all[0].id : null;
    };

    /** A reagent table already in the drawing: the selected one, or the only one. */
    const tableIn = doc => {
      const all = Object.values(doc.objects).filter(o => o.type === 'table' && o.data?.reagents);
      const picked = all.filter(o => app.editor.sel.has(o.id));
      return picked.length === 1 ? picked[0] : all.length === 1 ? all[0] : null;
    };

    /** One row for each structure of the reaction, reactants first, with what the drawing can tell us. */
    function readReaction(doc) {
      const { reactionOf } = app.core.reaction, { formulaOf } = app.core.descriptors;
      const id = arrowOf(doc);
      if (!id) return { error: 'Select one reaction arrow first, or draw just one.' };
      const r = reactionOf(doc, id);
      if (!r || (!r.before.length && !r.after.length)) return { error: 'There is nothing before or after that arrow.' };
      const rows = [];
      const take = (items, side) => items.forEach(item => {
        const atoms = [...item.ids].filter(i => doc.atoms[i]);
        if (!atoms.length) return; // a "+" sign, not a structure
        const f = formulaOf(doc, atoms);
        rows.push({
          side, ids: atoms, name: nameOf(doc, atoms) || `${side === 'before' ? 'Reagent' : 'Product'} ${rows.length + 1}`,
          formula: f.error ? '' : f.formula, mw: f.error ? null : f.weight,
          by: 'equiv', value: '1', density: '', conc: '', purity: '', note: f.error || '',
        });
      });
      take(r.before, 'before');
      take(r.after, 'after');
      if (!rows.length) return { error: 'There are no structures around that arrow.' };
      return { rows };
    }

    /** The compound label on a structure, if it has one. */
    function nameOf(doc, atoms) {
      for (const o of Object.values(doc.objects)) {
        if (o.type !== 'text' || !o.compound) continue;
        const box = app.core.render.objectBox(o, doc);
        const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
        if (atoms.some(i => Math.hypot(doc.atoms[i].x - cx, doc.atoms[i].y - cy) < doc.style.bondLength * 3)) return o.text.trim();
      }
      return '';
    }

    /** The scale of the reaction: how much of the limiting row there is, in mmol. */
    const scaleOf = rows => {
      const lim = rows.find(r => r.limiting);
      if (!lim) return null;
      const by = lim.by === 'equiv' || lim.by === 'yield' ? 'mmol' : lim.by;
      return mmolOf({ ...lim, by }, null);
    };

    /** The rows as text, ready for a table object. */
    function layout(rows, shown) {
      const cols = COLUMNS.filter(c => shown.includes(c.key)), scale = scaleOf(rows);
      const body = rows.map(row => {
        const a = amounts(row, scale);
        const value = {
          name: row.name, formula: row.formula, mw: show(row.mw, 4),
          equiv: show(a.equiv), mmol: show(a.mmol), mass: show(a.mass, 3), volume: show(a.volume, 3),
          density: row.density, conc: row.conc, purity: row.purity,
          yield: row.side === 'after' ? show(a.yieldPc, 3) : '',
        };
        return cols.map(c => value[c.key] ?? '');
      });
      return { cols, text: [cols.map(c => c.title), ...body] };
    }

    /** Put the table in the drawing, or bring the one already there up to date. */
    function draw(rows, shown, existing) {
      const { editor, core } = app, T = core.table;
      const { cols, text } = layout(rows, shown);
      const keep = rows.map(r => ({ ...r })); // the ids are kept, so the structures can be looked up again
      const made = editor.change(doc => {
        let t = existing && doc.objects[existing];
        if (!t) {
          const arrow = doc.objects[arrowOf(doc)], c = editor.viewCentre();
          const left = arrow ? Math.min(arrow.x1, arrow.x2) - doc.style.bondLength * 2 : c.x;
          const below = arrow ? Math.max(arrow.y1, arrow.y2) + doc.style.bondLength * 2 : c.y;
          t = core.model.addObject(doc, {
            ...T.blankTable(left, below, cols.length, text.length, { size: doc.style.fontSize * 0.8 }),
            w: doc.style.lineWidth,
          });
        }
        T.fillTable(t, text);
        t.align = cols.map(c => c.align);
        t.head = 1;
        t.parts = {};
        const drawn = cols.findIndex(c => c.drawn);
        if (drawn >= 0) rows.forEach((row, i) => { // a copy of the structure as it is drawn on the page
          const ids = (row.ids || []).filter(id => doc.atoms[id]);
          if (ids.length) T.setPart(t, i + 1, drawn, core.edit.extract(doc, new Set(ids)), doc.style.bondLength * 2.2);
        });
        t.link = arrowOf(doc) || t.link || null; // the arrow it was built from: the drawing shows a line to it
        t.data = { reagents: { rows: keep, shown } };
        T.fitTable(t, (s, size) => core.render.textWidth(s, size, t.font, false, false), part => {
          if (!part) return null;
          const b = core.render.bounds(part);
          return Number.isFinite(b[0]) ? { w: Math.min(b[2] - b[0], 120), h: Math.min(b[3] - b[1], 90) } : null;
        });
        return t.id;
      });
      editor.select([made]);
      return made;
    }

    /* =================== the window =================== */
    function openWindow() {
      const { h, openDialog, toast } = app.ui, { editor } = app, doc = editor.doc;
      const found = tableIn(doc), saved = found?.data.reagents;
      const read = saved ? null : readReaction(doc);
      if (read?.error) return toast(read.error);
      const fresh = readReaction(doc); // the structures as they are now, so a lookup still has something to send
      const rows = (saved ? saved.rows : read.rows).map((r, i) => ({ ...r, ids: r.ids?.filter(id => doc.atoms[id]).length ? r.ids : fresh.rows?.[i]?.ids || [] }));
      let shown = inOrder((saved?.shown || DEFAULT_SHOWN).filter(k => COLUMN[k]));
      if (!rows.some(r => r.limiting)) { // the first reactant is limiting until told otherwise
        const first = Math.max(0, rows.findIndex(r => r.side === 'before'));
        Object.assign(rows[first], { limiting: true, by: 'mmol', value: rows[first].value || '1' });
      }

      const thead = h('thead'), body = h('tbody'), note = h('p', { className: 'hint' }), picks = h('div', { className: 'chips' });
      const typed = (row, key, text) => h('td', { className: 'n' }, h('input', {
        type: 'text', inputMode: 'decimal', value: row.by === key ? String(row.value ?? '') : text,
        className: row.by === key ? 'given' : '', spellcheck: false, autocomplete: 'off',
        'aria-label': `${COLUMN[key].title} for ${row.name}`,
        title: row.by === key ? 'The rest of this row is worked out from this box' : 'Type here to work the row out from this instead',
        onchange(e) {
          const v = e.target.value.trim();
          if (!v) return fill();
          Object.assign(row, { by: row.limiting && (key === 'equiv' || key === 'yield') ? 'mmol' : key, value: v });
          fill();
        },
      }));
      const ownCell = (row, key) => h('td', { className: 'n' }, h('input', {
        type: 'text', inputMode: 'decimal', value: String(row[key] ?? ''), spellcheck: false, autocomplete: 'off',
        'aria-label': `${COLUMN[key].title} for ${row.name}`,
        onchange: e => { row[key] = e.target.value.trim(); fill(); },
      }));

      function fill() {
        const scale = scaleOf(rows), extra = shown.filter(k => !['name', 'formula', 'mw'].includes(k));
        thead.replaceChildren(h('tr', {},
          h('th', { textContent: 'Lim.' }), h('th', { textContent: 'Reagent' }),
          ...(shown.includes('formula') ? [h('th', { textContent: 'Formula' })] : []),
          h('th', { textContent: 'M' }), ...extra.map(k => h('th', { textContent: COLUMN[k].title }))));
        body.replaceChildren(...rows.map(row => {
          const a = amounts(row, scale);
          const cells = [
            h('td', {}, row.side === 'before'
              ? h('input', {
                type: 'radio', name: 'limiting', checked: !!row.limiting, 'aria-label': `${row.name} is limiting`,
                onchange() {
                  rows.forEach(r => { r.limiting = false; });
                  row.limiting = true;
                  if (row.by === 'equiv' || row.by === 'yield') Object.assign(row, { by: 'mmol', value: show(a.mmol) || '1' });
                  fill();
                },
              })
              : h('span', { className: 'quiet', textContent: '·' })),
            h('td', {}, h('input', {
              type: 'text', value: row.name, 'aria-label': 'Name', spellcheck: false,
              onchange: e => { row.name = e.target.value.trim().slice(0, 40) || row.name; fill(); },
            })),
            ...(shown.includes('formula') ? [h('td', { className: 'f', textContent: row.formula || '—', title: row.note || '' })] : []),
            h('td', { className: 'n', textContent: show(row.mw, 4) || '—' }),
          ];
          for (const key of extra) {
            const c = COLUMN[key];
            if (c.drawn) { cells.push(h('td', { className: 'quiet', textContent: row.ids?.length ? 'as drawn' : '—', title: 'A copy of the structure goes in this cell' })); continue; }
            if (c.products && row.side !== 'after') { cells.push(h('td', {})); continue; }
            if (c.own) { cells.push(ownCell(row, key)); continue; }
            if (key === 'equiv' && row.limiting) { cells.push(h('td', { className: 'n quiet', textContent: '1' })); continue; }
            cells.push(typed(row, key, key === 'yield' ? show(a.yieldPc, 3) : show(a[key], 3)));
          }
          return h('tr', { className: row.side === 'after' ? 'product' : '' }, ...cells);
        }));
        note.textContent = scale === null
          ? 'Type an amount — mmol, a mass or a volume — in the row marked limiting.'
          : `Scale ${show(scale)} mmol. The box you typed in is the one its row is worked out from; type in another and that one takes over.`;
      }

      function drawPicks() {
        picks.replaceChildren(...COLUMNS.filter(c => !c.always).map(c => h('label', { className: 'chip' },
          h('input', {
            type: 'checkbox', checked: shown.includes(c.key),
            onchange(e) {
              shown = inOrder(e.target.checked ? [...shown, c.key] : shown.filter(k => k !== c.key));
              drawPicks();
              fill();
            },
          }),
          h('span', { textContent: c.title }))));
      }

      const dialog = h('dialog', { className: 'wide' },
        h('h2', { textContent: 'Reagent table' }),
        h('div', { className: 'tablewrap' }, h('table', { className: 'reagents' }, thead, body)),
        note,
        h('h3', { textContent: 'Columns' }), picks,
        h('div', { className: 'actions' },
          h('button', { className: 'btn', textContent: 'Density from PubChem', onclick: e => findDensities(rows, fill, e.target) }),
          h('button', { className: 'btn', textContent: 'Close', onclick: () => dialog.close() }),
          h('button', {
            className: 'btn primary', textContent: found ? 'Update the drawing' : 'Put it in the drawing',
            onclick() { draw(rows, shown, found?.id); toast(found ? 'The table was brought up to date.' : 'The table is in the drawing.'); },
          })));
      drawPicks();
      fill();
      openDialog(dialog);
    }

    /* =================== density from PubChem =================== */
    /** Looks each structure up by its exact skeleton and keeps the first density given. Asks before sending anything. */
    async function findDensities(rows, done, button) {
      const { toast } = app.ui, { doc } = app.editor;
      const { chemicalPart } = app.core.model, { toMolfile } = app.core.descriptors;
      const want = rows.filter(r => r.ids?.length && (num(r.density) === null || !r.cas));
      if (!want.length) return toast(rows.some(r => r.ids?.length)
        ? 'Every row already has a density and a CAS number.'
        : 'These rows have no structure to look up: open the window with the reaction in the drawing.');
      const REST = 'https://pubchem.ncbi.nlm.nih.gov/rest';
      const was = button.textContent;
      button.disabled = true;
      button.textContent = 'Asking PubChem…';
      let found = 0;
      const missed = [];
      try {
        for (const row of want) {
          const { part, error } = chemicalPart(doc, new Set(row.ids));
          if (error) continue;
          const cids = await fetch(`${REST}/pug/compound/sdf/cids/JSON`,
            { method: 'POST', body: new URLSearchParams({ sdf: toMolfile(part, row.name) }) }).then(r => r.ok ? r.json() : null);
          const cid = cids?.IdentifierList?.CID?.[0];
          if (!cid) { missed.push(row.name); continue; }
          const page = h => fetch(`${REST}/pug_view/data/compound/${cid}/JSON?heading=${h}`).then(r => r.ok ? r.json() : null).catch(() => null);
          const [dense, cas] = await Promise.all([page('Density'), page('CAS')]);
          const m = /(\d+(?:\.\d+)?)\s*(?:g\s*\/\s*(?:cu\s*cm|cm\s*3|cm³|cc|mL|ml))/i.exec(JSON.stringify(dense || ''));
          const n = /"String"\s*:\s*"(\d{2,7}-\d\d-\d)"/.exec(JSON.stringify(cas || ''));
          if (m) { row.density = m[1]; found++; }
          if (n && !row.cas) row.cas = n[1];
          if (!m && !n) missed.push(row.name);
        }
      } catch (e) {
        toast(e.declined ? 'Nothing was sent to PubChem.' : `PubChem could not be reached: ${e.message}`);
        return;
      } finally {
        button.disabled = false;
        button.textContent = was;
        done();
      }
      toast(found ? `Found ${found} on PubChem${missed.length ? `; nothing for ${missed.join(', ')}` : ''}.`
        : `PubChem knew nothing about ${missed.join(', ') || 'these'}.`);
    }

    /* =================== commands and the tab =================== */
    app.addCommand({
      id: 'reagent-table.show', name: 'Reagent table', icon: 'grid',
      description: 'Work out equivalents, amounts, masses, volumes and yields for a reaction.',
      run: () => openWindow(),
    });
    app.addCommand({
      id: 'reagent-table.edit', name: 'Edit entries', icon: 'text',
      enabled: () => !!tableIn(app.editor.doc), run: () => openWindow(),
    });
    /** Turn one column on or off on the table in the drawing. */
    const toggle = key => {
      const t = tableIn(app.editor.doc);
      if (!t) return false;
      const had = t.data.reagents.shown.includes(key);
      draw(t.data.reagents.rows.map(r => ({ ...r })),
        inOrder(had ? t.data.reagents.shown.filter(k => k !== key) : [...t.data.reagents.shown, key]), t.id);
      return true;
    };
    app.addCommand({
      id: 'reagent-table.columns', name: 'Add column', icon: 'col-add',
      description: 'Which columns the table shows.',
      enabled: () => !!tableIn(app.editor.doc),
      run(_, __, extra) {
        const t = tableIn(app.editor.doc);
        if (!t) return false;
        const shown = t.data.reagents.shown;
        app.ui.popup(extra?.el || document.body,
          ...COLUMNS.filter(c => !c.always).map(c => app.ui.h('button', {
            className: shown.includes(c.key) ? 'on' : '', role: 'menuitemcheckbox',
            'aria-checked': shown.includes(c.key) ? 'true' : 'false',
            textContent: `${shown.includes(c.key) ? '✓ ' : '   '}${c.title}`,
            onclick: () => toggle(c.key),
          })));
      },
    });
    /** The arrow picked out in the drawing, when one is. */
    const arrowPicked = () => {
      const { doc, sel } = app.editor;
      return [...sel].filter(id => doc.objects[id]?.type === 'arrow').length === 1;
    };
    app.addCommand({
      id: 'reagent-table.add', name: 'Add table', icon: 'table',
      description: 'Build a reagent table for the reaction this arrow points through.',
      enabled: () => arrowPicked(), run: () => openWindow(),
    });
    app.addTab({
      id: 'reagent-table.tab', name: 'Reaction',
      when: () => !!tableIn(app.editor.doc) || arrowPicked(),
      groups: [{ title: 'Reagents', items: () => (tableIn(app.editor.doc) ? ['reagent-table.edit', 'reagent-table.columns'] : ['reagent-table.add']) }],
    });
  },
};
