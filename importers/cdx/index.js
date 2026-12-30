// The CDX drawing format: opens .cdxml (text) and .cdx (binary), exports .cdxml.
//   parse.js  turns either kind of file into the same tree of named nodes
//   read.js   turns that tree into a ScienceVG document
//   write.js  turns a ScienceVG document into .cdxml
import { readCDX } from './read.js';
import { toCDXML } from './write.js';

export default {
  id: 'cdxml',
  name: 'CDXML',
  description: 'Opens in other chemistry editors with editable structures, arrows and text (.cdxml).',
  extensions: ['cdxml', 'cdx'],
  read: readCDX,
  extension: 'cdxml',
  type: 'chemical/x-cdxml',
  write: (doc, { title }) => toCDXML(doc, title),
};
