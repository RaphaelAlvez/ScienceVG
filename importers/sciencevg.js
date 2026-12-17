// ScienceVG's own files: ordinary SVG pictures with the editable drawing stored in <metadata>.
import { readSVG } from '../src/core/svgfile.js';

export default {
  id: 'sciencevg',
  name: 'ScienceVG drawing',
  extensions: ['svg'],
  native: true, // Save may write back to the file that was opened
  read: async bytes => ({ doc: await readSVG(new TextDecoder().decode(bytes)) }),
  // There is no `write`: saving this format is what File > Save does.
};
