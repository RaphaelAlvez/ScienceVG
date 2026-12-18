# What ScienceVG does

The full list of features. For an overview, see the [README](README.md).

## Drawing

- Draws bonds, rings, chains, charges, lone pairs, arrows, shapes, brackets and captions.
- Buttons with a small corner mark hold several tools. Right-click to pick another; the button remembers it.
- Arrows bend. Drag the middle dot to curve one, for electron pushing or a catalytic cycle, and drag an end to make it longer along the same line or circle.
- Line and arrow ends snap to the ends and middles of other lines, arrows and brackets. A dragged end follows its line or arc, shown faintly; taken well away from it, it moves freely in 15° steps.
- Arrows break in two from their right-click menu, and a circle breaks into two curved arrows.
- Double-click an arrow to write above it. Text above and below an arrow, and atom numbers, move with their arrow or atom, and can still be dragged aside.
- The *Break bond* tool (next to the eraser) splits a bond into two radicals; a double bond becomes single, with a radical on each atom. Nothing moves.
- Bonds can cross: a bond drawn over another leaves a gap in the one underneath, as in ChemDraw. Use it for bonds into a ring (variable positions) and crowded drawings. *Bring to front* and *Send to back* choose which bond lies on top.
- Bonds from any letter of a label: start or end a bond on a letter, as in -Linker- with its bonds at L and r. Labels ScienceVG cannot read end at a bond on their right.
- Dotted bonds (hydrogen and partial bonds), aromatic circles and allyl curves (Structure > Delocalization, or right-click selected bonds or a ring). Click a curve to select just it: the side panel and right-click set solid, dashed or dotted, its side and its colour, and Delete removes only the curve. The curve follows the second lines of drawn double bonds, or else keeps to one side of the chain.
- Bonds into the middle of a ring or double bond, for η bonds and substituents at any position. A substituent there takes one H from the ring in the formula; a metal takes none.
- δ+ and δ− (with the charges and electrons tools). Lone pairs, dots and charges go straight above, below, left or right when added and on Clean up; drag lone pairs and dots round their atom with the Select tool, and charges anywhere (also out of a label).
- Attachment points: right-click an atom at the end of a bond and choose "Attachment point (wavy line)".
- Insert > Symbol: Greek letters, chemistry symbols (°, ‡, ⇌ …) and every Unicode character, as in Word.

## Changing and arranging

- Right-click anything to change it: element, charge, isotope, bond style, arrow type, font, colour, highlight, alignment, order and more.
- Colours atoms (also by element, from the Colour menu), highlights atoms and bonds, and fills rings and shapes. Right-click an element in the periodic table to put it on the Elements buttons or change its colour.
- Colours can be partly transparent (the Opacity slider in the colour menus), and the menus list the colours already used in the drawing.
- Groups (Ctrl+G) keep things together.
- Ctrl+R rotates the selection (or everything) by any angle, with buttons for the turns of 5-, 6- and 7-membered rings.
- Several pages in one drawing, and several drawings open at once in tabs above the page.

## Clean up

Clean up (Ctrl+K) follows the IUPAC recommendations for structure diagrams (2008):

- Exact regular rings, 120° zig-zag chains, straight triple bonds and C=C=C, and substituents on rings bisecting the outside angle (two of them 60° apart). Every bond out of a ring or chain end points in a multiple of 15°.
- The long axis goes horizontal (a lone benzene with upright sides, C=O above the chain), side chains bend outwards, and side chains that would cross are turned over; bonds that crossed on purpose stay crossed.
- Rings of 9 or more atoms become polygons, and puckered zig-zags on the next Clean up.
- What Clean up went by blinks: the reference in orange, and the ring bond put exactly upright or across in red.
- Pressing it again on an unchanged drawing goes by the next part: each ring once, then a double or triple bond across, then an end atom on top. One that would give the same picture again is skipped. Side chains off rings are turned back onto 30° steps.
- Well-drawn rings at an odd angle are first only lined up, then their side chains too, before anything is laid out again.
- With Settings > First Clean up set to straighten, it straightens first: rings turn so one bond is upright or across, and each side chain at an odd angle turns about its ring atom to the nearest 30°, the rest of the chain following (the bond in blue, the chain in green). The drawing is otherwise kept.
- With one bond selected, Clean up goes by that bond; with a chain selected, only the chain is put at good angles.

## Text and labels

- Captions can be bold, italic, underlined, struck through, subscript or superscript, for the whole caption or a few letters. Drag the side of a caption to wrap its text; the letters keep their size.
- Compound labels (Structure > Compound label, or right-click a molecule): a number, a custom name, the IUPAC name (from PubChem), formula, molar weight, exact mass or SMILES, centred ½–2 bond lengths under the structure. They follow the structure and update as it changes; right-click one to change what it shows or add another below.
- Carbons a corner cannot show (O=C=O, C=C=C, ethane) are written as C, or as a dot (Settings). Press C on a carbon to show or hide its C.
- Type 13C or [13C] for an isotope, and Fe(III) or Pb^IV for an oxidation number. A label with bonds on both sides may stack on two lines (N over Ac).
- Expands labels such as Boc, Cbz or TMS into structures, and shortens structures back into labels.

## Chemistry checks

- Works out formula, molecular weight, exact mass and composition, and marks atoms with too many bonds.
- The structure check flags R1 (write R^1 for R¹) and offers to fix it, and flags captions in another font or size than the rest (GR-0.3), with a button to match them. Right-click a molecule to ignore its warnings.

## Pictures

- Insert > Picture, paste one or drop an image file.
- Selecting a picture shows the Picture tab: brightness, contrast, saturation, black and white, white made see-through, opacity, crop, turn, flip and reset. The original picture is kept in the file, so every change can be undone later.

## Files, copying and other programs

- Saves drawings as ordinary SVG pictures that open again in ScienceVG as editable chemistry (see [The file format](README.md#the-file-format)).
- Opens ChemDraw `.cdxml` and `.cdx` files and Molfiles (`.mol`, `.sdf`), and exports `.cdxml`.
- Pastes ChemDraw drawings copied from Word (the embedded ChemDraw object comes back editable), and structures copied as CDXML or Molfile text (in ChemDraw: Edit > Copy As). Opening a Word file also finds the ChemDraw drawings embedded in it.
- Goes into Word and comes back: see [Drawings in Word](README.md#drawings-in-word).
- Exports PNG at print resolution, and PowerPoint files with a slide for each page (File > Export). Each structure, arrow and text is a picture of its own; copy one back into ScienceVG to edit it.
- Copy as: a PNG picture (choose the resolution and background), SVG code, or ChemDraw. "Copy as > ChemDraw" puts CDXML text on the clipboard; paste it into ChemDraw to get editable structures.
- Copy as > Structure as text: SMILES (with stereo from wedges and double bonds), Molfile, formula, molecular weight and exact mass. With the PubChem plugin also InChI, InChIKey and the IUPAC name, for compounds PubChem knows.
- Installed as an app (Chrome or Edge), it opens .svg, .cdxml, .cdx, .mol and .sdf files from the computer's Open with menu and works offline.

## Plugins that come with it

- HRMS isotope patterns with the line for an experimental section. Point at a peak to see the isotope formulas in it.
- TLC plates that stay in order: drag a spot and it keeps to its lane while its Rf changes; resize it to change its shape. Selecting any part of a plate shows the TLC tab, to add lanes and spots, give a spot a tail, make it faint or change the stain.
- PubChem lookup by name, CAS number or the drawn structure, with a card of formula, molar weight, boiling and melting point and density, which can go into the drawing with the structure. Searches are sent to PubChem.
- Import from text (Plugins > From SMILES…): SMILES, read in the browser (several molecules with dots or lines), a Molfile, or a name, CAS number or InChI looked up on PubChem.
- Atom numbering and a measuring tool.
- Any plugin can be switched off under *Plugins > Manage*.

## Privacy and storage

- Before any command or plugin sends data to an outside service (such as PubChem), ScienceVG says where it goes and asks. Tick "Don't ask again" to trust a service; Settings > Online services lists those and can ask again.
- Kept in this browser, on this computer only: the open drawings (so they come back after the window closes; can be turned off), the last copied selection, pictures used in drawings, settings, and backups you make.

## Settings

The gear at the top right: Clean up options, the style and page of this drawing and of new ones, backups in this browser (now, or every few minutes) besides the open drawings coming back after the window closes, and the online services trusted without asking.

## Limits

- Chemistry from other programs is read from ChemDraw files and V2000 Molfiles. V3000 Molfiles and RXN files are not supported yet.
- Orbitals, tables and spectra in ChemDraw files are left out. The program lists what it left out when you open a file.
- An abbreviation has one attachment point, and fragments with stereochemistry cannot be shortened.
- Word and browsers other than Word for Windows with Chrome or Edge may lose the drawing on the way back: [`test/clipboard-check.html`](test/clipboard-check.html) shows what comes back.

## Running it from the source

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run build
```

This makes `ScienceVG.html`, a single file that opens with a double-click and needs no internet connection, and `site/`, the website: that file as `index.html` with the manifest, icons and offline service worker from `web/` that make it installable.

While developing, `npm run dev` serves the program at http://localhost:5178 and rebuilds it every time you reload the page. `npm test` runs the checks.
