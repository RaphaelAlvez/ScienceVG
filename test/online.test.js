// Asking before data goes to other websites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guardFetch, outsideHost } from '../src/app/outside.js';

const HERE = 'https://example.github.io/ScienceVG/';
function setUp(answers) {
  const values = { online: { allowed: [] } }, asked = [], sent = [];
  const settings = { get: k => ({ ...values[k] }), set: (k, v) => { values[k] = { ...values[k], ...v }; } };
  const ask = async host => { asked.push(host); return answers.shift(); };
  const fetch = guardFetch(async url => { sent.push(String(url)); return 'ok'; }, { settings, ask, here: HERE });
  return { fetch, asked, sent, values };
}

test('only other sites count as outside', () => {
  assert.equal(outsideHost('https://pubchem.ncbi.nlm.nih.gov/rest/pug', HERE), 'pubchem.ncbi.nlm.nih.gov');
  assert.equal(outsideHost('icon.svg', HERE), null);
  assert.equal(outsideHost('https://example.github.io/ScienceVG/sw.js', HERE), null);
  assert.equal(outsideHost('data:text/plain,hi', HERE), null);
  assert.equal(outsideHost('https://example.org/x', 'file:///C:/ScienceVG.html'), 'example.org');
});

test('a no sends nothing and is asked again next time', async () => {
  const { fetch, asked, sent } = setUp(['no', 'once']);
  await assert.rejects(fetch('https://pubchem.ncbi.nlm.nih.gov/a'), e => e.declined && /Nothing was sent to PubChem/.test(e.message));
  assert.deepEqual(sent, []);
  assert.equal(await fetch('https://pubchem.ncbi.nlm.nih.gov/b'), 'ok');
  assert.equal(asked.length, 2);
});

test('yes holds for the session, "don’t ask again" is remembered', async () => {
  const { fetch, asked, values } = setUp(['once', 'always']);
  await fetch('https://pubchem.ncbi.nlm.nih.gov/a');
  await fetch('https://pubchem.ncbi.nlm.nih.gov/b');
  assert.equal(asked.length, 1);
  assert.deepEqual(values.online.allowed, []);
  await fetch('https://example.org/x');
  await fetch('https://example.org/y');
  assert.deepEqual(asked, ['pubchem.ncbi.nlm.nih.gov', 'example.org']);
  assert.deepEqual(values.online.allowed, ['example.org']);
  await fetch('icon.svg'); // own files never ask
  assert.equal(asked.length, 2);
});

test('requests at the same time share one question', async () => {
  const { fetch, asked, sent } = setUp(['once']);
  await Promise.all([fetch('https://pubchem.ncbi.nlm.nih.gov/1'), fetch('https://pubchem.ncbi.nlm.nih.gov/2'), fetch('https://pubchem.ncbi.nlm.nih.gov/3')]);
  assert.equal(asked.length, 1);
  assert.equal(sent.length, 3);
});
