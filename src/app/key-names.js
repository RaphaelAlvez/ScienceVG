// Turns key presses and the text in shortcuts.js into one common spelling, such as "Ctrl+Shift+K".

/** Tidy up a written shortcut: "shift+ctrl+k" -> "Ctrl+Shift+K". Write the + key as "Plus". */
export function normalCombo(text) {
  const parts = text.split('+').map(p => p.trim()), key = parts.pop();
  const has = name => parts.some(p => p.toLowerCase() === name);
  return combo(has('ctrl') || has('cmd'), has('alt'), has('shift'), key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1));
}

/** The shortcut spelling of a keydown event. Cmd counts as Ctrl on a Mac. */
export function comboOf(e) {
  const letter = /^[a-z]$/i.test(e.key);
  const key = letter ? e.key.toUpperCase() : { '+': 'Plus', ' ': 'Space' }[e.key] || e.key;
  // Digits and signs need Shift on some keyboards (French AZERTY, for one), so Shift only counts with letters and named keys.
  const shift = e.shiftKey && (letter || (key.length > 1 && key !== 'Plus'));
  return combo(e.ctrlKey || e.metaKey, e.altKey, shift, key);
}

const combo = (ctrl, alt, shift, key) => `${ctrl ? 'Ctrl+' : ''}${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${key}`;
