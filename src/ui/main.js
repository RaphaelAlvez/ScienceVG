// Starts the program: registers the built-in features, creates the canvas, and builds the window around it.
import { insertPicture } from '../app/picture.js';
import { setUsedColors, popup } from './menus.js';
import { documentColors } from '../core/model.js';
import { builtins } from '../generated/contents.js'; // made by build.mjs from tools/, importers/, plugins/ and abbreviations/
import shortcuts from '../../shortcuts.js';
import { Registry } from '../app/registry.js';
import { registerBuiltins } from '../app/builtins.js';
import { Editor } from '../app/editor.js';
import { Files } from '../app/files.js';
import { Plugins } from '../app/plugins.js';
import { core } from '../app/core-api.js';
import { loadOwnAbbreviations } from '../app/abbreviation-commands.js';
import { $, h, field } from './dom.js';
import { toast, confirmBox, ask, chooseDrawing, openDialog } from './dialogs.js';
import { showShortcuts } from './shortcuts-dialog.js';
import { showPlugins } from './plugins-dialog.js';
import { showSettings } from './settings-dialog.js';
import { Settings } from '../app/settings.js';
import { compoundTextFor } from '../app/compounds.js';
import { showAbbreviations } from './abbreviations-dialog.js';
import { buildRibbon } from './ribbon.js';
import { buildPalette } from './palette.js';
import { buildBars } from './bars.js';
import { buildRulers } from './rulers.js';
import { buildDocTabs } from './doc-tabs.js';
import { drawPane } from './properties.js';
import { listenToKeys } from './keyboard.js';
import { listenToRightClicks } from './context-menu.js';
import { setUpInstall } from '../app/install.js';
import { setUpOutsideGuard } from '../app/outside.js';

/** The program as a whole. Commands and plugins receive this object. */
const app = { version: '0.2.0', core, registry: new Registry(), settings: new Settings() };
/** Run a command or pick a tool by its id, such as app.run('atom.label OMe'). */
app.run = (action, extra) => {
  const found = app.registry.action(action);
  if (!found) { toast(`There is no command called ${action.split(' ')[0]}.`); return false; }
  return found.run(app, extra);
};

registerBuiltins(app.registry, builtins, shortcuts);
loadOwnAbbreviations();
app.editor = new Editor($('#stage'), $('#scroller'), app.registry);
app.editor.compoundText = compoundTextFor(app);
app.ui = {
  toast, ask, chooseDrawing, confirm: confirmBox, refresh, openDialog, popup, h, field,
  showShortcuts: () => showShortcuts(app),
  showPlugins: () => showPlugins(app),
  showAbbreviations: () => showAbbreviations(app),
  showSettings: section => showSettings(app, section),
};
setUpOutsideGuard(app); // before any plugin runs
app.files = new Files(app);
app.plugins = new Plugins(app);

/* =================== the window =================== */
const parts = [buildRibbon(app), buildPalette(app), buildBars(app), buildRulers(app)]; // each has a refresh function
setUpInstall(app, $('#titleright'));
let waiting = false;
/** Bring buttons, panes and bars up to date. Several requests in a row lead to one refresh. */
function refresh() {
  if (waiting) return;
  waiting = true;
  queueMicrotask(() => {
    waiting = false;
    parts.forEach(part => part.refresh());
    drawPane(app);
  });
}
for (const event of ['change', 'select', 'tool', 'view', 'textcursor']) app.editor.addEventListener(event, refresh);
app.registry.addEventListener('change', () => { parts.forEach(part => part.rebuild?.()); refresh(); });

listenToKeys(app);
listenToRightClicks(app);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if (/\.m?js$/i.test(file.name)) app.plugins.install(file);
  else if (/^image\/(?!svg)/.test(file.type)) insertPicture(app, file); // photos and screenshots go in as pictures
  else app.files.read(file);
});

app.plugins.start(builtins.plugins).then(() => app.editor.render()); // a plugin may have added abbreviations
if (!app.files.recover()) app.files.show(app.settings.newDoc(), 'Drawing1');
buildDocTabs(app);
setUsedColors(() => documentColors(app.editor.doc));
refresh();
requestAnimationFrame(() => { // start with the page centred when it is wider than the window
  const s = app.editor.scroller;
  if (s.clientWidth < app.editor.doc.page.w * app.editor.k + 60) s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
});
window.sciencevg = app; // for trying things out in the browser console
