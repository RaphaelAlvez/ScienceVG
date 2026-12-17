// Raise or lower an atom's charge.
import { addCharge } from '../src/core/edit.js';

export default {
  id: 'charge',
  hint: 'Click an atom to change its charge',
  buttons: [
    { id: 'charge.plus', name: 'Add positive charge', short: 'Charge +', icon: 'plus', options: { q: 1 } },
    { id: 'charge.minus', name: 'Add negative charge', short: 'Charge −', icon: 'minus', options: { q: -1 } },
  ],
  click(g) { if (g.atom) addCharge(g.doc.atoms[g.atom], g.options.q); },
};
