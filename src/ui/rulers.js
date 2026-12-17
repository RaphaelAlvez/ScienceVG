// Rulers in centimetres along the top and left of the page.
import { $ } from './dom.js';

const WIDTH = 20;

export function buildRulers({ editor }) {
  const refresh = () => {
    if ($('#stagewrap').classList.contains('noruler')) return;
    draw(editor, $('#rulerh'), true);
    draw(editor, $('#rulerv'), false);
  };
  editor.scroller.addEventListener('scroll', refresh);
  editor.addEventListener('pointer', refresh);
  new ResizeObserver(refresh).observe(editor.scroller);
  return { refresh };
}

function draw(editor, canvas, horizontal) {
  const page = editor.svg.getBoundingClientRect(), box = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  const cm = 72 / 2.54 * editor.k;                          // pixels per centimetre
  const ticks = cm > 60 ? 10 : cm > 24 ? 5 : 2;             // small marks per centimetre
  const every = cm > 26 ? 1 : cm > 13 ? 2 : 5;              // centimetres between numbers
  const start = horizontal ? page.left - box.left : page.top - box.top;
  const size = horizontal ? page.width : page.height, visible = horizontal ? box.width : box.height;

  canvas.width = box.width * dpr;
  canvas.height = box.height * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.font = '9px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  if (!horizontal) g.transform(0, 1, 1, 0, 0, 0); // swap x and y, so both rulers use the same code

  g.fillStyle = '#fff';
  g.fillRect(start, 4, size, WIDTH - 8);
  g.strokeStyle = '#9aa8aa';
  g.beginPath();
  for (let i = 0; i * cm / ticks <= size; i++) {
    const x = start + i * cm / ticks, number = i / ticks;
    if (x < 0 || x > visible) continue;
    if (i % ticks) {
      const half = i % (ticks / 2) === 0 ? 3 : 1.5;
      g.moveTo(x, 10 - half);
      g.lineTo(x, 10 + half);
    } else if (i && number % every === 0) {
      g.save();
      g.fillStyle = '#4a5a5d';
      g.translate(x, horizontal ? 13 : 10);
      if (!horizontal) g.transform(0, 1, 1, 0, 0, 0); // keep the digits upright
      g.fillText(number, 0, horizontal ? 0 : 3);
      g.restore();
    }
  }
  g.stroke();
  if (editor.pointer) { // where the mouse is
    const x = start + (horizontal ? editor.pointer.x : editor.pointer.y) * editor.k;
    g.strokeStyle = '#0b6b70';
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, WIDTH);
    g.stroke();
  }
}
