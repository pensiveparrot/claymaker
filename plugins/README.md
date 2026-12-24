# Plugins

A plugin is one `.js` file. It can add brushes, shapes, file formats and
commands. There is nothing to build, install or download.

**Add one:** drop the file on the ClayMaker window, or open
**Input & access → Plugins…**. ClayMaker shows what the file says about itself
and asks before it runs. It starts with the app from then on. **Remove** takes
out everything it added, at once.

**Try it:** drop [`example.js`](example.js) on the window. It has one of
everything in 70 lines.

> A plugin can read and change every sculpt you open. Add only files from
> people you trust.

## The smallest plugin

```js
// Makes the sculpt a little taller.
ClayMaker.plugin({
  name: 'Taller',
  setup(clay) {
    clay.command('Grow taller', () => clay.edit('Grow taller', ({points}) => {
      for (let i = 1; i < points.length; i += 3) points[i] *= 1.1;
    }));
  }
});
```

The command appears in the search (`Ctrl+K`). It is one undo step. Masked
points and locked parts stay where they are, without any work from you.

## What `clay` can do

| Call | Adds or does |
|---|---|
| `brush(name, rules)` | A brush in the rail, with cursor, pressure, symmetry and undo |
| `shape(name, build, icon?)` | A shape in **New**. `build()` returns a surface. It starts at Low as you built it, and Mid and High split each triangle in four |
| `format({title, suffix, use, read, write})` | A file format in **Open** and **Export** |
| `command(name, run)` | An entry in the command search |
| `edit(label, change)` | Moves points. `change({points, normals, triangles})` writes into `points` |
| `rebuild(label, change)` | New triangles. `change(model)` returns a surface |
| `open(label, surface)` | Opens a surface as a new sculpt |
| `model` | The sculpt on screen, as plain arrays |
| `notify(text)` | Shows a short message |

### Surfaces

Wherever a plugin returns a surface, any of these works:

```js
{points: [x, y, z, …], triangles: [a, b, c, …]}            // corner numbers from 0
{points, faces: [[a, b, c, d], …], colors: [r, g, b, …]}   // polygons, colors 0 to 255
{parts: [{make: 'lathe', profile: [[0, 1], [.4, 0]]}]}     // a recipe, see guide.html#recipes
```

Use any units. ClayMaker centers and scales the sculpt, and exports go back to
your numbers.

### The model

`clay.model` and `write(model)` give the same plain object:

| Field | Holds |
|---|---|
| `name` | Name of the sculpt |
| `points` | x, y, z for every point, in the units of the file |
| `triangles` | Three point numbers for every triangle |
| `normals` | One unit vector for every point |
| `colors` | Red, green, blue (0 to 255) for every point, or `null` without paint |
| `parts`, `partNames` | The part each point belongs to, and the names of the parts |

### Brushes

`rules` needs an `icon` (an SVG path on a 24 × 24 grid) and a `shift` rule:

```js
clay.brush('Dome', {
  icon: 'M4 20h16',
  help: 'Push the surface out along its own direction.',
  shift(out, q) {
    out.x = q.nx * q.radius * .2;
    out.y = q.ny * q.radius * .2;
    out.z = q.nz * q.radius * .2;
  }
});
```

`out` is how far this point moves at full strength. ClayMaker applies the
falloff, strength, pressure, symmetry and masks.

| In `q` | Meaning |
|---|---|
| `x y z` | Where the point is |
| `nx ny nz` | Which way the surface faces there |
| `dx dy dz` | The way to the brush center |
| `distance` | 0 at the center, 1 at the rim |
| `radius` | Size of the brush |
| `delta` | How far the pointer moved since the last dab, as `[x, y, z]` |

`shift` runs for every point under the brush. Keep it to plain arithmetic: no
new objects, no lookups. [`brushes.js`](../brushes.js) lists the other rules a
brush may set, such as `key` for a shortcut.

## When something goes wrong

- An error in `setup` undoes the whole plugin. Nothing is half installed.
- An error while it runs is shown with the plugin's name. The sculpt stays as
  it was.
- If the app hangs on start because of a plugin, close the tab and open it
  again. Plugins stay off until you turn them on.

`tests/plugins.js` checks all of this in a real browser.
