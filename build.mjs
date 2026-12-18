// Builds ScienceVG.html: one self-contained file that opens with a double-click; and site/, the website, which is that
// file as index.html with what makes it installable as an app (web/: manifest, icons, offline service worker).
//   node build.mjs           build once
//   node build.mjs --serve   build on every reload, at http://localhost:5178
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { generateContents } from './src/generate-contents.mjs';

const OUTPUT = 'ScienceVG.html', PORT = 5178;
process.chdir(fileURLToPath(new URL('.', import.meta.url)));

export async function bundle() {
  generateContents();
  // A tag that changes whenever a file of web/ does: icon and manifest addresses carry it, so browsers and the
  // installer never reuse an old copy.
  const hash = createHash('sha1');
  for (const f of readdirSync('web').sort()) hash.update(f).update(readFileSync('web/' + f));
  const version = hash.digest('hex').slice(0, 8);
  const js = await build({ entryPoints: ['src/ui/main.js'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', define: { __WEB_VERSION__: JSON.stringify(version) } });
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'); // must not end the page's script early
  const html = readFileSync('src/ui/index.html', 'utf8')
    .replace('/*CSS*/', () => readFileSync('src/ui/style.css', 'utf8'))
    .replace('/*JS*/', () => code);
  writeFileSync(OUTPUT, html);
  mkdirSync('site', { recursive: true });
  cpSync('web', 'site', { recursive: true });
  const tagged = text => text.replace(/("|')((?:\.\/)?(?:icon[\w-]*\.(?:png|svg)|manifest\.webmanifest))\1/g, (m, q, f) => `${q}${f}?v=${version}${q}`);
  writeFileSync('site/manifest.webmanifest', tagged(readFileSync('web/manifest.webmanifest', 'utf8')));
  writeFileSync('site/sw.js', tagged(readFileSync('web/sw.js', 'utf8')).replace("const CACHE = 'sciencevg';", `const CACHE = 'sciencevg-${version}';`));
  writeFileSync('site/index.html', html);
  return html;
}

await bundle();
console.log(`Built ${OUTPUT}`);

if (process.argv.includes('--serve')) {
  createServer(async (request, response) => {
    try {
      const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1)); // (the ?v= tag is ignored here)
      const types = { webmanifest: 'application/manifest+json', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png' };
      if (/^[\w.-]+$/.test(name) && name !== 'index.html' && existsSync('web/' + name)) { // the files of the website
        response.writeHead(200, { 'content-type': types[name.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' });
        return response.end(readFileSync('web/' + name));
      }
      const html = await bundle();
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(html);
    } catch (e) { // show build errors in the browser
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(String(e.message));
    }
  }).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
}
