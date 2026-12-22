# ClayMaker

A digital sculpting prototype that runs locally in your browser. Start with a shape or import an OBJ, sculpt with a mouse or pen, and take the mesh into another 3D app.

## Why I made ClayMaker

This is pensiveparrot, the author of ClayMaker. If you are curious why ClayMaker was created, please watch [this video](https://www.youtube.com/watch?v=5Xhs11FMI0w).

ClayMaker is designed with interoperability in mind. ClayMaker clayfiles should be usable by any modern 3D software that imports OBJ, ZBrush for example. **ZBrush is untested, because I do not support these companies!** Try it out yourself & see.

## Start sculpting

1. Download or clone this repository. If you downloaded a ZIP, extract it first.
2. Open **`index.html`** in a desktop browser with WebGL 2. No install, server, or internet connection needed.
3. Drag on the sphere to sculpt. Hold **Shift** to smooth. Drag the background to orbit, right-drag to pan, and scroll to zoom.
4. Press **Ctrl+S** to download your project. **Save before closing:** there’s no autosave yet.

![ClayMaker workspace with brush tools and a terracotta sphere](preview.png)

## Which file should I use?

- **Save project → `.clay.obj`** keeps all subdivision levels and masks for ClayMaker. Other OBJ readers see the highest-resolution mesh, even if you saved while working on a lower level.
- **Export OBJ → `.obj`** exports only the visible subdivision level. Use this for a lighter mesh or if another app rejects the project file.
- **Studio → Download PNG** captures the current view on a transparent background. Visible masks and wireframe are included. The interface is not.

Keep your original `.clay.obj`. ClayMaker stores editing data in OBJ comments that other apps may discard. To bring an edited mesh back, export it as a plain `.obj`. For older `.clay` projects, open and save again in ClayMaker instead of renaming the file.

### Importing a mesh

Drop a file onto the workspace or press **Ctrl+O**. Check the counts and select **Import mesh**. ClayMaker centers the model for sculpting and restores its scale and placement on export.

- Use triangles or convex quads. Quads are split into triangles. All objects become one mesh.
- UVs, materials, groups, and custom normals aren’t imported. Make sure faces point outward.
- Limits: **16 MB**, **65,538 vertices**, and **131,072 triangles** after splitting.

To try a ClayMaker mesh in ZBrush, use **Tool → Import**. In Blender, use **File → Import → Wavefront (.obj)**. OBJ is unitless, so check scale and orientation.

## Useful shortcuts

- **Space** opens the brush menu at your cursor. **[** and **]** resize the brush.
- **Ctrl** paints a mask. **Ctrl+I** inverts it. **Alt** reverses supported brushes.
- **X** toggles mirror symmetry. **W** shows wireframe. **F** frames the mesh.
- **T** opens Transform. **Escape** cancels the preview.
- **1 / 3 / 7** switch to front, right, and top views.
- **Shift+D / D** step down or up a subdivision level. **Ctrl+D** adds a level at the top.
- **Ctrl+Z / Ctrl+Shift+Z** undo and redo.
- **H** hides the panels. **L** opens Studio. **J** opens History.

## Move, rotate, or resize

Press **T**. Drag a colored axis to move the mesh, or use the sliders for each axis. Orbit to reveal an axis pointing toward the camera. Switch **Linked** to **Independent** to change just one dimension. Double-click a slider to reset it.

Mask areas you want to protect before opening Transform. A partial mask blends the change. Choose **Unmasked center** to rotate around the editable points, or **Local origin** to rotate around the workspace origin. Transforms use local coordinates, not brush symmetry.

**Apply** updates every subdivision level in one undo step. **Cancel** restores the original mesh and view.

![Transform workspace with axis handles and independent scaling](transform.png)

## Try a different direction

Open **History** and drag the slider or select an edit to revisit it. ClayMaker keeps up to 32 undo steps. Editing from an earlier step replaces the later steps.

Before experimenting, give the current version a name and click **Pin**. You can pin up to five versions, including their masks and subdivision levels. Click a pin to restore it. That restoration is itself undoable.

**Pins and history stay in this tab only.** To keep a version, restore it and save it as a separate project.

![History panel with a sculpted floral relief and two pinned versions](history.png)

<details>
<summary>More sculpting tips</summary>

Choose **＋ New** for a sphere, box, cylinder, capsule, or torus. Adjust proportions and starting level in the preview. Escape cancels. Creating a sculpt replaces the current mesh in one undoable step.

Use Move for broad shapes, Clay for buildup, and Crease for narrow cuts. Pen pressure controls strength. Soft, Classic, and Firm change the brush edge. Increase Stabilizer to smooth jitter; the brush trails the pointer by the selected distance.

Work at a low subdivision level for proportions and a higher level for details. Subdivision splits triangles without smoothing. Large bends can distort fine details because their offsets don’t rotate with the surface.

Open **Studio** to try Classic, Side, Overhead, or Low key lighting. Adjust direction, tilt, fill, and highlights before downloading a PNG. Lighting and material choices affect the image, not the OBJ geometry.

![Studio lighting controls](studio.png)
![Base-mesh preview](builder.png)
![OBJ import review](import.png)

</details>

## Development

ClayMaker edits one mesh at a time. It does not yet support native ZBrush projects, remeshing, layers, or painting. See the [product specification](SPEC.md) for planned features and parity goals.

To run the smoke tests, open `index.html?test` in a separate tab. The tests modify the mesh in that tab. The title should change to `PASS`.
