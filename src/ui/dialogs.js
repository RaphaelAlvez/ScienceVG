// Messages and questions.
import { toSVG } from '../core/svgfile.js';
import { $, h, field } from './dom.js';

let toastTimer;
/** A short message at the bottom of the window. */
export function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), Math.max(3200, message.length * 55));
}

/** Show a <dialog> and remove it when it closes. Resolves with its return value. */
export function openDialog(dialog) {
  document.body.append(dialog);
  dialog.showModal();
  dialog.scrollTop = 0; // focus goes to the first button, which can be below the fold
  return new Promise(done => { dialog.onclose = () => { dialog.remove(); done(dialog.returnValue); }; });
}

/** Ask with buttons: [[value, label, isMain], ...]. Resolves with the value, or 'cancel'. */
export async function confirmBox(title, text, buttons) {
  const dialog = h('dialog', {},
    h('h2', { textContent: title }),
    h('p', { textContent: text }),
    h('div', { className: 'actions' }, ...buttons.map(([value, label, main]) => h('button', { className: main ? 'btn primary' : 'btn', textContent: label, onclick: () => dialog.close(value) }))));
  return await openDialog(dialog) || 'cancel';
}

/** Choose one of several drawings. Resolves with the document, or null. */
export async function chooseDrawing(fileName, drawings) {
  const picture = doc => h('img', { src: 'data:image/svg+xml,' + encodeURIComponent(toSVG(doc)), alt: '' });
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: `Which drawing from ${fileName}?` }),
    h('div', { className: 'drawings' }, ...drawings.map((doc, i) => h('button', { className: 'btn', ariaLabel: `Drawing ${i + 1}`, onclick: () => dialog.close(String(i)) }, picture(doc)))),
    h('div', { className: 'actions' }, h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close('') })));
  const answer = await openDialog(dialog);
  return answer ? drawings[+answer] : null;
}

/**
 * Ask for text. fields: [{ id, label, value, required, maxLength }]. Resolves with { id: text } or null.
 * `check` may return a message that explains why the answer cannot be used.
 */
export async function ask({ title, text = '', fields, action = 'OK', check = () => null }) {
  const inputs = fields.map(f => h('input', { type: 'text', value: f.value || '', required: !!f.required, maxLength: f.maxLength || 200, autocomplete: 'off' }));
  const problem = h('p', { className: 'flag', role: 'alert' });
  const answer = () => Object.fromEntries(fields.map((f, i) => [f.id, inputs[i].value.trim()]));
  const form = h('form', {
    method: 'dialog',
    onsubmit(e) { problem.textContent = check(answer()) || ''; if (problem.textContent) e.preventDefault(); },
  },
  h('h2', { textContent: title }), h('p', { textContent: text }), ...fields.map((f, i) => field(f.label, inputs[i])), problem,
  h('div', { className: 'actions' }, h('button', { type: 'button', className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }), h('button', { className: 'btn primary', value: 'ok', textContent: action })));
  const dialog = h('dialog', { className: 'narrow' }, form);
  return await openDialog(dialog) === 'ok' ? answer() : null;
}
