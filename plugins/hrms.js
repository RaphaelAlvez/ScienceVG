// HRMS: the isotope pattern of an ion, as a high-resolution mass spectrometer would show it.
//
// Isotope masses and abundances come from the NIST database "Atomic Weights and Isotopic Compositions with Relative
// Atomic Masses" (J. S. Coursey, D. J. Schwab, J. J. Tsai and R. A. Dragoset, NIST Physical Measurement Laboratory,
// https://www.nist.gov/pml/atomic-weights-and-isotopic-compositions-relative-atomic-masses), which compiles:
//   masses:      M. Wang et al., "The AME2012 atomic mass evaluation", Chinese Physics C 36, 1603 (2012),
//                https://doi.org/10.1088/1674-1137/36/12/003.
//   abundances:  M. Berglund and M. E. Wieser, "Isotopic compositions of the elements 2009 (IUPAC Technical Report)",
//                Pure and Applied Chemistry 83, 397–410 (2011), https://doi.org/10.1351/PAC-REP-10-06-02.
// Data of the US government, in the public domain. The electron mass is CODATA 2018.
//
// How it works: the isotope distribution of each element is raised to its count by repeated squaring, and the
// elements are combined. Small peaks are dropped along the way. Each fine isotope peak is then drawn as a Gaussian
// whose width at half height is m/z divided by the resolving power, and the maxima of that curve are the peaks listed.

const ISOTOPES = `H 1:1.00782503223:0.999885 2:2.01410177812:0.000115
He 3:3.0160293201:0.00000134 4:4.00260325413:0.99999866
Li 6:6.0151228874:0.0759 7:7.0160034366:0.9241
Be 9:9.012183065:1
B 10:10.01293695:0.199 11:11.00930536:0.801
C 12:12.0000000:0.9893 13:13.00335483507:0.0107
N 14:14.00307400443:0.99636 15:15.00010889888:0.00364
O 16:15.99491461957:0.99757 17:16.99913175650:0.00038 18:17.99915961286:0.00205
F 19:18.99840316273:1
Ne 20:19.9924401762:0.9048 21:20.993846685:0.0027 22:21.991385114:0.0925
Na 23:22.9897692820:1
Mg 24:23.985041697:0.7899 25:24.985836976:0.1000 26:25.982592968:0.1101
Al 27:26.98153853:1
Si 28:27.97692653465:0.92223 29:28.97649466490:0.04685 30:29.973770136:0.03092
P 31:30.97376199842:1
S 32:31.9720711744:0.9499 33:32.9714589098:0.0075 34:33.967867004:0.0425 36:35.96708071:0.0001
Cl 35:34.968852682:0.7576 37:36.965902602:0.2424
Ar 36:35.967545105:0.003336 38:37.96273211:0.000629 40:39.9623831237:0.996035
K 39:38.9637064864:0.932581 40:39.963998166:0.000117 41:40.9618252579:0.067302
Ca 40:39.962590863:0.96941 42:41.95861783:0.00647 43:42.95876644:0.00135 44:43.95548156:0.02086 46:45.9536890:0.00004 48:47.95252276:0.00187
Sc 45:44.95590828:1
Ti 46:45.95262772:0.0825 47:46.95175879:0.0744 48:47.94794198:0.7372 49:48.94786568:0.0541 50:49.94478689:0.0518
V 50:49.94715601:0.00250 51:50.94395704:0.99750
Cr 50:49.94604183:0.04345 52:51.94050623:0.83789 53:52.94064815:0.09501 54:53.93887916:0.02365
Mn 55:54.93804391:1
Fe 54:53.93960899:0.05845 56:55.93493633:0.91754 57:56.93539284:0.02119 58:57.93327443:0.00282
Co 59:58.93319429:1
Ni 58:57.93534241:0.68077 60:59.93078588:0.26223 61:60.93105557:0.011399 62:61.92834537:0.036346 64:63.92796682:0.009255
Cu 63:62.92959772:0.6915 65:64.92778970:0.3085
Zn 64:63.92914201:0.4917 66:65.92603381:0.2773 67:66.92712775:0.0404 68:67.92484455:0.1845 70:69.9253192:0.0061
Ga 69:68.9255735:0.60108 71:70.92470258:0.39892
Ge 70:69.92424875:0.2057 72:71.922075826:0.2745 73:72.923458956:0.0775 74:73.921177761:0.3650 76:75.921402726:0.0773
As 75:74.92159457:1
Se 74:73.922475934:0.0089 76:75.919213704:0.0937 77:76.919914154:0.0763 78:77.91730928:0.2377 80:79.9165218:0.4961 82:81.9166995:0.0873
Br 79:78.9183376:0.5069 81:80.9162897:0.4931
Kr 78:77.92036494:0.00355 80:79.91637808:0.02286 82:81.91348273:0.11593 83:82.91412716:0.11500 84:83.9114977282:0.56987 86:85.9106106269:0.17279
Rb 85:84.9117897379:0.7217 87:86.9091805310:0.2783
Sr 84:83.9134191:0.0056 86:85.9092606:0.0986 87:86.9088775:0.0700 88:87.9056125:0.8258
Y 89:88.9058403:1
Zr 90:89.9046977:0.5145 91:90.9056396:0.1122 92:91.9050347:0.1715 94:93.9063108:0.1738 96:95.9082714:0.0280
Nb 93:92.9063730:1
Mo 92:91.90680796:0.1453 94:93.90508490:0.0915 95:94.90583877:0.1584 96:95.90467612:0.1667 97:96.90601812:0.0960 98:97.90540482:0.2439 100:99.9074718:0.0982
Ru 96:95.90759025:0.0554 98:97.9052868:0.0187 99:98.9059341:0.1276 100:99.9042143:0.1260 101:100.9055769:0.1706 102:101.9043441:0.3155 104:103.9054275:0.1862
Rh 103:102.9054980:1
Pd 102:101.9056022:0.0102 104:103.9040305:0.1114 105:104.9050796:0.2233 106:105.9034804:0.2733 108:107.9038916:0.2646 110:109.90517220:0.1172
Ag 107:106.9050916:0.51839 109:108.9047553:0.48161
Cd 106:105.9064599:0.0125 108:107.9041834:0.0089 110:109.90300661:0.1249 111:110.90418287:0.1280 112:111.90276287:0.2413 113:112.90440813:0.1222 114:113.90336509:0.2873 116:115.90476315:0.0749
In 113:112.90406184:0.0429 115:114.903878776:0.9571
Sn 112:111.90482387:0.0097 114:113.9027827:0.0066 115:114.903344699:0.0034 116:115.90174280:0.1454 117:116.90295398:0.0768 118:117.90160657:0.2422 119:118.90331117:0.0859 120:119.90220163:0.3258 122:121.9034438:0.0463 124:123.9052766:0.0579
Sb 121:120.9038120:0.5721 123:122.9042132:0.4279
Te 120:119.9040593:0.0009 122:121.9030435:0.0255 123:122.9042698:0.0089 124:123.9028171:0.0474 125:124.9044299:0.0707 126:125.9033109:0.1884 128:127.90446128:0.3174 130:129.906222748:0.3408
I 127:126.9044719:1
Xe 124:123.9058920:0.000952 126:125.9042983:0.000890 128:127.9035310:0.019102 129:128.9047808611:0.264006 130:129.903509349:0.040710 131:130.90508406:0.212324 132:131.9041550856:0.269086 134:133.90539466:0.104357 136:135.907214484:0.088573
Cs 133:132.9054519610:1
Ba 130:129.9063207:0.00106 132:131.9050611:0.00101 134:133.90450818:0.02417 135:134.90568838:0.06592 136:135.90457573:0.07854 137:136.90582714:0.11232 138:137.90524700:0.71698
La 138:137.9071149:0.0008881 139:138.9063563:0.9991119
Ce 136:135.90712921:0.00185 138:137.905991:0.00251 140:139.9054431:0.88450 142:141.9092504:0.11114
Pr 141:140.9076576:1
Nd 142:141.9077290:0.27152 143:142.9098200:0.12174 144:143.9100930:0.23798 145:144.9125793:0.08293 146:145.9131226:0.17189 148:147.9168993:0.05756 150:149.9209022:0.05638
Sm 144:143.9120065:0.0307 147:146.9149044:0.1499 148:147.9148292:0.1124 149:148.9171921:0.1382 150:149.9172829:0.0738 152:151.9197397:0.2675 154:153.9222169:0.2275
Eu 151:150.9198578:0.4781 153:152.9212380:0.5219
Gd 152:151.9197995:0.0020 154:153.9208741:0.0218 155:154.9226305:0.1480 156:155.9221312:0.2047 157:156.9239686:0.1565 158:157.9241123:0.2484 160:159.9270624:0.2186
Tb 159:158.9253547:1
Dy 156:155.9242847:0.00056 158:157.9244159:0.00095 160:159.9252046:0.02329 161:160.9269405:0.18889 162:161.9268056:0.25475 163:162.9287383:0.24896 164:163.9291819:0.28260
Ho 165:164.9303288:1
Er 162:161.9287884:0.00139 164:163.9292088:0.01601 166:165.9302995:0.33503 167:166.9320546:0.22869 168:167.9323767:0.26978 170:169.9354702:0.14910
Tm 169:168.9342179:1
Yb 168:167.9338896:0.00123 170:169.9347664:0.02982 171:170.9363302:0.1409 172:171.9363859:0.2168 173:172.9382151:0.16103 174:173.9388664:0.32026 176:175.9425764:0.12996
Lu 175:174.9407752:0.97401 176:175.9426897:0.02599
Hf 174:173.9400461:0.0016 176:175.9414076:0.0526 177:176.9432277:0.1860 178:177.9437058:0.2728 179:178.9458232:0.1362 180:179.9465570:0.3508
Ta 180:179.9474648:0.0001201 181:180.9479958:0.9998799
W 180:179.9467108:0.0012 182:181.94820394:0.2650 183:182.95022275:0.1431 184:183.95093092:0.3064 186:185.9543628:0.2843
Re 185:184.9529545:0.3740 187:186.9557501:0.6260
Os 184:183.9524885:0.0002 186:185.9538350:0.0159 187:186.9557474:0.0196 188:187.9558352:0.1324 189:188.9581442:0.1615 190:189.9584437:0.2626 192:191.9614770:0.4078
Ir 191:190.9605893:0.373 193:192.9629216:0.627
Pt 190:189.9599297:0.00012 192:191.9610387:0.00782 194:193.9626809:0.3286 195:194.9647917:0.3378 196:195.96495209:0.2521 198:197.9678949:0.07356
Au 197:196.96656879:1
Hg 196:195.9658326:0.0015 198:197.96676860:0.0997 199:198.96828064:0.1687 200:199.96832659:0.2310 201:200.97030284:0.1318 202:201.97064340:0.2986 204:203.97349398:0.0687
Tl 203:202.9723446:0.2952 205:204.9744278:0.7048
Pb 204:203.9730440:0.014 206:205.9744657:0.241 207:206.9758973:0.221 208:207.9766525:0.524
Bi 209:208.9803991:1
Th 232:232.0380558:1
Pa 231:231.0358842:1
U 234:234.0409523:0.000054 235:235.0439301:0.007204 238:238.0507884:0.992742`;

/** Isotopes of each element: { C: [{ a: 12, m: 12, p: 0.9893 }, ...] }, most abundant first. */
export const ELEMENT_ISOTOPES = {};
for (const line of ISOTOPES.split('\n')) {
  const [el, ...isotopes] = line.trim().split(' ');
  ELEMENT_ISOTOPES[el] = isotopes.map(s => { const [a, m, p] = s.split(':'); return { a: +a, m: +m, p: +p }; }).sort((x, y) => y.p - x.p);
}
export const ELECTRON = 0.000548579909; // u, CODATA 2018

/** Ions that can be simulated. `add` is added to the molecule, `take` removed from it, `z` is the charge. */
export const IONS = [
  { id: 'M+H', name: '[M + H]+', add: { H: 1 }, z: 1 },
  { id: 'M+Na', name: '[M + Na]+', add: { Na: 1 }, z: 1 },
  { id: 'M+K', name: '[M + K]+', add: { K: 1 }, z: 1 },
  { id: 'M+NH4', name: '[M + NH4]+', add: { N: 1, H: 4 }, z: 1 },
  { id: 'M+2H', name: '[M + 2H]2+', add: { H: 2 }, z: 2 },
  { id: 'M', name: '[M]+ (cation already charged)', short: '[M]+', z: 1 },
  { id: 'M.', name: 'M+• (radical cation, EI)', short: 'M+•', z: 1 },
  { id: 'M-H', name: '[M − H]−', take: { H: 1 }, z: -1 },
  { id: 'M+Cl', name: '[M + Cl]−', add: { Cl: 1 }, z: -1 },
  { id: 'M+HCOO', name: '[M + HCOO]−', add: { C: 1, H: 1, O: 2 }, z: -1 },
  { id: 'neutral', name: 'Neutral molecule (exact mass)', short: 'M', z: 0 },
];

/* =================== formulas =================== */
/**
 * Read a formula such as C10H14NO, (CH3)3SiCl, CuSO4·5H2O or C6D6, into { C: 10, H: 14, ... }.
 * D and T count as hydrogen; use the isotopes tab of an atom in the drawing for other labels. Throws on unknown elements.
 */
export function parseFormula(text) {
  const parts = String(text).replace(/\s+/g, '').split(/[·•*.]/).filter(Boolean);
  const out = {};
  for (const part of parts) {
    const [, times, rest] = part.match(/^(\d*)(.*)$/);
    const stack = [{}];
    const re = /([A-Z][a-z]?)(\d*)|(\()|\)(\d*)|(.)/g;
    let m;
    while ((m = re.exec(rest))) {
      if (m[1]) {
        const el = m[1];
        if (!ELEMENT_ISOTOPES[el] && el !== 'D' && el !== 'T') throw new Error(`"${el}" is not an element with stable isotopes.`);
        const top = stack.at(-1);
        top[el] = (top[el] || 0) + (m[2] ? +m[2] : 1);
      } else if (m[3]) stack.push({});
      else if (m[0][0] === ')') {
        if (stack.length < 2) throw new Error('A ")" has no "(".');
        const inner = stack.pop(), top = stack.at(-1), n = m[4] ? +m[4] : 1;
        for (const el in inner) top[el] = (top[el] || 0) + inner[el] * n;
      } else throw new Error(`"${m[5]}" cannot be read in a formula.`);
    }
    if (stack.length > 1) throw new Error('A "(" is not closed.');
    for (const el in stack[0]) out[el] = (out[el] || 0) + stack[0][el] * (+times || 1);
  }
  if (!Object.keys(out).length) throw new Error('Type a formula, such as C10H14NO.');
  return out;
}

/** The formula of an ion: the molecule plus or minus the adduct. */
export function ionFormula(f, ion) {
  const out = { ...f };
  for (const [el, n] of Object.entries(ion.add || {})) out[el] = (out[el] || 0) + n;
  for (const [el, n] of Object.entries(ion.take || {})) {
    out[el] = (out[el] || 0) - n;
    if (out[el] < 0) throw new Error(`There is no ${el} to remove.`);
  }
  for (const el in out) if (!out[el]) delete out[el];
  return out;
}

/** Hill order: C, then H, then the others alphabetically; without carbon all alphabetically. D and T follow H. */
export function hillOrder(f) {
  const els = Object.keys(f), c = 'C' in f, first = c ? ['C', 'H', 'D', 'T'].filter(e => e in f) : [];
  return [...first, ...els.filter(e => !first.includes(e)).sort()];
}
export const formulaText = f => hillOrder(f).map(el => el + (f[el] > 1 ? f[el] : '')).join('');

/* =================== isotope pattern =================== */
const isotopesOf = el => el === 'D' ? [{ a: 2, m: ELEMENT_ISOTOPES.H[1].m, p: 1 }] : el === 'T' ? [{ a: 3, m: 3.01604928132, p: 1 }] : ELEMENT_ISOTOPES[el];

/** Add two lists of rarer isotopes, such as { '13C': 1 } and { '18O': 1 }. */
function joinIsotopes(a, b) {
  if (!b) return a;
  const out = { ...a };
  for (const k in b) out[k] = (out[k] || 0) + b[k];
  return out;
}

/**
 * Combine two lists of [mass, probability, rarer isotopes], dropping what is smaller than `cut` and merging masses
 * closer than 1e-6 (the merged entry keeps the isotopes of the larger one).
 */
function convolve(a, b, cut) {
  const out = [];
  for (const [m1, p1, c1] of a) for (const [m2, p2, c2] of b) { const p = p1 * p2; if (p >= cut) out.push([m1 + m2, p, joinIsotopes(c1, c2)]); }
  out.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const [m, p, c] of out) {
    const last = merged.at(-1);
    if (last && m - last[0] < 1e-6) {
      if (p > last[1]) last[2] = c;
      last[0] = (last[0] * last[1] + m * p) / (last[1] + p);
      last[1] += p;
    } else merged.push([m, p, c]);
  }
  if (merged.length > 4000) return merged.sort((x, y) => y[1] - x[1]).slice(0, 4000).sort((x, y) => x[0] - y[0]); // keep it quick
  return merged;
}

/**
 * Every isotopic composition of a formula: [[mass, probability, rarer isotopes], ...]. The rarer isotopes are those
 * other than the most abundant one of each element, counted by name: { '13C': 1, '37Cl': 1 }.
 */
export function finePattern(f, cut = 1e-9) {
  let all = [[0, 1, {}]];
  for (const el of hillOrder(f)) {
    const isotopes = isotopesOf(el), main = isotopes.reduce((a, b) => (b.p > a.p ? b : a));
    let n = f[el], power = isotopes.map(i => [i.m, i.p, i === main ? {} : { [i.a + el]: 1 }]), part = [[0, 1, {}]];
    while (n > 0) { // repeated squaring
      if (n & 1) part = convolve(part, power, cut);
      n >>= 1;
      if (n) power = convolve(power, power, cut);
    }
    all = convolve(all, part, cut);
  }
  return all;
}

/** Mass of the most abundant isotope of each element: the monoisotopic mass. */
export const monoisotopicMass = f => Object.entries(f).reduce((s, [el, n]) => s + isotopesOf(el)[0].m * n, 0);
/** m/z of a mass with charge z, the electrons included. A neutral molecule gives its mass. */
export const toMz = (mass, z) => z ? (mass - z * ELECTRON) / Math.abs(z) : mass;

/**
 * Simulate the spectrum of one ion. `resolution` is the resolving power (m/Δm at half height); 0 lists the fine peaks.
 * Returns { formula, mz (monoisotopic), peaks: [{ mz, i }] with i in % of the highest, curve: [[mz, i]] or null }.
 */
export function simulate(molecule, ion, resolution = 60000) {
  const formula = ionFormula(molecule, ion), z = ion.z, charge = Math.abs(z) || 1;
  const fine = finePattern(formula).map(([m, p, c]) => [toMz(m, z), p, c]);
  const top = Math.max(...fine.map(p => p[1])), shown = fine.filter(p => p[1] >= top * 1e-4);
  const mz = toMz(monoisotopicMass(formula), z);
  const parts = list => { const sum = list.reduce((s, q) => s + q[1], 0); return list.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m, p, c]) => ({ mz: m, share: p / sum, formula: isotopeFormula(formula, c) })); };
  if (!resolution) return { formula, mz, peaks: shown.map(q => ({ mz: q[0], i: 100 * q[1] / top, parts: parts([q]) })).filter(p => p.i >= 0.01), curve: null };

  // A Gaussian for each fine peak, on a grid a tenth of a peak width apart.
  const width = shown[0][0] / resolution, sigma = width / 2.35482, step = width / 10;
  const from = shown[0][0] - 4 * width, to = shown.at(-1)[0] + 4 * width, count = Math.ceil((to - from) / step) + 1;
  if (count > 400000) throw new Error('This ion spreads over too many masses for this resolving power. Choose a lower one.');
  const y = new Float64Array(count);
  for (const [m, p] of shown) {
    const centre = (m - from) / step, reach = Math.ceil(4 * sigma / step);
    for (let k = Math.max(0, Math.floor(centre) - reach); k <= Math.min(count - 1, Math.ceil(centre) + reach); k++) y[k] += p * Math.exp(-(((from + k * step - m) / sigma) ** 2) / 2);
  }
  // Peaks: maxima of the curve. Their m/z is the weighted mean of the fine peaks under them, as a centroid would be.
  const high = Math.max(...y), peaks = [];
  for (let k = 1; k < count - 1; k++) if (y[k] >= y[k - 1] && y[k] > y[k + 1] && y[k] >= high * 1e-4) {
    const x = from + k * step, under = shown.filter(([m]) => Math.abs(m - x) <= width / 2), total = under.reduce((s, p) => s + p[1], 0);
    peaks.push({ mz: total ? under.reduce((s, [m, p]) => s + m * p, 0) / total : x, i: 100 * y[k] / high, parts: parts(under.length ? [...under] : [shown.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))]) });
  }
  const curve = [];
  for (let k = 0; k < count; k++) if (y[k] >= high * 2e-4 || (y[k - 1] ?? 0) >= high * 2e-4 || (y[k + 1] ?? 0) >= high * 2e-4) curve.push([from + k * step, 100 * y[k] / high]);
  return { formula, mz, charge, peaks: peaks.filter(p => p.i >= 0.01), curve };
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉';
const digits = (n, set) => String(n).replace(/\d/g, d => set[d]);
/** A formula with its rarer isotopes written out, such as C₉¹³CH₁₅NO: Hill order, each isotope after its element. */
export function isotopeFormula(f, rare = {}) {
  let out = '';
  for (const el of hillOrder(f)) {
    const mine = Object.entries(rare).filter(([k]) => k.replace(/^\d+/, '') === el), main = f[el] - mine.reduce((s, [, n]) => s + n, 0);
    if (main > 0) out += el + (main > 1 ? digits(main, SUB) : '');
    for (const [k, n] of mine.sort()) out += digits(k.match(/^\d+/)[0], SUPER) + el + (n > 1 ? digits(n, SUB) : '');
  }
  return out;
}

/** Charge as written after a formula: +, 2+, − ... */
const chargeText = z => z ? (Math.abs(z) > 1 ? Math.abs(z) : '') + (z > 0 ? '+' : '−') : '';
/** The line for an experimental section, such as "HRMS (ESI) m/z: [M + H]+ calcd for C10H14NO+ 164.1070; found 164.1072." */
export function reportLine(result, ion, found, ppm = false) {
  const source = ion.id === 'M.' ? 'EI' : 'ESI', name = ion.short || ion.name;
  const calcd = `calcd for ${formulaText(result.formula)}${chargeText(ion.z)} ${result.mz.toFixed(4)}`;
  if (!ion.z) return `Exact mass: ${calcd.replace('calcd for ', '')}`;
  if (!found) return `HRMS (${source}) m/z: ${name} ${calcd}; found …`;
  const error = ppm ? ` (${((+found - result.mz) / result.mz * 1e6).toFixed(1)} ppm)` : '';
  return `HRMS (${source}) m/z: ${name} ${calcd}; found ${(+found).toFixed(4)}${error}.`;
}

/* =================== the plugin =================== */
const ICON = '<path d="M3 20h18M5 20V9M8 20V4M11 20v-8M14 20V7M17 20v-4M20 20v-2"/>';

export default {
  id: 'hrms',
  name: 'HRMS spectrum',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Simulates the isotope pattern of an ion in a high-resolution mass spectrum, and writes the line for an experimental section.',

  setup(app) {
    app.addCommand({ id: 'hrms.simulate', name: 'HRMS spectrum', icon: ICON, run: () => openWindow(app) });
  },
};

/** The window: formula, ion and resolving power on top, the spectrum and its peaks below. */
function openWindow(app) {
  const { editor, ui } = app, h = ui.h;
  // Start with the formula of the selection, or of the whole drawing.
  const ids = editor.sel.size ? [...editor.full()] : null, found = app.core.model.analyse(editor.doc, ids);
  const start = found.atoms && !found.unknown.length ? formulaText(found.f) : '';
  const formula = h('input', { type: 'text', value: start, placeholder: 'C10H14NO', autocomplete: 'off', spellcheck: false });
  const ion = h('select', {}, ...IONS.map(i => h('option', { value: i.id, textContent: i.name })));
  ion.value = found.charge > 0 ? 'M' : 'M+H';
  const power = h('select', {}, ...[[0, 'Exact masses (fine isotopes)'], [10000, '10 000'], [30000, '30 000'], [60000, '60 000'], [120000, '120 000'], [240000, '240 000']]
    .map(([v, t]) => h('option', { value: v, textContent: t })));
  power.value = '60000';
  const measured = h('input', { type: 'text', inputMode: 'decimal', placeholder: 'optional', autocomplete: 'off' });
  const picture = h('div', { className: 'hrms-plot' }), table = h('div', { className: 'hrms-peaks' });
  const line = h('p', { className: 'hrms-line' }), problem = h('p', { className: 'flag', role: 'alert' });
  const tip = h('div', { className: 'hrms-tip', role: 'tooltip', hidden: true });
  const source = (text, href) => h('a', { href, target: '_blank', rel: 'noopener', textContent: text });
  picture.style.position = 'relative';
  /** The isotopes behind a peak, for the hover box and the table. */
  const describePeak = p => {
    const z = chargeText(IONS.find(i => i.id === ion.value).z);
    return [`m/z ${p.mz.toFixed(4)} · ${p.i.toFixed(p.i < 1 ? 2 : 1)} %`, ...p.parts.filter(q => q.share >= 0.005).map(q => q.formula + z + (p.parts.length > 1 ? `  (${(q.share * 100).toFixed(q.share < 0.1 ? 1 : 0)} %)` : ''))];
  };
  picture.onmousemove = e => {
    const hit = e.target.closest?.('.hrms-hit'), mark = picture.querySelector('.hrms-mark');
    if (!hit || !result) { tip.hidden = true; mark?.setAttribute('visibility', 'hidden'); return; }
    const p = result.peaks[+hit.dataset.k], [head, ...rows] = describePeak(p);
    tip.replaceChildren(h('b', { textContent: head }), ...rows.map(t => h('div', { textContent: t })));
    tip.hidden = false;
    mark.setAttribute('cx', hit.dataset.x);
    mark.setAttribute('cy', hit.dataset.y);
    mark.setAttribute('visibility', 'visible');
    const box = picture.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    tip.style.left = Math.min(x + 14, box.width - tip.offsetWidth - 4) + 'px';
    tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
  };
  picture.onmouseleave = () => { tip.hidden = true; picture.querySelector('.hrms-mark')?.setAttribute('visibility', 'hidden'); };
  let result = null;

  function update() {
    problem.textContent = '';
    try {
      const chosen = IONS.find(i => i.id === ion.value);
      result = simulate(parseFormula(formula.value), chosen, +power.value);
      const value = measured.value.trim().replace(',', '.'), ok = value && Number.isFinite(+value);
      line.textContent = reportLine(result, chosen, ok ? value : null, true);
      picture.innerHTML = plotSVG(result, chosen);
      picture.append(tip);
      const top = [...result.peaks].sort((a, b) => b.i - a.i).slice(0, 12).sort((a, b) => a.mz - b.mz);
      table.replaceChildren(h('table', {},
        h('tr', {}, h('th', { textContent: 'm/z' }), h('th', { textContent: 'Intensity' }), h('th', { textContent: 'Isotopes', style: 'text-align:left' })),
        ...top.map(p => h('tr', { title: describePeak(p).slice(1).join('\n') }, h('td', { textContent: p.mz.toFixed(4) }), h('td', { textContent: p.i.toFixed(p.i < 1 ? 2 : 1) + ' %' }), h('td', { className: 'hrms-iso', textContent: p.parts[0].formula + chargeText(chosen.z) })))));
    } catch (e) {
      result = null;
      problem.textContent = e.message;
      picture.replaceChildren();
      table.replaceChildren();
      line.textContent = '';
    }
    insert.disabled = copy.disabled = !result;
  }
  for (const control of [formula, measured]) control.oninput = update;
  for (const control of [ion, power]) control.onchange = update;

  const copy = h('button', { className: 'btn', textContent: 'Copy the line', onclick: async () => {
    try { await navigator.clipboard.writeText(line.textContent); ui.toast('Copied.'); } catch { ui.toast('The browser did not allow copying. Select the line and press Ctrl+C.'); }
  } });
  const insert = h('button', { className: 'btn', textContent: 'Add to drawing', onclick: () => { addToDrawing(app, result, IONS.find(i => i.id === ion.value)); dialog.close(); } });
  const dialog = h('dialog', { className: 'wide' },
    h('h2', { textContent: 'HRMS spectrum' }),
    h('div', { className: 'hrms-form' }, ui.field('Formula of M', formula), ui.field('Ion', ion), ui.field('Resolving power', power), ui.field('Found m/z', measured)),
    problem, picture, h('div', { className: 'hrms-below' }, table, line),
    h('p', { className: 'note-text' }, 'Masses: ', source('AME2012', 'https://doi.org/10.1088/1674-1137/36/12/003'),
      '. Abundances: ', source('IUPAC 2009', 'https://doi.org/10.1351/PAC-REP-10-06-02'),
      '. Both as compiled by ', source('NIST', 'https://www.nist.gov/pml/atomic-weights-and-isotopic-compositions-relative-atomic-masses'), '.'),
    h('div', { className: 'actions' }, copy, insert, h('button', { className: 'btn primary', textContent: 'Close', onclick: () => dialog.close() })));
  if (!document.querySelector('#hrms-style')) document.head.append(h('style', { id: 'hrms-style', textContent: STYLE }));
  update();
  ui.openDialog(dialog);
  formula.focus();
}

const STYLE = `
.hrms-form { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; }
.hrms-form .field { grid-template-columns: 120px 1fr; }
.hrms-plot svg { width: 100%; height: auto; display: block; margin-top: 10px; }
.hrms-below { display: flex; gap: 18px; align-items: flex-start; }
.hrms-peaks table { border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 12px; }
.hrms-peaks td, .hrms-peaks th { padding: 2px 10px 2px 0; text-align: right; }
.hrms-tip { position: absolute; pointer-events: none; background: #fff; border: 1px solid #c9d3d3; border-radius: 6px; padding: 6px 9px; font-size: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.15); white-space: nowrap; z-index: 2; }
.hrms-tip b { display: block; margin-bottom: 2px; font-variant-numeric: tabular-nums; }
.hrms-hit { cursor: crosshair; }
.hrms-peaks td.hrms-iso { text-align: left; color: #555; }
.hrms-line { flex: 1; user-select: all; font-size: 13px; background: #f4f7f7; padding: 8px 10px; border-radius: 6px; }
`;

/** Where the axis and the peaks go, for both the window and the drawing. */
function layout(result, w, h) {
  const xs = result.curve ? result.curve.map(p => p[0]) : result.peaks.map(p => p.mz);
  const pad = Math.max(0.5 / (result.charge || 1), (Math.max(...xs) - Math.min(...xs)) * 0.08);
  const lo = Math.min(...xs) - pad, hi = Math.max(...xs) + pad;
  const x = m => (m - lo) / (hi - lo) * w, y = i => h - i / 100 * h;
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find(s => (hi - lo) / s <= 7) || 100;
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(+t.toFixed(3));
  const labels = [...result.peaks].sort((a, b) => b.i - a.i).filter(p => p.i >= 3).slice(0, 6);
  return { x, y, ticks, labels };
}

/** The spectrum as SVG markup for the window. */
function plotSVG(result, ion) {
  const W = 600, H = 190, L = 40, T = 22, { x, y, ticks, labels } = layout(result, W - L - 10, H - T - 26);
  const X = m => (L + x(m)).toFixed(1), Y = i => (T + y(i)).toFixed(1);
  const line = result.curve
    ? `<path fill="none" stroke="#0b6b70" stroke-width="1.2" d="M${result.curve.map(([m, i]) => `${X(m)} ${Y(i)}`).join('L')}"/>`
    : result.peaks.map(p => `<line stroke="#0b6b70" stroke-width="1.4" x1="${X(p.mz)}" x2="${X(p.mz)}" y1="${Y(0)}" y2="${Y(p.i)}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif" font-size="11" role="img" aria-label="Simulated spectrum of ${formulaText(result.formula)}">
    <line x1="${L}" x2="${W - 10}" y1="${Y(0)}" y2="${Y(0)}" stroke="#555"/><line x1="${L}" x2="${L}" y1="${T}" y2="${Y(0)}" stroke="#555"/>
    ${[0, 50, 100].map(i => `<text x="${L - 5}" y="${+Y(i) + 4}" text-anchor="end" fill="#555">${i}</text>`).join('')}
    ${ticks.map(t => `<line x1="${X(t)}" x2="${X(t)}" y1="${Y(0)}" y2="${+Y(0) + 4}" stroke="#555"/><text x="${X(t)}" y="${+Y(0) + 16}" text-anchor="middle" fill="#555">${t}</text>`).join('')}
    ${line}
    ${labels.map(p => `<text x="${X(p.mz)}" y="${+Y(p.i) - 5}" text-anchor="middle" fill="#222">${p.mz.toFixed(4)}</text>`).join('')}
    <circle class="hrms-mark" r="3.5" fill="#e8a33d" stroke="#fff" visibility="hidden"/>
    ${result.peaks.map((p, k) => p.i >= 0.2 ? `<rect class="hrms-hit" data-k="${k}" data-x="${X(p.mz)}" data-y="${Y(p.i)}" x="${+X(p.mz) - 5}" y="${T}" width="10" height="${+Y(0) - T}" fill="transparent"/>` : '').join('')}
    <text x="${W - 10}" y="12" text-anchor="end" fill="#222">${formulaText(result.formula)} ${ion.short || ion.name.split(' (')[0]}</text>
  </svg>`;
}

/** Put the spectrum into the drawing as ordinary lines and captions, so it can be edited and exported. */
function addToDrawing(app, result, ion) {
  const { editor } = app, { model } = app.core, c = editor.viewCentre(), W = 220, H = 90, left = c.x - W / 2, top = c.y - H / 2;
  const { x, y, ticks, labels } = layout(result, W, H), X = m => left + x(m), Y = i => top + y(i), size = 7, ink = '#000000';
  const line = (x1, y1, x2, y2, w = 0.6) => ({ type: 'arrow', x1, y1, x2, y2, w, head: 'none', tail: 'none', shaft: 'single', color: ink });
  const text = (t, tx, ty, align = 'center', extra = {}) => ({ type: 'text', text: t, x: tx, y: ty, size, font: 'Arial', align, chem: false, color: ink, ...extra });
  const parts = [line(left, Y(0), left + W, Y(0)), line(left, Y(0), left, top), text('\\i{m/z}', left + W, Y(0) + size * 1.8, 'right')];
  for (const t of ticks) parts.push(line(X(t), Y(0), X(t), Y(0) + 2.5, 0.5), text(String(t), X(t), Y(0) + 3));
  for (const i of [0, 50, 100]) parts.push(text(String(i), left - 2, Y(i) - size * 0.6, 'right'));
  if (result.curve) {
    const every = Math.ceil(result.curve.length / 1500), P = result.curve.filter((_, k) => k % every === 0).map(([m, i]) => ({ x: X(m), y: Y(i) }));
    const x1 = Math.min(...P.map(p => p.x)), x2 = Math.max(...P.map(p => p.x)), y1 = Math.min(...P.map(p => p.y)), y2 = Math.max(...P.map(p => p.y));
    const f = p => [+((p.x - x1) / (x2 - x1 || 1)).toFixed(5), +((p.y - y1) / (y2 - y1 || 1)).toFixed(5)];
    const pts = [...f(P[0]), ...P.slice(1).flatMap((p, k) => [...f(P[k]), ...f(p), ...f(p)])]; // straight pieces
    parts.push({ type: 'shape', kind: 'path', x1, y1, x2, y2, pts, w: 0.6, closed: false, color: '#0b6b70' });
  } else for (const p of result.peaks.filter(p => p.i >= 0.5)) parts.push(line(X(p.mz), Y(0), X(p.mz), Y(p.i), 0.9));
  for (const p of labels) parts.push(text(p.mz.toFixed(4), X(p.mz), Y(p.i) - size * 1.3));
  parts.push(text(`${formulaText(result.formula).replace(/(\d+)/g, '_{$1}')} ${(ion.short || ion.name.split(' (')[0]).replace(/\]([0-9]*[+−-]•?)$/, ']^{$1}')}`, left + W, top - size * 2.2, 'right'));
  const ids = editor.change(doc => parts.map(o => model.addObject(doc, o).id));
  editor.setTool({ t: 'select' });
  editor.select(ids);
}
