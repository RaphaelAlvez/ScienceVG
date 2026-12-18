// The look of captions: of the one being typed, else of the selected ones, else of the next one.
import { CAPTION_FORMATS, toggleFormat } from '../core/caption.js';
import { alignText, growBeside } from '../core/edit.js';

const selected = editor => editor.selected('objects').filter(o => o.type === 'text');
const typing = editor => editor.box?.restyle ? editor.box : null;

/** The settings that the text buttons show. */
export const captionStyle = editor => typing(editor)?.state() || selected(editor)[0] || editor.text;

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
