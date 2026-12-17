// Example plugin: a drawing tool.
// Drag between two points to read the distance and the angle. Nothing is added to the drawing.
export default {
  id: 'measure',
  name: 'Measure',
  version: '1.0.0',
  author: 'ScienceVG',
  description: 'Shows the distance and angle between two points.',

  setup(app) {
    app.addTool({
      id: 'measure',
      hint: 'Drag between two points to measure',
      buttons: [{ id: 'measure', name: 'Measure', icon: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2"/>' }],
      drag(g) {
        const doc = g.doc, end = g.editor.hit(g.now);
        // Stick to atoms, so bond lengths read exactly.
        const a = g.atom ? doc.atoms[g.atom] : g.start, b = end?.type === 'atom' ? doc.atoms[end.id] : g.now;
        const points = Math.hypot(b.x - a.x, b.y - a.y), angle = Math.round(-Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
        g.drawn = true; // this was a drag, not a click
        g.note = `${(points / 72 * 2.54).toFixed(2)} cm · ${points.toFixed(1)} pt · ${angle}°`;
        g.polygon = [a, b]; // the dashed line on the screen
        g.editor.drawOverlay();
      },
    });
  },
};
