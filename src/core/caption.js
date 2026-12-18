// The text of captions. It is an ordinary string in which a few marks switch formatting on for a part of it:
//
//   _{2}  subscript      ^{2}  superscript      \b{bold}  \i{italic}  \u{underlined}  \s{struck through}
//
// Marks can be nested: \b{H_{2}O}. Inside a mark, a closing brace is written as \}. A mark never runs on to the next line.
// Formatting of a whole caption is kept in its fields bold, italic, underline and strike instead. No DOM in this file.

const FORMATS = ['b', 'i', 'u', 's'];
/** The formatting fields of a whole caption, and the mark for a part of it. */
export const CAPTION_FORMATS = { bold: 'b', italic: 'i', underline: 'u', strike: 's' };

/** One line as characters: [{ c, k, b, i, u, s }], where k is 'sub' or 'sup'. */
export function parseLine(line) {
  const opens = new Map(), closes = new Set(), escapes = new Set(), waiting = [];
  for (let i = 0; i < line.length; i++) { // pair up the braces first, so that an unfinished mark stays ordinary text
    const mark = line.slice(i).match(/^(?:[_^]|\\[bius])\{/)?.[0];
    if (mark) { waiting.push([i, mark]); i += mark.length - 1; }
    else if (waiting.length && line[i] === '\\' && line[i + 1] === '}') { escapes.add(i); i++; }
    else if (waiting.length && line[i] === '}') { opens.set(...waiting.pop()); closes.add(i); }
  }
  const out = [], stack = [{}];
  for (let i = 0; i < line.length; i++) {
    const mark = opens.get(i);
    if (mark) {
      stack.push({ ...stack.at(-1), ...(mark[0] === '_' ? { k: 'sub' } : mark[0] === '^' ? { k: 'sup' } : { [mark[1]]: true }) });
      i += mark.length - 1;
    } else if (closes.has(i)) stack.pop();
    else {
      if (escapes.has(i) && stack.length > 1) i++;
      out.push({ ...stack.at(-1), c: line[i] });
    }
  }
  return out;
}
export const parseText = text => text.split('\n').map(parseLine);

const formatOf = ch => [ch.k || '', ...FORMATS.map(f => ch[f] ? f : '')].join();

/** Turn lines of characters back into text with marks. */
export function toText(lines) {
  return lines.map(line => {
    let out = '';
    for (let i = 0; i < line.length;) {
      const first = line[i].c === '\\' ? {} : line[i]; // a backslash cannot carry formatting
      let j = i + 1;
      while (j < line.length && line[i].c !== '\\' && line[j].c !== '\\' && formatOf(line[j]) === formatOf(first)) j++;
      const part = line.slice(i, j).map(ch => ch.c).join('');
      const marks = [...FORMATS.filter(f => first[f]).map(f => `\\${f}{`), ...(first.k ? [first.k === 'sub' ? '_{' : '^{'] : [])];
      out += marks.length ? marks.join('') + part.replace(/}/g, '\\}') + '}'.repeat(marks.length) : part;
      i = j;
    }
    return out;
  }).join('\n');
}

/** Switch a format on for the whole text, or off when all of it has it already. `format`: 'sub', 'sup' or one of b, i, u, s. */
export function toggleFormat(text, format) {
  const lines = parseText(text), script = format === 'sub' || format === 'sup', chars = lines.flat().filter(ch => ch.c.trim());
  const on = chars.length > 0 && chars.every(ch => script ? ch.k === format : ch[format]);
  for (const ch of lines.flat()) if (script) ch.k = on ? undefined : format; else ch[format] = !on;
  return toText(lines);
}

/** A line as runs of equal formatting: [{ t, k, b, i, u, s }]. `chem` writes the digits and charges of formulas small by itself. */
export function textRuns(line, chem) {
  const chars = parseLine(line), plain = chars.map(ch => ch.c).join(''), out = [];
  if (chem) for (let i = 1; i < chars.length; i++) {
    const before = chars[i - 1];
    if (chars[i].k || before.k && !before.auto) continue;
    const digits = /[A-Za-z)\]]/.test(before.c) && !before.k && plain.slice(i).match(/^\d+/)?.[0];
    if (digits && /(^|[\s(\[·,/+]|\d)(\(|\[|[A-Z])[A-Za-z()\[\]\d]*$/.test(plain.slice(0, i))) {
      for (let j = i; j < i + digits.length && !chars[j].k; j++) Object.assign(chars[j], { k: 'sub', auto: true });
    } else if (/[A-Za-z)\]\d]/.test(before.c) && /^[+\-−](?=$|[\s,.;)])/.test(plain.slice(i))) {
      Object.assign(chars[i], { c: chars[i].c === '+' ? '+' : '−', k: 'sup', auto: true });
    }
  }
  for (const { c, auto, ...format } of chars) {
    const last = out.at(-1);
    if (last && formatOf(last) === formatOf(format)) last.t += c;
    else out.push({ t: c, k: undefined, ...format });
  }
  return out;
}
