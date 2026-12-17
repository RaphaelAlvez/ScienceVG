// Tiny helpers for building the window.
export const $ = selector => document.querySelector(selector);

/**
 * Make an element: h('button', { title: 'Save', onclick: save }, 'Save').
 * Properties are set directly; `html` sets the inner markup; unknown names become attributes.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'html') el.innerHTML = value;
    else if (key in el && key !== 'list') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.filter(c => c != null));
  return el;
}

/** "Bold bond (B)" */
export const withKeys = (name, keys) => keys ? `${name} (${prettyKeys(keys)})` : name;
const KEY_NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Plus: '+', Delete: 'Del', Escape: 'Esc', '-': '−' };
export const prettyKeys = keys => keys.replace(/[^+]+$|-$/, k => KEY_NAMES[k] || k);

/** A label with a control next to it. */
let fieldCount = 0;
export function field(label, control) {
  control.id = 'field' + ++fieldCount;
  return h('div', { className: 'field' }, h('label', { htmlFor: control.id, textContent: label }), control);
}
export function selectField(options, value, set) {
  const el = h('select', { onchange: e => set(e.target.value) }, ...options.map(([v, label]) => h('option', { value: v, textContent: label })));
  el.value = value;
  return el;
}
export function numberField(value, set, { min = 0, max = 999, step = 1 } = {}) {
  return h('input', {
    type: 'number', value, min, max, step,
    onchange(e) { // out of range: put the old value back
      const n = +e.target.value;
      if (e.target.value !== '' && n >= min && n <= max) set(n); else e.target.value = value;
    },
  });
}
