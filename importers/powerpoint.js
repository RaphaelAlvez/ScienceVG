// PowerPoint (.pptx): one slide for each page of the drawing. Export only; Word and PowerPoint files are opened by office.js.
// Every structure, arrow, text and shape becomes a picture of its own, in the same place as on the page, so it can be
// moved on the slide, or copied and pasted back into ScienceVG to edit it. Pictures are SVG, which stays sharp,
// with a PNG copy for older versions of PowerPoint that cannot show SVG.
import { toPortableSVG, toPNG } from '../src/core/svgfile.js';
import { pageAt } from '../src/core/model.js';
import { extract, unitsOf } from '../src/core/edit.js';
import { bounds } from '../src/core/render.js';
import { makeZip } from '../src/core/zip.js';

const EMU = 12700; // PowerPoint's units in one point
const SLIDES = { 'Widescreen (16:9)': [960, 540], 'Standard (4:3)': [720, 540], 'Same as the page': null };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rels = list => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes('://') ? type : REL + type}" Target="${target}"/>`).join('')}</Relationships>`;
const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

/**
 * The separate pieces of a drawing: each molecule with its captions and numbers, each arrow with its text, each caption
 * or shape on its own. Things grouped together stay one piece.
 */
export function piecesOf(doc) {
  const all = new Set([...Object.keys(doc.atoms), ...Object.keys(doc.objects)]), pieces = unitsOf(doc, all);
  const groupOf = id => (doc.atoms[id] || doc.objects[id])?.group;
  for (let i = 0; i < pieces.length; i++) for (let j = pieces.length - 1; j > i; j--) {
    const names = new Set([...pieces[i]].map(groupOf).filter(Boolean));
    if ([...pieces[j]].some(id => names.has(groupOf(id)))) { pieces[j].forEach(id => pieces[i].add(id)); pieces.splice(j, 1); j = pieces.length; }
  }
  return pieces.map(ids => ({ ids, box: bounds(doc, ids) })).filter(p => p.box);
}
/** The pieces on each page, as separate drawings. Empty pages are left out. */
export function pagesOf(doc) {
  const pages = Array.from({ length: doc.page?.count || 1 }, () => []);
  for (const p of piecesOf(doc)) pages[pageAt(doc, (p.box[1] + p.box[3]) / 2)]?.push(extract(doc, p.ids));
  return pages.filter(list => list.length);
}
const KIND = part => Object.keys(part.atoms).length ? 'Structure' : { arrow: 'Arrow', text: 'Text', bracket: 'Brackets', shape: 'Shape' }[Object.values(part.objects)[0]?.type] || 'Drawing';

/** Where a picture of w × h points goes on the slide: at its own size, made smaller if it does not fit, and centred. */
export function placeOnSlide(w, h, [sw, sh], fit) {
  const margin = 24, k = Math.min(fit ? Infinity : 1, (sw - 2 * margin) / w, (sh - 2 * margin) / h);
  return { x: (sw - w * k) / 2, y: (sh - h * k) / 2, w: w * k, h: h * k };
}

/** A slide with pictures [{ name, descr, box }]. Picture i uses the links rId(2i+2) for its PNG and rId(2i+3) for its SVG. */
function slideXML(pictures) {
  const e = v => Math.round(v * EMU);
  return `${XML}<p:sld ${NS}><p:cSld><p:spTree>${EMPTY_TREE}` + pictures.map(({ name, descr, box }, i) =>
    `<p:pic><p:nvPicPr><p:cNvPr id="${i + 2}" name="${esc(name)}" descr="${esc(descr)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="rId${2 * i + 2}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId${2 * i + 3}"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr><a:xfrm><a:off x="${e(box.x)}" y="${e(box.y)}"/><a:ext cx="${e(box.w)}" cy="${e(box.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`).join('')
    + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}

/** The theme every presentation needs: plain Office colours and fonts. */
const THEME = (() => {
  const colors = [['dk1', '<a:sysClr val="windowText" lastClr="000000"/>'], ['lt1', '<a:sysClr val="window" lastClr="FFFFFF"/>'], ['dk2', '44546A'], ['lt2', 'E7E6E6'],
    ['accent1', '0B6B70'], ['accent2', 'ED7D31'], ['accent3', 'A5A5A5'], ['accent4', 'FFC000'], ['accent5', '5B9BD5'], ['accent6', '70AD47'], ['hlink', '0563C1'], ['folHlink', '954F72']]
    .map(([k, v]) => `<a:${k}>${v.startsWith('<') ? v : `<a:srgbClr val="${v}"/>`}</a:${k}>`).join('');
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', line = w => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`;
  return `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="ScienceVG">${colors}</a:clrScheme>`
    + '<a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>'
    + `<a:fmtScheme name="Office"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst>`
    + `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
})();

/** The whole .pptx file. */
export async function toPPTX(doc, { title = 'Drawing', slide = 'Widescreen (16:9)', fit = false, picture = part => toPNG(part, { dpi: 300, background: null }) } = {}) {
  const drawings = pagesOf(doc);
  if (!drawings.length) throw new Error('There is nothing to export yet.');
  const size = SLIDES[slide] || [doc.page.w, doc.page.h], files = [], n = drawings.length;
  let m = 0; // pictures so far, for file names
  for (const [i, parts] of drawings.entries()) {
    const shots = [], counts = {};
    for (const part of parts) {
      const svg = await toPortableSVG(part, { title }), [x, y, w, h] = svg.match(/viewBox="([-\d. ]+)"/)[1].trim().split(/\s+/).map(Number);
      const png = new Uint8Array(await (await picture(part)).arrayBuffer()); // the PNG copy; tests pass their own
      const kind = KIND(part);
      counts[kind] = (counts[kind] || 0) + 1;
      shots.push({ svg, png, x, y, w, h, n: ++m, name: `${kind} ${counts[kind]}` });
    }
    // all pictures of a page keep their places: the page's drawing as a whole is fitted on the slide
    const x0 = Math.min(...shots.map(s => s.x)), y0 = Math.min(...shots.map(s => s.y));
    const whole = placeOnSlide(Math.max(...shots.map(s => s.x + s.w)) - x0, Math.max(...shots.map(s => s.y + s.h)) - y0, size, fit), k = whole.w / (Math.max(...shots.map(s => s.x + s.w)) - x0);
    const pictures = shots.map(s => ({ name: s.name, descr: `${s.name} of ${title}, drawn in ScienceVG. Copy it into ScienceVG to edit it.`, box: { x: whole.x + (s.x - x0) * k, y: whole.y + (s.y - y0) * k, w: s.w * k, h: s.h * k } }));
    files.push(
      { name: `ppt/slides/slide${i + 1}.xml`, data: slideXML(pictures) },
      { name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...shots.flatMap((s, j) => [[`rId${2 * j + 2}`, 'image', `../media/drawing${s.n}.png`], [`rId${2 * j + 3}`, 'image', `../media/drawing${s.n}.svg`]])]) },
      ...shots.flatMap(s => [{ name: `ppt/media/drawing${s.n}.png`, data: s.png }, { name: `ppt/media/drawing${s.n}.svg`, data: s.svg }]));
  }
  const slides = Array.from({ length: n }, (_, i) => i + 1), [cx, cy] = size.map(v => Math.round(v * EMU));
  const ct = 'application/vnd.openxmlformats-officedocument.presentationml.', now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return makeZip([
    { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/>`
      + `<Override PartName="/ppt/presentation.xml" ContentType="${ct}presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${ct}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${ct}slideLayout+xml"/>`
      + slides.map(i => `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="${ct}slide+xml"/>`).join('')
      + `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="${ct}presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${ct}viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${ct}tableStyles+xml"/>`
      + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]) },
    { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>ScienceVG</Application><Slides>${n}</Slides></Properties>` },
    { name: 'ppt/presentation.xml', data: `${XML}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map(i => `<p:sldId id="${255 + i}" r:id="rId${i + 5}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ['rId3', 'presProps', 'presProps.xml'], ['rId4', 'viewProps', 'viewProps.xml'], ['rId5', 'tableStyles', 'tableStyles.xml'], ...slides.map(i => [`rId${i + 5}`, 'slide', `slides/slide${i}.xml`])]) },
    { name: 'ppt/presProps.xml', data: `${XML}<p:presentationPr ${NS}/>` },
    { name: 'ppt/viewProps.xml', data: `${XML}<p:viewPr ${NS}/>` },
    { name: 'ppt/tableStyles.xml', data: `${XML}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>` },
    { name: 'ppt/theme/theme1.xml', data: THEME },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: `${XML}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: `${XML}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
    ...files,
  ]);
}

export default {
  id: 'pptx',
  name: 'PowerPoint',
  description: 'A slide for each page, with each structure, arrow and text as a picture of its own. Copy one back into ScienceVG to edit it.',
  extension: 'pptx',
  type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  options: [
    { id: 'slide', label: 'Slide size', value: 'Widescreen (16:9)', choices: Object.keys(SLIDES).map(k => [k, k]) },
    { id: 'fit', label: 'Enlarge to fill the slide', value: false },
  ],
  write: (doc, options) => toPPTX(doc, options),
};
