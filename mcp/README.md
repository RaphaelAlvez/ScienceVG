# Drawing with an AI assistant

This folder lets an AI assistant make figures with ScienceVG. You ask for "the Suzuki coupling of 4-bromoanisole, with conditions", it writes down the structures, and ScienceVG draws them. The result is an ordinary ScienceVG file, so you can open it and change anything.

It works with any assistant that runs local servers for the Model Context Protocol (MCP), such as Claude Code and the Claude desktop app. The website does not use it.

## Setting it up

You need [Node](https://nodejs.org) 22 or newer, Chrome, Edge or Chromium, and a copy of this repository. There is nothing to install or build.

- **Claude Code, in this repository:** it finds [`.mcp.json`](../.mcp.json) and asks whether to use it.
- **Claude Code, everywhere:** `claude mcp add --scope user sciencevg -- node C:\path\to\ScienceVG\mcp\server.js`
- **Claude desktop app:** *Settings > Developer > Edit Config*, add this, and restart the app:

```json
{ "mcpServers": { "sciencevg": { "command": "node", "args": ["C:\\path\\to\\ScienceVG\\mcp\\server.js"] } } }
```

Without an assistant: `node mcp/draw.js figure.json scheme.svg`.

## What it can do

| Tool | |
| --- | --- |
| `draw_figure` | Molecules, reactions with conditions, mechanisms with curved arrows and tables of compounds, from SMILES. |
| `read_drawing` | Look at a drawing: ScienceVG, CDXML, CDX, Molfile, RXN, or a Word or PowerPoint file with drawings in it. |
| `edit_drawing` | Change single atoms, bonds, arrows and texts, or add shapes and orbitals. |

Figures are saved as SVG, PNG, CDXML, Molfile, RXN or PowerPoint. Existing files are only replaced when the assistant is told to.

## Where things go

Drawing happens on your computer, in a browser without a window that can only be reached from your computer. ScienceVG sends nothing anywhere. The assistant is a different matter: what you ask it, and the pictures it checks, go to the company that runs it. Do not use it for structures you may not share.

| Setting (environment variable) | |
| --- | --- |
| `SCIENCEVG_FOLDER` | Where files go when only a name is given. Otherwise the open project, or `ScienceVG` in your home folder. |
| `SCIENCEVG_BROWSER` | The program file of the browser, when it is not found. |

## Limits

- Cages and bridged rings (morphine, camphor) and very crowded molecules can overlap. The assistant is told when that happens; *Clean up* or moving a few atoms in ScienceVG fixes it.
- Stereochemistry is drawn for tetrahedral centres and double bonds, not for axes, planes or metals.

## The files

`server.js` speaks the protocol, `tools.js` describes the tools, `browser.js` starts the browser, `page.js` runs in it, and `figure.js` turns a description into a drawing.
