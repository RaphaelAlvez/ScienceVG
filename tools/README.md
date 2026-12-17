# Tools

One file per drawing tool. Every `.js` file in this folder is picked up by the build, so adding a tool means adding a file.

```js
export default {
  id: 'dot',                              // unique name
  hint: 'Click to place a dot',           // shown in the status bar; may be a function of the options
  buttons: [                              // one tool can have several buttons with different options
    { id: 'dot.small', name: 'Small dot', icon: 'ring-8', options: { size: 4 } },
  ],
  click(g) {                              // a press without a drag
    g.doc.objects; g.options.size; g.start;
  },
};
```

All handlers are optional. Each one receives a gesture `g`; see [`src/app/gesture.js`](../src/app/gesture.js).

| Handler | When |
| --- | --- |
| `press(g)` | The button goes down. |
| `drag(g)` | The pointer moves. Draw with `g.preview(doc => { ... })`, which starts again from the original drawing on every call. |
| `click(g)` | The button comes up without a drag. Change `g.doc` directly. Return `true` if you opened a text box and nothing should be recorded. |
| `release(g)` | Just before the change is recorded for undo. |
| `finished(g)` | After it is recorded. |
| `doubleClick(editor, hit, event)` | |
| `probe(editor, point)` | What the tool acts on at a point. The default finds atoms, bonds and objects. |

Other fields: `cursor` (a CSS cursor), `keepsSelection` (picking the tool leaves the selection alone), `deletes` (hover in red).

`iconOf(options)` is optional too. It draws the icon for settings that have no button of their own.

Undo works by itself: everything a gesture changed becomes one step.

`icon` is the name of an icon in [`src/ui/icons.js`](../src/ui/icons.js), or your own SVG markup drawn on a 24 × 24 grid.

A new button appears on the Plugins tab only if it comes from a plugin. For a built-in tool, also add its id to [`src/ui/palette.js`](../src/ui/palette.js), on its own or in one of the groups that open with a right-click, or to [`src/ui/ribbon.js`](../src/ui/ribbon.js).
