// Builds ScienceVG.html: one self-contained file that opens with a double-click.
//   node build.mjs           build once
//   node build.mjs --serve   build on every reload, at http://localhost:5178
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { generateContents } from './src/generate-contents.mjs';

const OUTPUT = 'ScienceVG.html', PORT = 5178;
process.chdir(fileURLToPath(new URL('.', import.meta.url)));

export async function bundle() {
  generateContents();
  const js = await build({ entryPoints: ['src/ui/main.js'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8' });
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'); // must not end the page's script early
  const html = readFileSync('src/ui/index.html', 'utf8')
    .replace('/*CSS*/', () => readFileSync('src/ui/style.css', 'utf8'))
    .replace('/*JS*/', () => code);
  writeFileSync(OUTPUT, html);
  return html;
}

await bundle();
console.log(`Built ${OUTPUT}`);

if (process.argv.includes('--serve')) {
  createServer(async (request, response) => {
    try {
      const html = await bundle();
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(html);
    } catch (e) { // show build errors in the browser
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(String(e.message));
    }
  }).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
}
