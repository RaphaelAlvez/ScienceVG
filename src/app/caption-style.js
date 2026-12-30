// The look of captions: of the one being typed, else of the selected ones, else of the next one.
import { CAPTION_FORMATS, toggleFormat } from '../core/caption.js';
import { alignText, growBeside } from '../core/edit.js';
import { lookAt, setLook, partKey } from '../core/table.js';
import { autoFit } from './table-fit.js';

const selected = editor => editor.selected('objects').filter(o => o.type === 'text');
const typing = editor => editor.box?.restyle ? editor.box : null;

/**
 * The text buttons work on a table too. They act on the cells taken hold of; with the table picked up and no
 * cells held they act on all of it, which is what someone who selected the whole table would expect.
 */
function tableTarget(editor) {
  if (typing(editor)) return null;
  const held = editor.cellsHeld?.();
  if (held) return { table: held.table, keys: held.keys, whole: false };
  const picked = editor.selected('objects').filter(o => o.type === 'table');
  if (picked.length !== 1) return null;
  const t = picked[0];
  return { table: t, keys: t.rows.flatMap((_, r) => t.cols.map((__, c) => partKey(r, c))), whole: true };
}

/** What the buttons should show for a table: its font and size, and how its cells are written. */
function tableStyle({ table, keys }) {
  const every = what => keys.every(key => { const [r, c] = key.split(',').map(Number); return !!lookAt(table, r, c)[what]; });
  const first = keys[0].split(',').map(Number);
  return {
    font: table.font, size: table.size, chem: table.chem,
    align: lookAt(table, first[0], first[1]).align || table.align[first[1]] || 'left',
    bold: every('bold'), italic: every('italic'), underline: every('underline'), strike: every('strike'),
    sub: false, sup: false,
  };
}

/** Font, size, alignment or the formula switch on a table. The font and the size belong to the whole table. */
function changeTable({ editor }, target, style) {
  const { table, keys } = target;
  editor.change(doc => {
    const t = doc.objects[table.id];
    if (style.font) t.font = style.font;
    if (style.size) { t.pad *= style.size / t.size; t.size = style.size; }
    if (style.chem !== undefined) t.chem = style.chem;
    if (style.align) {
      if (target.whole) { t.align = t.align.map(() => style.align); setLook(t, keys, 'align', undefined); }
      else setLook(t, keys, 'align', style.align);
    }
    if (style.font || style.size) autoFit(t);
  });
}

/** The settings that the text buttons show. */
export const captionStyle = editor => {
  const table = tableTarget(editor);
  return typing(editor)?.state() || (table && tableStyle(table)) || selected(editor)[0] || editor.text;
};

/** Change every selected caption. Text beside an arrow keeps its distance from the arrow. */
function changeCaptions(editor, edit) {
  const ids = selected(editor).map(o => o.id);
  if (ids.length) editor.change(doc => ids.forEach(id => {
    const o = doc.objects[id], arrow = doc.objects[o.on];
    if (arrow) growBeside(arrow, o, () => edit(o)); else edit(o);
  }));
  return ids.length > 0;
}

/** Set font, size, align, chem, bold, ... */
export function setCaptionStyle({ editor, ui }, style) {
  const table = tableTarget(editor);
  if (table) { changeTable({ editor }, table, style); ui.refresh(); return; }
  if (typing(editor)) typing(editor).restyle(style);
  else changeCaptions(editor, o => {
    const { align, ...rest } = style;
    Object.assign(o, rest);
    if (align) alignText(o, align);
  });
  Object.assign(editor.text, style);
  ui.refresh();
}

/** Switch a format on or off: bold, italic, underline, strike, sub or sup. While typing it acts on the selected letters. */
export function toggleCaptionFormat({ editor, ui }, format) {
  const table = tableTarget(editor);
  if (table) {
    if (format === 'sub' || format === 'sup') {
      ui.toast('A table cell writes its own small digits: switch "Chemical formula" on instead.');
      return;
    }
    const on = !tableStyle(table)[format];
    editor.change(doc => setLook(doc.objects[table.table.id], table.keys, format, on || undefined));
    ui.refresh();
    return;
  }
  if (typing(editor)) typing(editor).toggle(format);
  else {
    const captions = selected(editor), mark = CAPTION_FORMATS[format];
    if (mark) {
      const on = !(captions.length ? captions.every(o => o[format]) : editor.text[format]);
      editor.text[format] = on;
      changeCaptions(editor, o => { o[format] = on; });
    } else if (!changeCaptions(editor, o => { o.text = toggleFormat(o.text, format); })) ui.toast('Select a caption, or some letters while you are typing one.');
  }
  ui.refresh();
}
