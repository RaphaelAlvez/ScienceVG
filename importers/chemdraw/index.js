// ChemDraw files: opens .cdxml (text) and .cdx (binary), exports .cdxml.
//   parse.js  turns either kind of file into the same tree of named nodes
//   read.js   turns that tree into a ScienceVG document
//   write.js  turns a ScienceVG document into .cdxml
import { readChemDraw } from './read.js';
import { toCDXML } from './write.js';

export default {
  id: 'chemdraw',
  name: 'ChemDraw (CDXML)',
  description: 'An editable copy for people who use ChemDraw.',
  extensions: ['cdxml', 'cdx'],
  read: readChemDraw,
  extension: 'cdxml',
  type: 'chemical/x-cdxml',
  write: (doc, { title }) => toCDXML(doc, title),
};
