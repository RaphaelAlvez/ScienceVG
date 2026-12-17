// Sends key presses to the shortcuts, unless the user is typing or a window is open.
import { runShortcut } from '../app/shortcuts.js';
import { $ } from './dom.js';
import { menuIsOpen, closeMenu } from './menus.js';

const TEXT_KEYS = 'azydcx'; // Ctrl combinations that belong to the text box while typing

export function listenToKeys(app) {
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (menuIsOpen()) {
      if (e.key === 'Escape') { closeMenu(); e.preventDefault(); }
      return;
    }
    if (!$('#backstage').hidden) {
      if (e.key === 'Escape') $('#backstage').hidden = true;
      return;
    }
    const { tagName, type } = e.target, ctrl = e.ctrlKey || e.metaKey;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tagName) && type !== 'range' && type !== 'checkbox';
    if (typing && (ctrl ? TEXT_KEYS.includes(e.key.toLowerCase()) : e.key !== 'F1')) return;
    if (e.key === 'Enter' && tagName === 'BUTTON') return; // Enter presses the button
    if (runShortcut(app, e)) e.preventDefault();
  });
}
