// Draws a figure from the command line, without an assistant connected:
//   node mcp/draw.js figure.json scheme.svg scheme.png
// figure.json holds what the draw_figure tool takes; see tools.js. Existing files are replaced.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { closeBrowser } from './browser.js';
import { tools } from './tools.js';

const [source, ...files] = process.argv.slice(2);
try {
  if (!files.length) throw new Error('Usage: node mcp/draw.js figure.json output.svg [more files]');
  const spec = JSON.parse(await readFile(source, 'utf8'));
  const [, facts] = await tools.find(t => t.name === 'draw_figure').run({ ...spec, files: files.map(f => resolve(f)), overwrite: true });
  console.log(facts.text);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally { await closeBrowser(); }
