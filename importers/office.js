// Opens the ScienceVG drawings inside a Word or PowerPoint file, and the ChemDraw drawings embedded in it.
// These files are zip archives with the pictures in a "media" folder and embedded objects in "embeddings". The file itself is never changed: copy the edited drawing and paste it over the picture.
import { readSVG, isDrawing } from '../src/core/svgfile.js';
import { listZip } from '../src/core/zip.js';
import { chemDrawInCompoundFile } from '../src/core/ole.js';
import { readChemDraw } from './chemdraw/read.js';

export default {
  id: 'office',
  name: 'Word and PowerPoint',
  extensions: ['docx', 'docm', 'pptx'],
  async read(bytes) {
    const drawings = [], seen = new Set();
    let others = 0;
    const pictures = listZip(bytes).filter(f => /(^|\/)media\/[^/]+\.svg$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    for (const file of pictures) {
      const text = new TextDecoder().decode(await file.read());
      if (!isDrawing(text)) { others++; continue; }
      const doc = await readSVG(text), same = JSON.stringify(doc);
      if (!seen.has(same)) drawings.push(doc);
      seen.add(same);
    }
    // ChemDraw drawings pasted into the document are objects holding a .cdx file
    const objects = listZip(bytes).filter(f => /(^|\/)embeddings\/[^/]+\.bin$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    for (const file of objects) {
      const cdx = chemDrawInCompoundFile(await file.read());
      if (cdx) drawings.push(readChemDraw(cdx).doc);
    }
    if (!drawings.length) throw new Error('It contains no ChemDraw drawings and no pictures copied or saved from ScienceVG.');
    return { drawings, notes: others ? [`${others} other SVG picture${others > 1 ? 's were' : ' was'} left out`] : [] };
  },
};
