// Pictures for documents and websites. Export only.
import { toPNG } from '../src/core/svgfile.js';

export default {
  id: 'png',
  name: 'Picture (PNG)',
  description: 'For documents and websites.',
  extension: 'png',
  type: 'image/png',
  options: [
    { id: 'dpi', label: 'Resolution', value: 300, choices: [[150, '150 dpi'], [300, '300 dpi'], [600, '600 dpi'], [1200, '1200 dpi']] },
    { id: 'transparent', label: 'Transparent', value: false },
  ],
  write: (doc, { dpi = 300, transparent = false }) => toPNG(doc, { dpi: +dpi, background: transparent ? null : '#ffffff' }),
};
