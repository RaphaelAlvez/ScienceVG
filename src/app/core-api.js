// Everything plugins can reach as app.core.
import * as model from '../core/model.js';
import * as edit from '../core/edit.js';
import * as arrow from '../core/arrow.js';
import * as chem from '../core/chem.js';
import * as render from '../core/render.js';
import * as smiles from '../core/smiles.js';
import * as abbreviations from '../core/abbreviations.js';
import * as svg from '../core/svgfile.js';

export const core = { model, edit, arrow, chem, render, smiles, abbreviations, svg };
