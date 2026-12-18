// Screen-only marks drawn over the page: selection, handles, hover, warnings. Never part of the saved file.
import { problems } from '../core/model.js';
import { objectBox } from '../core/render.js';
import { arrowCurve, arrowPath } from '../core/arrow.js';

export function overlayMarkup(editor) {
  const { doc, k, gesture, hover } = editor;
  const radius = doc.style.bondLength * 0.26, out = [], thin = `stroke-width="${1 / k}"`;

  /** Outline one atom, bond or object. */
  const mark = (id, cls) => {
    const a = doc.atoms[id], b = doc.bonds[id], o = doc.objects[id];
    if (a) out.push(`<circle class="${cls}" cx="${a.x}" cy="${a.y}" r="${radius}"/>`);
    if (b) {
      const A = doc.atoms[b.a], B = doc.atoms[b.b];
      out.push(`<line class="${cls} ln" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke-width="${radius * 1.3}"/>`);
    }
    if (o?.type === 'arrow') out.push(`<path class="${cls} ln" style="fill:none" d="${arrowPath(arrowCurve(o))}" stroke-width="${radius * 1.3}"/>`);
    else if (o) {
      const x = objectBox(o, doc);
      out.push(`<rect class="${cls}" x="${x[0] - 1}" y="${x[1] - 1}" width="${x[2] - x[0] + 2}" height="${x[3] - x[1] + 2}" rx="1"/>`);
    }
  };

  if (editor.check) {
    for (const a of problems(doc)) out.push(`<circle class="warn" cx="${a.x}" cy="${a.y}" r="${doc.style.fontSize * 0.75}" stroke-width="${1.5 / k}"/>`);
  }
  for (const id of editor.picked()) mark(id, 'seld');

  // A line from a caption to the atom it belongs to.
  const caption = editor.textSel(), host = caption && doc.atoms[caption.on];
  if (host) {
    const [x0, y0, x1, y1] = objectBox(caption, doc);
    out.push(`<line class="box" x1="${host.x}" y1="${host.y}" x2="${(x0 + x1) / 2}" y2="${(y0 + y1) / 2}" ${thin}/>`);
  }

  // Selection box with its resize and rotate handles.
  if (editor.sel.size && !gesture?.hideBox) {
    const box = !editor.lineSel() && editor.selBox(), q = 4 / k, pad = 5 / k;
    if (box) out.push(`<rect class="box" x="${box[0] - pad}" y="${box[1] - pad}" width="${box[2] - box[0] + 2 * pad}" height="${box[3] - box[1] + 2 * pad}" ${thin}/>`);
    for (const [name, x, y] of editor.handles()) {
      if (name === 'rot') {
        out.push(`<line class="box" x1="${x}" x2="${x}" y1="${y}" y2="${y + 18 / k}" ${thin}/>`);
        out.push(`<circle class="handle" cx="${x}" cy="${y}" r="${q * 1.2}" stroke-width="${1.2 / k}"/>`);
      } else {
        const round = name[0] === 'p' || name === 'bend' ? ` rx="${q}"` : '';
        out.push(`<rect class="handle${name === 'bend' ? ' bend' : ''}" x="${x - q}" y="${y - q}" width="${2 * q}" height="${2 * q}" stroke-width="${1.2 / k}"${round}/>`);
      }
    }
  }

  // What the next click would act on.
  if (hover && !gesture) {
    if (hover.type === 'ring') out.push(`<polygon class="hov" points="${hover.atoms.map(i => `${doc.atoms[i].x},${doc.atoms[i].y}`).join(' ')}"/>`);
    else if (!editor.picked().has(hover.id)) mark(hover.id, 'hov' + (editor.toolDef?.deletes ? ' del' : ''));
  }
  if (gesture?.polygon) out.push(`<polygon class="band" points="${gesture.polygon.map(p => p.x + ',' + p.y).join(' ')}" ${thin}/>`);
  if (gesture?.note) out.push(`<text class="note" x="${gesture.now.x + 12 / k}" y="${gesture.now.y - 10 / k}" font-size="${12 / k}">${gesture.note}</text>`);
  return out.join('');
}
