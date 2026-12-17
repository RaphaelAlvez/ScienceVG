// Lists what is in tools/, importers/, plugins/ and abbreviations/, so adding a file there is all it takes.
// Writes src/generated/contents.js, which src/ui/main.js imports. Runs before every build and test.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The modules in a folder: its .js files, and subfolders that have an index.js. */
function modulesIn(folder) {
  return readdirSync(root + folder, { withFileTypes: true }).flatMap(entry => {
    if (entry.isFile() && entry.name.endsWith('.js')) return [`${folder}/${entry.name}`];
    const index = `${folder}/${entry.name}/index.js`;
    return entry.isDirectory() && existsSync(root + index) ? [index] : [];
  }).sort();
}
function readAbbreviations() {
  return readdirSync(root + 'abbreviations').filter(f => f.endsWith('.json')).sort().map(file => {
    try { return JSON.parse(readFileSync(`${root}abbreviations/${file}`, 'utf8')); }
    catch (e) { throw new Error(`abbreviations/${file} is not valid JSON: ${e.message}`); }
  });
}

export function generateContents() {
  const imports = [], lists = [];
  for (const folder of ['tools', 'importers', 'plugins']) {
    const names = modulesIn(folder).map((file, i) => {
      imports.push(`import ${folder}${i} from '../../${file}';`);
      return folder + i;
    });
    lists.push(`  ${folder}: [${names.join(', ')}],`);
  }
  const abbreviations = readAbbreviations().map(a => '    ' + JSON.stringify(a)).join(',\n');
  const text = `// Made by src/generate-contents.mjs. Do not edit.\n${imports.join('\n')}\n\nexport const builtins = {\n${lists.join('\n')}\n  abbreviations: [\n${abbreviations},\n  ],\n};\n`;
  const file = root + 'src/generated/contents.js';
  mkdirSync(root + 'src/generated', { recursive: true });
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) generateContents();
