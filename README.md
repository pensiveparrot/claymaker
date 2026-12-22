# Claymaker

Claymaker is a digital sculpting prototype for character, creature, prop, and collectible artists. Its goal is **1:1 workflow and feature parity with desktop ZBrush**. An artist should be able to sit down with a pen tablet, follow a ZBrush tutorial, and finish the same piece in Claymaker without translating the steps into a different modeling workflow.

![Claymaker sculpting workspace](preview.png)

## Run the prototype

Open `index.html` in a desktop browser with WebGL 2. No server, dependencies, or network connection required.

- Choose **＋ New** to preview a sphere, box, cylinder, capsule, or torus. Drag to orbit, adjust width, height and depth, and choose a starting subdivision level. Low, Mid and High all retain the other two levels. Escape cancels without changing your sculpt or history. **Create sculpt** replaces the current mesh; Ctrl+Z brings it back.
- Drag on the mesh with Standard, Move, Clay, Crease, Smooth, Mask, Pinch, or Flatten. Pen pressure scales strength. Hold Shift for Smooth, Ctrl for Mask, or Alt to reverse Standard, Pinch, Flatten, or Mask.
- Press Space over the viewport to open quick brushes at the pointer. Press Escape to dismiss. H toggles focus mode, hiding the panels without disabling quick brushes.
- Choose Soft, Classic, or Firm to change how much the brush affects vertices near its edge. Increase Stabilizer to filter jitter: a guide connects the brush to the pointer. The initial dab is immediate, and subsequent marks trail the pointer by the selected distance. Move and camera controls stay direct.
- Drag off the model to orbit, right-drag to pan, and scroll to zoom around the pointer. Use F to reset the view, X to toggle mirror symmetry, and `[` / `]` to resize the brush.
- Press 1, 3 or 7 for front, right or top view. Press W to overlay the triangle edges. Click a material swatch to change the shading. Material and wireframe settings only affect the viewport, not exported geometry.
- Ctrl+Z undoes and Ctrl+Shift+Z redoes. Use Ctrl+I to invert a mask. Grow, Shrink, Blur, Sharpen and Clear affect the mask across levels.
- Shift+D steps down to a coarser cage; D steps back up. A new sphere starts at level 3 (16,386 points), with 4,098 and 1,026 point cages below it. Ctrl+D at the top adds a fourth level (65,538 points) by splitting triangles linearly.
- Lower-level strokes carry fine details along by preserving each midpoint's offset in object space. Large bends can distort detail because offsets do not rotate with the surface. This is not smooth subdivision.
- **Save before closing.** Ctrl+S downloads a `.clay.obj` project named after the current mesh. Ctrl+O reopens the original project. No autosave or persistent history yet.

![New sculpt preview with a torus](builder.png)

### Importing a model

Drop one `.obj` onto the workspace or choose **Open / Import** (Ctrl+O). Check the vertex and triangle counts before confirming. Cancel leaves the current sculpt untouched. After importing, Ctrl+Z restores the previous mesh.

- Geometry only: triangles and convex quads with positive or relative indices. Quads split along the first-to-third vertex diagonal. Triangulate larger or concave polygons before exporting from the source app.
- All objects become one mesh. Groups, UVs, materials and custom normals are discarded. Use outward-facing winding; backfaces are culled.
- Files must be at most 16 MB, with up to 65,538 vertices and 131,072 triangles after splitting. The workspace centers the mesh for editing and restores its source coordinates on export, subject to floating-point precision.

![OBJ import confirmation](import.png)

### Using a sculpt in ZBrush or another modeler

1. **Save .clay.obj** writes a standard Wavefront OBJ containing the highest-resolution mesh, even when editing a lower level. Keep the final `.obj` extension so other apps recognize it.
2. In ZBrush, use **Tool → Import**. In Blender, use **File → Import → Wavefront (.obj)**. Other apps need a compatible OBJ importer. OBJ is unitless; check scale and orientation after import.
3. Keep the original file. Claymaker stores mask weights, subdivision topology and the active level in OBJ comments. Other tools get the mesh, not editable Claymaker levels or masks, and may remove the comments when saving. If another tool strips these comments, export the mesh with a plain `.obj` filename to import it as geometry instead. `.clay.obj` is reserved for intact projects.

**Export OBJ** instead writes only the displayed level, without project comments. Use it for a lighter mesh or when an importer rejects the project file.

**Older `.clay` files:** Open in Claymaker and save again to convert. Renaming the old JSON file does not convert it. Version 1 opens as a single level; version 2 retains its subdivision stack.

For a smoke test, open a separate copy of `index.html?test`. The tab title should change to `PASS`. Close the test tab afterward; it simulates strokes and changes the active mesh.

## Product specification

The remaining sections describe targets, not current support. The prototype currently edits one mesh and does not yet include remeshing, layers, painting, or native ZBrush project support.

## What counts as parity?

Parity means matching the artist's actions, the resulting geometry or image, and what remains editable afterward. For example, a brush that produces a similar ridge with a mouse but ignores pen pressure does not pass. Neither does a subdivision command that produces a smooth mesh but discards the editable base cage.

Before testing, pin a desktop ZBrush version, operating system, input device, and default preferences. Track each reference command, setting, shortcut, and workflow against that baseline. Document differences between releases rather than mixing behaviors from different versions.

- **Input:** Match shortcuts, pen modifiers, drag direction, cursor feedback, and context-sensitive actions.
- **Behavior:** Match defaults, parameter ranges, tool interactions, destructive operations, and undo boundaries.
- **Output:** Compare topology, silhouette, surface detail, color, materials, and exported data on shared test models.
- **Responsiveness:** Measure stroke latency and viewport frame times on the same hardware and meshes. Report results by active and visible point count.

Use an independent implementation and original artwork, icons, presets, and sample models. Workflow parity does not imply native file or binary plugin compatibility.

## A sculpt from start to finish

1. **Block out a bust.** Start from a sphere, make it editable, enable X symmetry, and use Move to establish the skull and jaw. Pull out a neck and remesh to redistribute stretched polygons.
2. **Build forms.** Lay down cheekbones with ClayBuildup, cut eyelid folds with DamStandard, and smooth transitions with Shift. Mask the ears before adjusting the head proportions.
3. **Separate parts.** Append eyes and teeth as SubTools. Isolate the jaw with PolyGroups, set a pivot, and rotate it without moving the skull.
4. **Prepare clean topology.** Duplicate the sculpt, generate a quad base, subdivide it, and project the original detail back in stages. Keep the source for comparison.
5. **Finish the surface.** Sculpt wrinkles on a layer, stamp pores with an alpha, and paint skin color directly onto the vertices. Adjust wrinkle intensity independently of the paint.
6. **Deliver.** Save the editable project, export a low-resolution mesh with UVs and displacement maps, and render a turntable. Reopen the project and continue sculpting at any subdivision level.

## Interaction contract

The canvas is the primary workspace. Keep brush settings within reach of the pen, with persistent shelves for common actions and collapsible palettes for Tool, SubTool, Geometry, Brush, Stroke, Alpha, Color, Material, and Render. Support custom layouts, hotkeys, and a quick menu at the cursor.

Default bindings for the first sculpting tests:

| Input | Expected action |
| --- | --- |
| Drag on editable geometry | Apply the active brush using the pen's pressure samples |
| Hold Shift while sculpting | Temporarily smooth; restore the previous brush on release |
| Hold Alt while sculpting | Apply the brush's alternate action, usually reversing depth |
| Ctrl-drag on the mesh | Paint a mask; Ctrl+Alt subtracts from it |
| Ctrl-drag on empty canvas | Clear the mask |
| Ctrl+Shift | Invoke the active selection or visibility tool |
| Drag on empty canvas | Orbit the model |
| Alt-drag on empty canvas | Pan; release Alt mid-drag to zoom |
| B / S / Space | Open the brush picker, draw-size control, or quick menu |
| X / F | Toggle symmetry / frame the model |
| Ctrl+D / D / Shift+D | Subdivide / step up / step down a subdivision level |
| Q / W / E / R | Draw / move / scale / rotate |

Test modifier order, pen lift, cancellation, and focus changes. Starting a navigation gesture on the background must not leave a stroke when the cursor crosses the model.

## Feature scope

### Sculpting and stroke engine

- Standard, Clay, ClayBuildup, Move, Move Topological, Smooth, Inflate, Pinch, DamStandard, TrimDynamic, hPolish, Flatten, SnakeHook, and custom brushes.
- Draw size, focal shift, Z intensity, additive and subtractive depth, falloff curves, pressure mapping, backface masking, and surface orientation.
- Freehand, dots, spray, drag rectangle, drag dot, curves, LazyMouse stabilization, spacing, roll, and alpha rotation.
- Axis, radial, local, and poseable symmetry. Test strokes crossing a symmetry plane for doubled displacement or seams.
- InsertMesh and multi-mesh brushes, repeating curve parts, cloth brushes, and collision-aware deformation.

### Geometry and topology

- Editable primitives, ZSphere-style armatures and adaptive skins, polygon modeling, creases, bevels, extrusion, and edge loops.
- Multiresolution subdivision with editable lower levels, detail preservation, reconstruction where possible, and dynamic subdivision previews.
- DynaMesh-style volume remeshing for blockouts, Sculptris Pro-style local tessellation for strokes, and ZRemesher-style guided quad retopology. Keep these distinct: they solve different problems.
- Detail projection, decimation, hole filling, welding, mirroring, mesh integrity checks, and surface extraction.
- Live Boolean previews with ordered union, subtraction, and intersection operations. Generate a separate result without destroying the source parts.

### Project structure and editing

- Distinguish the document canvas from editable 3D Tools. Support 2.5D depth, color, and material painting alongside 3D Edit mode.
- Organize Tools into SubTools and folders with naming, ordering, visibility, solo, duplicate, split, merge, and per-part point counts.
- Support PolyGroups, partial visibility, lasso and rectangle selection, and masks derived from cavity, curvature, and other surface properties.
- Provide Gizmo 3D and Transpose workflows, pivot placement, local orientation, multi-part transforms, posing, and deformers.
- Store sculpt layers with adjustable strength, morph targets, and undo history. Warn before topology changes invalidate recorded detail.

### Paint, presentation, and delivery

- Vertex painting without UVs, independent color/material/depth channels, texture sampling, image projection, and conversion between paint and textures.
- UV creation and inspection, seam control, and baking of color, normal, displacement, vector displacement, and ambient occlusion maps.
- MatCap and lit materials, perspective and orthographic views, saved cameras, lighting, shadows, transparency, render passes, and turntable output.
- Native editable projects, reusable tools and brush presets, autosave, crash recovery, and versioned backups. Test OBJ, STL, and FBX interchange separately for scale, axes, groups, UVs, and color.
- Include specialist workflows in the parity inventory: fiber generation and grooming, surface noise, array instancing, relief creation, print preparation, macros, scripting, and bundled utilities.

## Build order

### 1. Prove the sculpting feel

Open an editable sphere. Orbit, pan, zoom, and frame it. Implement Standard, Move, Smooth, masking, X symmetry, brush size, pressure, and undo/redo. Save and reopen the result.

**Exit test:** Sculpt a symmetrical nose, protect the tip with a mask, move the bridge, smooth one transition, undo and redo the stroke, then reload. Compare vertex positions and mask weights before and after reload.

### 2. Finish a complete bust

Add SubTools, PolyGroups, transforms, remeshing, subdivision, projection, sculpt layers, and the core production brushes.

**Exit test:** Complete steps 1–4 of the bust workflow. Change the jaw at the lowest level and verify that high-resolution skin folds remain intact.

### 3. Deliver production assets

Add painting, UVs, map baking, materials, rendering, interchange, and recovery.

**Exit test:** Finish the bust, import the exported mesh and maps into an independent viewer, and compare the reconstructed surface against the sculpt. Interrupt a save and verify that the previous valid project still opens.

### 4. Close the parity gaps

Complete the reference inventory, including 2.5D tools, hard-surface modeling, dynamics, specialist tools, customization, and automation. Run representative artist sessions and performance comparisons.

**Exit test:** Every in-scope reference action has a passing test. Publish unresolved differences and untested cases. Do not claim 1:1 parity while gaps remain.

## How to record a parity test

For each test, record the reference build, input mesh, initial settings, exact gestures or pen samples, expected result, measured Claymaker result, tolerance, and pass/fail status. Keep the smallest reproducible scene with each failure.

For brushes, compare cross-sections along a recorded stroke, not just shaded screenshots. For remeshing, compare silhouette error, holes, disconnected components, and polygon distribution rather than expecting identical vertex ordering. For editing operations, check what undo restores and what survives a save/reload cycle.
