// Small pictures of structures, made by the same renderer as the page.
import { newDoc, addAtom, addBond, setAtomText } from '../core/model.js';
import { addRing, sprout } from '../core/edit.js';
import { renderDoc, bounds } from '../core/render.js';
import { drawFragment } from '../core/abbreviations.js';
import { parseFragment } from '../core/smiles.js';

export function miniature(doc, pad = 3) {
  const b = bounds(doc);
  if (!b) return '<svg></svg>';
  const picture = renderDoc(doc).replace(/ id="[^"]*"/g, ''); // ids must stay unique in the window
  return `<svg viewBox="${b[0] - pad} ${b[1] - pad} ${b[2] - b[0] + 2 * pad} ${b[3] - b[1] + 2 * pad}" aria-hidden="true">${picture}</svg>`;
}
/** Phenol in one of the drawing styles. */
export function styleSample(preset) {
  const doc = newDoc(preset), a = addAtom(doc, 0, 0);
  addRing(doc, { n: 6, aromatic: true }, { atom: a.id, angle: Math.PI * 5 / 6 });
  setAtomText(doc, sprout(doc, a.id, {}, -Math.PI / 6).id, 'O');
  return miniature(doc, doc.style.bondLength * 0.2);
}
/** A fragment with a wavy line where it is attached. */
export function fragmentPicture(smiles) {
  const doc = newDoc(), from = addAtom(doc, 0, 0), to = addAtom(doc, 14.4, 0);
  drawFragment(doc, parseFragment(smiles), to, 0);
  addBond(doc, from.id, to.id);
  const up = addAtom(doc, 0, -5), down = addAtom(doc, 0, 5);
  addBond(doc, up.id, down.id, { type: 'wavy' });
  return miniature(doc);
}
