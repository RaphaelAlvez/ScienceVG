// Giving a table's columns and rows the room its writing and its drawings need.
import { bounds, textWidth } from '../core/render.js';
import { fitTable } from '../core/table.js';

/** Measure a cell's drawing, with a ceiling so one big structure cannot take over the table. */
const sizeOfPart = part => {
  if (!part) return null;
  const b = bounds(part);
  return Number.isFinite(b[0]) ? { w: Math.min(b[2] - b[0], 160), h: Math.min(b[3] - b[1], 120) } : null;
};

/** Fit a table to what it holds: used by Auto resize, and after anything that changes how wide its text runs. */
export const autoFit = t => fitTable(t, (text, size) => textWidth(text, size, t.font, false, false), sizeOfPart);
