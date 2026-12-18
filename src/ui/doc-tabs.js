// The strip of open drawings above the page: click to switch, × to close, + for a new drawing.
import { $, h } from './dom.js';
import { PAGES } from '../core/model.js';

export function buildDocTabs(app) {
  const { files } = app, strip = $('#doctabs');
  function draw() {
    const tabs = files.list();
    strip.replaceChildren(...tabs.map((t, i) => h('div', { className: 'doctab', role: 'tab', ariaSelected: String(t.current), title: t.name },
      h('button', { textContent: (t.dirty ? '● ' : '') + t.name, ariaLabel: `${t.name}${t.dirty ? ', unsaved changes' : ''}`, onclick: () => files.switchTo(i), onauxclick: e => { if (e.button === 1) files.closeTab(i); } }),
      h('button', { className: 'close', textContent: '×', title: 'Close', ariaLabel: `Close ${t.name}`, onclick: () => files.closeTab(i) }))),
    h('button', { className: 'add', textContent: '+', title: 'New drawing', ariaLabel: 'New drawing', onclick: () => files.create(app.editor.doc.preset, pageName(app.editor.doc)) }));
  }
  files.addEventListener('state', draw);
  draw();
}
/** The name of the page size of a drawing, so a new one gets the same. */
function pageName(doc) {
  const near = (a, b) => Math.abs(a - b) < 1, sizes = PAGES;
  return Object.keys(sizes).find(k => near(sizes[k][0], doc.page.w) && near(sizes[k][1], doc.page.h)) || 'A4';
}
