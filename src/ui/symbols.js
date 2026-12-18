// The Symbol window of the Insert tab, as in Word: common symbols by theme, and every Unicode character.
// A symbol goes into the text being typed, or else into a new caption.
import { h } from './dom.js';
import { panel } from './menus.js';
import { storage } from '../app/storage.js';

const RECENT = 'sciencevg.symbols.recent';
const chars = s => [...s.replace(/\s/g, '')];
export const SETS = {
  Chemistry: chars('° ‡ † ± × · • ∙ → ⇌ ⇄ ↔ ⇒ ⟶ ⟵ ↑ ↓ Δ ∆ ℃ Å µ ‰ ′ ″ ≈ ≡ ≠ ≤ ≥ ∞ ⊕ ⊖ ⊙ ⦵ ★ ✱ ‖ ⋯ ½ ⅓ ¼ ¾ ® ™ © ℓ ħ ν̃ λ'),
  Greek: chars('α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ ς τ υ φ χ ψ ω ϑ ϕ ϵ Α Β Γ Δ Ε Ζ Η Θ Ι Κ Λ Μ Ν Ξ Ο Π Ρ Σ Τ Υ Φ Χ Ψ Ω'),
  'Super- and subscript': chars('⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁼ ⁽ ⁾ ⁿ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₊ ₋ ₌ ₍ ₎'),
  Arrows: chars('← → ↑ ↓ ↔ ↕ ⇐ ⇒ ⇑ ⇓ ⇔ ⇌ ⇋ ⇄ ⇆ ↺ ↻ ↶ ↷ ⟶ ⟵ ⟷ ⟹ ⇀ ↽ ↼ ⇁ ⤳ ↯ ➝ ➞'),
  Maths: chars('+ − × ÷ ± ∓ = ≠ ≈ ≅ ≡ ∝ < > ≤ ≥ ≪ ≫ ∑ ∏ ∫ ∮ ∂ ∇ √ ∛ ∞ ∅ ∈ ∉ ⊂ ⊃ ∪ ∩ ∀ ∃ ¬ ∧ ∨ ⊥ ∥ ∠ ° ′ ″ ‰ ‱'),
  'Shapes and marks': chars('• ◦ ○ ● □ ■ △ ▲ ▽ ▼ ◇ ◆ ☆ ★ ✓ ✗ ✱ ✳ ⊗ ⊘ ♀ ♂ ⚠ ☢ ☣ ⚡ ♨ ☠ § ¶ ‖ ¦'),
};
/** Where some Unicode blocks start, to jump there in the list of all characters. */
export const BLOCKS = [
  ['Basic Latin', 0x20], ['Latin-1 Supplement', 0xa0], ['Latin Extended', 0x100], ['IPA and modifier letters', 0x250], ['Combining marks', 0x300], ['Greek and Coptic', 0x370],
  ['Cyrillic', 0x400], ['General punctuation', 0x2000], ['Superscripts and subscripts', 0x2070], ['Currency', 0x20a0], ['Letterlike symbols', 0x2100],
  ['Number forms', 0x2150], ['Arrows', 0x2190], ['Mathematical operators', 0x2200], ['Technical', 0x2300], ['Enclosed alphanumerics', 0x2460],
  ['Box drawing', 0x2500], ['Geometric shapes', 0x25a0], ['Miscellaneous symbols', 0x2600], ['Dingbats', 0x2700], ['Supplemental arrows', 0x27f0],
  ['Mathematical symbols', 0x2980], ['Supplemental operators', 0x2a00], ['Mathematical letters', 0x1d400], ['Emoji', 0x1f300],
];
// Characters worth listing: assigned, and neither control characters, surrogates nor private use.
const SHOWN = /^[^\p{Cn}\p{Cc}\p{Cs}\p{Co}]$/u;
const PAGE = 160;

/** The next `n` characters worth listing, from code point `from`. */
export function charactersFrom(from, n = PAGE) {
  const out = [];
  for (let c = Math.max(0x20, from); c <= 0x10ffff && out.length < n; c++) {
    if (c >= 0xd800 && c <= 0xdfff) { c = 0xdfff; continue; }
    const s = String.fromCodePoint(c);
    if (SHOWN.test(s)) out.push(s);
  }
  return out;
}
/** Read "03B1", "U+03B1" or "0x3b1" as a code point. */
export function readCode(text) {
  const t = text.trim().replace(/^(u\+|0x|\\u)/i, ''), n = /^[0-9a-f]{1,6}$/i.test(t) ? parseInt(t, 16) : NaN; // hexadecimal, as in Word
  return n >= 0 && n <= 0x10ffff ? n : null;
}
const code = s => 'U+' + s.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');

/** Put a symbol where the user is typing, or start a caption with it. */
function insertSymbol(app, s) {
  const { editor } = app, recent = [s, ...(storage.getJSON(RECENT) || []).filter(x => x !== s)].slice(0, 24);
  storage.setJSON(RECENT, recent);
  if (editor.box) {
    editor.box.element.focus();
    document.execCommand('insertText', false, s);
    return;
  }
  app.files.pasteCaption(s);
  editor.editText([...editor.sel][0]);
  // put the caret after the symbol, so the next one follows it
  const el = editor.box?.element;
  if (el?.isContentEditable) getSelection().selectAllChildren(el), getSelection().collapseToEnd();
}

export function symbolPanel(app, anchor) {
  const hint = h('span', { className: 'code', textContent: 'Click a symbol to insert it' });
  const grid = h('div', { className: 'symgrid' });
  const keep = e => { if (!e.target.closest('input, select')) e.preventDefault(); }; // the text being typed keeps the focus
  const show = list => grid.replaceChildren(...list.map(s => h('button', {
    textContent: s, title: code(s), onclick: () => insertSymbol(app, s),
    onpointerenter: () => { hint.textContent = `${s}  ${code(s)}`; },
  })));
  let start = 0x370;
  const all = from => { start = Math.max(0x20, from); show(charactersFrom(start)); jump.value = ''; blocks.value = String([...BLOCKS].reverse().find(b => b[1] <= start)?.[1] ?? 0x20); };
  const blocks = h('select', { ariaLabel: 'Unicode block', onchange: e => { tabs.value = 'All characters'; all(+e.target.value); } }, ...BLOCKS.map(([name, at]) => h('option', { value: String(at), textContent: name })));
  const jump = h('input', {
    placeholder: 'Code, e.g. 03B1', ariaLabel: 'Character code',
    onkeydown: e => { if (e.key === 'Enter') { const n = readCode(jump.value); if (n !== null) { tabs.value = 'All characters'; all(n); } e.preventDefault(); } e.stopPropagation(); },
  });
  const pager = h('span', { className: 'pager' },
    h('button', { textContent: '‹', title: 'Earlier characters', onclick: () => all(start - 600) }),
    h('button', { textContent: '›', title: 'Later characters', onclick: () => { const list = charactersFrom(start); all(list.length ? list.at(-1).codePointAt(0) + 1 : start); } }));
  const tabs = h('select', {
    ariaLabel: 'Symbols', onchange: () => {
      const v = tabs.value;
      pager.hidden = v !== 'All characters';
      if (v === 'All characters') all(start);
      else show(v === 'Recently used' ? storage.getJSON(RECENT) || [] : SETS[v]);
    },
  }, ...['Recently used', ...Object.keys(SETS), 'All characters'].map(v => h('option', { value: v, textContent: v })));
  const el = panel(anchor, [h('div', { className: 'symbols' }, h('div', { className: 'row' }, tabs, blocks, jump, pager), grid, hint)], 'symbol-menu');
  el.addEventListener('mousedown', keep);
  tabs.value = (storage.getJSON(RECENT) || []).length ? 'Recently used' : 'Chemistry';
  tabs.onchange();
}
