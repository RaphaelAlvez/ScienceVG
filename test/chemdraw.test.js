import { arrowKind } from '../src/core/arrow.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readChemDraw } from '../importers/chemdraw/read.js';
import { toCDXML } from '../importers/chemdraw/write.js';
import { parseXML } from '../importers/chemdraw/parse.js';
import { newDoc, addAtom, addBond, addObject, analyse, normalize, findRings, fillRing, adjacency, hCount } from '../src/core/model.js';
import { readAtomText, hillText } from '../src/core/chem.js';
import { addRing } from '../src/core/edit.js';
import { addImage } from '../src/core/images.js';
import { setPath } from '../src/core/path.js';
import { renderDoc } from '../src/core/render.js';
import { builtins } from '../src/generated/contents.js';
import { addAbbreviations } from '../src/core/abbreviations.js';

addAbbreviations(builtins.abbreviations);

const bytes = s => new TextEncoder().encode(s), read = (body, page = 'BoundingBox="0 0 540 720"') => readChemDraw(bytes(`<?xml version="1.0"?><!DOCTYPE CDXML SYSTEM "x" ><CDXML BondLength="14.40" LabelSize="10" LineWidth="0.60" BoldWidth="2" BondSpacing="18" HashSpacing="2.5" MarginWidth="1.6" color="0"><colortable><color r="1" g="1" b="1"/><color r="0" g="0" b="0"/><color r="1" g="0" b="0"/></colortable><fonttable><font id="3" name="Arial"/></fonttable><page id="1" ${page}>${body}</page></CDXML>`));
const objs = d => Object.values(d.objects), PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('CDXML structures', () => {
  const { doc, notes } = read(`<fragment id="2" color="4">
    <n id="10" p="100 100"/><n id="11" p="112.47 107.2" Element="7" NumHydrogens="1"><t p="1 1"><s font="3" size="10" face="96">NH</s></t></n>
    <n id="12" p="125 100" NodeType="Fragment"><fragment id="90"><n id="91" p="125 100"/><n id="92" p="1 1" NodeType="ExternalConnectionPoint"/><b id="93" B="91" E="92"/></fragment><t p="1 1"><s font="3" size="10" face="96">Boc</s></t></n>
    <n id="13" p="100 85.6" Element="8" Charge="-1" NumHydrogens="0"><t p="1 1"><s face="96">O-</s></t></n><n id="14" p="87 107" NodeType="GenericNickname"><t p="1 1"><s face="96">R</s><s face="64">1</s></t></n>
    <b id="20" B="10" E="11" Display="WedgeEnd"/><b id="21" B="11" E="12"/><b id="22" B="10" E="13" color="0"/><b id="23" B="10" E="14" Order="2" DoublePosition="Left"/></fragment>`);
  assert.deepEqual(notes, []); assert.equal(doc.preset, 'ACS Document 1996');
  const a = Object.values(doc.atoms), b = Object.values(doc.bonds); assert.equal(a.length, 5); assert.equal(b.length, 4);
  assert.equal(doc.atoms[b[0].a].el, 'N'); assert.equal(b[0].type, 'wedge'); assert.equal(b[0].color, '#ff0000'); assert.equal(b[2].color, null); assert.equal(b[3].pos, 'l');
  const n = a.find(x => x.el === 'N'); assert.equal(n.h, null); assert.equal(hCount(n, adjacency(doc)[n.id]), 1);
  assert.equal(a.find(x => x.el === 'O').charge, -1); assert.ok(a.some(x => x.label === 'R^1'));
  assert.match(renderDoc(doc), /font-size="7.2">1</);
});
test('CDXML aromatic order, captions, arrows and pages', () => {
  const ring = [0, 1, 2, 3, 4, 5].map(i => `<n id="${i + 1}" p="${100 + 14.4 * Math.cos(i * Math.PI / 3)} ${100 + 14.4 * Math.sin(i * Math.PI / 3)}"/>`).join('') + [1, 2, 3, 4, 5, 6].map(i => `<b id="${i + 10}" B="${i}" E="${i % 6 + 1}" Order="1.5"/>`).join('');
  const { doc } = read(`<fragment id="50">${ring}<ColoredMolecularArea id="60" bgcolor="4" BasisObjects="11 12 13 14 15 16"/></fragment><fragment id="51"><n id="70" p="300 50" NodeType="Nickname"><t p="300 54" Justification="Center"><s size="10" face="96">KCN</s></t></n></fragment>
    <t p="10 20" LineStarts="3 6"><s font="3" size="10">one</s><s size="10" face="32">two</s></t><t p="1 1" Visible="no"><s>hidden</s></t>
    <graphic id="80" SupersededBy="81" BoundingBox="1 1 2 2" GraphicType="Line"/><arrow id="81" ArrowheadHead="Full" ArrowheadType="Solid" Head3D="200 20 0" Tail3D="100 20 0"/><arrow id="82" ArrowheadHead="HalfLeft" ArrowheadTail="HalfLeft" ArrowShaftSpacing="300" Head3D="200 40 0" Tail3D="100 40 0"/>
    <graphic id="83" BoundingBox="30 90 30 60" GraphicType="Bracket" BracketType="Square"/><graphic id="84" BoundingBox="80 60 80 90" GraphicType="Bracket" BracketType="Square"/>`);
  assert.equal(hillText(analyse(doc).f), 'C6H6'); assert.equal(Object.values(doc.rings)[0].color, '#ff0000');
  const o = objs(doc); assert.equal(o.filter(x => x.type === 'bracket').length, 1); assert.deepEqual(o.filter(x => x.type === 'arrow').map(arrowKind), ['forward', 'equilibrium']);
  const t = o.filter(x => x.type === 'text'); assert.deepEqual(t.map(x => x.text).sort(), ['KCN', 'one\n_{two}']);
  assert.ok(Math.abs(t.find(x => x.text === 'KCN').y - (54 - 9.2)) < 0.01); // stays on its own page
});
test('export to CDXML reads back the same', () => {
  const d = newDoc(), r = addRing(d, { n: 6, aromatic: true }, { at: { x: 200, y: 200 } }), p = d.atoms[r[0]];
  const add = (txt, dx, dy, bond) => { const a = addAtom(d, p.x + dx, p.y + dy, readAtomText(txt)); addBond(d, p.id, a.id, bond); return a; };
  add('MeO', -12, -7, { type: 'hash' }); add('NH3+', 12, -7, { type: 'wedge' }).hl = '#ffdd00'; add('R^2', 0, -14.4, { type: 'wavy' }); d.atoms[r[1]].color = '#1f4fd8'; d.atoms[r[2]].isotope = 13; d.atoms[r[3]].radical = 1;
  fillRing(d, findRings(d)[0], '#aaccee');
  for (const kind of ['forward', 'resonance', 'equilibrium', 'retro', 'dashed', 'failed']) addObject(d, { type: 'arrow', kind, x1: 50, y1: 50, x2: 120, y2: 60, w: 0.6, bend: 0 });
  for (const [kind, bend] of [['curved', 12], ['curved', -20], ['fishhook', 9]]) addObject(d, { type: 'arrow', kind, x1: 300, y1: 300, x2: 350, y2: 320, w: 0.6, bend });
  addObject(d, { type: 'text', x: 40, y: 400, text: 'H_{2}O, 80 ^{o}C\n<b> & "c"', size: 12, font: 'Georgia', bold: true, italic: false, chem: false, align: 'center' });
  addObject(d, { type: 'bracket', kind: 'curly', x1: 10, y1: 10, x2: 60, y2: 80, w: 0.6, sub: '', sup: '' });
  addObject(d, { type: 'shape', kind: 'round', x1: 10, y1: 110, x2: 60, y2: 180, w: 0.6, fill: '#ff0000', color: '#ff0000', back: true }); addObject(d, { type: 'shape', kind: 'ellipse', x1: 10, y1: 210, x2: 60, y2: 280, w: 0.6, dash: true, fill: null, back: true });
  const c = addObject(d, { type: 'shape', kind: 'path', w: 0.6, fill: null, dash: false, back: false, head: 1, tail: 0, closed: false }); setPath(c, [[0, 0], [10, 30], [20, 30], [30, 0], [40, -30], [50, -30], [60, 0]].map(([x, y]) => ({ x: x + 400, y: y + 400 })));
  addObject(d, { type: 'shape', kind: 'image', img: addImage('data:image/png;base64,' + PNG), x1: 400, y1: 10, x2: 440, y2: 50, w: 0.6, back: true });
  const xml = toCDXML(d), { doc, notes } = readChemDraw(bytes(xml)), x = normalize(d); assert.deepEqual(notes, []);
  assert.equal(parseXML(xml).name, 'CDXML');
  assert.equal(hillText(analyse(doc).f), hillText(analyse(d).f)); assert.equal(analyse(doc).charge, 1);
  const atom = a => [a.el, a.label, a.charge, a.radical, a.isotope, a.color, a.hl].join(), bond = b => [b.order, b.type, b.pos, b.color, b.hl].join();
  assert.deepEqual(Object.values(doc.atoms).map(atom).sort(), Object.values(x.atoms).map(atom).map(s => s.replace('MeO', 'OMe')).sort()); assert.deepEqual(Object.values(doc.bonds).map(bond).sort(), Object.values(x.bonds).map(bond).sort());
  assert.equal(Object.keys(doc.rings).length, 1);
  const clean = l => l.map(o => { const { id, back, ...r } = o; for (const k in r) if (typeof r[k] === 'number') r[k] = +r[k].toFixed(1); if (r.pts) r.pts = r.pts.map(v => +v.toFixed(2)); return JSON.stringify(r, Object.keys(r).sort()); }).sort();
  assert.deepEqual(clean(objs(doc)), clean(objs(x)));
});

/* A minimal .cdx built by hand from the published format: header, document, page, fragment, two atoms, one double bond. */
const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [...u16(n & 0xffff), ...u16(n >>> 16)], prop = (t, b) => [...u16(t), ...u16(b.length), ...b], obj = (t, id, ...b) => [...u16(t), ...u32(id), ...b.flat(), 0, 0];
const cdx = (gap = 10) => new Uint8Array([...Buffer.from('VjCD0100'), 4, 3, 2, 1, ...Array(gap).fill(0), ...obj(0x8000, 0, obj(0x8001, 1, prop(0x0204, [0, 0, 720, 540].flatMap(v => u32(v * 65536))), obj(0x8003, 2,
  obj(0x8004, 3, prop(0x0200, [...u32(50 * 65536), ...u32(100 * 65536)])), obj(0x8004, 4, prop(0x0200, [...u32(50 * 65536), ...u32(114.4 * 65536)]), prop(0x0402, u16(8)), prop(0x042b, u16(0))),
  obj(0x8005, 5, prop(0x0604, u32(3)), prop(0x0605, u32(4)), prop(0x0600, u16(2))))))]);
test('binary CDX', () => {
  for (const gap of [10, 16]) { const { doc } = readChemDraw(cdx(gap)); assert.equal(hillText(analyse(doc).f), 'CH2O'); const o = Object.values(doc.atoms).find(a => a.el === 'O'); assert.ok(Math.abs(o.x - 114.4) < 0.01 && o.y === 50); }
});
test('damaged ChemDraw files fail cleanly', () => {
  const good = cdx(); for (let i = 1; i < good.length - 1; i += 3) { try { readChemDraw(good.slice(0, i)); } catch (e) { assert.ok(e instanceof Error && e.message.length > 5); } }
  assert.throws(() => readChemDraw(bytes('<svg/>')), /not a ChemDraw/); assert.throws(() => readChemDraw(bytes('')), /not a ChemDraw/); assert.throws(() => read(''), /empty/);
});
