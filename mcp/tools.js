// The tools an assistant gets: what they are called, what they take (as JSON Schema) and what they do.
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { inBrowser } from './browser.js';

const LARGEST = 25e6; // bytes of a file to open

/** Where file names without a folder go: SCIENCEVG_FOLDER, the project the assistant works in, or ScienceVG in the home folder. */
export const folder = (env = process.env) => env.SCIENCEVG_FOLDER || env.CLAUDE_PROJECT_DIR || join(homedir(), 'ScienceVG');
const pathOf = file => isAbsolute(file) ? file : resolve(folder(), file.replace(/^~(?=[\\/])/, homedir()));
const typeOf = file => extname(file).slice(1).toLowerCase();

/* =================== what they take =================== */
const text = description => ({ type: 'string', description });
const FILES = {
  files: {
    type: 'array', items: { type: 'string' },
    description: `Where to save, such as ["scheme.svg"]. The ending decides the format: svg (opens again in ScienceVG as an editable drawing, and works in Word, Illustrator and browsers; prefer this), png, cdxml, mol, rxn (one reaction) or pptx. Several files may be given. Leave out to only look at the result. A name without a folder goes to the user's working folder.`,
  },
  overwrite: { type: 'boolean', description: 'Replace files that already exist. Without it, they are left alone and you get an error.' },
  transparent: { type: 'boolean', description: 'No white background in svg and png files.' },
  dpi: { type: 'number', minimum: 72, maximum: 1200, description: 'Resolution of png files. Default 300.' },
};
const OPEN = {
  file: text('Path of the file: svg made by ScienceVG, cdxml, cdx, mol, sdf, rxn, or a docx or pptx with ScienceVG drawings in it.'),
  drawing: { type: 'integer', minimum: 1, description: 'Which drawing, when the file has several. Default 1.' },
};
const STYLE = { type: 'string', enum: ['ACS Document 1996', 'Report', 'Presentation'], description: 'Drawing style: "ACS Document 1996" (default, the size journals ask for), "Report" (larger) or "Presentation" (large, thick lines, for slides).' };

export const tools = [
  {
    name: 'draw_figure',
    title: 'Draw a chemistry figure',
    description: `Draw molecules, reaction schemes, mechanisms and compound tables as publication-quality vector figures with ScienceVG. You get a picture back to check, plus the formula and mass of every structure; compare those with what you meant.

The figure is a list of items, laid out from left to right on one line. Structures are given as SMILES, and stereochemistry (@, @@, /, \\) is drawn as wedges and E/Z double bonds.

Number an atom in the SMILES, as in [CH3:1] or [*:1], to refer to it: "atoms" gives numbered atoms a label, colour or lone pairs, and "curved_arrows" run between them. [*:1] with a label is how to draw groups such as Ph, Boc, CO2Me, OTBS, R or [Pd]: {"smiles": "[*:1]c1ccccc1", "atoms": {"1": {"label": "CO2Me"}}}. A bare * is drawn as a wavy attachment line. Remember that a numbered atom in brackets needs its hydrogens written: [CH2:1], [OH:2].

Example, a coupling: {"items": [{"smiles": "Brc1ccccc1", "label": "1"}, {"plus": true}, {"smiles": "OB(O)c1ccccc1", "label": "2"}, {"arrow": "forward", "above": "Pd(PPh3)4, K2CO3", "below": "dioxane/H2O, 90 °C"}, {"smiles": "c1ccccc1-c1ccccc1", "label": "3, 92%"}], "files": ["coupling.svg"]}

Example, a mechanism step: {"items": [{"smiles": "[OH-:1]"}, {"smiles": "[CH3:2][Br:3]"}, {"arrow": "forward"}, {"smiles": "CO"}, {"plus": true}, {"smiles": "[Br-]"}], "atoms": {"1": {"lone_pairs": 3}}, "curved_arrows": [{"from": "1", "to": "2"}, {"from": "2-3", "to": "3"}]}

Look at the picture before you call it done. For changes that this description cannot express, save an svg and use edit_drawing on it.`,
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array', minItems: 1,
          description: 'What is in the figure, in reading order. Each item is one of: a structure (smiles), an arrow, a plus sign (plus), free text (text), or the start of a new line (new_row).',
          items: {
            type: 'object', additionalProperties: false,
            properties: {
              smiles: text('A structure. Parts separated by dots, such as salts, are drawn side by side.'),
              label: text('With smiles: text centred under the structure, such as "3a" or "3a\\n92% yield". \\b{...} is bold, \\i{...} italic, _{...} subscript, ^{...} superscript.'),
              rotate: { type: 'number', description: 'With smiles: turn the structure clockwise by this many degrees, for example to line it up with another one.' },
              flip: { type: 'string', enum: ['horizontal', 'vertical'], description: 'With smiles: mirror the layout. The stereochemistry stays correct.' },
              brackets: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: ['square', 'round', 'curly'] }, sup: text('Raised at the top right, such as ‡ or +.'), sub: text('At the bottom right, such as n.') }, description: 'With smiles: brackets around the structure. Give {} for plain square ones.' },
              arrow: { type: 'string', enum: ['forward', 'equilibrium', 'reversible', 'resonance', 'retro', 'dashed', 'failed', 'open', 'line'], description: 'A reaction arrow. "failed" is crossed out, "retro" is the double retrosynthesis arrow.' },
              above: text('With arrow: text above it. Lines are separated by \\n. Numbers in formulas become subscripts by themselves.'),
              below: text('With arrow: text below it.'),
              length: { type: 'number', description: 'With arrow: smallest length in points. It grows with its text anyway.' },
              plus: { type: 'boolean' },
              text: text('Free text, with the same marks as label.'),
              bold: { type: 'boolean', description: 'With text.' },
              color: text('Colour of the whole item, as #rrggbb or a name: red, blue, green, orange, purple, grey, teal.'),
              new_row: { type: 'boolean' },
            },
          },
        },
        atoms: {
          type: 'object',
          description: 'Settings for numbered atoms, by number.',
          additionalProperties: {
            type: 'object', additionalProperties: false,
            properties: {
              label: text('Write this instead of the atom: a group (CO2Me, NHBoc, OTf, R^1) or an element.'),
              color: text('Colour of the atom, as #rrggbb or a name.'),
              highlight: text('A soft patch of colour behind the atom; it runs on between neighbouring atoms with the same highlight.'),
              lone_pairs: { type: 'integer', minimum: 0, maximum: 4 },
              radical: { type: 'integer', minimum: 0, maximum: 2, description: 'Number of unpaired electrons.' },
              circled_charge: { type: 'boolean' },
              show_carbon: { type: 'boolean', description: 'Write out C and its hydrogens.' },
            },
          },
        },
        curved_arrows: {
          type: 'array',
          description: 'Electron-pushing arrows. Each end is the number of an atom ("3"), or two numbers for the middle of a bond or of the gap where one forms ("3-4").',
          items: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: text('Where the electrons are: an atom with a lone pair, or a bond.'), to: text('Where they go.'), electrons: { type: 'integer', enum: [1, 2], description: '2 (default), or 1 for a fishhook arrow.' }, color: text('As #rrggbb or a name.') } },
        },
        grid: { type: 'boolean', description: 'Line the items of all rows up in columns, for a table of substrates or products.' },
        color_by_element: { type: 'boolean', description: 'Colour heteroatoms: O red, N blue and so on.' },
        style: STYLE,
        title: text('Title stored in the file.'),
        ...FILES,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async spec => report(await inBrowser('figure', spec, saving(spec)), spec),
  },
  {
    name: 'read_drawing',
    title: 'Look at a drawing',
    description: 'Open a chemistry drawing and see it: a picture, the formula and mass of each structure, and with "details" the atoms, bonds, arrows and texts with their ids, which edit_drawing needs. Changes nothing.',
    inputSchema: { type: 'object', required: ['file'], properties: { ...OPEN, details: { type: 'boolean', description: 'Also list everything in the drawing as JSON.' } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async ({ file, drawing, details }) => report(await inBrowser('open', await load(file), drawing), {}, details),
  },
  {
    name: 'edit_drawing',
    title: 'Edit a drawing',
    description: `Change single parts of a drawing by id, or place things freely: shapes, text anywhere, arrows with a chosen bend, orbitals. Use read_drawing with "details" first to get the ids and positions. Without "file" it starts from an empty page. For new figures draw_figure is much easier.

Positions are in points, x to the right and y down; a bond is 14.4 points long in the default style. Give only what changes. A new id, such as "new1", adds something; null deletes.
- atoms: { x, y, el, label, charge, radical, lone, isotope, color, hl (highlight colour) }
- bonds: { a, b (atom ids), order: 1-3, type: plain | wedge | hash | hollow | bold | dash | dot | wavy | dative | cross, color, hl }. A wedge starts at a.
- objects: { type: "text", x, y, text, size, align: left | center | right, bold, chem (subscripts by themselves), color, on (id of the atom or arrow it moves with) }
  { type: "arrow", x1, y1, x2, y2, bend (how far the middle bulges to the right of its direction, 0 is straight), head and tail: none | full | open | left | right, shaft: single | double | equilibrium, dash, cross, w (line width), color }
  { type: "shape", kind: rect | round | ellipse | orb-s | orb-p | orb-sp3 | orb-lobe | orb-d | orb-dz2, x1, y1, x2, y2, fill, color, w, dash, back (behind the structures), turn (orbitals, in degrees) }
  { type: "bracket", kind: square | round | curly, x1, y1, x2, y2, sup, sub }
Colours are #rrggbb. Ids can change when a drawing is saved, so take them from the latest answer.`,
    inputSchema: {
      type: 'object',
      properties: {
        ...OPEN,
        ...Object.fromEntries(['atoms', 'bonds', 'objects'].map(k => [k, { type: 'object', additionalProperties: { type: ['object', 'null'] }, description: `Changes to ${k}, by id.` }])),
        style: { type: 'object', description: 'Changes to the drawing style: bondLength, lineWidth, boldWidth, fontSize, font...' },
        title: text('Title stored in the file.'),
        ...FILES,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async ({ file, drawing, ...changes }) => report(await inBrowser('edit', file ? await load(file) : null, drawing, changes, saving(changes)), changes, true),
  },
];

/* =================== what they do =================== */
async function load(file) {
  const path = pathOf(file), info = await stat(path).catch(() => null);
  if (!info?.isFile()) throw new Error(`There is no file ${path}.`);
  if (info.size > LARGEST) throw new Error(`${path} is too large to open here.`);
  return { name: basename(path), bytes: (await readFile(path)).toString('base64') };
}

/** Check the files to save before anything is drawn. */
function saving({ files = [], title, overwrite, transparent, dpi }) {
  for (const file of files) {
    if (!typeOf(file)) throw new Error(`"${file}" needs an ending that says what kind of file it is, such as .svg.`);
    if (existsSync(pathOf(file)) && !overwrite) throw new Error(`${pathOf(file)} already exists. Choose another name, or set overwrite when the user wants it replaced.`);
  }
  return { files: files.map(typeOf), title: title || (files[0] ? basename(files[0], extname(files[0])) : undefined), dpi, background: transparent ? null : '#ffffff' };
}

/** Save the files and put the answer together: the picture, then what there is to know about it. */
async function report(result, { files = [], overwrite }, details) {
  const saved = files.map(pathOf);
  for (const [i, path] of saved.entries()) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(result.files[i], 'base64'), { flag: overwrite ? 'w' : 'wx' });
  }
  const facts = {
    ...(saved.length ? { saved } : { saved: 'nothing; give "files" to save' }), size: result.size, structures: result.structures,
    ...(result.notes.length && { check: result.notes }), ...(details && { drawing: result.document }),
  };
  return [{ type: 'image', data: result.preview, mimeType: 'image/png' }, { type: 'text', text: JSON.stringify(facts) }];
}
