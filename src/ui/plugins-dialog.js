// Plugins > Manage plugins: what is installed, switching any plugin off, and removing installed ones.
import { h } from './dom.js';
import { openDialog } from './dialogs.js';

export function showPlugins(app) {
  const { plugins } = app;
  const row = p => h('div', { className: 'entry' },
    h('div', {},
      h('b', { textContent: p.name }), h('span', { className: 'note-text', textContent: [p.version, p.author && `by ${p.author}`, p.builtin && 'comes with ScienceVG', !p.on && 'off'].filter(Boolean).join(' · ') }),
      h('p', { textContent: p.description }),
      p.error ? h('p', { className: 'flag', textContent: `This plugin stopped with an error: ${p.error}` }) : null),
    h('div', { className: 'row' },
      h('button', { className: 'btn', textContent: p.on ? 'Turn off' : 'Turn on', ariaLabel: `${p.on ? 'Turn off' : 'Turn on'} ${p.name}`, onclick: () => plugins.setOn(p.id, !p.on) }),
      p.builtin ? null : h('button', { className: 'btn', textContent: 'Remove', ariaLabel: `Remove ${p.name}`, onclick: () => plugins.remove(p.id) })));

  const list = h('div', { className: 'entries' }), draw = () => list.replaceChildren(...plugins.list.map(row));
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: 'Plugins' }),
    h('p', { textContent: 'A plugin is one .js file. You can also drop it on this window to install it.' }),
    list,
    h('div', { className: 'actions' },
      h('button', { className: 'btn', textContent: 'Install plugin', onclick: () => plugins.chooseFile() }),
      h('button', { className: 'btn primary', textContent: 'Close', onclick: () => dialog.close() })));
  draw();
  plugins.addEventListener('change', draw);
  openDialog(dialog).then(() => plugins.removeEventListener('change', draw));
}
