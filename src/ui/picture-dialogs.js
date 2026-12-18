// The windows of the Picture tab: colour adjustments, and cropping by dragging a frame.
import { h, field } from './dom.js';
import { openDialog } from './dialogs.js';
import { imageData } from '../core/images.js';
import { baseOf, renderPicture, editPictures, croppedBox } from '../app/picture.js';

const firstPicture = app => app.editor.selected('objects').find(o => o.kind === 'image' && baseOf(o));

/** A slider with its value beside it. */
function slider(value, min, max, unit, onInput) {
  const out = h('output', { textContent: value + unit });
  const input = h('input', { type: 'range', min, max, step: 1, value, oninput: () => { out.textContent = input.value + unit; onInput(+input.value); } });
  return { el: h('div', { className: 'pic-slider' }, input, out), input, set(v) { input.value = v; out.textContent = v + unit; } };
}

/** Brightness, contrast, saturation, transparency, greyscale and a see-through white background, with a preview. */
export function adjustDialog(app) {
  const o = firstPicture(app);
  if (!o) return app.ui.toast('Select a picture first.');
  const { key, edits: start } = baseOf(o), now = { ...start }, source = imageData(key);
  const preview = h('img', { className: 'pic-preview', alt: 'Preview' });
  let waiting = false;
  const redraw = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(async () => {
      waiting = false;
      preview.src = (await renderPicture(source, now, 520)).url;
    });
  };
  const set = key => v => { now[key] = v; redraw(); };
  const bright = slider(now.bright, -100, 100, '', set('bright')), contrast = slider(now.contrast, -100, 100, '', set('contrast'));
  const sat = slider(now.sat, 0, 200, ' %', set('sat')), alpha = slider(now.alpha, 5, 100, ' %', set('alpha'));
  const check = key => h('input', { type: 'checkbox', checked: now[key], onchange: e => set(key)(e.target.checked) });
  const grey = check('grey'), white = check('clearWhite');
  const dialog = h('dialog', {},
    h('h2', { textContent: 'Adjust picture' }),
    h('div', { className: 'pic-box' }, preview),
    field('Brightness', bright.el), field('Contrast', contrast.el), field('Saturation', sat.el), field('Opacity', alpha.el),
    field('Black and white', grey), field('White becomes see-through', white),
    h('div', { className: 'actions' },
      h('button', { className: 'btn', textContent: 'Undo these changes', onclick() {
        Object.assign(now, { bright: 0, contrast: 0, sat: 100, alpha: 100, grey: false, clearWhite: false });
        bright.set(0); contrast.set(0); sat.set(100); alpha.set(100); grey.checked = white.checked = false;
        redraw();
      } }),
      h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }),
      h('button', { className: 'btn primary', textContent: 'Apply', onclick() {
        const { bright: b, contrast: c, sat: s, alpha: a, grey: g, clearWhite: w } = now;
        editPictures(app, () => ({ bright: b, contrast: c, sat: s, alpha: a, grey: g, clearWhite: w }));
        dialog.close();
      } })));
  addStyle();
  redraw();
  openDialog(dialog);
}

/** Crop: drag a frame over the whole picture, or use the sliders. */
export function cropDialog(app) {
  const o = firstPicture(app);
  if (!o) return app.ui.toast('Select a picture first.');
  const { key, edits: before } = baseOf(o), crop = [...before.crop], source = imageData(key);
  const whole = h('img', { className: 'pic-preview', alt: 'The whole picture', draggable: false });
  const frame = h('div', { className: 'pic-frame' }), stage = h('div', { className: 'pic-stage' }, whole, frame);
  const sides = ['Left', 'Top', 'Right', 'Bottom'].map((name, i) => slider(Math.round(crop[i] * 100), 0, 90, ' %', v => { crop[i] = v / 100; fit(i); show(); }));
  /** Keep at least 5 % of the picture. */
  function fit(changed) {
    for (const [a, b] of [[0, 2], [1, 3]]) if (crop[a] + crop[b] > 0.95) crop[changed === a ? b : a] = Math.max(0, 0.95 - crop[changed === a ? a : b]);
  }
  function show() {
    const [l, t, r, b] = crop;
    Object.assign(frame.style, { left: l * 100 + '%', top: t * 100 + '%', right: r * 100 + '%', bottom: b * 100 + '%' });
    sides.forEach((s, i) => s.set(Math.round(crop[i] * 100)));
  }
  // drag on the picture to draw the frame
  stage.onpointerdown = e => {
    const box = whole.getBoundingClientRect(), at = ev => [Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)), Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height))];
    const [x0, y0] = at(e);
    stage.setPointerCapture(e.pointerId);
    stage.onpointermove = ev => {
      const [x1, y1] = at(ev);
      if (Math.abs(x1 - x0) < 0.05 || Math.abs(y1 - y0) < 0.05) return;
      crop.splice(0, 4, Math.min(x0, x1), Math.min(y0, y1), 1 - Math.max(x0, x1), 1 - Math.max(y0, y1));
      show();
    };
    stage.onpointerup = () => { stage.onpointermove = null; };
  };
  const dialog = h('dialog', {},
    h('h2', { textContent: 'Crop picture' }),
    h('p', { className: 'note-text', textContent: 'Drag over the picture to choose the part to keep.' }),
    h('div', { className: 'pic-box' }, stage),
    ...sides.map((s, i) => field(['Left', 'Top', 'Right', 'Bottom'][i], s.el)),
    h('div', { className: 'actions' },
      h('button', { className: 'btn', textContent: 'No crop', onclick: () => { crop.fill(0); show(); } }),
      h('button', { className: 'btn', textContent: 'Cancel', onclick: () => dialog.close() }),
      h('button', { className: 'btn primary', textContent: 'Crop', onclick() {
        const chosen = [...crop];
        editPictures(app, () => ({ crop: chosen }), (pic, was, now) => croppedBox(pic, was, now));
        dialog.close();
      } })));
  addStyle();
  renderPicture(source, { ...before, crop: [0, 0, 0, 0] }, 520).then(p => { whole.src = p.url; });
  show();
  openDialog(dialog);
}

function addStyle() {
  if (document.querySelector('#picture-style')) return;
  document.head.append(h('style', { id: 'picture-style', textContent: `
.pic-box { display: flex; justify-content: center; background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0 / 14px 14px; border-radius: 6px; padding: 10px; margin-bottom: 10px; }
.pic-preview { max-width: 100%; max-height: 300px; display: block; user-select: none; }
.pic-stage { position: relative; cursor: crosshair; touch-action: none; }
.pic-frame { position: absolute; outline: 2px solid #0b6b70; box-shadow: 0 0 0 9999px rgba(0,0,0,.45); pointer-events: none; }
.pic-stage { overflow: hidden; }
.pic-slider { display: flex; align-items: center; gap: 8px; } .pic-slider input { flex: 1; } .pic-slider output { width: 44px; text-align: right; font-variant-numeric: tabular-nums; }
` }));
}
