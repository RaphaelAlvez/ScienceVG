# ScienceVG

An image editor mainly focused on chemical structures. The idea was to build something based on SVG while keeping it powerful enough to make images to the same standard as other well-established editors.

This project was completely vibe coded for my needs and I understand that some people are not comfortable using tools mainly developed with AI.

Because confidentiality matters in science, ScienceVG never sends your drawings anywhere. Everything runs on your computer. Data leaves it only when you use a plugin that looks something up online, such as PubChem, and ScienceVG asks you before the first time. Your open drawings, settings and any backups you make are kept in your browser on your computer, and you can turn that off. Your files are saved wherever you save them.

**[Open ScienceVG online](https://raphaelalvez.github.io/ScienceVG/)**, with nothing to install. To keep it as a local app, with its own window and icon and working offline, click **Install app** at the top right (or the install icon in the address bar) in Chrome or Edge. You can also download this repo and build "ScienceVG.html", a single file that runs locally (see [how to build it](FEATURES.md#running-it-from-the-source)).

ScienceVG (ScVG for short) is a chemical structure editor whose files are ordinary SVG pictures. A saved drawing opens in Illustrator, Inkscape or any browser, and opens again in ScienceVG as editable chemistry. You can also paste images into Microsoft Word and PowerPoint and, when needed, copy them back into ScVG for editing.

To make switching easier, some support for other formats such as .cdxml, .cdx, .mol and .sdf is included but the goal is to make this an independent editor.
But don't worry. You can still export your drawings back so your supervisor doesn't need to change apps.

It is built to be extended. Tools, file formats, abbreviations and shortcuts each live in their own folder or file, and plugins can be installed while the program is running.

This is a work in progress, so the file format and app layout may still change.

## What it does

- Draw any molecule and reaction you need for your project.
<img width="479" height="260" alt="image" src="https://github.com/user-attachments/assets/47add4f9-eb49-4678-9f9b-891b3ed553d8" />


- Customize everything to make beautiful images.
<img width="262" height="268" alt="image" src="https://github.com/user-attachments/assets/63edb68d-1577-46de-8139-2a811b14d814" />


- Add color to your structures, draw reactions, add shapes and images.
<img width="201" height="108" alt="image" src="https://github.com/user-attachments/assets/625f3b78-aa00-4494-a083-5a3ce1b22409" />


- Everything you expect from an image editor and a chemical structure drawing app is here.
  - Group, rotate, align, connect arrows and shapes, etc.
  <img width="429" height="49" alt="image" src="https://github.com/user-attachments/assets/a8decd23-40b9-469d-9c1c-2d2bd6ac7115" />
  <img width="825" height="56" alt="image" src="https://github.com/user-attachments/assets/a0299cd9-bdff-432b-a775-4db9b6392af0" />


See **[everything it does](FEATURES.md)** for the full list of features, limits and how to build it from the source.

## Drawings in Word

1. Select the drawing, copy it and paste it into Word.
2. To change it later, copy the picture in Word and paste it into ScienceVG. It is an editable drawing again, also after the document was saved and opened on another computer.
3. Copy the changed drawing and paste it over the old picture.

Copy only the picture, without text around it. The first time, the browser asks whether ScienceVG may read the clipboard. You can also open the `.docx` file in ScienceVG and choose a drawing from it; the file itself is not changed.

Tested with Word for Windows and Chrome/Edge.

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

The editable drawing is stored as JSON inside `<metadata>`, under the namespace `urn:sciencevg:document:1`. Programs that do not know ScienceVG ignore it. Word removes that part when it saves a document, so the same JSON is also stored, compressed, as the `id` of an invisible element. 

## Limits

- Orbitals, tables and spectra in ChemDraw files are left out. The program lists what it left out when you open a file.
- Changes made to the picture in another program are currently not read back, because ScienceVG always redraws from the JSON.

## Licence

ScienceVG is in the public domain under [CC0 1.0](LICENSE). You can use, change, share and sell it for any purpose, without asking and without giving credit.

ChemDraw is a trademark of Revvity. ScienceVG is an independent project and is not connected to or endorsed by Revvity.
