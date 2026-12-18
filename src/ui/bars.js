// The title bar (quick buttons and file name) and the status bar (hint, formula and zoom).
import { esc } from '../core/render.js';
import { icon, LOGO } from './icons.js';
import { $, h, withKeys } from './dom.js';

export function buildBars(app) {
  const { editor, files, registry } = app, updaters = [];

  const quick = id => {
    const c = registry.action(id);
    const el = h('button', { title: withKeys(c.name, registry.keysFor(id)), ariaLabel: c.name, html: icon(c.icon), onclick: () => app.run(id) });
    if (c.enabled) updaters.push(() => { el.disabled = !c.enabled(app); });
    return el;
  };
  $('#qat').innerHTML = LOGO;
  $('#qat').append(quick('app.github'), h('span', { className: 'sep' }), quick('file.save'), quick('edit.undo'), quick('edit.redo'));
  $('#titleright').append(quick('app.settings'), quick('help.shortcuts'));

  const showName = () => {
    $('#docname').innerHTML = `${esc(files.name)} <small>${files.dirty ? '· Unsaved changes' : ''}</small>`;
    document.title = `${files.dirty ? '● ' : ''}${files.name} - ScienceVG`;
  };
  files.addEventListener('state', showName);
  showName();

  // The slider is logarithmic: -2 is 25 %, 0 is 100 %, 3 is 800 %.
  const slider = h('input', { type: 'range', min: -2, max: 3, step: 0.05, ariaLabel: 'Zoom', oninput: e => editor.setZoom(2 ** e.target.value) });
  const percent = h('button', { className: 'pct', title: 'Reset to 100%', onclick: () => editor.setZoom(1) });
  $('#zoombar').append(
    h('button', { textContent: '−', ariaLabel: 'Zoom out', onclick: () => app.run('view.zoomOut') }), slider,
    h('button', { textContent: '+', ariaLabel: 'Zoom in', onclick: () => app.run('view.zoomIn') }), percent);
  updaters.push(() => {
    slider.value = Math.log2(editor.zoom);
    percent.textContent = Math.round(editor.zoom * 100) + '%';
    $('#hint').textContent = editor.hint;
  });
  return { refresh: () => updaters.forEach(update => update()) };
}
