// Break a bond homolytically: each atom keeps one electron, so both become radicals.
/**
 * Break one bond of `id`: a double bond becomes single, a single bond goes. Both atoms get a radical (at most two).
 * Nothing moves: every atom stays where it was drawn.
 */
export function breakBond(doc, id) {
  const b = doc.bonds[id];
  if (!b) return false;
  const a1 = doc.atoms[b.a], a2 = doc.atoms[b.b];
  for (const a of [a1, a2]) { a.radical = Math.min(2, a.radical + 1); a.h = null; }
  if (b.order > 1 && b.type === 'plain') { b.order -= 1; return true; }
  delete doc.bonds[id];
  return true;
}

export default {
  id: 'homolysis',
  hint: 'Click a bond to break it into two radicals · a double bond loses one bond',
  buttons: [{
    id: 'homolysis', name: 'Break bond into radicals', short: 'Break bond',
    icon: '<path d="M3 17l5-5M16 12l5-5"/><circle cx="10.5" cy="10" r="1.7" fill="#0b6b70" stroke="none"/><circle cx="13.5" cy="14" r="1.7" fill="#0b6b70" stroke="none"/>',
  }],
  click(g) {
    if (g.bond) breakBond(g.doc, g.bond);
  },
};
