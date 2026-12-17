// ScienceVG's own files: ordinary SVG pictures with the editable drawing stored in <metadata>.
import { fromSVG } from '../src/core/svgfile.js';

export default {
  id: 'sciencevg',
  name: 'ScienceVG drawing',
  extensions: ['svg'],
  native: true, // Save may write back to the file that was opened
  read: bytes => ({ doc: fromSVG(new TextDecoder().decode(bytes)) }),
  // There is no `write`: saving this format is what File > Save does.
};
