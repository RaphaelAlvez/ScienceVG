// Which elements the Elements buttons offer, which abbreviations the Groups buttons offer, and the colour that
// "Colour by element" gives each element. All are chosen by right-clicking (an element in the periodic table,
// an abbreviation in the Abbreviations window) and kept in the browser.
import { storage } from './storage.js';
import { setElementColor } from '../core/chem.js';

const KEY = 'sciencevg.elements'; // { chips: ['C', 'N', ...], groups: ['Me', ...], colors: { N: '#1f4fd8' } }
export const DEFAULT_CHIPS = ['C', 'N', 'O', 'S', 'P', 'H', 'F', 'Cl', 'Br', 'I', 'B', 'Si'];
export const DEFAULT_GROUPS = ['Me', 'Et', 'iPr', 'tBu', 'Ph', 'Bn', 'OMe', 'OH', 'CO2H', 'CO2Me', 'CN', 'NO2', 'CF3', 'Boc', 'Cbz', 'TMS', 'TBS', 'Ts', 'R', 'X'];

const saved = storage.getJSON(KEY) || {};
for (const [el, color] of Object.entries(saved.colors || {})) setElementColor(el, color);
export const elementEvents = new EventTarget();
const store = () => { storage.setJSON(KEY, saved); elementEvents.dispatchEvent(new Event('change')); };

/** The elements on the Elements buttons and in the atom's right-click menu. */
export const elementChips = () => saved.chips || DEFAULT_CHIPS;
export function toggleChip(el) {
  const chips = elementChips();
  saved.chips = chips.includes(el) ? chips.filter(c => c !== el) : [...chips, el];
  store();
}
/** The abbreviations on the Groups buttons, in the Structure tab. */
export const groupChips = () => saved.groups || DEFAULT_GROUPS;
export function toggleGroupChip(name) {
  const groups = groupChips();
  saved.groups = groups.includes(name) ? groups.filter(g => g !== name) : [...groups, name];
  store();
}
/** Change the colour of an element; null is black, undefined goes back to the usual colour. */
export function chooseElementColor(el, color) {
  saved.colors = { ...saved.colors };
  if (color === undefined) delete saved.colors[el]; else saved.colors[el] = color;
  setElementColor(el, color);
  store();
}
