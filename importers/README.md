# Importers and exporters

One file per format, or one folder with an `index.js` when a format needs several files. The build picks up everything in here.

```js
export default {
  id: 'xyz',
  name: 'XYZ coordinates',

  // To open files:
  extensions: ['xyz'],
  read(bytes, { fileName }) {                 // bytes is a Uint8Array
    const text = new TextDecoder().decode(bytes);
    const doc = newDoc();                     // from src/core/model.js
    // ... addAtom(doc, x, y, { el: 'N' }), addBond(doc, a.id, b.id, { order: 2 })
    return { doc, notes: ['colours were left out'] };
  },

  // To export files:
  description: 'Shown on the Export page.',
  extension: 'xyz',
  type: 'chemical/x-xyz',
  write(doc, { title }) { return 'text, a Uint8Array or a Blob'; },
};
```

Leave out `read` or `write` if you only need the other one. `read` may be `async`. If a file can hold several drawings, return `{ drawings: [doc, doc] }` and the user chooses one; [`office.js`](office.js) does this.

- Positions are in points (1/72 inch) with y pointing down. A standard bond is 14.4 points long.
- `notes` is for anything you had to approximate or leave out. The user sees the list, so nothing goes missing quietly.
- Throw an `Error` with a readable message if the file cannot be used.
- `options` on an exporter adds choices to the Export page; [`png.js`](png.js) shows how.
