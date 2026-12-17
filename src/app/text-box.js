// Typing directly on the page: atom labels and captions.
import { adjacency, atomText, setAtomText, addObject } from '../core/model.js';
import { layoutText, textLeft } from '../core/render.js';

/** Type a label for one atom, or for several atoms at once. */
export function editAtomLabel(editor, id, ids = [id]) {
  const { doc, k } = editor, atom = doc.atoms[id], size = Math.max(13, doc.style.fontSize * k);
  const before = atomText(atom, adjacency(doc)[id]);
  const input = document.createElement('input');
  input.className = 'inplace';
  input.setAttribute('aria-label', 'Atom label');
  input.spellcheck = false;
  input.value = before;
  input.style.cssText = `left:${atom.x * k - size * 0.36 - 5}px;top:${atom.y * k - size * 0.72}px;font:${size}px "${doc.style.font}",sans-serif`;
  const fit = () => { input.style.width = Math.max(4, input.value.length + 2) + 'ch'; };
  fit();
  input.oninput = fit;
  input.onblur = () => editor.closeText();
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter') editor.closeText();
    if (e.key === 'Escape') editor.closeText(false);
  };
  editor.openBox(input, text => {
    if (text === null || (text === before && ids.length === 1)) return;
    editor.change(d => ids.forEach(i => setAtomText(d, i, text)));
  });
}

/** Edit a caption, or start a new one at `point` when `id` is null. */
export function editCaption(editor, id, point) {
  const { k } = editor;
  const o = id ? editor.doc.objects[id] : { type: 'text', x: point.x, y: point.y - editor.text.size * 0.6, text: '', color: editor.color, ...editor.text };
  const area = document.createElement('textarea');
  area.className = 'inplace';
  area.spellcheck = false;
  area.rows = 1;
  area.value = o.text;
  area.setAttribute('aria-label', 'Caption text');
  area.style.cssText = `top:${o.y * k - 3}px;font:${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${o.size * k}px/1.2 "${o.font}",sans-serif;text-align:${o.align};color:${o.color || '#000'}`;
  const fit = () => {
    const m = layoutText({ ...o, text: area.value, chem: false }), width = Math.max(m.w, o.size * 3);
    area.style.width = width * k + 14 + 'px';
    area.style.height = m.h * k + 6 + 'px';
    area.style.left = textLeft(o, width) * k - 5 + 'px';
  };
  fit();
  area.oninput = fit;
  area.onblur = () => editor.closeText();
  area.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') editor.closeText(); };
  if (id) editor.content.querySelector('#' + id)?.setAttribute('visibility', 'hidden');
  editor.openBox(area, text => {
    if (text === null || text === o.text) return editor.render();
    editor.change(d => {
      if (!id) { if (text.trim()) addObject(d, { ...o, text }); }
      else if (text.trim()) d.objects[id].text = text;
      else delete d.objects[id];
    });
  });
}
