// The tools for AI assistants: from a description to a drawing, and the protocol around them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFigure } from '../mcp/figure.js';
import { findBrowser } from '../mcp/browser.js';
import { addAbbreviations } from '../src/core/abbreviations.js';
import { bounds } from '../src/core/render.js';
import { reactionOf } from '../src/core/reaction.js';
import { builtins } from '../src/generated/contents.js';

addAbbreviations(builtins.abbreviations);
const of = (doc, type) => Object.values(doc.objects).filter(o => o.type === type);

test('a reaction: structures in order, conditions on the arrow, labels under their structures', () => {
  const { doc, structures, notes } = buildFigure({ items: [
    { smiles: 'Brc1ccc([*:1])cc1', label: '1' }, { plus: true }, { smiles: 'OB(O)c1ccccc1', label: '2' },
    { arrow: 'forward', above: 'Pd(PPh3)4', below: 'K2CO3' }, { smiles: '[*:2]c1ccc(-c2ccccc2)cc1', label: '3\n92%' }],
  atoms: { 1: { label: 'CO2Me' }, 2: { label: 'CO2Me', color: 'red' } } });
  assert.deepEqual(structures.map(s => s.formula), ['C8H7BrO2', 'C6H7BO2', 'C14H12O2']);
  assert.deepEqual(notes, []);
  const [arrow] = of(doc, 'arrow'), r = reactionOf(doc, arrow.id);
  assert.deepEqual(r.texts.map(t => t.text), ['Pd(PPh3)4', 'K2CO3']);
  assert.ok(r.before.length >= 3 && r.after.length >= 1, 'the program sees a reaction in it');
  assert.equal(of(doc, 'text').filter(t => t.compound).length, 3);
  assert.equal(Object.values(doc.atoms).filter(a => a.color === '#c0392b').length, 1);
  const b = bounds(doc);
  assert.ok(b[0] >= 0 && b[1] >= 0 && b[2] <= doc.page.w && b[3] <= doc.page.h, 'it fits on its page');
});

test('a mechanism: curved arrows run between numbered atoms', () => {
  const { doc } = buildFigure({ items: [{ smiles: '[OH-:1]' }, { smiles: '[CH3:2][Br:3]' }], atoms: { 1: { lone_pairs: 3 } }, curved_arrows: [{ from: '1', to: '2' }, { from: '2-3', to: '3', electrons: 1 }] });
  const [a, b] = of(doc, 'arrow'), atoms = Object.values(doc.atoms), o = atoms.find(x => x.el === 'O'), c = atoms.find(x => x.el === 'C');
  assert.ok(Math.hypot(a.x1 - o.x, a.y1 - o.y) < 16 && Math.hypot(a.x2 - c.x, a.y2 - c.y) < 8);
  assert.ok(a.bend && a.head === 'full' && ['left', 'right'].includes(b.head));
  assert.equal(o.lone, 3);
  assert.ok(atoms.every(x => !('map' in x)));
});

test('rows and grids keep structures apart', () => {
  const { doc } = buildFigure({ grid: true, items: [{ smiles: 'c1ccccc1' }, { smiles: 'CCO' }, { new_row: true }, { smiles: 'C1CC1' }, { smiles: 'CCCCCC' }] });
  const [p, q, r] = [[0, 6], [6, 9], [9, 12]].map(s => bounds(doc, new Set(Object.keys(doc.atoms).slice(...s))));
  assert.ok(p[2] < q[0] && r[1] > p[3]);
  assert.ok(Math.abs((p[0] + p[2]) / 2 - (r[0] + r[2]) / 2) < 0.1, 'columns are centred');
});

test('mistakes are explained', () => {
  const bad = (spec, why) => assert.throws(() => buildFigure(spec), why);
  bad({ items: [] }, /at least one item/);
  bad({ items: [{ smiles: 'CC' }, { smiles: 'C1CC' }] }, /Item 2: .*ring is not closed/);
  bad({ items: [{ smiles: '[CH3:1][CH3:1]' }] }, /used twice/);
  bad({ items: [{ smiles: 'C' }], atoms: { 4: { color: 'red' } } }, /number 4/);
  bad({ items: [{ smiles: 'C' }], curved_arrows: [{ from: '1', to: '2' }] }, /Curved arrow end "1"/);
  bad({ items: [{ smiles: 'C', color: 'mauve' }] }, /not a colour/);
  assert.match(buildFigure({ items: [{ smiles: 'CC=CC' }] }).notes.join(), /E or Z/);
});

/** Send requests to the server, and collect the answers by id. */
function converse(requests, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../mcp/server.js', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.once('error', reject);
    child.once('close', () => resolve(Object.fromEntries(out.trim().split('\n').map(l => JSON.parse(l)).map(m => [m.id, m]))));
    child.stdin.end(requests.map((r, i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...r })).join('\n') + '\n');
  });
}

test('the server speaks the older and the newer form of the protocol', async () => {
  const _meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' };
  const r = await converse([
    { method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { method: 'server/discover', params: { _meta } },
    { method: 'tools/list', params: { _meta } }, { method: 'nonsense' }, { method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }]);
  assert.equal(r[1].result.protocolVersion, '2025-06-18');
  assert.ok(r[2].result.supportedVersions.includes('2026-07-28') && r[2].result.resultType === 'complete');
  assert.deepEqual(r[3].result.tools.map(t => t.name), ['draw_figure', 'read_drawing', 'edit_drawing']);
  assert.equal(r[4].error.code, -32601);
  assert.equal(r[5].error.code, -32022);
});

let browser = null;
try { browser = findBrowser(); } catch { /* the test below is skipped */ }
// Not on GitHub, where a browser that will not start would keep the website from being published.
test('drawing in a real browser, saving, and refusing to replace a file', { skip: !browser || !!process.env.CI }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'scvg-test-'));
  try {
    const call = args => [{ method: 'tools/call', params: { name: 'draw_figure', arguments: args } }];
    const r = await converse(call({ items: [{ smiles: 'CCO' }], files: ['a.svg', 'a.cdxml'] }), { SCIENCEVG_FOLDER: folder });
    assert.equal(r[1].result.isError, undefined, JSON.stringify(r[1].result.content.at(-1)));
    assert.ok(Buffer.from(r[1].result.content[0].data, 'base64').subarray(1, 4).equals(Buffer.from('PNG')));
    assert.match(readFileSync(join(folder, 'a.svg'), 'utf8'), /urn:sciencevg:document:1/);
    assert.match(readFileSync(join(folder, 'a.cdxml'), 'utf8'), /<CDXML/);
    const again = await converse(call({ items: [{ smiles: 'CCO' }], files: ['a.svg'] }), { SCIENCEVG_FOLDER: folder });
    assert.ok(again[1].result.isError && /already exists/.test(again[1].result.content[0].text));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
