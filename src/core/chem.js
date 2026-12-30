// Elements, label parsing, hydrogens, formula and mass. No DOM, no drawing.

const MASSES = 'H1.008 He4.0026 Li6.94 Be9.0122 B10.81 C12.011 N14.007 O15.999 F18.998 Ne20.180 Na22.990 Mg24.305 Al26.982 Si28.085 P30.974 S32.06 Cl35.45 Ar39.95 K39.098 Ca40.078 Sc44.956 Ti47.867 V50.942 Cr51.996 Mn54.938 Fe55.845 Co58.933 Ni58.693 Cu63.546 Zn65.38 Ga69.723 Ge72.630 As74.922 Se78.971 Br79.904 Kr83.798 Rb85.468 Sr87.62 Y88.906 Zr91.224 Nb92.906 Mo95.95 Tc98 Ru101.07 Rh102.91 Pd106.42 Ag107.87 Cd112.41 In114.82 Sn118.71 Sb121.76 Te127.60 I126.90 Xe131.29 Cs132.91 Ba137.33 La138.91 Ce140.12 Pr140.91 Nd144.24 Pm145 Sm150.36 Eu151.96 Gd157.25 Tb158.93 Dy162.50 Ho164.93 Er167.26 Tm168.93 Yb173.05 Lu174.97 Hf178.49 Ta180.95 W183.84 Re186.21 Os190.23 Ir192.22 Pt195.08 Au196.97 Hg200.59 Tl204.38 Pb207.2 Bi208.98 Po209 At210 Rn222 Fr223 Ra226 Ac227 Th232.04 Pa231.04 U238.03 Np237 Pu244 Am243 Cm247 Bk247 Cf251 Es252 Fm257 Md258 No259 Lr262 Rf267 Db270 Sg269 Bh270 Hs270 Mt278 Ds281 Rg281 Cn285 Nh286 Fl289 Mc289 Lv293 Ts293 Og294';
export const ELEMENTS = {};
export const ELEMENT_LIST = [];
MASSES.split(' ').forEach((s, i) => {
  const [, sym, m] = s.match(/^([A-Z][a-z]?)([\d.]+)$/);
  ELEMENTS[sym] = { sym, z: i + 1, mass: +m };
  ELEMENT_LIST.push(sym);
});
ELEMENTS.D = { sym: 'D', z: 1, mass: 2.0141 };

// Mass of the most abundant isotope.
const MONO = {
  H: 1.00782503, D: 2.01410178, He: 4.00260325, Li: 7.0160034, Be: 9.0121831, B: 11.0093054, C: 12, N: 14.0030740, O: 15.9949146,
  F: 18.9984032, Ne: 19.9924402, Na: 22.9897693, Mg: 23.9850417, Al: 26.9815386, Si: 27.9769265, P: 30.9737620, S: 31.9720712,
  Cl: 34.9688527, Ar: 39.9623831, K: 38.9637065, Ca: 39.9625909, Sc: 44.955908, Ti: 47.947942, V: 50.943957, Cr: 51.940506, Mn: 54.938044,
  Fe: 55.934936, Co: 58.933194, Ni: 57.935342, Cu: 62.929598, Zn: 63.929142, Ga: 68.925574, Ge: 73.921178, As: 74.921595, Se: 79.916522,
  Br: 78.918338, Zr: 89.904698, Mo: 97.905405, Ru: 101.904344, Rh: 102.905498, Pd: 105.903480, Ag: 106.905092, Cd: 113.903365,
  In: 114.903879, Sn: 119.902202, Sb: 120.903812, Te: 129.906223, I: 126.904472, Cs: 132.905452, Ba: 137.905247, W: 183.950931,
  Re: 186.955750, Os: 191.961477, Ir: 192.962922, Pt: 194.964792, Au: 196.966570, Hg: 201.970643, Pb: 207.976652, Bi: 208.980399
};
const ELECTRON = 0.00054858;

/**
 * Abbreviations that may appear inside a label, as name -> { element: count }.
 * Filled at start-up from the abbreviations/ folder; see core/abbreviations.js.
 */
export const GROUPS = {};
let groupNames = []; // longest first, so "TBDPS" wins over "TBS"-like prefixes

/** Teach the label reader a new abbreviation. */
export function addGroup(name, formula) {
  GROUPS[name] = formula;
  groupNames = Object.keys(GROUPS).sort((a, b) => b.length - a.length);
}
// Placeholders that are valid labels but have no composition.
export const GENERIC_NAMES = ['Ar', 'R', 'X', 'Y', 'Z', 'Nu', 'LG', 'EWG', 'EDG', 'L', 'M', 'E'];
const GENERIC = ['Ar', 'R', 'X', 'Y', 'Z', 'Nu', 'LG', 'EWG', 'EDG', 'L', 'M', 'E'];

/** How many bonds each neutral element makes, lowest first. */
export const VALENCE = {
  H: [1], D: [1], B: [3], C: [4], N: [3, 5], O: [2], F: [1], Si: [4], P: [3, 5], S: [2, 4, 6], Cl: [1, 3, 5, 7], Ge: [4], As: [3, 5],
  Se: [2, 4, 6], Br: [1, 3, 5, 7], Te: [2, 4, 6], I: [1, 3, 5, 7]
};

const NOBLE = new Set(['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn']);
/**
 * Elements drawn with a coordination shape rather than the usual organic angles: everything with no fixed valence
 * above, which is the metals and the metalloids, plus M, the placeholder for "some metal".
 */
export const isMetal = el => el === 'M' || (!!ELEMENTS[el] && !VALENCE[el] && !NOBLE.has(el));

/** The same for an atom with charge q, or null for elements without fixed rules (metals). */
function allowed(el, q) {
  const v = VALENCE[el];
  if (!v) return null;
  if (el === 'C' || el === 'Si' || el === 'Ge' || el === 'H' || el === 'D') return v.map(x => x - Math.abs(q));
  if (el === 'B') return v.map(x => x - q);
  // Neutral N is drawn pentavalent only for legacy nitro groups; it never gains H to reach 5.
  return v.map(x => x + q);
}

/** Hydrogens to add to an atom whose drawn bonds add up to `used`. */
export function implicitH(el, q, radical, used) {
  const v = allowed(el, q);
  if (!v) return 0;
  const need = used + radical;
  for (const x of v) if (x >= need) return el === 'N' && x > v[0] ? 0 : x - need;
  return 0;
}

/** Does the atom have more bonds than it can make? */
export function overValent(el, q, used) {
  const v = allowed(el, q);
  return !!v && (used > Math.max(0, ...v) || (el === 'N' && used === v[0] + 1));
}

/** Split a typed label into drawing units; `f` is the composition or null when it has none. */
export function parseLabel(str) {
  let s = str.trim(), charge = 0;
  let m = s.match(/^([A-Z][a-z]?)(\d)([+\-−–])$/);
  if (m && ELEMENTS[m[1]] && !VALENCE[m[1]]) {
    charge = m[3] === '+' ? +m[2] : -m[2];
    s = m[1];
  }
  else if ((m = s.match(/([+\-−–])(\d*)$/)) && s.length > m[0].length) {
    charge = (m[1] === '+' ? 1 : -1) * (+m[2] || 1);
    s = s.slice(0, -m[0].length);
  }
  const units = [];
  let ok = true, i = 0;
  while (i < s.length) {
    let text, f = null;
    if (s[i] === '(') {
      let d = 0, j = i;
      for (; j < s.length; j++) {
        if (s[j] === '(') d++;
        if (s[j] === ')' && --d === 0) break;
      }
      if (j >= s.length) {
        ok = false;
        break;
      }
      const inner = parseLabel(s.slice(i + 1, j));
      if (!inner.ok) {
        ok = false;
        break;
      }
      text = null;
      f = inner.f;
      i = j + 1;
      units.push({ inner: inner.units, f });
    } else {
      const rest = s.slice(i);
      const g = groupNames.find(n => rest.startsWith(n));
      const el = /^[A-Z][a-z]/.test(rest) && ELEMENTS[rest.slice(0, 2)] ? rest.slice(0, 2) : ELEMENTS[rest[0]] ? rest[0] : null;
      const gen = GENERIC.filter(n => rest.startsWith(n)).sort((a, b) => b.length - a.length)[0];
      if (g) {
        text = g;
        f = GROUPS[g];
      }
      else if (gen && (gen === 'Ar' || !el || gen.length > el.length)) text = gen;
      else if (el) {
        text = el;
        f = { [el]: 1 };
      }
      else {
        ok = false;
        break;
      }
      i += text.length;
      if (gen && text === gen) {
        const p = s.slice(i).match(/^['"′″]+/);
        if (p) {
          text += p[0];
          i += p[0].length;
        }
      } // R', R"
      units.push({ text, f });
    }
    const n = s.slice(i).match(/^\^?\d+/); // R^1 is a raised number: a name, not a count
    const u = units[units.length - 1];
    if (n) {
      i += n[0].length;
      if (n[0][0] === '^') {
        u.n = n[0].slice(1);
        u.sup = true;
      } else {
        u.n = n[0];
        if (u.f) u.f = scale(u.f, +n[0]);
      }
    }
  }
  if (!ok || !units.length) return { ok: false, core: s, units: [{ text: s }], charge, f: null };
  const f = units.some(u => !u.f) ? null : units.reduce((t, u) => add(t, u.f), {});
  return { ok: true, core: s, units, charge, f };
}

// Compositions are plain objects such as { C: 2, H: 5, O: 1 }.
const scale = (f, n) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v * n]));

/** Sum of two compositions. */
export function add(a, b) {
  const r = { ...a };
  for (const k in b) r[k] = (r[k] || 0) + b[k];
  return r;
}

/** Units that take one bond, so they can only stand at the end of a label. */
const isTerminal = t => ['H', 'F', 'Cl', 'Br', 'I'].includes(t) || t in GROUPS;

/** Labels typed "backwards" (HO2C, MeO, O2N) attach through their last unit. */
export function orientUnits(units) {
  if (units.length < 2) return units;
  const a = units[0].text, z = units[units.length - 1].text;
  const back = (isTerminal(a) && z && !isTerminal(z)) || (a === 'O' && units[0].n && (z === 'N' || z === 'S'));
  return back ? [...units].reverse() : units;
}

/** Interpret typed text for an atom: a plain element, or a group label. */
export function readAtomText(str) {
  const s = str.trim();
  if (!s) return { el: 'C', label: null, charge: 0, h: null, show: false, isotope: 0, ox: null, brackets: false };
  // A mass number in front, 13C or [13C], is an isotope written raised (the brackets are kept only when typed).
  const iso = s.match(/^(\[)?(\d{1,3})([A-Z][a-z]?)(\])?(.*)$/);
  if (iso && ELEMENTS[iso[3]] && !!iso[1] === !!iso[4] && +iso[2] > 0) {
    const r = readAtomText(iso[3] + iso[5]);
    if (r.el !== '*') return { ...r, isotope: +iso[2], brackets: !!iso[1] };
  }
  // An oxidation number in Roman numerals, Fe^III or Fe(III), is written raised after the symbol.
  const ox = s.match(/^([A-Z][a-z]?)(?:\^([−-]?(?:[IVX]{1,6}|0))|\(([−-]?(?:[IVX]{1,6}|0))\))(.*)$/);
  if (ox && ELEMENTS[ox[1]]) {
    const r = readAtomText(ox[1] + ox[4]);
    if (r.el !== '*') return { ...r, ox: (ox[2] || ox[3]).replace('-', '−') };
  }
  return { isotope: 0, ox: null, brackets: false, ...readPlain(s) };
}
function readPlain(s) {
  const p = parseLabel(s);
  const core = p.core;
  const m = core.match(/^([A-Z][a-z]?)(?:H(\d*))?$/) || (() => {
    const r = core.match(/^H(\d*)([A-Z][a-z]?)$/);
    return r && [r[0], r[2], r[1]];
  })();
  if (p.ok && m && ELEMENTS[m[1]] && !GROUPS[m[1]] && m[1] !== 'Ar')
    return { el: m[1], label: null, charge: p.charge, h: m[2] === undefined ? null : +(m[2] || 1), show: m[1] === 'C' && m[2] !== undefined };
  return { el: '*', label: s, charge: 0, h: null, show: true };
}

/** [element, count] pairs in Hill order: C, H, then the alphabet. */
export function hill(f) {
  const keys = Object.keys(f).filter(k => f[k] > 0).sort();
  const order = f.C ? ['C', ...(f.H ? ['H'] : []), ...keys.filter(k => k !== 'C' && k !== 'H')] : keys;
  return order.map(k => [k, f[k]]);
}

/** A formula as plain text, such as "C2H6O". */
export const hillText = f => hill(f).map(([k, n]) => k + (n > 1 ? n : '')).join('');

// Darkened element colours that stay legible as text on white.
export const ELEMENT_COLORS = {
  N: '#1f4fd8', O: '#d12020', S: '#94700a', P: '#c25e00', F: '#1a8238', Cl: '#1a8238', Br: '#8f2d17', I: '#6a1b9a', B: '#b0436e',
  Si: '#7d6a3a', Se: '#a35f00'
};
const CHOSEN = {}; // colours the user picked for elements
/** Give an element another colour for "Colour by element"; null is black, undefined the usual colour again. */
export function setElementColor(el, color) { if (color === undefined) delete CHOSEN[el]; else CHOSEN[el] = color; }
/** The colour of an element: the user's choice, else the usual one, else null for black. */
export const colorOfElement = el => el in CHOSEN ? CHOSEN[el] : ELEMENT_COLORS[el] || (ELEMENTS[el]?.z > 20 ? '#4b6584' : null);
/** The colour of an atom's element. A label such as CO2Me takes the colour of the atom it is attached by. */
export function elementColor(a) {
  return colorOfElement(a.label ? orientUnits(parseLabel(a.label).units)[0]?.text : a.el);
}

/** Average weight, exact mass and elemental percentages of a composition. */
export function masses(f, charge = 0, isotopeShift = 0) {
  let mw = 0, exact = 0;
  for (const k in f) {
    mw += ELEMENTS[k].mass * f[k];
    exact += MONO[k] ? MONO[k] * f[k] : NaN;
  }
  exact += isotopeShift - charge * ELECTRON;
  mw += isotopeShift;
  const percent = hill(f).map(([k, n]) => [k, 100 * ELEMENTS[k].mass * n / mw]);
  return { mw, exact, percent };
}

/** Mass of an element's most abundant isotope. */
export const monoMass = el => MONO[el] || ELEMENTS[el]?.mass;
