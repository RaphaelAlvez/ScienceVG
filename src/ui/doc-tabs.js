// The strip of open drawings above the page: click to switch, × to close, + for a new drawing.
import { $, h } from './dom.js';

export function buildDocTabs(app) {
  const { files } = app, strip = $('#doctabs');
  function draw() {
    const tabs = files.list();
    strip.replaceChildren(...tabs.map((t, i) => h('div', { className: 'doctab', role: 'tab', ariaSelected: String(t.current), title: t.name },
      h('button', { textContent: (t.dirty ? '● ' : '') + t.name, ariaLabel: `${t.name}${t.dirty ? ', unsaved changes' : ''}`, onclick: () => files.switchTo(i), onauxclick: e => { if (e.button === 1) files.closeTab(i); } }),
      h('button', { className: 'close', textContent: '×', title: 'Close', ariaLabel: `Close ${t.name}`, onclick: () => files.closeTab(i) }))),
    h('button', { className: 'add', textContent: '+', title: 'New drawing', ariaLabel: 'New drawing', onclick: () => files.create() }));
  }
  files.addEventListener('state', draw);
  draw();
}
