# What ScienceVG does

The full list of features. For an overview, see the [README](README.md).

## Drawing

- Draws bonds, rings, chains, charges, lone pairs, arrows, shapes, brackets and captions.
- Buttons with a small corner mark hold several tools. Right-click to pick another; the button remembers it.
- Arrows bend. Drag the middle dot to curve one, for electron pushing or a catalytic cycle, and drag an end to make it longer along the same line or circle.
- Line and arrow ends snap to the ends and middles of other lines, arrows and brackets. A dragged end follows its line or arc, shown faintly; taken well away from it, it moves freely in 15° steps.
- Arrows break in two from their right-click menu, and a circle breaks into two curved arrows.
- Double-click an arrow to write above it. Text above and below an arrow, and atom numbers, move with their arrow or atom, and can still be dragged aside.
- The eraser has three ways of working, all on one button (right-click it, or click it again, for the others): **Eraser** rubs out whatever you click or drag across; **Erase a box** drags a red rectangle; **Erase a free shape** draws round what should go freehand. Both of the last two still delete a single thing on a plain click. It sits next to Select, which holds the marquee and the lasso in the same way.
- Type an element on an atom: one letter for the common ones, and **two letters typed quickly** (under half a second) for the rest — p then t gives Pt, m then n gives Mn, t then i gives Ti. Whatever the first letter did alone is taken back, so the pair is a single step to undo. Leave longer between them and they stay two separate presses.
- The *Break bond* tool (next to the text tool) splits a bond into two radicals; a double bond becomes single, with a radical on each atom. Nothing moves.
- Bonds can cross: a bond drawn over another leaves a gap in the one underneath. Use it for bonds into a ring (variable positions) and crowded drawings. *Bring to front* and *Send to back* choose which bond lies on top.
- Bonds from any letter of a label: start or end a bond on a letter, as in -Linker- with its bonds at L and r. Labels ScienceVG cannot read end at a bond on their right.
- Dotted bonds (hydrogen and partial bonds), aromatic circles and allyl curves (Structure > Delocalization, or right-click selected bonds or a ring). Click a curve to select just it: the side panel and right-click set solid, dashed or dotted, its side and its colour, and Delete removes only the curve. The curve follows the second lines of drawn double bonds, or else keeps to one side of the chain.
- Bonds into the middle of a ring or double bond, for η bonds and substituents at any position. A substituent there takes one H from the ring in the formula; a metal takes none.
- δ+ and δ− (with the charges and electrons tools). Lone pairs, dots and charges go straight above, below, left or right when added and on Clean up. With the Select tool, dragging one takes it round its atom in 15° steps; hold Alt to put it anywhere instead. Point at one and a green ring shows which it is, with a line back to its atom when it was placed freely. Dragging the charge of a label takes it out of the label.
- Tables (Insert > Table, or from a plugin such as the reagent table): a grid of cells typed in on the page. Double-click a cell to type in it, or click it with the text tool; Enter goes down, Tab across, Shift for the other way.
  - **Drag a structure onto a cell and let go** and it goes into that cell, keeping its bonds, labels and colours; the cell lights up as you pass over it, and the row grows to fit. The cell is then held, so Delete empties it and another drag carries the drawing to a different cell. Right-click for "Take the drawing out" to put it back on the page.
  - Click a table to pick it up; click it again to get inside it, where **dragging across cells takes hold of a block of them**. Put the pointer on the line between two columns or rows and it lights up and the pointer changes: drag it to make them wider or taller.
  - Select a table and the **Table** tab appears, laid out as an office program lays it out: **Style** (a gallery of ready-made looks, each shown as a little picture of the table — plain, the three rules of a printed table, every row, every cell, shaded rows, a shaded heading, boxed and shaded — and heading rows), **Styling**, **Rows and columns**, and **Size** (Auto resize, bigger and smaller text).
  - Styling works on the cells you hold: line them up, make them bold or italic, shade them, write them in another colour, and clear it all again. **Borders** opens a spreadsheet's set of choices, shown as little pictures: No borders, Every cell, Outside, Thick outside, Top, Bottom, Left, Right. Outside draws the outline of the whole block, not of each cell; Top, Bottom, Left and Right add that one line to the block.
  - The line between two cells is **one line, not two**: take the borders off a cell and the line it shared with its neighbour goes too, while the neighbour keeps its other sides. A choice says nothing about the sides it does not name, so adding a line along the top never disturbs the one down the side.
  - The same is under "How this cell looks" in the right-click menu, which acts on the cell it was opened over.
  - **The Text buttons on the Home tab work on a table too.** With a table picked up they show its font and size and act on all of it; with cells taken hold of they act on those. The font and the size belong to the whole table and the table re-fits itself around the new writing; lining up, bold, italic, underline and strikethrough go cell by cell, and "Chemical formula" switches the small digits on or off for the table. Subscript and superscript say so instead: a cell writes its own.
  - Cell text is written like a caption, so the digits of a formula come out small by themselves.
- Attachment points: Structure > Groups > Open end, or right-click an atom and choose "Attachment point (wavy line)". The check flags one that has more than one bond, since it stands for a single attachment. The wavy line is neither a bond nor quite an atom: clicking anywhere along it takes hold of the point itself, so the bond it crosses is never picked up by mistake. It has no hydrogens and stays out of the formula.
- Ctrl-click picks one atom or bond at a time, leaving groups alone, so a selection can be built up piece by piece. Shift-click still takes whole groups, and Ctrl-drag still copies.
- An orbital hooked to an atom grows and shrinks about that atom, so it never slides off; Shift keeps it square.
- Highlights sit behind a label as a rounded box; the Highlight menu (in the Home tab and on right-click) offers "Round on labels" for a circle that fits the label instead. A bare vertex gets the same halo width as the bonds meeting there.
- Insert > Symbol: Greek letters, chemistry symbols (°, ‡, ⇌ …) and every Unicode character, as in Word.
- Orbitals (the side bar, Structure > Orbitals, or Insert > Orbitals): p, hybrid (sp³), a single lobe, s, d and dz². Each has a direction of its own, so it can be turned to point along a bond with the handle above the selection. A fill colour shades one phase and leaves the other white; with no fill the lobes are outlines.
- Start the drag **on an atom** and the orbital hooks onto it: it sits on the atom, points the way you drag (15° steps, Alt for any angle), and from then on moves, copies and is deleted with the atom.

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
- Pressing it again on an unchanged drawing goes by the next part: each ring once, then a double or triple bond across. One that would give the same picture again is skipped. Side chains off rings are turned back onto 30° steps.
- Well-drawn rings at an odd angle are first only lined up, then their side chains too, before anything is laid out again.
- With Settings > First Clean up set to straighten, it straightens first: rings turn so one bond is upright or across, and each side chain at an odd angle turns about its ring atom to the nearest 30°, the rest of the chain following (the bond in blue, the chain in green). The drawing is otherwise kept.
- With one bond selected, Clean up goes by that bond; with a chain selected, only the chain is put at good angles.
- With one **atom** selected, Clean up works around that atom: its bonds are spread at the usual angles (180° when it is linear, 120° for two or three, 120° plus 60° on the far side for four) and the chain on each is laid out at 30° steps. Bonds into a ring stay put and the rest are fitted around them.
- A **metal** centre (anything with no fixed valence, and the M placeholder) is drawn as its coordination shape instead, upright, with wedges and hashes for the bonds that come forward and go behind: four bonds give a tetrahedron, then square planar, then a see-saw on each further press; five a trigonal bipyramid; six an octahedron. Bonds drawn as dative or dashed keep their look.
- With a **reaction arrow** selected, Clean up lays out every structure of the reaction and lines them up on the arrow: each middle on the arrow's line, an even gap between them and the "+" signs, the arrow left where it is.

## Reactions

- Right-click a reaction arrow and choose **Select reaction** to select the whole reaction at once: the structures before and after the arrow, the "+" signs between them, and the text written above and below it. Nothing is stored — the reaction is read off the drawing each time, so moving a structure away from the arrow takes it out of the reaction.
- Clean up (Ctrl+K) on a selected arrow tidies the whole reaction (see Clean up above).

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
- Opens `.cdxml` and `.cdx` drawings, Molfiles (`.mol`, `.sdf`, V2000 and V3000) and reaction files (`.rxn`). Exports `.cdxml`, Molfiles (V2000 or V3000) and `.rxn`. Most chemistry editors read and write those formats.
- Pastes a chemical drawing copied from a Word document (the embedded object comes back editable), and structures copied as CDXML or Molfile text (in most editors: Edit > Copy As). Opening a Word file also finds the chemical drawings embedded in it.
- Goes into Word and comes back: see [Drawings in Word](README.md#drawings-in-word).
- Exports PNG at print resolution, and PowerPoint files with a slide for each page (File > Export). Each structure, arrow and text is a picture of its own; copy one back into ScienceVG to edit it.
- Copy as: a PNG picture (choose the resolution and background), SVG code, or CDXML. "Copy as > CDXML" puts CDXML text on the clipboard; paste it into another chemistry editor to get editable structures.
- Copy as > Structure as text: SMILES (with stereo from wedges and double bonds), Molfile, formula, molecular weight and exact mass. With the PubChem plugin also InChI, InChIKey and the IUPAC name, for compounds PubChem knows.
- Installed as an app (Chrome or Edge), it opens .svg, .cdxml, .cdx, .mol and .sdf files from the computer's Open with menu and works offline.

## Plugins that come with it

- HRMS isotope patterns with the line for an experimental section. Point at a peak to see the isotope formulas in it.
- TLC plates that stay in order: drag a spot and it keeps to its lane while its Rf changes; resize it to change its shape. Selecting any part of a plate shows the TLC tab, to add lanes and spots, give a spot a tail, make it faint or change the stain.
- PubChem lookup by name, CAS number or the drawn structure, with a card of formula, molar weight, boiling and melting point and density, which can go into the drawing with the structure. Searches are sent to PubChem.
- Import from text (Plugins > From SMILES…): SMILES, read in the browser (several molecules with dots or lines), a Molfile, or a name, CAS number or InChI looked up on PubChem.
- A reagent table for the reaction an arrow points through. Molar weights come from the structures as drawn; everything else follows from **one number per row**. Type into whichever column you actually measured — equivalents, mmol, a mass, a volume, or a yield for a product — and the rest of that row is worked out from it; the box you typed in is marked, and typing in another hands over to that one. The row you mark limiting sets the scale.
  - The **Reaction** tab comes up when a reagent table is selected, with **Edit entries** and **Add column**: structure, formula, CAS, equivalents, mmol, mass, volume, density, a stock concentration, purity and yield. The same columns are in the window. Select a reaction arrow instead and the tab offers **Add table**.
  - The Structure column puts a copy of each structure, as drawn, in its own cell.
  - A green dashed line shows which arrow a reagent table was built from, whenever either of the two is selected.
  - A density or a stock concentration turns the amount into a volume; a purity is what the bottle is, so the mass to weigh out goes up to suit. A yield typed on a product works back to how much of it there is.
  - "Density from PubChem" looks the structures up by their exact skeleton and fills in the density and the CAS number. That sends them out of the browser, so it asks first, and it says afterwards what it found and what it did not.
  - "Put it in the drawing" makes an ordinary table object below the reaction: it moves, scales, exports and is typed in like any other table, and selecting it brings its numbers back.
- Atom numbering and a measuring tool.
- Any plugin can be switched off under *Plugins > Manage*.

## Privacy and storage

- Before any command or plugin sends data to an outside service (such as PubChem), ScienceVG says where it goes and asks. Tick "Don't ask again" to trust a service; Settings > Online services lists those and can ask again.
- Kept in this browser, on this computer only: the open drawings (so they come back after the window closes; can be turned off), the last copied selection, pictures used in drawings, settings, and backups you make.

## Settings

The gear at the top right: Clean up options, the style and page of this drawing and of new ones, backups in this browser (now, or every few minutes) besides the open drawings coming back after the window closes, and the online services trusted without asking.

## Limits

- Chemistry from other programs is read from `.cdxml`/`.cdx` drawings, V2000 and V3000 Molfiles and `.rxn` reaction files. Writing the binary `.cdx` is not supported yet; `.cdxml` is.
- Tables and spectra in `.cdx` drawings are left out, and the orbitals in them are not read back yet. The program lists what it left out when you open a file.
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
