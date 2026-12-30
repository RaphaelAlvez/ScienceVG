# Plugins

A plugin is one JavaScript file. It can add commands, drawing tools, file formats, abbreviations and shortcuts.

```js
export default {
  id: 'my-plugin',                 // unique, letters, digits and hyphens
  name: 'My plugin',
  version: '1.0.0',
  author: 'Your name',
  description: 'One sentence about what it does.',

  setup(app) {
    app.addCommand({
      id: 'my-plugin.red-oxygens',
      name: 'Red oxygens',
      icon: 'color',
      run() {
        app.editor.change(doc => {
          for (const atom of Object.values(doc.atoms)) if (atom.el === 'O') atom.color = '#c0392b';
        });
      },
    });
  },
};
```

Commands and tools appear on the **Plugins** tab.

## Trying it and sharing it

- **Install it:** *Plugins > Install plugin*, then pick the file. Nothing needs to be built. Installing a new version of the same file replaces the old one.
- **Share it:** send people the file, or put it in this folder and open a pull request. Plugins in this folder are built into ScienceVG for everyone.
- **Switch it off:** *Plugins > Manage* lists every plugin, also the ones that come with ScienceVG. *Turn off* removes its buttons until you turn it on again; the choice is remembered.
- If an installed plugin stops the program from starting, open the page with `#no-plugins` at the end of the address and remove it under *Plugins > Manage plugins*.

Installed plugins run with full access to the page. Read the code, or trust the author, before installing one.

An installed plugin must be a single file and cannot use relative `import`s. Use `app.core` instead.

## What `app` offers

| | |
| --- | --- |
| `app.addCommand({ id, name, icon, run })` | A button on the Plugins tab. |
| `app.addTool({ id, buttons, click, drag, ... })` | A drawing tool. See [tools/README.md](../tools/README.md). |
| `app.addImporter({ ... })`, `app.addExporter({ ... })` | File formats. See [importers/README.md](../importers/README.md). |
| `app.addDescriptor({ id, name, text(app, part) })` | A line in Home > Copy as > Structure as text. `part` holds the selected structures with their groups drawn out; return the text to copy (it may be a promise). `app.core.descriptors.toSmiles(part)` gives its SMILES. |
| `app.addAbbreviation({ name, title, category, smiles })` | See [abbreviations/README.md](../abbreviations/README.md). |
| `app.addTab({ id, name, when, groups })` | A ribbon tab that appears while `when(app)` is true, for example while your objects are selected. `groups` is a list of `{ title, items }`, and the items are command ids. Commands on such a tab are not repeated on the Plugins tab. |
| `app.addRule({ id, fix(doc, before) })` | Runs after every edit, also while dragging, inside the same undo step. `before` is the drawing before the edit. Use it to keep your objects in order, as `tlc.js` does with its plates. |
| `app.addShortcut(keys, action, where)` | `where` is `always`, `onAtoms`, `onBonds` or `onCanvas`. See [shortcuts.js](../shortcuts.js). |
| `app.run(action)` | Run any command, such as `app.run('structure.clean')`. |
| `app.editor` | The canvas. See below. |
| `app.ui` | `toast(text)`, `confirm(title, text, buttons)`, `ask({ title, text, fields, action })`. For a window of your own: `h(tag, props, ...children)` makes an element, `field(label, control)` a labelled row, and `openDialog(dialog)` shows a `<dialog>` in the program's style. |
| `app.core` | The chemistry and drawing functions: `model`, `edit`, `arrow`, `caption`, `path`, `chem`, `render`, `smiles`, `stereo`, `abbreviations`, `svg`. |

The parts of `app.editor` you will use most:

- `editor.doc` is the drawing. Read it freely; its layout is described in [`src/core/model.js`](../src/core/model.js).
- `editor.change(doc => { ... })` edits it as one undo step. Always change the drawing this way.
- `editor.selected('atoms')` lists the selected atoms (also `'bonds'` and `'objects'`). `editor.select(ids)` changes the selection.
- Any object can carry `data`, plain JSON of your own (at most 4000 characters), and `link`, the id of another object. Both are saved with the drawing, and `link` follows when ids change on copy and paste.
- `editor.addEventListener('change', ...)` runs after every edit. `'select'`, `'tool'` and `'view'` work the same way.
- Use `fetch` to reach the internet. The first time a session sends anything to a site other than ScienceVG's own, the user is asked whether to send it, and can tick "Don't ask again" (undone in Settings > Online services). If they say no, `fetch` rejects with an error whose `declined` is true and whose message says nothing was sent. Show that message as it is, not as a connection problem.

## Examples

- [`number-atoms.js`](number-atoms.js): a command with a shortcut.
- [`measure.js`](measure.js): a drawing tool.
- [`tlc.js`](tlc.js): objects linked with `data` and `link`, kept in order by a rule, with a tab of their own.
- [`pubchem.js`](pubchem.js): looks things up on the web and adds structures through the Molfile importer.
- [`import-text.js`](import-text.js): draws structures from SMILES with the core SMILES reader and fragment layout, and from Molfiles, names or InChI.
- [`hrms.js`](hrms.js): a calculation with its own data table (isotope masses and abundances from NIST; the sources are at the top of the file).
