// Pop-up menus: under a button, beside a tool, or where the mouse was right-clicked.
import { esc } from '../core/render.js';
import { ELEMENTS, ELEMENT_LIST } from '../core/chem.js';
import { h, prettyKeys } from './dom.js';
import { icon } from './icons.js';

let open = null, whenClosed = null;
export const menuIsOpen = () => !!open;
export function closeMenu() {
  const done = whenClosed;
  open?.remove();
  open = whenClosed = null;
  done?.();
}
addEventListener('pointerdown', e => {
  if (!open || open.contains(e.target)) return;
  closeMenu();
  if (e.target.closest?.('#stage')) e.stopPropagation(); // the click only closes the menu; it does not draw
}, true);

/** Put a menu at x, y, but inside the window. `left` is where its right edge goes if there is no room on the right. */
function place(el, x, y, left = innerWidth - 6) {
  const { width, height } = el.getBoundingClientRect(), gap = 6;
  el.style.left = Math.max(gap, x + width + gap > innerWidth ? left - width : x) + 'px';
  el.style.top = Math.max(gap, Math.min(y, innerHeight - height - gap)) + 'px';
}

/** Content under a button, or at a point { x, y } of the window. */
export function popup(anchor, ...content) {
  closeMenu();
  open = h('div', { className: 'menu' }, ...content);
  document.body.append(open);
  const a = anchor.getBoundingClientRect?.() || { left: anchor.x, bottom: anchor.y };
  place(open, a.left, a.bottom + 3);
  open.querySelector('button')?.focus({ preventScroll: true });
}

/** items: [[label, run], ...] */
export function menu(anchor, items) {
  popup(anchor, ...items.map(([label, run]) => h('button', { html: `<span>${esc(label)}</span>`, onclick: () => { closeMenu(); run(); } })));
}

/* =================== menus with submenus =================== */
/** Close the menu and do what was chosen. */
export function chooseItem(run) {
  const done = whenClosed;
  whenClosed = null;
  closeMenu();
  run();
  done?.();
}

/**
 * Open a menu beside an element, or at a point { x, y } of the window. The items are described in context-menu.js.
 * `done` runs after an item was chosen, or when the menu is closed without choosing.
 */
export function itemMenu(at, items, done = null) {
  closeMenu();
  open = list(items);
  whenClosed = done;
  document.body.append(open);
  const beside = at.getBoundingClientRect?.();
  if (beside) place(open, beside.right + 4, beside.top - 5); else place(open, at.x + 1, at.y + 1, at.x);
  open.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

/** Build one list of items. Submenus are put inside it when they open. */
function list(items) {
  const el = h('div', { className: 'menu list', role: 'menu' });
  let child = null, timer;
  const closeChild = () => { child?.menu.remove(); child?.button.setAttribute('aria-expanded', false); child = null; };
  const openChild = (button, item, focus) => {
    clearTimeout(timer);
    if (child?.button !== button) {
      closeChild();
      child = { button, menu: list(typeof item.items === 'function' ? item.items() : item.items) };
      el.append(child.menu);
      button.setAttribute('aria-expanded', true);
      const b = button.getBoundingClientRect();
      place(child.menu, b.right + 2, b.top - 6, b.left - 2);
    }
    if (focus) child.menu.querySelector('button:not(:disabled), input, select')?.focus();
  };

  // Lines between groups only where there is something on both sides.
  const shown = items.filter(i => i !== false && i !== undefined).filter((item, i, all) => item || (i && all[i - 1] && all.slice(i + 1).some(Boolean)));
  const tick = shown.some(i => i && i.checked !== undefined), pictures = shown.some(i => i?.icon);
  for (const item of shown) {
    if (!item) { el.append(h('hr')); continue; }
    if (item.element) { el.append(item.element); continue; }
    const button = h('button', {
      role: item.checked === undefined ? 'menuitem' : 'menuitemradio', disabled: !!item.disabled,
      html: (tick ? `<span class="tick">${item.checked ? '✓' : ''}</span>` : '')
        + (pictures ? `<span class="pic">${item.icon ? icon(item.icon) : ''}</span>` : '')
        + `<span class="name">${esc(item.label)}</span>`
        + (item.swatch ? `<i class="dot" style="background:${esc(item.swatch)}"></i>` : '')
        + (item.keys ? `<kbd>${esc(prettyKeys(item.keys))}</kbd>` : '') + (item.items ? '<span class="more">›</span>' : ''),
      onclick: () => item.items ? openChild(button, item, true) : chooseItem(item.run),
      onpointerenter(e) {
        if (e.pointerType !== 'mouse') return;
        clearTimeout(timer); // a short delay lets the pointer cross other items on its way into a submenu
        timer = setTimeout(() => { if (item.items) openChild(button, item); else closeChild(); }, child ? 180 : 60);
      },
    });
    if (item.checked !== undefined) button.setAttribute('aria-checked', item.checked);
    if (item.items) button.setAttribute('aria-haspopup', 'menu');
    button.openItems = item.items && (() => openChild(button, item, true));
    el.append(button);
  }
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('keydown', e => {
    if (e.target.matches('input, select') && e.key !== 'Escape') { e.stopPropagation(); return; }
    const buttons = [...el.children].filter(b => b.tagName === 'BUTTON' && !b.disabled), i = buttons.indexOf(e.target);
    const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
    if (go !== undefined) buttons.at(go % buttons.length)?.focus();
    else if (e.key === 'ArrowRight' && e.target.openItems) e.target.openItems();
    else if (e.key === 'ArrowLeft' && el.parentElement.classList.contains('menu')) el.parentElement.querySelector(':scope > [aria-expanded=true]')?.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return el;
}

/* =================== colours =================== */
export const INK = ['#000000', '#5b6668', '#a3adaf', '#c0392b', '#d9480f', '#b7791f', '#2f7d32', '#0b6b70', '#1864ab', '#3b3fb6', '#7b2d9b', '#b3225f'];
// Soft colours for areas behind the drawing, where the black lines must stay readable.
export const SOFT = ['#ffd43b', '#ffa94d', '#ff8787', '#f783ac', '#da77f2', '#9775fa', '#748ffc', '#74c0fc', '#66d9e8', '#63e6be', '#8ce99a', '#ced4da'];

/** A table of colours. `none` is the label of the button that clears the colour; leave it out if there is none. */
export function colorPanel(choose, { none, colors = INK } = {}) {
  return h('div', {},
    h('div', { className: 'sw' }, ...colors.map(c => h('button', { style: `background:${c}`, title: c, ariaLabel: 'Colour ' + c, onclick: () => choose(c) }))),
    none ? h('button', { className: 'wide', textContent: none, onclick: () => choose(null) }) : null,
    h('label', {}, 'More colours', h('input', { type: 'color', onchange: e => choose(e.target.value) })));
}
export function colorMenu(anchor, choose, options) { popup(anchor, colorPanel(c => { closeMenu(); choose(c); }, options)); }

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
