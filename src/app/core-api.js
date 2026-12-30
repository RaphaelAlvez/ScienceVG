// Everything plugins can reach as app.core.
import * as model from '../core/model.js';
import * as edit from '../core/edit.js';
import * as arrow from '../core/arrow.js';
import * as chem from '../core/chem.js';
import * as render from '../core/render.js';
import * as smiles from '../core/smiles.js';
import * as stereo from '../core/stereo.js';
import * as abbreviations from '../core/abbreviations.js';
import * as caption from '../core/caption.js';
import * as path from '../core/path.js';
import * as svg from '../core/svgfile.js';
import * as descriptors from '../core/descriptors.js';
import * as reaction from '../core/reaction.js';
import * as table from '../core/table.js';

export const core = { model, edit, arrow, caption, path, chem, render, smiles, stereo, abbreviations, svg, descriptors, reaction, table };
