// Typing directly on the page: atom labels and captions.
import { adjacency, atomText, setAtomText, addObject } from '../core/model.js';
import { bracketText } from '../core/render.js';
import { tableGrid, cellAt, alignOf, setCell } from '../core/table.js';
import { parseText, toText, CAPTION_FORMATS } from '../core/caption.js';
import { placeBeside, growBeside, sideOf, alignText } from '../core/edit.js';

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

/** Type the subscript ('sub') or superscript ('sup') beside brackets, such as n for a polymer. */
export function editBracketText(editor, id, which) {
  const { doc, k } = editor, o = doc.objects[id], t = bracketText(o, doc, which);
  const input = document.createElement('input');
  input.className = 'inplace';
  input.setAttribute('aria-label', which === 'sub' ? 'Subscript of the brackets' : 'Superscript of the brackets');
  input.spellcheck = false;
  input.maxLength = 40;
  input.value = o[which];
  const fit = () => {
    input.style.width = Math.max(3, input.value.length + 2) + 'ch';
    input.style.left = (t.anchor === 'end' ? t.x * k - input.offsetWidth + 5 : t.x * k - 5) + 'px';
  };
  input.style.cssText = `top:${(t.y - t.size) * k - 4}px;font:${t.size * k}px "${doc.style.font}",sans-serif`;
  input.oninput = fit;
  input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') editor.closeText(e.key === 'Enter'); };
  input.onblur = () => editor.closeText();
  editor.content.querySelector(`#${id} .bracket-${which}`)?.setAttribute('visibility', 'hidden');
  editor.openBox(input, text => {
    if (text === null || text.trim() === o[which]) return editor.render();
    editor.change(d => { d.objects[id][which] = text.trim(); });
  });
  fit();
}

/* =================== table cells =================== */
/**
 * Type in one cell. Enter and Tab put the text in and go on to the next cell (down, or across; with Shift, back),
 * so a table can be filled in without touching the mouse. Escape leaves the cell as it was.
 */
export function editTableCell(editor, id, row, col) {
  const { doc, k } = editor, o = doc.objects[id];
  if (!o || o.type !== 'table' || !o.cells[row]) return;
  const { xs, ys } = tableGrid(o);
  const input = document.createElement('input');
  input.className = 'inplace cell';
  input.setAttribute('aria-label', `Row ${row + 1}, column ${col + 1}`);
  input.spellcheck = false;
  input.maxLength = 200;
  input.value = cellAt(o, row, col);
  input.style.cssText = `left:${xs[col] * k + 1}px;top:${ys[row] * k + 1}px;width:${(xs[col + 1] - xs[col]) * k - 2}px;`
    + `height:${(ys[row + 1] - ys[row]) * k - 2}px;font:${row < o.head ? 'bold ' : ''}${o.size * k}px "${o.font}",sans-serif;`
    + `text-align:${alignOf(o, col)};padding:0 ${o.pad * k}px`;
  let next = null; // where to carry on, once this cell is in
  input.onkeydown = e => {
    e.stopPropagation();
    const back = e.shiftKey;
    if (e.key === 'Escape') return editor.closeText(false);
    if (e.key === 'Enter') { next = { row: row + (back ? -1 : 1), col }; return editor.closeText(true); }
    if (e.key === 'Tab') { e.preventDefault(); next = { row, col: col + (back ? -1 : 1) }; return editor.closeText(true); }
  };
  input.onblur = () => editor.closeText();
  editor.content.querySelector(`#${id} .cell[data-row="${row}"][data-col="${col}"]`)?.setAttribute('visibility', 'hidden');
  editor.openBox(input, text => {
    if (text !== null && text !== cellAt(o, row, col)) editor.change(d => setCell(d.objects[id], row, col, text));
    else editor.render();
    const t = editor.doc.objects[id];
    if (next && t && next.row >= 0 && next.col >= 0 && next.row < t.rows.length && next.col < t.cols.length)
      setTimeout(() => editTableCell(editor, id, next.row, next.col), 0);
  });
  input.select();
}

/* =================== captions =================== */
// A caption is typed in an editable element, so any part of it can be made bold, a subscript and so on. Its content is
// turned into the text format of src/core/caption.js when the box closes.
const PADDING = 5; // pixels between the edge of the box and the text; the same as in style.css
const BROWSER_COMMANDS = { bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikeThrough', sub: 'subscript', sup: 'superscript' };
const TAGS = { b: 'b', i: 'i', u: 'u', s: 's' };
const escape = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/** Edit a caption, or start a new one at `point` when `id` is null. `props` are extra settings for a new one. */
export function editCaption(editor, id, point, props = {}) {
  const first = id ? editor.doc.objects[id] : { type: 'text', text: '', color: editor.color, width: null, ...editor.text, on: null, x: point.x, y: point.y - editor.text.size * 0.6, ...props };
  const o = { ...first }, arrow = editor.doc.objects[o.on], above = arrow && sideOf(arrow, o) > 0, bottom = o.y + layoutText(o).h;
  const box = document.createElement('div');
  box.className = 'inplace caption-box';
  box.contentEditable = 'true';
  box.spellcheck = false;
  box.setAttribute('role', 'textbox');
  box.setAttribute('aria-multiline', 'true');
  box.setAttribute('aria-label', 'Caption text');
  box.innerHTML = toHTML(o);
  const run = (command, value) => { document.execCommand('styleWithCSS', false, false); document.execCommand(command, false, value); };

  function place() {
    const { k } = editor;
    Object.assign(box.style, {
      font: `${o.size * k}px/1.2 "${o.font}", Arial, sans-serif`, color: o.color || '#000', textAlign: o.align,
      width: o.width ? o.width * k + 2 * PADDING + 'px' : 'max-content', whiteSpace: o.width ? 'pre-wrap' : 'pre', minWidth: (o.width ? 0 : o.size * 3 * k) + 'px',
      left: o.x * k + 'px', transform: `translateX(${{ left: `-${PADDING}px`, center: '-50%', right: `calc(-100% + ${PADDING}px)` }[o.align]})`,
    });
    box.style.top = (above ? bottom * k + 3 - box.offsetHeight : o.y * k - 3) + 'px'; // text above an arrow grows upwards
  }
  box.oninput = place;
  box.onblur = e => { if (!e.relatedTarget?.closest?.('#ribbon, .menu')) editor.closeText(); }; // the text buttons act on what is being typed
  box.onpaste = e => {
    e.preventDefault();
    e.stopPropagation();
    run('insertHTML', escape(e.clipboardData.getData('text/plain').replace(/\r/g, '')).replace(/\n/g, '<br>'));
  };
  box.onkeydown = e => {
    e.stopPropagation();
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') editor.closeText();
    else if (e.key === 'Enter') { e.preventDefault(); run('insertLineBreak'); }
    else if (ctrl && (e.key === '=' || e.key === '+')) { e.preventDefault(); run(e.shiftKey ? 'superscript' : 'subscript'); } // as in Word
  };
  // Show in the ribbon how the text at the cursor is formatted.
  const moved = () => { if (editor.box?.element === box) editor.emit('textcursor'); else document.removeEventListener('selectionchange', moved); };
  document.addEventListener('selectionchange', moved);

  if (id) editor.content.querySelector('#' + id)?.setAttribute('visibility', 'hidden');
  editor.openBox(box, text => {
    if (text === null) return editor.render();
    const changes = { ...fromLines(text), font: o.font, size: o.size, align: o.align, chem: o.chem, color: o.color, x: o.x };
    const same = Object.entries(changes).every(([key, value]) => (first[key] ?? null) === (value ?? null) || (!first[key] && !value));
    if (id ? same : !changes.text.trim()) return editor.render();
    editor.change(doc => {
      if (!changes.text.trim()) { delete doc.objects[id]; return; }
      const caption = id ? doc.objects[id] : addObject(doc, o), edit = () => Object.assign(caption, changes);
      if (arrow) growBeside(doc.objects[caption.on], caption, edit); else edit();
    });
  }, {
    read: () => readLines(box),
    /** How the selected part looks, for the buttons. */
    state: () => ({ ...o, ...Object.fromEntries(Object.entries(BROWSER_COMMANDS).map(([key, command]) => [key, document.queryCommandState(command)])) }),
    toggle(key) { box.focus(); run(BROWSER_COMMANDS[key]); place(); },
    restyle({ align, ...style }) { // font, size, colour and alignment belong to the whole caption
      Object.assign(o, style);
      if (align) alignText(Object.assign(o, { text: fromLines(readLines(box)).text }), align);
      place();
      box.focus();
    },
  });
  place();
  if (!id) for (const key of Object.keys(CAPTION_FORMATS)) if (o[key] && !document.queryCommandState(BROWSER_COMMANDS[key])) run(BROWSER_COMMANDS[key]);
}

/** Write above (side 1) or below (side -1) an arrow. */
export function editArrowText(editor, id, side) {
  const arrow = editor.doc.objects[id], there = Object.values(editor.doc.objects).find(o => o.on === id && sideOf(arrow, o) === side);
  if (there) return editCaption(editor, there.id);
  const o = { ...editor.text, text: '', width: null };
  placeBeside(arrow, o, side);
  editCaption(editor, null, o, { on: id, x: o.x, y: o.y, align: 'center' });
}

/* =================== between the text box and the text format =================== */
function toHTML(o) {
  const whole = Object.fromEntries(Object.entries(CAPTION_FORMATS).map(([key, f]) => [f, o[key]]));
  return parseText(o.text).map(line => line.map(ch => {
    let html = escape(ch.c);
    if (ch.k) html = `<${ch.k}>${html}</${ch.k}>`;
    for (const f in TAGS) if (ch[f] || whole[f]) html = `<${f}>${html}</${f}>`;
    return html;
  }).join('').replace(/<\/(\w+)><\1>/g, '')).join('<br>');
}

/** The characters in the box with their formatting, as lines. */
function readLines(box) {
  const lines = [[]], look = { B: { b: true }, STRONG: { b: true }, I: { i: true }, EM: { i: true }, U: { u: true }, S: { s: true }, STRIKE: { s: true }, DEL: { s: true }, SUB: { k: 'sub' }, SUP: { k: 'sup' } };
  const walk = (node, format) => {
    if (node.nodeType === Node.TEXT_NODE) {
      for (const c of node.data.replace(/\u00a0/g, ' ').replace(/[\r\u200b]/g, '')) if (c === '\n') lines.push([]); else for (const unit of c.split('')) lines.at(-1).push({ ...format, c: unit });
    } else if (node.tagName === 'BR') lines.push([]);
    else {
      if (/^(DIV|P)$/.test(node.tagName) && node !== box && lines.at(-1).length) lines.push([]);
      const off = { ...(node.style?.fontWeight === 'normal' && { b: false }), ...(node.style?.fontStyle === 'normal' && { i: false }) };
      node.childNodes.forEach(child => walk(child, { ...format, ...look[node.tagName], ...off }));
    }
  };
  walk(box, {});
  while (lines.length > 1 && !lines.at(-1).length) lines.pop(); // browsers keep an empty last line open
  return lines;
}

/** Text plus the formats that all of it shares, which are stored for the whole caption. */
function fromLines(lines) {
  const chars = lines.flat(), visible = chars.filter(ch => ch.c.trim()), whole = {};
  for (const [key, f] of Object.entries(CAPTION_FORMATS)) {
    whole[key] = visible.length > 0 && visible.every(ch => ch[f]);
    if (whole[key]) for (const ch of chars) ch[f] = false;
  }
  return { text: toText(lines), ...whole };
}
