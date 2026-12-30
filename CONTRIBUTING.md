# Contributing

## Layout

```
abbreviations/     molecule fragments with a short label, one JSON file each
importers/         file formats, for opening and exporting
plugins/           plugins that come with ScienceVG
tools/             drawing tools
shortcuts.js       keyboard shortcuts

src/core/          chemistry and drawing, without any user interface
  model.js           the document: atoms, bonds, objects, rings
  arrow.js           arrows and lines: their settings and the circle they follow
  edit.js            operations such as growing a bond, adding a ring or cleaning up
  chem.js            elements, labels, formulas, masses and element colours
  caption.js         the text of captions, with marks for bold, subscript and so on
  smiles.js          reading and writing SMILES
  stereo.js          drawing the stereo marks of a SMILES as wedges and E/Z double bonds
  abbreviations.js   expanding and shortening labels
  render.js          document to SVG markup
  svgfile.js         saving and opening SVG files, making PNG files
src/app/           what the program does
  registry.js        the list of all tools, commands, formats and shortcuts
  commands.js        everything a button or shortcut can do
  editor.js          the canvas: selection, zoom, undo, mouse input
  text-box.js        typing atom labels and captions on the canvas
  caption-style.js   the text buttons: font, bold, subscript, alignment
  files.js           opening, saving, clipboard, crash recovery, and the drawings open in tabs
  elements.js        which elements have buttons, and their colours
  plugins.js         installing and loading plugins
src/ui/            the window: ribbon, palette, panes, dialogs
  context-menu.js    what the right-click menus contain
  palette.js         the drawing bar, and which tools share a button
src/generated/     made by the build; do not edit

mcp/               lets an AI assistant draw with ScienceVG; not part of the website

test/              run with npm test
build.mjs          makes ScienceVG.html
```

## How it fits together

1. The build lists the files in `tools/`, `importers/`, `plugins/` and `abbreviations/`.
2. At the start, `src/ui/main.js` registers them in the registry. Built-in features and plugins use the same functions.
3. A button or shortcut runs an action by its id, such as `edit.undo` or `atom.label OMe`.
4. Mouse input goes to the current tool, which changes the document.
5. After every change the whole drawing is rendered again from the document.

The document is plain JSON. Nothing is stored in the picture, and undo simply keeps earlier copies of the JSON. Its layout is described at the top of `src/core/model.js`.

## Rules of thumb

- Change a drawing only inside `editor.change(doc => { ... })`, or through a tool's gesture. Otherwise undo misses it.
- Keep `src/core/` free of buttons, dialogs and mouse events, so it can be tested with Node.
- Prefer a plugin when only some people need a feature. Prefer a command in `commands.js` when everyone does.
- Give every function a short comment that says what it is for.
- No libraries are used at run time. Please ask in an issue before adding one.
- Old files must keep opening. When the document format changes, update `normalize()` in `model.js`.

## Licence of contributions

ScienceVG is released under [CC0 1.0](LICENSE), which places it in the public domain. By contributing, you agree to release your contribution under CC0 as well. Only add code, fragments and icons that you made yourself or that are already in the public domain.

Plugins that you publish elsewhere can have any licence you like.

## Before a pull request

Run `npm test`, then `npm run build`, and try the change in the browser. Add a test when you fix a bug in `src/core/` or `importers/`.
