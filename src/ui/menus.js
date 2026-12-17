// Small pop-up menus that open under a button.
import { esc } from '../core/render.js';
import { ELEMENTS, ELEMENT_LIST } from '../core/chem.js';
import { h } from './dom.js';

let open = null;
export const menuIsOpen = () => !!open;
export function closeMenu() { open?.remove(); open = null; }
addEventListener('pointerdown', e => { if (open && !open.contains(e.target)) closeMenu(); }, true);

export function popup(anchor, ...content) {
  closeMenu();
  open = h('div', { className: 'menu' }, ...content);
  document.body.append(open);
  const a = anchor.getBoundingClientRect(), m = open.getBoundingClientRect(), gap = 6;
  open.style.left = Math.max(gap, Math.min(a.left, innerWidth - m.width - gap)) + 'px';
  open.style.top = Math.max(gap, Math.min(a.bottom + 3, innerHeight - m.height - gap)) + 'px';
  open.querySelector('button')?.focus({ preventScroll: true });
}

/** items: [[label, run], ...] */
export function menu(anchor, items) {
  popup(anchor, ...items.map(([label, run]) => h('button', { html: `<span>${esc(label)}</span>`, onclick: () => { closeMenu(); run(); } })));
}

/* =================== colours =================== */
export const INK = ['#000000', '#5b6668', '#a3adaf', '#c0392b', '#d9480f', '#b7791f', '#2f7d32', '#0b6b70', '#1864ab', '#3b3fb6', '#7b2d9b', '#b3225f'];
// Soft colours for areas behind the drawing, where the black lines must stay readable.
export const SOFT = ['#ffd43b', '#ffa94d', '#ff8787', '#f783ac', '#da77f2', '#9775fa', '#748ffc', '#74c0fc', '#66d9e8', '#63e6be', '#8ce99a', '#ced4da'];

/** `none` is the label of the button that clears the colour; leave it out if there is none. */
export function colorMenu(anchor, choose, { none, colors = INK } = {}) {
  const pick = c => { closeMenu(); choose(c); };
  popup(anchor,
    h('div', { className: 'sw' }, ...colors.map(c => h('button', { style: `background:${c}`, title: c, ariaLabel: 'Colour ' + c, onclick: () => pick(c) }))),
    none ? h('button', { textContent: none, onclick: () => pick(null) }) : null,
    h('label', {}, 'More colours', h('input', { type: 'color', onchange: e => pick(e.target.value) })));
}

/* =================== periodic table =================== */
const COMMON = new Set(['H', 'B', 'C', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'Br', 'I']);
/** [first atomic number, last, row, column of the first]. Lanthanides and actinides sit in two rows below. */
const BLOCKS = [[1, 1, 1, 1], [2, 2, 1, 18], [3, 4, 2, 1], [5, 10, 2, 13], [11, 12, 3, 1], [13, 18, 3, 13], [19, 36, 4, 1], [37, 54, 5, 1], [55, 56, 6, 1], [57, 70, 8, 3], [71, 86, 6, 3], [87, 88, 7, 1], [89, 102, 9, 3], [103, 118, 7, 3]];

export function periodicMenu(anchor, choose) {
  popup(anchor, h('div', { className: 'ptable' }, ...ELEMENT_LIST.map(symbol => {
    const { z, mass } = ELEMENTS[symbol], [first, , row, column] = BLOCKS.find(([a, b]) => z >= a && z <= b);
    return h('button', {
      textContent: symbol, title: `${symbol} · ${z} · ${mass}`, className: COMMON.has(symbol) ? 'common' : '',
      style: `grid-area:${row}/${column + z - first}`, onclick: () => { closeMenu(); choose(symbol); },
    });
  })));
}
