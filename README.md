# ScienceVG

An image editor based on SVG for chemistry and science images. This was completely vibe coded.

**[Open ScienceVG online](https://raphaelalvez.github.io/ScienceVG/)**, with nothing to install.

ScienceVG (ScVG for short) is a chemical structure editor whose files are ordinary SVG pictures. A saved drawing opens in Illustrator, Inkscape or any browser, and opens again in ScienceVG as editable chemistry.

It is built to be extended. Tools, file formats, abbreviations and shortcuts each live in their own folder or file, and plugins can be installed while the program is running.

## What it does

- Draws bonds, rings, chains, charges, lone pairs, arrows, shapes, brackets and captions.
- Right-click anything to change it: element, charge, isotope, bond style, arrow type, font, colour, highlight, alignment, order and more.
- Arrows bend. Drag the middle dot to curve one, for electron pushing or a catalytic cycle, and drag an end to make it longer along the same line or circle.
- Buttons with a small corner mark hold several tools. Right-click to pick another; the button remembers it.
- Colours atoms (also by element, from the Colour menu), highlights atoms and bonds, and fills rings and shapes. Right-click an element in the periodic table to put it on the Elements buttons or change its colour.
- Insert > Symbol: Greek letters, chemistry symbols (°, ‡, ⇌ …) and every Unicode character, as in Word.
- Colours can be partly transparent (the Opacity slider in the colour menus), and the menus list the colours already used in the drawing.
- Attachment points: right-click an atom at the end of a bond and choose "Attachment point (wavy line)".
- Groups (Ctrl+G) keep things together. Arrows break in two from their right-click menu, and a circle breaks into two curved arrows.
- Several pages in one drawing, and several drawings open at once in tabs above the page.
- Captions can be bold, italic, underlined, struck through, subscript or superscript, for the whole caption or a few letters. Drag the side of a caption to wrap its text; the letters keep their size.
- Double-click an arrow to write above it. Text above and below an arrow, and atom numbers, move with their arrow or atom, and can still be dragged aside.
- Works out formula, molecular weight, exact mass and composition, and marks atoms with too many bonds.
- Expands labels such as Boc, Cbz or TMS into structures, and shortens structures back into labels.
- Opens ChemDraw `.cdxml` and `.cdx` files and Molfiles (`.mol`, `.sdf`), and exports `.cdxml`.
- Pastes ChemDraw drawings copied from Word (the embedded ChemDraw object comes back editable), and structures copied as CDXML or Molfile text (in ChemDraw: Edit > Copy As). Opening a Word file also finds the ChemDraw drawings embedded in it.
- Plugins that come with it: HRMS isotope patterns with the line for an experimental section, TLC plates, atom numbering and a measuring tool. Any plugin can be switched off under *Plugins > Manage*.
- Goes into Word and comes back: see [Drawings in Word](#drawings-in-word).
- Exports PNG at print resolution, and PowerPoint files with a slide for each page (File > Export). Each structure, arrow and text is a picture of its own; copy one back into ScienceVG to edit it.
- Copy as: a PNG picture (choose the resolution and background), SVG code, or ChemDraw. "Copy as > ChemDraw" puts CDXML text on the clipboard; paste it into ChemDraw to get editable structures.

## Drawings in Word

1. Select the drawing, copy it and paste it into Word.
2. To change it later, copy the picture in Word and paste it into ScienceVG. It is an editable drawing again, also after the document was saved and opened on another computer.
3. Copy the changed drawing and paste it over the old picture.

Copy only the picture, without text around it. The first time, the browser asks whether ScienceVG may read the clipboard. You can also open the `.docx` file in ScienceVG and choose a drawing from it; the file itself is not changed.

Tested with Word for Windows and Microsoft Edge. Other combinations may lose the drawing: [`test/clipboard-check.html`](test/clipboard-check.html) shows what comes back.

## Running it

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run build
```

This makes `ScienceVG.html`, a single file that opens with a double-click and needs no internet connection.

While developing, `npm run dev` serves the program at http://localhost:5178 and rebuilds it every time you reload the page. `npm test` runs the checks.

## Extending it

| I want to add | Look in |
| --- | --- |
| a plugin | [`plugins/`](plugins/README.md) |
| a drawing tool | [`tools/`](tools/README.md) |
| a file format | [`importers/`](importers/README.md) |
| an abbreviation | [`abbreviations/`](abbreviations/README.md) |
| a keyboard shortcut | [`shortcuts.js`](shortcuts.js) |

The build finds new files in these folders by itself. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the rest of the code is organised.

## The file format

A drawing is an SVG file. Every molecule, atom and bond is its own element with a fixed `id`, so it can be animated with CSS or JavaScript:

```css
#b12 { animation: fade 1s infinite alternate; }
```

The editable drawing is stored as JSON inside `<metadata>`, under the namespace `urn:sciencevg:document:1`. Programs that do not know ScienceVG ignore it. Word removes that part when it saves a document, so the same JSON is also stored, compressed, as the `id` of an invisible element. Changes made to the picture in another program are not read back, because ScienceVG always redraws from the JSON.

## Limits

- Chemistry from other programs is read from ChemDraw files and V2000 Molfiles. V3000 Molfiles and RXN files are not supported yet.
- Orbitals, tables and spectra in ChemDraw files are left out. The program lists what it left out when you open a file.
- An abbreviation has one attachment point, and fragments with stereochemistry cannot be shortened.

## Licence

ScienceVG is in the public domain under [CC0 1.0](LICENSE). You can use, change, share and sell it for any purpose, without asking and without giving credit.

ChemDraw is a trademark of Revvity. ScienceVG is an independent project and is not connected to or endorsed by Revvity.
