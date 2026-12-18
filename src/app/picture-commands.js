// The commands of the Picture tab, and Insert > Picture.
import { editsOf, editPictures, turnedBox, turnCrop, choosePicture, pixelSize } from './picture.js';
import { adjustDialog, cropDialog } from '../ui/picture-dialogs.js';

const pictures = app => app.editor.selected('objects').filter(o => o.kind === 'image');
const turn = how => app => editPictures(app, e => ({ rot: (e.rot + (how === 1 ? 1 : 3)) % 4, crop: turnCrop(e.crop, how) }), o => turnedBox(o));
// a flip of a turned picture flips the other way in the original, so flipping is done on the shown picture
const flip = side => app => editPictures(app, e => (e.rot % 2 === (side === 'h' ? 1 : 0)
  ? { flipV: !e.flipV, crop: turnCrop(e.crop, side) } : { flipH: !e.flipH, crop: turnCrop(e.crop, side) }));
const toggle = key => ({ active: app => pictures(app).length > 0 && pictures(app).every(o => editsOf(o)[key]), run: app => {
  const on = !pictures(app).every(o => editsOf(o)[key]);
  editPictures(app, () => ({ [key]: on }));
} });

export const pictureCommands = [
  { id: 'picture.insert', name: 'Picture', icon: 'image', run: app => choosePicture(app) },
  { id: 'picture.adjust', name: 'Adjust', icon: 'adjust', run: app => adjustDialog(app) },
  { id: 'picture.crop', name: 'Crop', icon: 'crop', run: app => cropDialog(app) },
  { id: 'picture.grey', name: 'Black and white', icon: 'grey', ...toggle('grey') },
  { id: 'picture.clearWhite', name: 'See-through white', icon: 'clearwhite', ...toggle('clearWhite') },
  { id: 'picture.rotateLeft', name: 'Rotate left', icon: 'rotl', run: turn(-1) },
  { id: 'picture.rotateRight', name: 'Rotate right', icon: 'rotr', run: turn(1) },
  { id: 'picture.flipHorizontal', name: 'Flip horizontal', icon: 'fliph', run: flip('h') },
  { id: 'picture.flipVertical', name: 'Flip vertical', icon: 'flipv', run: flip('v') },
  {
    id: 'picture.naturalSize', name: 'Original size', icon: 'full', async run(app) { // 96 pixels to the inch, from the middle
      const list = pictures(app);
      if (!list.length) return app.ui.toast('Select a picture first.');
      const sizes = await Promise.all(list.map(o => pixelSize(o.img)));
      app.editor.change(doc => list.forEach((o, i) => {
        const p = doc.objects[o.id], cx = (p.x1 + p.x2) / 2, cy = (p.y1 + p.y2) / 2, { w, h } = sizes[i];
        Object.assign(p, { x1: cx - w * 0.375, x2: cx + w * 0.375, y1: cy - h * 0.375, y2: cy + h * 0.375 });
      }));
    },
  },
  {
    id: 'picture.reset', name: 'Reset picture', icon: 'reset', async run(app) { // the original, at the same scale
      await editPictures(app, () => ({ ...editsOf({}) }), (o, before, after, size) => {
        const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2, k = Math.abs(o.x2 - o.x1) / Math.max(1, before.rot % 2 ? size.h * (1 - before.crop[1] - before.crop[3]) : size.w * (1 - before.crop[0] - before.crop[2]));
        return { x1: cx - size.w * k / 2, x2: cx + size.w * k / 2, y1: cy - size.h * k / 2, y2: cy + size.h * k / 2 };
      });
    },
  },
];
