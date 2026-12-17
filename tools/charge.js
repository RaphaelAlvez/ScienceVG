// Raise or lower an atom's charge, written as a plain sign or in a circle.
import { addCharge } from '../src/core/edit.js';
import { chargeOf } from '../src/core/render.js';

export default {
  id: 'charge',
  hint: 'Click an atom to change its charge',
  buttons: [
    { id: 'charge.plus', name: 'Positive charge', short: 'Charge +', icon: 'plus', options: { q: 1, circled: false } },
    { id: 'charge.minus', name: 'Negative charge', short: 'Charge −', icon: 'minus', options: { q: -1, circled: false } },
    { id: 'charge.circledPlus', name: 'Positive charge in a circle', short: 'Circled +', icon: 'plus-circle', options: { q: 1, circled: true } },
    { id: 'charge.circledMinus', name: 'Negative charge in a circle', short: 'Circled −', icon: 'minus-circle', options: { q: -1, circled: true } },
  ],
  click(g) {
    if (!g.atom) return;
    const atom = g.doc.atoms[g.atom], { q, circled } = g.options, before = chargeOf(atom);
    // The same charge in the other style: change only the style.
    if (Math.sign(before) !== q || atom.circled === circled) addCharge(atom, q);
    if (Math.sign(before) !== -q) atom.circled = circled;
    if (!chargeOf(atom)) atom.circled = false;
  },
};
