// Original icon set, 24 x 24. `A` marks the accent colour.
const A = '#0b6b70';
const poly = (n, r = 8.5, rot = -90, cx = 12, cy = 12) => Array.from({ length: n }, (_, i) => { const t = (rot + i * 360 / n) * Math.PI / 180; return `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`; }).join('L');
const ring = (n, rot) => `<path d="M${poly(n, 8.5, rot)}Z"/>`;
const letter = (t, c = 'currentColor', s = 15, x = 12, y = 17.5) => `<text x="${x}" y="${y}" font-size="${s}" font-family="Arial" text-anchor="middle" fill="${c}" stroke="none">${t}</text>`;
const fill = (d, c = 'currentColor') => `<path d="${d}" fill="${c}" stroke="none"/>`;
/** One orbital lobe for an icon: a teardrop from (cx, cy) outwards. */
const lobeIcon = (len, halfW, angle, cx = 12, cy = 12) => `<path d="M0 0C${(len * 0.2).toFixed(1)} ${(-halfW * 0.55).toFixed(1)} ${(len * 0.9).toFixed(1)} ${(-halfW * 1.45).toFixed(1)} ${len} 0C${(len * 0.9).toFixed(1)} ${(halfW * 1.45).toFixed(1)} ${(len * 0.2).toFixed(1)} ${(halfW * 0.55).toFixed(1)} 0 0Z" transform="translate(${cx} ${cy}) rotate(${angle})"/>`;
const bars = ws => ws.map(([x, w], i) => `<path d="M${x} ${5 + i * 4.6}h${w}"/>`).join('');

const I = {
  select: `<path d="M6 3.5v15l4-3.6 2.6 5.6 2.6-1.2-2.6-5.4h5.4z" fill="#fff"/>`,
  lasso: `<path d="M12 4.5c5 0 8.5 2.3 8.5 5.3S17 15 12 15s-8.5-2.2-8.5-5.2S7 4.500 12 4.500z" stroke-dasharray="3 2.2"/><path d="M7 14.500c-1.600 1.500-1 3.500.6 3.700 1.800.2 1.600 2.300-.4 2.800" stroke="${A}"/>`,
  erase: `<path d="M9 19l-5-5 9.500-9.500 6.500 6.500-8 8z" fill="#fff"/><path d="M8.500 9.500l6.500 6.500" stroke="${A}"/><path d="M9 19.500h11"/>`,
  text: letter('T', 'currentColor', 19, 12, 18.5),
  chain: `<path d="M2.500 15l5-6 5 6 5-6 4 5"/>`,
  'bond-plain-1': `<path d="M5 18L19 6"/>`, 'bond-plain-2': `<path d="M4 16L17 5M7.500 19.500l13-11"/>`, 'bond-plain-3': `<path d="M3 14.500L15.500 4M5.500 17.500L18.500 6.500M8.500 20.500L21 10"/>`,
  'bond-wedge-1': fill('M4.500 19L17 4.500l4 4.500z'), 'bond-hollow-1': `<path d="M4.500 19L17 4.500l4 4.500z"/>`,
  'bond-hash-1': `<path d="M5.500 17.500l.8.900M8 14.800l1.600 1.800M10.500 12l2.400 2.800M13 9.300l3.200 3.700M15.500 6.500l4 4.600"/>`,
  'bond-bold-1': `<path d="M5 18L19 6" stroke-width="4"/>`, 'bond-dash-1': `<path d="M4.500 18.500L19.500 5.500" stroke-dasharray="3 2.400"/>`, 'bond-dot-1': `<path d="M4.500 18.500L19.500 5.500" stroke-width="2.400" stroke-dasharray="0 4.200"/>`,
  'bond-wavy-1': `<path d="M4 19c0-3 3-1 3-4s3-1 3-4 3-1 3-4 3-1 3.500-4"/>`, 'bond-dative-1': `<path d="M4.500 19L15 9"/>${fill('M20 4.500l-8 3 5 5z')}`,
  'ring-3': ring(3), 'ring-4': ring(4, -45), 'ring-5': ring(5), 'ring-6': ring(6), 'ring-7': ring(7), 'ring-8': ring(8, -67.5),
  'delta-plus': letter('δ', 'currentColor', 15, 9) + letter('+', 'currentColor', 11, 18, 11), 'delta-minus': letter('δ', 'currentColor', 15, 9) + letter('−', 'currentColor', 11, 18, 11),
  compound: `<path d="M12 2.500l4.800 2.800v5.400L12 13.500l-4.800-2.800V5.300z"/><path d="M10.500 17.500l2-1.300V22" stroke-width="2"/>`,
  'ring-circle': ring(6) + `<circle cx="12" cy="12" r="3.600"/>`, 'ring-a': ring(6) + `<path d="M12 6.600l4.700 2.700M16.700 14.700L12 17.400M7.300 14.700V9.300"/>`, 'ring-chair': `<path d="M2 16l4-8 6.500 2.500L22 8l-4 8-6.500-2.500z"/>`,
  plus: `<path d="M12 5.500v13M5.500 12h13" stroke-width="2"/>`, minus: `<path d="M5.500 12h13" stroke-width="2"/>`,
  'plus-circle': `<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8" stroke="${A}"/>`, 'minus-circle': `<circle cx="12" cy="12" r="8"/><path d="M8 12h8" stroke="${A}"/>`,
  radical: letter('C', 'currentColor', 15, 10) + `<circle cx="19" cy="9" r="2" fill="${A}" stroke="none"/>`, lone: letter('O', 'currentColor', 14, 12, 20) + `<circle cx="9.500" cy="5" r="1.700" fill="${A}" stroke="none"/><circle cx="14.500" cy="5" r="1.700" fill="${A}" stroke="none"/>`,
  'shape-circle': `<circle cx="12" cy="12" r="8"/>`,
  'erase-box': `<path d="M3 5h18v14H3z" stroke-dasharray="3 2.200"/><path d="M10 16.500l-2.500-2.500 4.500-4.500 2.500 2.500-4.500 4.500z" fill="#fff"/><path d="M9.200 12.300l2.500 2.500" stroke="${A}"/>`,
  'erase-free': `<path d="M4 13c-.500-5 4-8.500 8.500-7s6.500 6.500 4 9.500-11.500 3-12.500-2.500z" stroke-dasharray="3 2.200"/><path d="M11 17l-2.500-2.500 4.500-4.500 2.500 2.500-4.500 4.500z" fill="#fff"/><path d="M10.200 12.800l2.500 2.500" stroke="${A}"/>`,
  attach: `<path d="M3 17L13 11"/><path d="M8.900 4.100Q7.900 7.100 10.900 7.600Q14 8 13 11Q12 14 15.100 14.400Q18.200 14.900 17.100 17.900" stroke="${A}"/>`,
  reaction: `<path d="M2 9l2.500 3L2 15M19 9l2.500 3L19 15"/><path d="M8.500 12h7" stroke="${A}"/>${fill('M14.500 9.500L18 12l-3.500 2.500z', A)}`,
  'orb-s': `<circle cx="12" cy="12" r="7"/>`,
  'orb-p': lobeIcon(9, 5, 0) + lobeIcon(9, 5, 180),
  'orb-sp3': lobeIcon(10, 5.5, 0) + lobeIcon(4.4, 3, 180),
  'orb-lobe': lobeIcon(18, 6.5, 0, 3),
  'orb-d': [45, 135, 225, 315].map(a => lobeIcon(8.5, 3.8, a)).join(''),
  'orb-dz2': lobeIcon(8, 4, 0) + lobeIcon(8, 4, 180) + `<ellipse cx="12" cy="12" rx="2.600" ry="6.500"/>`,
  'shape-rect': `<rect x="3.500" y="6" width="17" height="12"/>`, 'shape-round': `<rect x="3.500" y="6" width="17" height="12" rx="4"/>`, 'shape-ellipse': `<ellipse cx="12" cy="12" rx="8.500" ry="6.500"/>`, 'shape-line': `<path d="M4 19L20 5"/>`,
  'bracket-square': `<path d="M8 4H4.500v16H8M16 4h3.500v16H16"/>`, 'bracket-round': `<path d="M8 4c-4.500 5-4.500 11 0 16M16 4c4.500 5 4.500 11 0 16"/>`, 'bracket-round-left': `<path d="M14 4c-4.500 5-4.500 11 0 16"/>`, 'bracket-round-right': `<path d="M10 4c4.500 5 4.500 11 0 16"/>`, 'bracket-square-left': `<path d="M14 4h-3.500v16H14"/>`, 'bracket-square-right': `<path d="M10 4h3.500v16H10"/>`,
  group: `<rect x="3" y="3" width="18" height="18" rx="1" stroke-dasharray="2 2"/><rect x="6" y="6" width="6" height="6"/><circle cx="15.500" cy="15.500" r="3" stroke="${A}"/>`, ungroup: `<rect x="3" y="4" width="8" height="8"/><circle cx="16.500" cy="16.500" r="4" stroke="${A}"/>`,
  'bracket-curly': `<path d="M9 4c-3 0-3 1.500-3 4s0 4-2.500 4C6 12 6 13.500 6 16s0 4 3 4M15 4c3 0 3 1.500 3 4s0 4 2.500 4C18 12 18 13.500 18 16s0 4-3 4"/>`,
  symbol: letter('Ω', 'currentColor', 17, 12, 18) + `<path d="M17.500 4.500h4M19.500 2.500v4" stroke="${A}"/>`,
  code: `<path d="M8.500 6.500L3 12l5.500 5.500M15.500 6.500L21 12l-5.500 5.500M13.500 5l-3 14"/>`,
  'copy-as': `<path d="M8 8V4h12v12h-4"/><rect x="4" y="8" width="12" height="12"/><path d="M7 16l3-3 2 2 2-2" stroke="${A}"/>`,
  slides: `<rect x="3" y="5" width="18" height="12"/><path d="M12 17v3M8 20h8"/><path d="M7 13l3-3 2 2 4-4" stroke="${A}"/>`,
  save: `<path d="M4 4h13l3 3v13H4zM8 4v5h7V4M7.500 20v-6h9v6"/>`, undo: `<path d="M8.500 5L4 9.500 8.500 14M4.500 9.500H14a5 5 0 010 10H9"/>`, redo: `<path d="M15.500 5L20 9.500 15.500 14M19.500 9.500H10a5 5 0 000 10h5"/>`,
  paste: `<path d="M8 5H5v16h14V5h-3"/><rect x="8.500" y="3" width="7" height="4" rx="1"/><path d="M8.500 12h7M8.500 16h5" stroke="${A}"/>`, cut: `<circle cx="6.500" cy="18" r="2.700"/><circle cx="17.500" cy="18" r="2.700"/><path d="M8 15.700L16.500 3.500M16 15.700L7.500 3.500"/>`, copy: `<path d="M15.500 7.500V3.500h-11v13h4"/><rect x="8.500" y="7.500" width="11" height="13" fill="#fff"/>`,
  trash: `<path d="M4.500 6.500h15M9 6.500V4h6v2.500M6.500 6.500l1 14h9l1-14M10 10.500v6M14 10.500v6"/>`, all: `<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 2.300"/><rect x="8" y="8" width="8" height="8" fill="${A}" stroke="none"/>`,
  rotl: `<path d="M7 8a7 7 0 11-1.500 7.500M7 3v5h5"/>`, rotr: `<path d="M17 8a7 7 0 101.500 7.500M17 3v5h-5"/>`, fliph: `<path d="M12 3v18" stroke-dasharray="2.500 2"/><path d="M9.500 6v12H3zM14.500 6v12H21z"/>`, flipv: `<path d="M3 12h18" stroke-dasharray="2.500 2"/><path d="M6 9.500h12V3zM6 14.500h12V21z"/>`,
  align: `<path d="M4 3v18"/><rect x="7" y="5.500" width="12" height="4.500" fill="${A}" stroke="none"/><rect x="7" y="14" width="7.500" height="4.500" fill="${A}" stroke="none"/>`, front: `<rect x="9.500" y="9.500" width="11" height="11"/><rect x="3.500" y="3.500" width="11" height="11" fill="${A}" stroke="none"/>`, back: `<rect x="3.500" y="3.500" width="11" height="11" fill="${A}" stroke="none"/><rect x="9.500" y="9.500" width="11" height="11" fill="#fff"/>`,
  clean: `<path d="M${poly(6, 6.5, -90, 9.5, 14)}Z"/><path d="M18 3v6M15 6h6" stroke="${A}"/>`, check: `<path d="M${poly(6, 8.5)}Z"/><path d="M8.500 12l2.500 2.700 4.700-5.200" stroke="${A}" stroke-width="2"/>`,
  bold: letter('<tspan font-weight="bold">B</tspan>'), italic: letter('<tspan font-style="italic" font-family="Georgia">I</tspan>'), chem: letter('H', 'currentColor', 13, 6, 16.5) + letter('2', A, 8, 12.5, 19) + letter('O', 'currentColor', 13, 18.5, 16.5),
  underline: letter('<tspan text-decoration="underline">U</tspan>'), strike: letter('<tspan text-decoration="line-through">ab</tspan>', 'currentColor', 14, 12, 16.5),
  sub: letter('x', 'currentColor', 16, 9, 16) + letter('2', A, 10, 18, 20), sup: letter('x', 'currentColor', 16, 9, 18) + letter('2', A, 10, 18, 10),
  left: bars([[4, 16], [4, 10], [4, 16], [4, 10]]), center: bars([[4, 16], [7, 10], [4, 16], [7, 10]]), right: bars([[4, 16], [10, 10], [4, 16], [10, 10]]),
  highlight: `<path d="M4 18L17 7" stroke="#ffd43b" stroke-width="9"/><path d="M4 18L17 7"/>`, fill: `<path d="M${poly(6, 8.5)}Z" fill="#74c0fc"/>`, outline: `<rect x="3" y="7.500" width="18" height="9" rx="4.500"/><path d="M7 12h10" stroke="${A}"/>`, element: letter('N', '#1f4fd8', 13, 7, 16.500) + letter('O', '#d12020', 13, 17, 16.500),
  color: letter('A', 'currentColor', 15, 12, 15), periodic: `<path d="M3.500 5h4.500v14H3.500zM16 5h4.500v14H16zM8 11h8v8H8M3.500 12h4.500M16 12h4.500M12 11v8M8 15h8"/>`,
  formula: `<path d="M17 5.500V4H7l5.500 8L7 20h10v-1.500"/>`, page: `<path d="M6 3h8.500L19 7.500V21H6zM14.500 3v4.500H19"/>`, settings: `<path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2" stroke="${A}"/><circle cx="9" cy="17" r="2"/>`,
  zoomin: `<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M10.500 7.500v6M7.500 10.500h6"/>`, zoomout: `<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M7.500 10.500h6"/>`, full: letter('100', 'currentColor', 11, 12, 16), fitw: `<path d="M4 4v16M20 4v16M7 12h10M9.500 9L6.500 12l3 3M14.500 9l3 3-3 3"/>`, fitp: `<path d="M6 3h12v18H6z"/><path d="M12 7v10M9.500 9.500L12 7l2.500 2.500M9.500 14.500L12 17l2.500-2.500" stroke="${A}"/>`,
  plugin: `<path d="M9 4.500a2 2 0 014 0V7h5v5h-1.500a2 2 0 000 4H18v4.500H5V16h1.500a2 2 0 000-4H5V7h4z"/>`,
  expand: `<path d="M3.500 12h4M11 7l5 5-5 5M16 12H8"/><path d="M20.500 4v16" stroke="${A}"/>`, contract: `<path d="M20.500 12H11M15 7l-5 5 5 5"/><path d="M4 4v16" stroke="${A}"/>`,
  library: `<rect x="4" y="4" width="7" height="7"/><rect x="13.500" y="4" width="7" height="7" fill="${A}" stroke="none"/><rect x="4" y="13.500" width="7" height="7"/><rect x="13.500" y="13.500" width="7" height="7"/>`,
  grid: `<path d="M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>`,
  table: `<path d="M3 5h18v14H3z"/><path d="M3 9.500h18"/><path d="M3 14.500h18M9.500 9.500V19M15.500 9.500V19" stroke="${A}"/>`,
  'row-add': `<path d="M3 5h18v6H3z"/><path d="M3 15h12v4H3z" stroke="${A}"/><path d="M18.500 14v6M15.500 17h6" stroke="${A}"/>`,
  'col-add': `<path d="M3 4h7v16H3z"/><path d="M13 4h4v11h-4z" stroke="${A}"/><path d="M20 15.500v6M17 18.500h6" stroke="${A}"/>`, ruler: `<path d="M2.500 8h19v8h-19zM6.500 8v3M10.500 8v4M14.500 8v3M18.500 8v4"/>`, pane: `<rect x="3.500" y="5" width="17" height="14"/><path d="M14.500 5v14" stroke="${A}"/>`,
  open: `<path d="M3.500 19V5H10l2 2.500h7V10M3.500 19L7 10h14.500L18 19z"/>`, image: `<rect x="3.500" y="5" width="17" height="14"/><circle cx="8.500" cy="9.500" r="1.600" fill="${A}" stroke="none"/><path d="M4 17l5-4.500 3.500 3 3.500-4.500 4.500 5"/>`, print: `<path d="M7 8V3.500h10V8M7 17H3.500V8h17v9H17M7 13.500h10v7H7z"/>`, close: `<path d="M14.500 5l-7 7 7 7M8 12h12"/>`, help: `<circle cx="12" cy="12" r="9"/>${letter('?', 'currentColor', 13, 12, 16.700)}`, name: `<path d="M4 20l1-4.500L16 4.500 19.500 8 8.500 19z"/>`,
  // pictures
  adjust: `<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor" stroke="none"/>`,
  crop: `<path d="M7 3v14h14M3 7h14v14"/>`,
  grey: `<rect x="3.5" y="5" width="17" height="14"/><path d="M3.5 19L9 12l4 4 3-3 4.5 6z" fill="#888" stroke="none"/><circle cx="15.5" cy="9" r="1.6" fill="#888" stroke="none"/>`,
  clearwhite: `<rect x="3.5" y="5" width="17" height="14" stroke-dasharray="2.5 2"/><path d="M7 16l3.5-4.5 2.5 3 2-2 3 3.5z" fill="${A}" stroke="none"/>`,
  reset: `<path d="M5 12a7 7 0 107-7H8M8 2L5 5l3 3"/>`,
  gear: `<path d="M21.11 10.15L21.11 13.85L18.64 14.20L18.26 15.14L19.75 17.14L17.14 19.75L15.14 18.26L14.20 18.64L13.85 21.11L10.15 21.11L9.80 18.64L8.86 18.26L6.86 19.75L4.25 17.14L5.74 15.14L5.36 14.20L2.89 13.85L2.89 10.15L5.36 9.80L5.74 8.86L4.25 6.86L6.86 4.25L8.86 5.74L9.80 5.36L10.15 2.89L13.85 2.89L14.20 5.36L15.14 5.74L17.14 4.25L19.75 6.86L18.26 8.86L18.64 9.80Z"/><circle cx="12" cy="12" r="3"/>`,
  // GitHub's mark, used only to link to the project on GitHub
  github: `<path fill="currentColor" stroke="none" d="M12 .3a12 12 0 00-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2 0 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 016 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0012 .3"/>`,
};
/** Markup for an icon: one of the names above, or your own SVG markup on a 24 x 24 grid. */
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${n?.startsWith('<') ? n : I[n] || I.plugin}</svg>`;
/** A ring with the square handles of a vector drawing. The page icon in index.html is the same picture. */
export const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="logo" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#fff"/><text x="4" y="56" font-family="Arial, Helvetica, \'Liberation Sans\', sans-serif" font-weight="700" font-size="35" fill="#0b6b70">S</text><text x="41.5" y="56" font-family="Arial, Helvetica, \'Liberation Sans\', sans-serif" font-weight="700" font-size="35" fill="#0b6b70">VG</text><text x="26" y="66" font-family="Arial, Helvetica, \'Liberation Sans\', sans-serif" font-weight="700" font-size="35" fill="#e0a000">c</text><path d="M8 90Q24 94 31 80" fill="none" stroke="#e0a000" stroke-width="3.6" stroke-linecap="round"/><path d="M25.4 81.6L32.4 75 36 83.6" fill="none" stroke="#e0a000" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
