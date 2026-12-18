// Checks that tools, importers, plugins and shortcuts are complete and fit together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { builtins } from '../src/generated/contents.js';
import shortcuts from '../shortcuts.js';
import { Registry } from '../src/app/registry.js';
import { registerBuiltins } from '../src/app/builtins.js';
import { normalCombo, comboOf } from '../src/app/key-names.js';
import { findShortcut } from '../src/app/shortcuts.js';
import { core } from '../src/app/core-api.js';

const registry = new Registry();
registerBuiltins(registry, builtins, shortcuts);

test('every shortcut leads to a command or tool', () => {
  for (const [where, keys] of Object.entries(shortcuts)) {
    for (const [key, action] of Object.entries(keys)) assert.ok(registry.action(action)?.name, `${where}: ${key} -> ${action}`);
  }
});

test('key names', () => {
  assert.equal(normalCombo('shift+ctrl+k'), 'Ctrl+Shift+K');
  assert.equal(normalCombo('Ctrl+-'), 'Ctrl+-');
  const press = (key, rest = {}) => comboOf({ key, ...rest });
  assert.equal(press('k', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+K');
  assert.equal(press('N'), 'N', 'Caps Lock does not count as Shift');
  assert.equal(press('1', { shiftKey: true }), '1', 'French keyboards need Shift for digits');
  assert.equal(press('+', { ctrlKey: true }), 'Ctrl+Plus');
});

test('shortcuts depend on what is selected', () => {
  const pick = (atoms, bonds, key) => findShortcut({ registry, editor: { targets: () => ({ atoms, bonds }) } }, key)?.action;
  assert.equal(pick(['a1'], [], 'H'), 'atom.label H');
  assert.equal(pick([], ['b1'], 'H'), 'bond.set hash');
  assert.equal(pick([], [], 'H'), 'bond.hash');
  assert.equal(pick(['a1'], ['b1'], 'H'), 'atom.label H');
  assert.equal(pick(['a1'], ['b1'], '2'), 'bond.set double');
  assert.equal(pick(['a1'], [], 'V'), undefined, 'tools are not switched by accident while atoms are selected');
  assert.equal(pick(['a1'], [], 'Ctrl+Z'), 'edit.undo');
});

test('plugins load, and leave nothing behind when removed', () => {
  const before = [registry.commands.size, registry.buttons.size, registry.tools.size, registry.shortcuts.always.size];
  for (const plugin of builtins.plugins) {
    for (const key of ['id', 'name', 'version', 'author', 'description']) assert.ok(plugin[key], `${plugin.id} has ${key}`);
    plugin.setup({ core, registry, ...registry.for(plugin.id) });
  }
  assert.notDeepEqual([registry.commands.size, registry.buttons.size, registry.tools.size, registry.shortcuts.always.size], before);
  for (const plugin of builtins.plugins) registry.remove(plugin.id);
  assert.deepEqual([registry.commands.size, registry.buttons.size, registry.tools.size, registry.shortcuts.always.size], before);
});

test('a plugin cannot replace something that is already there', () => {
  assert.throws(() => registry.for('rude').addCommand({ id: 'file.save', name: 'Mine', run() {} }), /already used/);
  assert.throws(() => registry.for('rude').addCommand({ id: 'rude.x' }), /needs "name"/);
  registry.for('rude').addShortcut('Ctrl+S', 'file.print');
  assert.equal(registry.shortcuts.always.get('Ctrl+S').action, 'file.save', 'built-in shortcuts stay');
});

test('files go to the right importer', () => {
  assert.equal(registry.importerFor('a.b.SVG').id, 'sciencevg');
  assert.equal(registry.importerFor('x.cdx').id, 'chemdraw');
  assert.equal(registry.importerFor('x.xyz'), null);
  assert.deepEqual([...registry.exporters.keys()].sort(), ['chemdraw', 'png', 'pptx']);
});
