# Abbreviations

Each file is one molecule fragment with a short label. Labels can be typed on any atom, expanded into the full structure (X) and shortened again (Shift+X).

```json
{
  "name": "Boc",
  "title": "tert-butoxycarbonyl",
  "category": "Protecting groups",
  "smiles": "*C(=O)OC(C)(C)C"
}
```

| Field | Meaning |
| --- | --- |
| `name` | The label: letters, digits and hyphens, up to 15 characters. |
| `title` | The full chemical name. |
| `category` | Where it appears in the abbreviation list. |
| `smiles` | The structure. `*` marks where it is attached, always by one single bond. Stereochemistry is not supported. |
| `aliases` | Optional other spellings, such as `["TBDMS"]` for TBS. |

## Adding one

1. Copy a file, name it after the label, and change the fields.
2. Run `npm test`. It checks that every fragment can be read, drawn, expanded and shortened again.

You can also draw the fragment in the program, select it and press Shift+X. It is saved for you, and *Structure > Abbreviations* can download it as a file for this folder.

Two labels that differ only in capitals need different file names, because Windows and macOS treat `Ac.json` and `AC.json` as the same file. The label comes from `name`, not from the file name.

Formulas and masses are worked out from the SMILES, so check it carefully.
