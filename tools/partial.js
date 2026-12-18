// Partial charges, δ+ and δ− (IUPAC GR-5.6): a small caption beside the atom that moves with it.
import { addObject, adjacency } from '../src/core/model.js';
import { layoutLabel } from '../src/core/render.js';

const isPartial = (o, atom) => o.type === 'text' && o.on === atom && /^δ[+−]$/.test(o.text);

/** Put a δ caption on the free side of an atom: the direction furthest from its bonds, in steps of 45°. */
export function addPartial(doc, atom, sign) {
  const a = doc.atoms[atom], adj = adjacency(doc), taken = [...adj[atom].map(n => Math.atan2(n.o.y - a.y, n.o.x - a.x)), ...(a.spots || []).map(d => d * Math.PI / 180)]; // away from bonds, lone pairs and dots
  let best = -Math.PI / 4, score = -1;
  for (let k = 0; k < 8; k++) {
    const t = -Math.PI / 4 - k * Math.PI / 4, gap = Math.min(Math.PI, ...taken.map(x => Math.abs(Math.atan2(Math.sin(t - x), Math.cos(t - x)))));
    if (gap > score + 1e-6) { score = gap; best = t; }
  }
  const size = doc.style.fontSize * 0.85, label = layoutLabel(doc, a, adj[atom]);
  const d = (label ? doc.style.fontSize * 0.75 : doc.style.fontSize * 0.45) + size * 0.6;
  addObject(doc, {
    type: 'text', text: 'δ' + sign, size, font: doc.style.font, color: null, align: 'center', width: null, chem: false,
    bold: false, italic: false, underline: false, strike: false, on: atom,
    x: a.x + Math.cos(best) * d, y: a.y + Math.sin(best) * d - size * 0.6,
  });
}

export default {
  id: 'partial',
  hint: 'Click an atom to write δ+ or δ− beside it · Click again to take it away · Drag the δ to move it',
  buttons: [
    { id: 'partial.plus', name: 'Partial positive charge (δ+)', short: 'δ+', icon: 'delta-plus', options: { sign: '+' } },
    { id: 'partial.minus', name: 'Partial negative charge (δ−)', short: 'δ−', icon: 'delta-minus', options: { sign: '−' } },
  ],
  click(g) {
    if (!g.atom) return;
    const { sign } = g.options, old = Object.values(g.doc.objects).find(o => isPartial(o, g.atom));
    if (old && old.text === 'δ' + sign) delete g.doc.objects[old.id];
    else if (old) old.text = 'δ' + sign;
    else addPartial(g.doc, g.atom, sign);
  },
};
