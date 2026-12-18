// ChemDraw drawings embedded by Word: in its Rich Text on the clipboard, and in .docx files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCompoundFile, chemDrawInCompoundFile, chemDrawInRTF } from '../src/core/ole.js';

/** A small compound file with one stream, CONTENTS, large enough to use ordinary sectors. */
function compoundFile(contents) {
  const n = Math.ceil(contents.length / 512), out = new Uint8Array(512 * (3 + n)), v = new DataView(out.buffer);
  [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].forEach((b, i) => { out[i] = b; });
  v.setUint16(24, 0x3e, true); v.setUint16(26, 3, true); v.setUint16(28, 0xfffe, true); v.setUint16(30, 9, true); v.setUint16(32, 6, true);
  v.setUint32(44, 1, true); v.setInt32(48, 1, true); v.setUint32(56, 4096, true); v.setInt32(60, -2, true); v.setInt32(68, -2, true);
  for (let i = 0; i < 109; i++) v.setInt32(76 + i * 4, i ? -1 : 0, true);
  const fat = new DataView(out.buffer, 512, 512);
  for (let i = 0; i < 128; i++) fat.setInt32(i * 4, -1, true);
  fat.setInt32(0, -3, true); fat.setInt32(4, -2, true);
  for (let s = 2; s < 2 + n; s++) fat.setInt32(s * 4, s + 1 < 2 + n ? s + 1 : -2, true);
  const entry = (i, name, type, start, size) => {
    const o = 1024 + i * 128;
    [...name].forEach((c, k) => v.setUint16(o + k * 2, c.charCodeAt(0), true));
    v.setUint16(o + 64, (name.length + 1) * 2, true); out[o + 66] = type;
    v.setInt32(o + 68, -1, true); v.setInt32(o + 72, -1, true); v.setInt32(o + 76, i ? -1 : 1, true);
    v.setInt32(o + 116, start, true); v.setUint32(o + 120, size, true);
  };
  entry(0, 'Root Entry', 5, -2, 0);
  entry(1, 'CONTENTS', 2, 2, contents.length);
  out.set(contents, 512 * 3);
  return out;
}
const cdx = Uint8Array.from({ length: 5000 }, (_, i) => i < 8 ? 'VjCD0100'.charCodeAt(i) : i % 251);
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
/** What Word writes for an embedded object: an OLE 1 header with the class name, then the compound file. */
function ole1(file, cls = 'ChemDraw.Document.6.0') {
  const name = new TextEncoder().encode(cls + '\0'), head = new DataView(new ArrayBuffer(12 + name.length + 12));
  head.setUint32(0, 0x501, true); head.setUint32(4, 2, true); head.setUint32(8, name.length, true);
  new Uint8Array(head.buffer).set(name, 12);
  head.setUint32(12 + name.length + 8, file.length, true);
  return new Uint8Array([...new Uint8Array(head.buffer), ...file]);
}

test('compound files: streams are found', () => {
  const file = compoundFile(cdx);
  assert.deepEqual([...readCompoundFile(file).keys()], ['CONTENTS']);
  assert.deepEqual([...chemDrawInCompoundFile(file)], [...cdx]);
  assert.equal(chemDrawInCompoundFile(compoundFile(new Uint8Array(5000))), null, 'not a ChemDraw drawing');
  assert.equal(chemDrawInCompoundFile(new Uint8Array(600)), null, 'not a compound file');
});

test('ChemDraw objects in Word\'s Rich Text', () => {
  const data = hex(ole1(compoundFile(cdx))).replace(/(.{128})/g, '$1\r\n');
  const rtf = `{\\rtf1 text {\\object\\objemb{\\*\\objclass ChemDraw.Document.6.0}{\\*\\objdata ${data}}} more {\\object{\\*\\objdata ${data}}}}`;
  const found = chemDrawInRTF(rtf);
  assert.equal(found.length, 2);
  assert.deepEqual([...found[0]], [...cdx]);
  assert.deepEqual(chemDrawInRTF('{\\rtf1 plain text}'), []);
});
