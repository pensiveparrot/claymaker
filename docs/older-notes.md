# Notes from earlier versions

> **Written for earlier versions.** These notes are kept because the steps and the studies still work: the examples they use are in **New → Older studies**. Limits, counts and timings in them belong to the version they were written for. Today’s numbers are in the [README](../README.md) and the [guide](../guide.html).

## Programmatic rendering and rigging · optional MCP server

Give a tool-capable AI client a dedicated workspace, **not access to the open tab**. [The local stdio server](../tools/clay_mcp.py) offers `clay_inspect` for parts, joint IDs and tracks, `clay_pick` for mapping rendered pixels back to editable surfaces, and `clay_build` for constructing primitive assemblies, transforming parts, part-scoped sculpting, masking, painting, binding components, adjusting hinges, replacing keys and rendering. It uses the same ClayMaker code as the editor. No AI provider or runtime package is required for the command-line version. Only share approved models: your AI client may send the returned pictures and metadata to its provider.

### Blossom · stamp a moving face

![Four live renders of a gold-centered lacquer flower on the turning, blinking and smiling figurine](../blossom.png)

[Open the editable project](../blossom.clay.obj) with **Open / Import**. Choose **Animate → Head → Joint close-up** and play. Scrub through 0, 32, 45 and 65 to compare the turn, closed lids and smile. Return to sculpting and adjust **Petal relief**: the shape fades, but its red and gold vertex paint remains. The ornament is an original variation, not a detail claimed from the reference.

[Rebuild with MCP](../tools/blossom.py): refine only Filigree’s face twice, then place three stamps at one rest-space pick. **74,380 points, 147,444 triangles, 329 parts, 28 joints.** Bloom raised 148 points and colored 141; Star colored nine. The [stdio test](../tests/mcp.py) compares every project byte, reopens all five layers from the project, and checks the four animated layers and joints from GLB. Static relief is baked into the GLB surface. Project SHA-256 `26a2176e9e47ac6ebd5902e59262e97675a94dcac54d9e5d16b197c767e7b168`. See [the workshop](../tools/README.md).

**Thirteen automation brushes:** Stamp projects one of six procedural patterns; Move pulls a patch along an XYZ vector; Smooth softens uneven areas; Relax redistributes points along the surface; Standard and Clay build volume; Layer caps relief within one stroke; Pinch and Crease tighten folds; Flatten and Polish shape planes; Mask and Paint protect and color. Use `clay_pick` to get the part and rest coordinates from a preview, then send a short `strokes` list to `clay_build`. The [stdio tests](../tests/mcp.py) exercise the four new shaping tools on coincident spheres so depth alone cannot separate the pieces. Each stroke copies 12,312 position bytes for one 1,026-point sphere, not 24,624 for both. This measures before-image copying, not total memory or runtime.

**Build a character from scratch.** [Copperwing](../tools/copperwing.py) describes a clockwork moth as data, not a mesh download. The editor's primitive generators produce **43 separate pieces, 43,444 vertices and 86,720 triangles**. The plinth stays still while Balance carries the head and two independently keyed wing groups. Each wing moves nine pieces on a single hinge. With Python 3.10+ and Edge or Chromium, run from the checkout:

```powershell
python tools/copperwing.py | python tools/clay_mcp.py --workspace jobs --run clay_build
```

![Copperwing rendered from the generated rig at frames 0, 13, 30 and 84](../copperwing.png)

Open the returned `scene.clay.obj` → **Animate → Play**. Press the visor to select Head or a wing to select its hinge. Try editing the key at 13, then **Save motion** and save a new project. The [automation guide](workshops.md#construct-and-position-pieces) explains dimensions, pivots, transforms and how to build your own. This is a scripted assembly, not automatic text-to-3D or anatomy inference.

**Render Ink Dancer** instead:

```powershell
'{"frames":[0,20,59,86]}' | python tools/clay_mcp.py --workspace jobs --run clay_build
```

![Ink Dancer rendered from the CLI at frames 0, 20, 59 and 86](../mcp-poses.png)

This is a real four-pose WebGL render. One browser process handles the sheet and one camera fit covers the requested poses. The returned `files` paths point to `preview.png`, `scene.clay.obj` and `scene.glb` in a new folder. The example character remains fully editable. For MCP, omit `--run` and use [the client configuration and tool contract](../tools/README.md).

**Edit what you see.** [The pixel-to-surface example](workshops.md#clay_pick) uses the original 1536 × 384 image above. At pixel `(1266, 300)` on frame 86, `clay_pick` finds part 201, joint 13 (Bristles). The posed point is `[-0.45033, -0.65603, 0.31820]`; the editable rest point is `[-0.53551, -0.61242, 0.31820]`. Paint at the **rest** point so the mark follows the brush. No manual coordinate guessing or unposing is needed.

![Magnified crops from frame 86 before and after the MCP edit, with the chosen pixel circled](../pixel-paint.png)

One dab changed eight vertices. Reopening the new project and picking the same pixel measured unlit RGB **(138, 130, 128) → (31, 103, 184)**. The rendered PNG pixel on this machine changed from (79, 75, 73) to (18, 59, 106) after lighting. These are 4× crops of actual CLI renders with labels and a marker added, not the input for picking. [Regression and numerical checks](../tests/mcp.py).

**Try an edit, not just a render.** The [stroke recipe](workshops.md#sculpt-and-paint-a-character) finds the 15 pieces bound to the Bristles joint, paints a teal gradient from the brush tip and renders the same four poses. Compare the tip with the unedited render above. The project and rig are still editable.

![15 scoped paint strokes on Ink Dancer’s brush tip, shown at four animation frames](../ink-strokes.png)

The integration test reports **751 changed points**. Paint copies only affected components into a reusable before-image: **4,648 bytes** copied instead of **9,966,600** for 15 whole snapshots (33,222 points × 20 bytes × 15). This is copy volume, not peak memory or a timing claim. The global scratch buffers still require linear storage. A separate two-triangle test checks that Standard displaces only the requested part, a full mask blocks that displacement, and Paint changes the render without moving any vertices.

**Proof:** `python tests/mcp.py` drives the server over stdin/stdout, not direct function calls. It discovers the tools, tests 115 invalid requests, the Bow preset against its manual recipe, Bow branch framing and project/GLB pixel picks, component camera fitting and four planted-boot picks, shifted motion copies and variable pressure across Paint, Layer, Move and Crease, regenerates the Brocade and Bristles bindings from two XYZ segments with a byte-identical animated GLB, verifies the four-layer Breeze variation, reopens a three-layer facial clip and compares its GLB byte for byte, verifies full Move travel at an off-center point and a second keyed blink, drives two overlapping facial morphs, animates a recorded sculpt layer and reopens its GLB controls, builds and picks the Glance facial rig, inserts a second rotation axis and inspects the reopened animated GLB, hides and restores a saved layer, resumes an earlier recording, renames a layer with Unicode text at 62.5% strength, records two sculpt strokes as one adjustable layer and checks the original coordinates at zero strength, verifies two subdivision passes and selective baking, checks a combined layer-and-binding job against the reopened GLB, stores and reopens a named sculpt layer, turns its strength down to zero, mixes two matching project shapes, reloads skin influence from an animated GLB as an editable mask, picks a painted attachment on both project and animated GLB, verifies floating-point blend radii in both project and GLB, checks a local Move against a second untouched triangle, transfers inverted keys and Hold timing, checks Smooth and Relax on coincident spheres, reopens Linear and Hold timing, reopens an edited parent in animated GLB, compares one Layer dab with eight identical dabs, picks all four tracked bristle tile centers, checks joint close-ups against picking and the full-scene animated export, constructs and reopens Copperwing, checks five primitive types, a scoped transform and grouped rig restoration, imports two disconnected triangles, binds part 2 to a new Y hinge, and reopens both outputs to check the joint tree and bindings. It verifies that the generated Ink Dancer GLB equals the bundled file, that re-keying the bristles changes the PNG, and that rendering four frames preserves the project. [Test](../tests/mcp.py) · [Recorded result](../tests/mcp-results.txt). This does not imply testing with a hosted model or every MCP client.

## Ink Dancer · sculpt, rig and animate

### Atelier · Filigree — animated ornament workshop

**New → Atelier · Filigree → Animate → Play.** Select **Head → Joint close-up → Follow motion**. This is an editable interpretation of the supplied figurine, not a scan or a one-to-one likeness. The new bun ornaments have raised gold leaves, inward curls, dark cabochons and fine hanging drops. The two sets of chains swing separately beneath the three-axis head rig.

[Download the animated GLB](../filigree.glb) · [Watch the four-second portrait](../filigree.webp) · [Offline workshop](../guide.html) · [MCP recipes](workshops.md#filigree)

![Filigree, four poses from the six-tile MCP study, frames 0, 32, 45 and 65](../filigree.png)

1. **Inspect the attachment.** Select Left tassel, then Right tassel. Use Spotlight joint to see which points each one owns. Each has 662 points and six rotation keys. Compare frames 30 and 34, then 42 and 46. The right side follows four frames later.
2. **Direct the motion.** Select Right tassel, copy Left tassel’s keys with an eight-frame offset instead, then compare 30 and 38. Watch the upper attachment as well as the tip. Cancel to discard the study or save motion and save a fresh project. This is keyed follow-through, not a physics simulation.
3. **Sculpt a detail.** Leave Animate. Choose Move, keep Stay on part on, set a small radius and enable Precision. Inspect the result from another view. A chain is made of multiple pieces; use the joint to move the whole assembly. Undo restores the previous sculpt.

**What changed:** 45,580 points, 89,844 triangles, 329 parts, 28 joints and four morphs. The original 42,900 Turn rest points remain in order. Parts 308–329 are new; some existing chain pieces now bind to joints 26/27. Older variants remain available. Do not shape-mix the two different topologies.

**A binding regression:** the first left controller accidentally carried 1,026 points, including the other ear and eye white. The [live test](../tests/figure.js) now requires two same-side groups of 662, actual travel when each track is enabled, unchanged face coordinates when either is neutralized, exact project return and undo. [Three.js r128](../tests/models-results.txt) evaluated 29 tracks and **5,469,600 vertex poses** (120 × 45,580), maximum component error `8.307e−8` against separate pose calculations, limit `1e−6`. The [stdio test](../tests/mcp.py) requires a byte match to the bundled GLB and reopens the rig and morphs from both project and GLB.

**Repeated frames cost less.** The six-tile MCP request `[0,32,45,65,45,32]` now evaluates and renders four distinct poses. The other tiles reuse their first render. Both duplicate pairs matched byte-for-byte in decoded RGBA. Picking the centers of the two frame-45 tiles returned identical results using one projected index. This saves repeated pose and draw work within a job; it does not accelerate a sequence of entirely different frames.

### Atelier · posed figurine

**New → Atelier · posed figurine → Animate → Play.** This is the original Atelier sculptable figure. [Open the animated GLB](../atelier.glb) or [see the still front view](../atelier-front.png). Dragon Duel remains a separate near-capacity test.

![Atelier: all 120 frames rendered from the posed mesh](../atelier.webp)

**Play the finished Bow.** Choose **New → Atelier · Bow animation → Animate → Play**. Select **Head → Joint close-up → Follow motion** for the portrait below. Pause at 45 for the deepest nod and closed eyes. Compare frame 59 (second blink) and 65 (Smile). Select **Tilt · Head** and enable **Include child joints** to see the full branch. The outer controller owns no vertices itself. The original 24-joint Atelier is still available; Bow has 25 joints, with the original Head and later IDs shifted up by one.

![Atelier Bow portrait, frames 0, 30, 39, 45, 51, 59, 65 and 95 in reading order](../bow-portrait.png)

The [workspace regression](../tests/figure.js) compares every byte of the preset’s animated GLB with the result of the following workshop. It also checks the complete frame-45 pose and undo back to the original Atelier. The [MCP recipe](workshops.md#bow-frame-a-joint-branch) reproduces the portrait without a manual rig edit.

**Live test: Bow · add a nod without losing the turn.** Start with the **original Atelier**, not Bow. Select Head in Animate, expand Edit selected joint, choose **Additional rotation → X · Tilt → Add parent axis**. Leave **Include child joints** checked. Use **Joint close-up → Follow motion**. Choose **Key here**, then **Exact degrees** at each frame: **30: −8°, 45: +14°, 65: −6°, 95: +3°**. Play, then Save motion. The new controller tilts the whole head while the original turn, eyes, pendants and flexible ribbons still animate.

![Bow: tracked head branch at rest, lifted, nodding during Blink, then rising into Smile](../bow.png)

**What proves it works?** [`index.html?test#figure`](../index.html?test#figure) runs the actual controls locally. It saves all four nod keys, exports the 25-joint rig and four sculpt tracks, reimports the GLB, compares every coordinate at frame 45 within `1e−6`, then undoes the edit and requires the original project text. [Browser results](../tests/browser-results.txt). This is a ClayMaker round trip, separate from the independent test of the base Atelier clip.

[Rebuild Bow with MCP or the CLI](workshops.md#bow-frame-a-joint-branch). The outer joint owns **zero vertices**. With `includeChildren:true`, the camera now fits its descendants. The [stdio test](../tests/mcp.py) compares the four center picks from reopened GLB and project files and requires identical GLB bytes with and without the close-up. The camera follows the parent, not the independently animated tips of the hair.

**Live test: is the second blink actually keyed?** In Animate, choose **Head → Joint close-up → Follow motion**. Pause at 0 and select **Blink** under sculpt layers. Press **Next layer key** six times. The timeline should stop at **39, 45, 51, 55, 59, 64**. The second closure uses 85% of the effect. Step back from 64 to 59, remove the key and compare, then **Cancel** to restore the example. The final tile below shows Smile’s peak at 65.

![Atelier face at frames 0, 39, 45, 51, 55, 59, 64 and 65 in reading order](../atelier-keys.png)

[Reproduce the sheet](workshops.md#atelier). The [live browser test](../tests/figure.js) jumps through 13 interior stops across **Smile, Blink, Left flutter and Right flutter**. At each stop it compares every posed coordinate against direct evaluation of the full rig and active layers. It checks focus at the last stop, disabled controls on paused tracks and exact return to rest after Cancel. This tests the UI against ClayMaker’s engine; the separate Three.js check below tests the exported clip.

**Try the brush follow-through.** In **New → Atelier → Animate**, select **Bristles → Joint close-up → Follow motion**. Pause at frames 0, 12, 49 and 73. Compare the tip against the brass fitting. Change the +4° key at 12 to 0°, then cancel. The ferrule stays seated while the inked end bends. In Painted weights → Show influence, look for a continuous transition across the raised strands.

![Tracked close-ups of the fluted brush at rest and through three key poses](../nib.png)

The new 4,350-point tuft has a tapered core and seven raised strands on each side. The gradient holds 746 points to the staff, blends 1,717 and leaves 1,887 on the tip joint. The rest tip lands at (33, 434) on the supplied 400 × 500 image plane. The test follows the core rings through 120 frames and checks the socket against a zero-angle pose. This revision keeps joint and part IDs but changes topology: older projects open separately, not as matching shape-mix targets.

**Watch the embroidery follow the cloth.** In Animate, choose **Brocade → Joint close-up** and scrub frames 0, 33, 57 and 78. Look at the turquoise clasp while the hem swings. Turn on **Show influence** under Painted weights: 195 points follow Balance, 2,097 blend and 410 follow Brocade alone. The fabric, piping and eight gold curls use the same gradient by height. [Rebuild the weights through MCP](workshops.md#directional-bindings).

![Atelier’s embroidered panel at four points in the swing](../silk.png)

The new panel changes vertex order, not joint or part IDs. Older projects still open; don’t mix shapes across these revisions. Tests check ring direction at all 120 frames, not general collision avoidance or cloth physics.

**Bend the raised knee.** In Animate, choose **Raised knee → Joint close-up**. Orbit to the side and scrub 0 → 30 → 52 → 80. Change the +11° key at frame 30 to +5°. The tucked shoe and calf should move while the upper thigh stays with Lifted leg. Choose Painted weights → Show influence to see the transition. Cancel to restore the demonstration.

![Atelier side view: rest, flexion, release and extension](../knee.png)

The new thigh and calf form one closed 1,298-point surface. Eleven rings (264 points) blend the two joints. In the first version the projected knee overlapped the standing leg by 10.68 design units. After moving both profiles, the [live test](../tests/figure.js) measured **3.3159 units minimum separation** across 120 frames in the balance joint’s rest plane. It compares the raised leg below row 270 against the standing knee at rows 270–330, and checks that neighboring rings still advance around the inside bend. These are targeted checks, not a general collision solver. [Recorded run](../tests/browser-results.txt) · [Reproduce the side view](workshops.md#raised-knee).

**Bend the elbow.** In Animate, choose **Glove elbow → Joint close-up → Painted weights → Show influence**. Scrub 0 → 30 → 64 → 80. Dark shoulder points follow the parent, bright wrist points follow the elbow, and 220 intermediate points bend across eleven rings. Turn off the overlay and change frame 30 from +9° to +4°. The hand should move while the shoulder stays seated relative to its parent. Cancel to undo the experiment.

![Atelier sleeve under the shoulder and elbow controls at four frames](../elbow.png)

**What broke during development?** The two old sleeve pieces were replaced by one connected 762-point surface. An initial bend folded the inner rings and brought a sleeve vertex within 0.021 design units of the brush shaft axis. The shaft radius is 5. Rounding the bend, changing sleeve depth and limiting the return swing to +3° at frame 86 raised the minimum sampled distance to **9.9422**. [The live test](../tests/figure.js) checks each ring advances along the sleeve, measures every sleeve vertex against the moving shaft segment at all 120 frames and checks the shoulder stays fixed when only elbow rotation changes. [Recorded results](../tests/browser-results.txt). This does not rule out every triangle intersection or collision between frames.

**Check the supporting foot.** Open New → Atelier → Animate. Select Balance, use the left view and scrub frames 0, 30, 60 and 90. Watch the brush swing past the shoe while the toe stays still. In Painted weights, enable Show influence to see the gradient up the shin. The plinth holds 1,879 points, 127 blend and 3,962 follow Balance directly. This is an authored attachment, not automatic foot planting or inverse kinematics.

![Four side views of the same planted shoe with the moving brush above it](../boot.png)

The first [120-pose test](../tests/figure.js) measured **1.3623 design units** of maximum displacement among Balance points at or below image row 397. With the painted attachment it measured **0.000000**. A side view also exposed floating straps. Four curved straps now wrap over the instep; the regression requires both ends of each to lie within three design units of a boot vertex. This checks proximity, not a welded seam. [Reproduce the close-up and pick all four frames](workshops.md#frame-a-single-part). The revised boot changes vertex order, not joint or part IDs. Older projects open but require matching topology for shape mixing.

**Separate ribbon motion from head rotation.** In Atelier → Animate, select Left ribbon → Joint close-up → Follow motion. Pause at 48, choose **Left flutter** in the layer controls and toggle **Animate selected layer** off and on. The hairpin stays put relative to the head; the lower strands bend even with the joint angle held constant. Compare Right flutter at 54. Each side moves five components, including the fine lining. The left sweep affects 1,271 points and the right 1,380. The six-frame delay is authored, not simulated hair physics.

![Left ribbon at frames 24, 39, 48 and 72 with motion tracking](../flutter.png)

Atelier now uses all four animated layer slots. Disable a track before assigning another. Existing Atelier projects keep their original motion. [Reproduce this view with MCP](workshops.md#ribbon-follow-through).

**Make the pendants swing out of sync.** Open Atelier → Animate, select **Right pendant**, then **Joint close-up → Follow motion**. Scrub 0 → 36 → 53 → 99. Under **Copy motion** choose Left pendant. Set Key offset to 0, copy, and compare both sides in the Head view. Return to Right pendant and repeat with **+5** to restore the original stagger. At 30 fps this moves each key a sixth of a second later. [Rebuild it with MCP](workshops.md#stagger-a-pair-of-joints).

![Right pendant in four poses, with a fixed stud and swinging enamel tip](../pendant.png)

Each pendant has 208 points held to Head, 391 blending and 479 following the drop. The initial long chain disappeared behind the shoulder. [The browser test](../tests/figure.js) measures the lowest right pendant point against the top of the shoulder cap in front view across all 120 poses. Minimum vertical separation improved from **−9.68 to +2.51** design units. This checks one projected clearance, not general collision detection. The longer vertex stream preserves part and joint IDs; older Atelier projects still open, but shape mixing requires matching topology.

**Watch the cheeks, not just the mouth.** In Atelier, select **Head → Joint close-up**, pause at 65, select Smile and switch **Animate selected layer** off and on. The corners of the mouth spread and both cheek pads lift without moving the nose. Compare the first blink at 45 with the softer second blink at 59. Smile now includes 115 face vertices plus the existing 114 lip points. The eyes are shallower, with shade under the upper lashes and less saturated blush. These edits preserve Atelier’s topology, part IDs and joint IDs. Older projects keep their own paint and motion.

**Try the rig, not just the preview.** Pause at frame 30. Select Crown curl, change the −12° key to −4° and scrub to 48. Only the top lock should change relative to the head. Select Head → Joint close-up, then compare frames 0, 30, 45 and 65 for gaze, blink and smile. Cancel to restore the original keys. [Artist walkthrough](../guide.html) · [AI rendering recipe](workshops.md#atelier).

![Atelier facial animation across four frames](../atelier-face.png)

**What matches the reference?** The [generator](../figure.js) uses the supplied 400 × 500 still as a design plane. Compared with Glance, the head is narrower and tilted; the crown has its own track. The front coat folds lift over the legs, the embroidered panel sits in front of the brush shaft at rest, and the waist and ankle trails curl back on themselves. The sculpt also adds fine fringe lines, cuff ties, ferrule trim and a heel strap.

- [Live checks](../tests/figure.js) convert rest coordinates back to this plane with `x = 197 + 246X`, `y = 250 − 246Y`. The projected bounds of the two gaze groups center at **(216, 68)** and **(238, 70)** within 0.5 design units of the chosen landmarks. The bristle and balance pivots are (111, 331) and (244, 449). These are hand-selected targets, not a measured whole-image error. Neither a single view nor [the video previews](https://www.youtube.com/watch?v=gXh8yhcbLrY) establishes exact depth, scale or a 1:1 match to the game model.
- **42,900 vertices, 84,572 triangles, 307 parts, 24 joints, two facial morphs and two hair morphs.** [Three.js verification](../tests/models.js) checks 25 tracks across 120 frames: **5,148,000 posed positions**, maximum component error `8.109e−8` against independent calculations (limit `1e−6`). [Raw report](../tests/models-results.txt). This measures animation exchange, not artistic likeness.
- Both the browser exporter and MCP reproduced the 8,116,488-byte GLB. SHA-256 `8b21d799353dd2118373235f0c6242cd5e752c163ab62122d9fabac4aff6a4ed`. The four-frame [full-body sheet](../atelier.png) uses the same camera fit across frames. Earlier demonstrations below use their original rigs and geometry.

### Atelier · Three-axis turn

**New → Atelier · Three-axis turn → Animate → Play.** Choose Head → Joint close-up → Follow motion. Use the timeline for still poses or [watch the four-second portrait](../turn.webp). The figurine retains Bow’s 42,900 rest points and 307 pieces. The difference is in how the head moves, not in the underlying facial sculpt.

![Head turn, lean, bow, second blink, smile and return at frames 0, 18, 32, 45, 59, 65, 82 and 102](../turn.png)

1. At frame **32** the head leans −7°. At **45** it nods with closed eyes. At **65** it leans +8° into the smile. Scrub those frames in Front and Left views to distinguish roll from tilt.
2. Select **Roll · Head** and edit the roll key at 65. The hierarchy is Tilt · Head (X) → Roll · Head (Z) → Head (Y). The eyes, pendants and ribbons follow the head. The supporting boot stays on its own branch. Cancel the preview and undo once to return to your original sculpt.
3. [Rebuild the motion](workshops.md#three-axis-turn) with a single parent insertion on Bow. The [browser test](../tests/figure.js) compares rest positions with Bow, requires real facial displacement at 45 and checks the boot’s horizontal coordinates against Bow. The [MCP test](../tests/mcp-results.txt) reopens all 26 joint reports and four sculpt tracks from both files.

**Independent playback check:** Three.js r128 loaded the generated 8,121,316-byte GLB with 26 rotation tracks and one weights track. At 30 fps the [verifier](../tests/models.js) compared all **120 × 42,900 = 5,148,000 vertex poses** with a separate calculation of morph offsets, joint rotations and painted parent blending. Maximum absolute XYZ component error **8.307e−8**, below `1e−6` in working units. Search [the raw report](../tests/models-results.txt) for `Three-axis turn`. This is animation geometry evidence, not an appearance match to a physical figurine or a guarantee of editable controls in other software.

### Tide · flex the brush while the character moves

Open [Tide GLB](../tide.glb) in ClayMaker. Choose **Animate → Bristles → Joint close-up → Follow motion**. Scrub 0 → 38 → 67 → 86. In Animate sculpt layer, switch **Brush flex** off at 38. The staff and bristle joints still rotate, but the tuft straightens. Switch it back on and watch the smaller bend at 86. Cancel to discard the experiment.

![Tide: rest, full brush flex, release and 65 percent return](../tide.png)

This variation keeps Kingfisher’s 23 joints, Smile and Blink. Soft Paint tints 467 points across 15 separate pieces; Firm Move bends 522. The third morph happens before skinning, not as a camera effect. The [MCP test](../tests/mcp.py) checks each piece changes, limits peak horizontal travel to 0.0405 working units within `1e−6`, reproduces the GLB byte for byte and reopens all three tracks. This caught an early implementation that moved nearby strands repeatedly. It is a keyed effect, not a physical bristle simulation. [Build it yourself](workshops.md#tide). SHA-256 `6cefa1501d7fa7e2696a8c1e5b2eba5f5cc02c395595121dbcef2ee4993714af`.

### Kingfisher · animate the hair ornaments

**New → Kingfisher · animated hairpins → Animate → Head → Joint close-up**. Play or scrub frames 0, 30, 45 and 65. Watch the gold-edged feathers turn around their enamel centers as the head turns. The right pin follows six frames later. This is a stylized variation on the supplied figurine, not an exact replica.

![Kingfisher: hairpins, gaze, blink and smile](../kingfisher.png)

**Try a live edit:** select Left kingfisher, go to frame 26 and change its key angle from +12° to +4°. Compare the right side at frame 32 (−12°). Cancel to discard, or Save motion and save a new project. The earrings and chains should not rotate around the feather pivots. [Artist walkthrough](../guide.html) · [MCP recipe](workshops.md#kingfisher) · [Animated GLB](../kingfisher.glb).

**Proof:** 316 pieces, 36,614 vertices and 71,964 triangles. The [browser test](../tests/figure.js) opens the built-in example, poses it, undoes it and checks that Glance’s original 33,222 rest points are unchanged. The [independent playback test](../tests/models.js) loads 23 rotation tracks and a two-target facial weight track in Three.js. It checks **4,393,680 posed positions** across all 120 frames against separate pose calculations. Maximum component error `7.357e−8` (limit `1e−6`). [Raw results](../tests/models-results.txt) include a byte match for the 4,892,916-byte clip. SHA-256 `63d85f22d56319534e6f7eb7b55b6ff21ee29f249165ec4ec3e9bc3805165bbc`.

### Porcelain · more detail where you sculpt

Open the [editable project](../porcelain.clay.obj) or [animated GLB](../porcelain.glb). Choose **Animate → Head → Joint close-up**. Scrub frames 0, 32, 45 and 65 to see the fringe move, eyelids close and cheeks lift. The project also keeps the coarse cage; the GLB carries the fine mesh only.

![Porcelain: rest, breeze, blink and smile](../porcelain.png)

To try the technique, open [Rose](../rose.glb), press **I**, select **87** and choose **Refine part 87**. Toggle Solo and wireframe (**W**); compare levels with **Shift+D** and **D**. The split adds points, not curvature. Porcelain then uses a small connected Move and Paint dab on the nose (26 and 13 points). [Reproduce with MCP](../tools/README.md).

![Face in Solo before and after one local split](../refine-face.png)

Only the face changes from 3,840 to 15,360 triangles. A global split fits at 261,136 triangles but leaves less room for subsequent detail. Local refinement gives **38,982 points and 76,804 triangles** across 290 parts, with all 21 joints and four animated layers. Cheek lift expands from 75 to 349 offsets. This works on whole disconnected parts, not arbitrary patches of a continuous surface. It consumes one of four shared levels. Save a new copy for older ClayMaker versions that cannot replay selective splits.

SHA-256: project `43f926848c375e7cab538eb89d4d11f611987c619479f85225ded3f6f0ab59bc`, GLB `2a31ebb7e3fe3d0851b4edf80ecd1b8cc3f3d268289fae6f6894fd0bad0c5d74`. [MCP verification](../tests/mcp.py) rebuilds both byte for byte and reopens each.

Choose **New → Open Ink Dancer → Animate → Play**. The new example replaces your sculpt in one undoable action. It starts paused, with **Stay on part** on and symmetry off so you can edit one ornament without changing its neighbors. This is a procedural interpretation of the supplied figurine reference, not a scan or an image placed in the viewport.

![Ink Dancer: animated twin tails, raised leg, brush staff and teal ink trails on a purple display stand](../ink-dancer.webp)

[Download the animated GLB](../ink-dancer.glb) · [Desktop controls](../figure.png) · [Compact controls](../compact-figure.png) · [Figure source](../figure.js) · [Animation source](../animation.js)

### Glance · direct the eyes and brows

![Glance facial animation](../glance.webp)

Choose **New → Glance · facial animation → Animate → Play**. This alternate rig adds two gaze controllers and two independently keyed brows to Ink Dancer. The irises, pupils and highlights move together under the head. The whites and lashes follow Head during gaze changes. A separate Blink layer compresses the eyes and lowers the lashes from frames 39 to 45, reopening by 51. The original 17-joint example is unchanged. The eyes and brows rotate as components. The smile uses a sculpted morph target, not another bone.

### Animate a sculpt layer

In **Glance → Animate → Animate sculpt layer**, select **Smile**. Scrub from frame 0 to 65, then to 120. The corners of the mouth widen and lift, then return to the original shape. Change the target frame or strength, play again and choose **Save motion**. For your own character, record a sculpt layer in History and set its resting strength before opening Animate.

**Compare expressions at the same instant.** Pause at 45, select **Blink** and switch **Animate selected layer** off. The eyes open while the smile and pose stay put. Switch it back on. Scrub to 59 and press **Remove layer key** to skip just the second blink. Type `85` under **% of effect** and press Enter to put it back. Selecting a layer alone never changes its timing.

![Blink at frame 59 with two layers active](../animate-layer.png)

**A second blink without duplicating the layer.** Glance closes fully at 45, reopens by 51, holds until 55, closes 85% at 59 and opens by 64. The four tiles below are frames 45, 55, 59 and 64, rendered from the same model. This is a stylized compression of eye geometry, not anatomical eyelids.

![Full blink, hold, shorter blink and recovery](../double-blink.png)

**What the close-up exposed:** the lower pink reflections stayed visible through closed eyes, and the outer lash tips floated above the lids. Those four pieces had been added after the eye shapes to preserve existing part IDs. Blink now recesses the reflections behind the face and lowers both lash tips. The live test checks all 328 additional points for Blink membership. Rest geometry, part numbers and joint assignments are unchanged.

**Input fix:** moving from keyboard pressure controls to pen or mouse hover without leaving the canvas used to leave the previous strength arc on screen. Hover now clears it and arrow-key aiming restores keyboard pressure. The live input test simulates the handoff; this is not a hardware tablet certification.

- Schedule up to four layers per clip. Each layer starts with a linear rise from rest to an absolute target and a return (`0 ≤ start < target frame < end ≤ 120`). Add keys anywhere else on frames 1–119, including outside that interval. They interpolate linearly between neighboring keys and anchors. 0% means resting shape, 100% means target, even when fading detail out. Lookup uses binary search, O(log(2 + K)) per layer for K extra keys. Inserting or deleting costs O(K). Hidden layers retain their slot but do not play. Turning off a track and saving removes its timing, not the sculpt.
- Animated GLB carries standard `POSITION` and `NORMAL` offsets and one `weights` channel sampling every target at the sorted union of start, peak, end, additional keys and clip boundaries. Glance needs only nine sample times (0, 39, 45, 51, 55, 59, 64, 65, 120), not 121. ClayMaker also restores the exported layers’ editable active-level offsets and timing from an unmodified export. Keep the project for other layers, masks and resolution levels. Arbitrary third-party morph imports remain unsupported.
- Glance combines 114 Smile and 3,040 Blink points before skinning, keeping radial skin weights tied to the rest surface. The CPU adds offsets in O(D) for D entries; posing still visits every vertex. The normal update reuses a cached patch covering both moving layer and blended vertices, with a full rebuild fallback for broad edits. The GLB target is dense (24 bytes per active point for position and normal offsets), not a sparse accessor.

**Try the live test:** open `index.html?test#figure`. It opens Glance, disables the smile to check that only lip vertices move, retimes the peak, disables Blink without losing Smile, restores the exact closed pose, removes and recreates the second blink with point-for-point comparison, protects the peak, rejects a start at the peak, compares localized normals with a full rebuild, edits Left gaze to 7.125° at frame 30, checks that no point outside that binding moved, rejects 46°, verifies project and animated GLB returns, undoes the study and compares every rest coordinate with the default figure. It then continues the full Ink Dancer test on desktop and compact layouts.

**Rose: paint the animated figurine.** [Download the animated GLB](../rose.glb). Two connected Paint strokes on the face change 21 points per cheek. Open Rose, select Animate → Head → Joint close-up and compare frames 0, 32, 45 and 65. The color follows the cheeks through the blink and smile. This is painted vertex color, not an animated texture. [Reproduce via MCP](workshops.md#rose-paint-an-animated-face). The stdio test checks the exported bytes and reopens all four sculpt tracks and 21 joint reports unchanged from Breeze. SHA-256 `98e4adfab5993d873606480bcf42f69c2bd06935530551a1378cf4e1a76c8e45`. The independent Three.js animation test below covers Glance, not Rose.

![Rose at rest, fringe sweep, blink and smile](../rose.png)

**Breeze: a four-layer character test.** [Download the animated GLB](../breeze.glb) and open it in ClayMaker. Choose Animate → Head → Joint close-up. Pause at frame 32. In Animate sculpt layer, toggle Breeze off and on. The front lock of hair and its highlight shift without moving the brow. Play through 45 (closed eyes), 60 (smaller return movement) and 65 (smile and cheeks). This is a keyed sculpt, not a hair simulation.

![Breeze at frames 0, 32, 45 and 65](../breeze.png)

[Reproduce the two edge-distance pulls](workshops.md#breeze-four-animated-layers). The MCP integration test starts from the regenerated Cheek Lift GLB, edits 188 and 114 points, records a 302-point fourth layer and reopens the resulting GLB. It checks all four layer reports, unchanged joint reports and every byte against the download. SHA-256 `f4676f18ce7ff2c926c355064fe62a3e97637d6dcc11ac91fc6ac786b4380e49`. This tests ClayMaker round trips; the independent Three.js playback test below uses Glance.

**Character workshop: cheek lift.** [Download the three-layer variation](../cheek-lift.glb). Two Follow surface pulls on the face move 38 and 37 points. Record these 75 offsets as a third layer, reduce its resting strength to zero and key it to rise with Smile at frame 65. The original Blink and Smile timing and all 21 joints remain editable. [Build it via MCP](workshops.md#animate-a-connected-cheek-lift). The stdio test rebuilds this file, compares all bytes and reopens the layer controls. SHA-256 `48777b132cdcaaae9d096a5e15d2fcc128cfa8797e775b5b881b8ec2f727943d`. The separate Three.js test below covers the two-layer Glance clip, not this variation.

![Cheek lift on the Glance face at frames 0, 30 and 65](../cheek-lift.png)

**Independent playback:** [download the animated GLB](../glance.glb). `python tests/interop.py --models` matches its 4,455,016 bytes against a fresh export and evaluates 22 tracks (21 rotations and one two-weight channel) through Three.js. All 120 × 33,222 = **3,986,640 posed vertices** matched the independent reference within `1e−6` (maximum `7.3566e−8`). Three.js r128’s CPU bone helper does not apply shader morphs, so the test first applies both decoded targets and animated weights, then compares the skinned positions with independently timed layer offsets and joint math. This verifies positions, not pixel-identical shading. The reference now computes each joint’s sine and cosine once per frame rather than once per point and ancestor. This optimizes the verifier, not the viewport. [Raw evidence](../tests/models-results.txt) · SHA-256 `42cddff3d944f45544e34f1bdc793de1f0aabf093b79a6510ac543eb835c9005`.

### Direct a four-second loop

1. Select **Show skeleton** to see the joint hierarchy. Pick a joint, such as **Brush staff** or **Head**. The selected pivot is teal. Rotating a parent also moves its children.
2. Scrub with the slider, arrow keys or **−1 / +1**. On **Brush staff**, choose a numbered key (20, 38, 59, 86 or 104) and change **Key angle**. Or pause between keys and choose **Key here** to insert a pose. The diamond buttons jump to adjacent keys. Drag in half-degree steps or type **Exact degrees** from −45° to +45° and press Enter. The head, twin tails, brush and ink trails each have different timing.
3. **Save motion** keeps the rig on the rest mesh. Then use **Save project** to download an editable `.clay.obj`. **Cancel** or Escape restores the original sculpt and camera. **Bake pose** instead turns the current frame into static geometry and removes the rig. Undo restores it.
4. **Export animated GLB** inside Animate writes a four-second glTF skin and quaternion animation at the active resolution. It includes unsaved swing adjustments. Studio’s regular GLB export remains static. Ordinary OBJ readers see geometry, not animation; keep the project for editing. **Open / Import** can reopen animated GLBs written by this version of ClayMaker. Look for the joint count in the review, confirm, then open Animate.

**Pick a joint from the posed character.** Press Play, then tap the brush hairs, staff or clothing. Animate pauses on the displayed frame, selects the controlling joint and returns focus to its selector. Enable **Spotlight joint** to confirm what moves together. Skeleton dots still edit pivots; focus one and press Enter or Space to select without moving it. The joint menu works even for hidden or tiny parts.

![Bristles selected from the painted character at frame 20, with skeleton and Spotlight enabled](../pick-joint.png)

**Change the rig without rebinding the mesh.** Open Ink Dancer → Animate → **Waist eddy** → **Edit selected joint**. At frame 33, change Parent from Ink trails to Balance and choose **Update joint**. Compare the pose, then choose **No parent** to see the eddy’s local rotation alone. Save motion commits the preview; Cancel discards it. Undo restores the previous rig. The waist and ankle curls have their own keys and different hinge axes. Both still follow Ink trails by default.

![Editing the waist trail’s parent with the skeleton visible](../edit-joint.png)

Parents must have a smaller ID than the selected joint. This rules out cycles in O(1) without renumbering joints or rewriting vertex bindings. The parent menu takes O(J) to populate. A rename updates the label and skeleton without posing vertices. A parent change reevaluates the current frame: inherited motion changes, so this is **not** world-space animation preservation.

**Keep a moving detail in view.** Choose **Animate → Bristles → Joint close-up → Follow motion**, then press Play. Watch the ink-darkened tip turn under the gold ferrule while the stand moves through the background. The gloved fingers now taper through bent knuckles. The color fade is editable vertex paint, not a lighting effect. Uncheck Follow motion to compare with a stationary camera. Neither camera mode alters the animation or the exported character.

![Tracking the ink brush at frames 0, 20, 59 and 86](../follow.png)

Reproduce this [MCP sheet](workshops.md#track-a-moving-detail) with `{"focusJoint":13,"follow":true,"frames":[0,20,59,86]}`. The camera uses the same magnification throughout, but each tile has a different center. The new tracking mode is optional; the default is still a fixed fit.

**Follow the brush tip.** Select **Bristles** in Animate, enable **Spotlight joint** and play at ¼×. Six keys make the tuft lag the staff as it changes direction. Its pivot sits inside the gold ferrule. This is a rigid child hinge, not a strand simulation. Choose **Go to parent · Brush staff** to inspect the handle without losing the frame. Continue up through Brush arm, Torso, Balance and Plinth. Each jump returns keyboard focus to the joint selector.

**Inspect the portrait.** Choose **Animate → Head → Joint close-up** at frame 24. Switch to Right to inspect the chin and fringe in profile. Include child joints to fit both ribbons and pendants. Toggle close-up off to return to the wide shot. With Follow motion off, fitting pauses on entry and holds the camera still through playback, so the head can move out of frame. This is camera framing, not Solo: foreground geometry can still obscure the selected joint.

Both irises now grade from deep violet at the upper lid to pale lavender below the catchlights, using editable vertex pigment. The nose bridge and tip are modeled directly in the face surface, with a warmer tint at the tip. The [live portrait test](../tests/figure.js) checks the projection of the bridge, a real facial brush dab and a 35% mix back toward the pinned rest shape. It compares all 33,222 point positions and checks that the rig and paint survive. Undo returns first to the full stroke and then to the untouched figure.

![Ink Dancer face, three poses rendered by the MCP server](../portrait.png)

The uploaded figurine remains the main reference. The supporting leg has a warmer painted knee, a tapered ankle and a shoe with a curved instep, dark strap and gold-edged toe. The thumbnail and three preview frames of [the gameplay showcase](https://www.youtube.com/watch?v=gXh8yhcbLrY) informed the larger violet iris details, layered fringe and long ribbon edges. The dark costume and pose follow the still. The cheeks use a continuous vertex-color gradient on a shaped face rather than two raised pink pieces. The additional locks, lashes and catchlights are sculptable geometry. Reproduce this sheet with `clay_build` arguments `{"focusJoint":3,"frames":[0,24,84]}`; pass identical camera settings to `clay_pick`.

**Try the swinging embroidery.** Open Ink Dancer → Animate → choose **Brocade**, turn on **Spotlight joint** and jump between frames **33** (−4°) and **78** (+3°). The front panel, two piping strips and eight embroidered details move as one 466-point piece around the belt. The ties stay with Balance. This is hand-keyed follow-through, not cloth simulation. The latest model also mirrors the upper eyelashes correctly and separates three pairs of previously coincident gold beads.

![Brocade selected on the posed figurine at frame 33](../brocade.png)

The reference-inspired figure now wears a raised embroidered front panel, side ties, stocking bands, warm mesh sleeves and a striped glove. Additional rings wrap the brush grip. The striped bristle surfaces taper to the same tip in depth as well as in front view. Earlier workflow screenshots below may show the prior costume and 13-joint rig.

**Inspect the return motion.** Expand Animate → Preview loop → Direction. Reverse plays Out to In. Back and forth reverses at each end without showing an endpoint twice. Pause and resume or change speed on the return leg to keep moving backward. Scrubbing starts a fresh outward pass. The collapsed summary shows direction and range; Play has the same accessible description. Reopening Animate starts in Forward. These settings change playback only, not project keys or GLB timing.

**Rehearse the staff swing.** Open **Animate → Brush staff**, scrub to frame 20, then choose **Preview loop → Loop key interval**. Press Play to repeat frames **20–38** (19 samples, including both keys). The entire rig moves together. Between keys the button uses the surrounding pair; on a key it chooses the following interval. It reuses the timeline’s binary search rather than scanning the track. Setting a range does not recompute the pose.

![Ink Dancer in Animate with the staff joint selected, its skeleton visible and the preview set to frames 20–38](../preview-loop.png)

For an arbitrary range, scrub and mark **In**, then scrub and mark **Out**. You can still inspect any frame. Play starts at In if the cursor is outside the range. **Reset** restores frames 0–119; frame 120 duplicates the opening pose. Boundaries are inclusive and never cross. The range is announced to screen readers and is preview-only: saving or exporting still uses the complete four seconds. A short interval can jump at its boundary; no extra keys are inserted.

**Inspect motion in slow motion.** Choose **Preview speed → ¼×** and press Play to follow the brush tip, pendants and ribbons. Switch to ½×, 1× or 2× during playback. Speed changes continue from the displayed frame. The four-second loop takes 16, 8, 4 or 2 seconds to preview; saving and GLB export always use the original timing.

**Change timing without changing the pose angle.** In Animate, select **Brush staff**, tap key **20**, then choose **Later +1** three times. The staff now reaches −6° at frame 23 instead of 20. Press Play to compare how it follows the arm. **−1 Earlier** reverses the edit. Neither button can overwrite another key or move into the rest frames. The frame step buttons at the top only scrub; these two buttons move the selected key. Save motion, or close Animate to discard the changes.

![Ink Dancer with the Brush staff key selected and timing controls below the angle](../retime.png)

**Resume weight painting from an existing animation.** Open Ink Dancer → Animate → Left ribbon → Painted weights → **Save & edit as mask**. ClayMaker saves the motion, frames the rest surface, loads the joint’s current parent influence into the Mask brush and returns keyboard focus to the canvas. Other joints’ masks stay intact. Adjust the attachment, reopen Animate, reselect Left ribbon and choose **Use mask as weights** to commit the new blend in preview. Save motion to keep it.

![Left ribbon at frame 39 with Show influence and Save & edit as mask](../edit-weights.png)

This works with radial or painted blends, including reopened ClayMaker animation GLBs. It reconstructs the **skin influence**, not a lost sculpt mask. A stored byte of 128 loads as 128/255, not the original pre-quantization value of 0.5. Radial weights use rest geometry, not the posed frame. The [live regression](../tests/figure.js) checks both paths, canvas focus, all left-ribbon weights, undo and preserved mask values outside the selection. The staff fittings now grade from bronze to pale gold to bring out the raised cap and socket in the reference.

**Paint where a joint bends.** Before opening Animate, use **Mask** to darken the base of a lock of hair. In Animate, select **Left ribbon → Painted weights → Use mask as weights**. Turn on **Show influence** and scrub from frame 39 to 96. Dark areas follow the head, bright areas swing with the ribbon. The other joints dim for context. The output reports how many points received parent influence. The figure also has a lighter lavender top and a beveled violet base to match the supplied pedestal.

![Ink Dancer with a graduated mask captured on Left ribbon at frame 39](../painted-weights.png)

This is a snapshot, not a link. **Save motion** keeps the mask and animation as independent edits. Clearing protection afterward will not change the motion. Capturing an empty mask removes all parent influence on that joint. **Reset to rigid** or a new radius replaces the painted mode. The [artist guide](../guide.html) includes a hands-on exercise; [MCP examples](../tools/README.md) show how to apply a stroke and capture it in one build.

**What the live test proves.** A half-strength mask is stored as parent weight 128/255. The [live test](../tests/figure.js) checks the preview against that value, scrubs without replacing the overlay buffer, switches back to Spotlight, saves and undoes the capture, and checks that the other ribbon keeps its radial blend. The [exchange test](../tests/exchange.html) subdivides a triangle with weights `[0,128,255]`, verifies new midpoint values `[64,192,128]`, then reopens coarse and fine GLBs. Separately, [Three.js](../tests/models.js) poses a painted triangle at all 120 frames. **360 vertex checks**, maximum coordinate error **8.528 × 10⁻⁸** (limit `10⁻⁶`). This small analytic fixture is separate from the bundled figure and downloaded model totals.

**Check the distinction yourself.** Run the [painted sphere recipe](workshops.md#paint-parent-weights-with-a-mask-stroke), then call `clay_pick` on each returned file with `pixels:[[384,384]]` and the default single Front view. The stroke affected 805 vertices. Both project and GLB returned `parentWeight = 0.99953749` at the center. Editable `mask` was `0.99964975` in the project and `0` in the GLB, as expected. This demonstrates why the project is the editable master even when skinning transfers correctly.

**Cost and storage.** Capture scans binding runs and writes only selected points, O(R + S) after the first O(V) allocation. The project stores integer values 0–255 in a shared JSON array, not a packed binary buffer. Playback reads each painted weight in O(1). Show influence fills one O(V) preview buffer on change and reuses it through playback. It does not alter vertex colors or exported weights.

**Soften a moving attachment.** Open Ink Dancer → Animate → Left ribbon → frame 39. Compare **Parent blend radius** 0 and 0.30. With 0 the entire lock turns as one piece. At 0.30 the hair near the gold ornament follows the head more closely, while the ends still swing through the full keyed angle. Both tails now use this setting. Play at ¼ speed or step through the keys. Save motion commits the change; Cancel discards the preview.

![Parent blend radius on Ink Dancer’s left ribbon](../parent-blend.png)

**How the blend works.** Each vertex keeps one primary joint. Inside the chosen rest-space radius it also follows that joint’s immediate parent. For distance fraction `t` clamped to 0–1, the primary weight is `t²(3−2t)`; the parent gets the remainder. At half radius each contributes 50%. This blends transformed positions, not angles. The primary assignment still drives picking, Spotlight and editing. Moving the pivot or sculpting changes the weights. Detaching clears the radius. Roots cannot blend. Follow motion still tracks the primary joint, not the changing silhouette.

**Try a reproducible check.** The [browser test](../tests/figure.js) bends a three-point strip through 30°. The midpoint ends at `(0.933013, 0.25, 0)` rather than the rigid `(0.866025, 0.5, 0)`. It also compares the live ribbon poses, rejects invalid radius edits, restores rigid mode and undoes the edit. The [independent GLB check](../tests/models.js) recomputes weights from distance and mixes the local rotation before applying ancestors. **1,135 ribbon vertices** receive two nonzero influences. The exported GLB uses standard `JOINTS_0` and `WEIGHTS_0`, with ClayMaker control data for editing.

**Animate a pair of ribbons.** Select Right ribbon in Animate and scrub to frame 39. Under **Copy motion**, choose Left ribbon, check **Invert angles** and press **Copy to selected joint**. The right ribbon now reads −10°. Play, then adjust its key to −11° for a small asymmetry. Save motion or cancel the preview. This copies Swing, keys and timing without linking the two joints. Both keep their own parent, hinge, pivot and geometry. Inverting local angles is not a world-space mirror.

![Copying Left ribbon to Right ribbon at frame 39](../copy-motion.png)

The [live figure test](../tests/figure.js) checks the selected frame, edits the copied key, serializes and reopens the project, verifies the source still reads +10°, then undoes the change and compares the complete project text. The crossed arm now has a narrower cuff, a rounded elbow and a warm vertex-color gradient, based on the supplied figurine. These colors are editable paint, not simulated translucent fabric.

**How the keys work:** Each joint starts with a repeating **Swing** unless it has keys. Its first key enables **Between keys**, which controls the whole track. Removing the final key clears that setting and restores Swing. Frames 0 and 120 are fixed at rest. Older projects use Smooth by default.

**Try the same motion three ways.** Open Ink Dancer → Animate → Brush staff. Scrub between keys 20 (−6°) and 38 (−8°) at ¼ speed. The selector pauses playback without moving the playhead. Try these choices:

- **Smooth** eases into and out of each pose. Use it for the brush swing and hair.
- **Linear** rotates at constant angular speed within each interval. Useful for mechanisms.
- **Hold** stays at the previous key until the next key arrives. At frame 37 the staff still reads −6°; at frame 38 it jumps to −8°. The parent arm can still move. Expect a jump to rest at the closing seam if the last pose is nonzero.

![Brush staff using Hold timing in Animate](../curves.png)

**Export evidence:** the [preview](../mesh.js) looks up an interval in O(log K). For Linear and Hold, the [GLB writer](../glb.js) writes just K keys and two rest endpoints in O(K), with glTF `LINEAR` or `STEP` samplers. Smooth and Swing keep the 121-sample path. In [the independent test](../tests/models.js), two keys at 1 s and 3 s produced **4 rotation samples instead of 121**. Three.js evaluated each track 240 times at 60 Hz. Maximum angular error: **0.000001404° Linear, 0.000000567° Hold** (limit 0.00001°). This measures individual tracks, not total file reduction. These extra test clips are separate from the bundled figurine.

### Make the head nod while it turns

![Ink Dancer head at frames 0, 24 and 84 with a second rotation axis](../compound.png)

Open **Ink Dancer → Animate → Head → Edit selected joint**. Choose **X · Tilt → Add parent axis**. At frame 24 press **Key here** and set +12°. At 84 key −9°. Play, then **Save motion**. The original Y turn is still editable on Head. [Watch this variation](../compound.webp) or [open the 18-joint GLB](../compound.glb). The default example and its original download still use 17 joints. The [MCP recipe](workshops.md#add-an-independently-keyed-rotation) generated this separate variation. `clay_inspect` reopened its GLB with all 18 joint reports matching the build (SHA-256 `e18368b591f36b171f68f209264b24349293c381be6996d8c510ba82f57fa984`). The robe now has cool highlights across seven individually sculptable silk folds.

The new controller starts at zero at the same rest pivot. It has no direct vertices; **Include child joints** is enabled so you can inspect the branch. Rotations apply from child to parent. Each controller has its own keys, interpolation and pivot. The operation shifts the original joint and all higher IDs by one, preserving bindings, descendants and existing tracks. A softened joint now blends with the new immediate parent. Insertion costs O(J + R) for J joints and R binding runs, excluding posing, rendering and undo. Maximum 128 joints.

**Live proof:** `index.html?test#figure` inserts the controller at frame 24, checks the neutral pose, adjusts tilt, checks every remapped run, reopens the animated GLB and compares every coordinate within `1e−6`, then undoes the edit. Separately, Three.js plays a painted three-point fixture with Z roll under X tilt. The [independent test](../tests/models.js) evaluates both rotations analytically at 120 frames, including a parent-only point. Maximum component error: **8.46 × 10⁻⁸** across 360 posed vertices ([log](../tests/models-results.txt)). This probe is separate from the 17-track figure and downloaded model totals.

### Rig your own assembly

1. Choose **Island → Select only** and click a piece. Its number carries into **Animate → Rig a part**. Parts are connected by shared vertex indices, not names, proximity or materials.
2. Choose the **parent joint**, enter an optional name and select **Bind child joint**. For multiple pieces, fill **Also bind** before binding: e.g. main part `4`, extras `5, 6`. All selected pieces transfer to one joint across subdivision levels; a repeated or out-of-range ID cancels the entire request. The teal marker starts at the average of all selected vertices, not the average of part centers. Binding resets playback to frame 0 and gives the new joint zero swing, so the piece stays in place while you set up the pivot.
3. Pick **X · Tilt**, **Y · Turn** or **Z · Roll**. Set **Joint pivot X/Y/Z** in local model coordinates. Adjust **Swing** or add keys. Save motion, then save the project. Undo restores the previous binding. [See the rig controls](../bind-rig.png).

**Place joints directly on the figure.** In Animate, turn on **Show skeleton**. Tap the wrist dot to pause and select Brush staff. Drag to move its pivot in the current view plane, not the whole staff. Change views to adjust depth. Press Escape during a drag to put the pivot back. For an overlapping joint, use the Joint list and numeric fields. Tab to a dot and press Enter to select, or nudge it with arrows (1 CSS pixel, or 10 with Shift). **Save motion** commits the edits in one undo step.

![Ink Dancer at frame 20 with the staff pivot selected in turquoise](../pivots.png)

**Inspect the depth:** play Ink Dancer and switch from Front to ¾ view or Right in the Animate header. The head turns around Y, the glove and lifted leg tilt around X, and the staff and pendants roll around Z. The skeleton follows the camera without changing the pose. The close button stays available as you scroll; it cancels unsaved edits. Previous planar rigs default to Z roll. The animated GLB from commit `60bd17a` reopened with all 13 joints and 27,472 points.

**See what moves before editing.** In Ink Dancer, press **I → Browse parts**, search `Brush staff`, select a fitting and choose **Inspect · Brush staff**. Animate opens paused with its joint selected, the skeleton visible and the rest of the character dimmed. Press **Play** or scrub to frame 38. Switch to **Head** and toggle **Include child joints** to compare the head alone with the ribbons and pendants. The point count above the angle controls announces the selection. Closing returns keyboard focus to Inspect.

![Ink Dancer at frame 38 with the brush staff highlighted, joint controls and skeleton visible](../spotlight.png)

**Protect finished details while sculpting.** In Animate, select **Head → Sculpt by joint → Include child joints**. Turn on **Spotlight joint** to review the selection, then **Save & lock parts**. This saves the edited motion and adds protection in one undo step. Unlike **Save & sculpt joint**, it protects the selected branch rather than everything else, and keeps your existing masks.

- **I → Lock part** protects one connected surface. Search `Locked` in **Browse parts** to find protected pieces. Use **Unlock part** or **Unlock all** to resume editing. The numbered toggle reports its pressed state to assistive technology.
- Locked pieces stay visible. Sculpting, smoothing, stamping relief, painting, filling and transforms skip them even when the radius or symmetry overlaps them. A stroke starting on a locked piece stops there rather than editing through it. Removal is disabled. Masks remain editable. Animation, baking and global subdivision still operate on the assembly.
- Save a **`.clay.obj`** to keep locks. Copies and extracted projects inherit them. A component touched by multiple bindings is protected in full. Ordinary model exports and GLB motion do not carry editing locks.
- Once connectivity is cached, the first unrestricted brush with locks builds an ordered list in O(V) for the relevant level. Further strokes reuse it until the locks or topology change. The list costs four bytes per eligible point per cached level. Component-scoped strokes check one flag. Snapshots still scale with the full sculpt.

**Spotlight joint** is also available when opening Animate normally. It previews the protection that **Save & sculpt joint** would apply, without changing painted colors or stored masks. Toggle it off to see your previous mask. It is not baked or exported. The shortcut finds the binding of a component’s first vertex by binary search over the binding runs. With spotlight on, a change of selection costs O(joints + active vertices); the temporary display buffer uses four bytes per active point. Scrubbing and playback reuse it without another mask upload. Pose and rendering work still occur every frame.

**Sculpt a named joint.** Open Ink Dancer → Animate → Joint → **Head**. Expand **Sculpt by joint**. Leave **Include child joints** off to protect the ribbons and pendants, or check it to include them. **Save & sculpt joint** saves the motion, returns to the front-facing rest mesh, replaces the mask at every level and frames the editable points. The Standard brush is ready and the canvas has keyboard focus. Stay on part still limits each stroke to one connected piece. This is mask protection, not hiding geometry. Undo reverses the motion save and mask together; press F to frame the whole sculpt.

![Ink Dancer framed on the head with other joints masked](../joint-sculpt.png)

Point counts are cached when opening or rebinding the rig. Selecting a branch takes one parent-first pass over the joints, not a mesh scan. Applying the mask and saving the undo state still takes linear work in the mesh size. Empty selections are disabled.

**Keep rigging while editing parts.** Previously, extracting a part as a project or changing topology silently discarded the rig. New subdivision points inherit their island’s joint. Duplicates follow the same joint and pivot as their originals; use **Rig a part** for a separate joint. Removal and extraction retain the entire joint tree, including unused joints, because unweighted parents can still drive children. For manually authored mixed-joint edges, the midpoint takes the lower-index endpoint’s joint. The [remapper](../mesh.js) expands the original assignments once and emits consecutive binding runs in output order: O(original + output vertices) time and one temporary byte per original vertex, excluding the resulting runs. Static exchange formats still carry no editable rig.

**Scope:** Ink Dancer has 290 disconnected painted pieces, 33,222 vertices, 65,284 triangles and 17 joints, including two independently keyed pendants attached to the head. Other sculpts start with one whole-model joint. Bind up to 128 joints total. One connected surface cannot be split between joints with this tool. This is a single four-second loop with one rotation axis per joint. Parent and child rotations compose in 3D. Parent blending is radial or painted. Each vertex can mix only its primary joint and that joint’s immediate parent. No inverse kinematics or automatic anatomical rigging. Linear blending can shrink sharply bent forms. Sculpting and topology edits keep bindings but do not reposition pivots. The figure is not a welded, print-ready solid. The preview above samples every third frame at 10 fps; live playback targets 30 fps.

### Reproduce the animation tests

- **In the workspace:** open `index.html?test#figure` locally. [1,850 checks passed on each layout](../tests/browser-results.txt), including group binding and invalid-group rejection, restoring the assembly camera after opening and canceling Animate, Transform or New from Solo, all eleven connected freehand brushes on the face with Stay on part disabled (require an actual change, no changes beyond the face, and exact restoration after cancellation), an edge-distance Move stroke on the face with all reached paths inside its radius, exclusion of neighboring features, visible displacement, exact project restoration on cancel, a project round trip, invalid parenting, all 120 poses plus the closing frame, stationary pedestal, frame stepping, the clock with a controlled timestamp, playback cancellation, motion edits, bake and undo. At every frame the test compares rotated normals with a full triangle-based rebuild. It also checks nested rotations around an off-center depth pivot and verifies that changing the camera moves the skeleton overlay but leaves the sculpt unchanged.
- **Change a live hierarchy:** show the skeleton at frame 33, reject a blank rename without detaching anything, detach the waist trail, reattach it to Balance and rename it `Ink · 弧`. Check the connector count, all 17 pivot buttons, the accessible name, the changed pose and unchanged frame. Save, reopen, compare every binding run and undo to the original project text. This caught a stale connector when a joint became a root.
- **Tracking stress test:** select Bristles, turn on close-up and tracking, then scrub every integer frame from 0 to 120. Check every one of the 1,162 bound points against the usable viewport, excluding the dialog. That’s **140,602 point checks per layout**. Zoom must stay constant, horizontal pan must change, and leaving Animate must restore the original project. Once the selected points are gathered, computing the rest-space sphere costs O(S) for S points. Tracking its center with the existing joint matrix is O(1) per frame. Posing and drawing the mesh still cost more. Child joints can swing outside the parent's rest-space fit.
- **Direct rig selection:** at frame 30, project the center of a bristle ring into the viewport. Send mouse, pen and touch presses at that position. Check the selected joint, unchanged frame, keyboard activation of the root and staff, and removal of stale announcements. Picking and camera switching must not run another vertex pose pass. Synthetic inputs are not physical-device certification.
- **Does the brush come apart?** At all 121 timeline positions the live test compares the tuft’s root vertex with where the staff alone would carry it (per-axis difference under `10⁻⁶` working units). It also requires the maximum tip deviation from the rigid staff to fall between 0.01 and 0.08 working units. That catches a frozen child as well as excessive swing. This tests the anchor, not every possible intersection.
- **Watch a repeatable playback test:** the figure test drives Play with a controlled clock for 36 steps through frames 18–23. It checks every frame number and all 33,222 vertex positions at each of six wraps (199,332 vertex comparisons per layout). It then checks key intervals before leaving Animate open on the staff with its skeleton visible. Press Play to inspect the swing yourself. These are correctness checks, not a frame-rate benchmark.
- **Lock the animated head:** the live test saves Head with its children, then reopens the project and compares protection on all 33,222 points against five expected joint IDs. Try every non-mask brush at the locked face: no position changes or extra history entries. Scrub to frame 30: the head must still move. Cancel, unlock and undo twice to recover the exact original project. The separate overlapping-shell test checks a mirrored stroke, fill and whole-mesh transform across locked and unlocked pieces. The generated exchange suite checks flags on extraction, duplication, removal and pose, plus four malformed lock arrays.
- **Rig spotlight:** enter Animate from a staff component. For every joint, check the selected points both with and without descendants against an independent walk up the parent tree. That is 17 × 2 × 33,222 = **1,129,548 selection comparisons per layout**. Read the GPU mask back for both Head selections, compare it with the resulting sculpt mask, verify that scrubbing does not queue a mask upload, and restore a pre-existing mask. Check cancellation, baking and keyboard focus separately.
- **Solo stress test:** isolate a staff fitting, read the actual WebGL triangle indices back and compare every index with its source component. Verify the wireframe buffer size, sheet bounds, centering after resize and orbit, and that a saved project still contains all 65,284 triangles. Then turn Stay on part **off**, isolate a facial component and exercise all 13 brushes through canvas events. Each must change its target, leave every hidden component unchanged and undo without exiting Solo. The final project must match the starting text exactly.
- **Find the staff:** search all 290 pieces for `BRUSH staff`, select a matching component without touching its mask, frame it, rename it `Nib 🖌`, reopen the UTF-8 project, search by the new label, test an empty result and undo back to the original serialized project.
- **Animate to sculpt:** select Head at frame 40 with and without child joints. Check every mask weight, the displayed point count, keyboard focus, rest coordinates and brush hit. Make a facial stroke, verify protected points are unchanged, then undo both changes and compare the original project text. Isolated Relief, Paint and Mask stamps must reproduce the exact project after a size change and retrace, without full-buffer restores.
- **Rig editing stress test:** extract a staff component, subdivide it, duplicate that component in the full figure, and separately remove the original. Reopen all four cases as editable projects and animated GLBs. Removing the duplicate must reproduce the original project text exactly. A second, two-surface fixture checks every vertex binding across subdivision levels after adding detail, copying and removing. A controlled clock tests quarter speed, a live speed change and double-speed wraparound.
- **Direct manipulation:** the replay hit-tests the staff dot, moves it 18 px right and 9 px up in ¾ view, checks the projected result within 0.01 px, cancels with both pointer cancellation and Escape, then tests a 1 px keyboard nudge. A call counter verifies that selecting a joint and switching cameras twice requires **zero pose evaluations**. Cached joint matrices let those operations reproject the skeleton in O(joints) without visiting mesh vertices in JavaScript; rendering still costs GPU time. An actual pivot edit still evaluates the pose.
- **Timeline at capacity:** the replay adds keys out of order, jumps between them, removes one, moves an 8° key from frame 60 to 61 and reopens both `.clay.obj` and animated GLB. It fills all 119 editable frames on one joint, scrubs every one, checks collision protection, verifies that the strip reveals the first and last keys, then cancels and compares the complete project text. Each frame’s active-key and neighbor lookup now uses binary search, O(log(2 + K)) for K keys. Insertion and removal still shift up to K entries but change one button rather than rebuilding the strip. These bounds exclude layout and pose rendering. It also rejects duplicate, unordered and out-of-range keys, checks skeleton node reuse and requires all five staff keys to fit at compact width. It binds a new part, edits its pivot, checks isolation across coarse and fine vertices, reopens both project and animated GLB, and rejects a corrupted clip. The [test](../tests/figure.js) leaves Animate open at frame 20. Press Play to inspect it. `python tests/browser.py` runs this and the previous stress tests.
- **Outside ClayMaker:** `python tests/interop.py --models` generates a fresh animated GLB. The test first checks that all **2,687,608 bytes** match the [downloadable GLB](../ink-dancer.glb). [Three.js r128](../tests/models.js) loads the 17 tracks and evaluates skinning at **every frame from 0 through 119**. The verifier independently interpolates the keys and rotates each rest vertex through its parent chain. Across **3,986,640 vertex comparisons**, maximum absolute coordinate error was **4.2294 × 10⁻⁸**, below the `10⁻⁶` limit. Static project OBJ, GLB, PLY, STL and OFF also reproduced all 65,284 triangles with zero measured coordinate error. [Raw results](../tests/models-results.txt). GLB SHA-256: `8b722727a59cdd189f059968d3d4de07012f870a3987fc4960a0ae1a890b2401`.
- **Editing cost:** a hinge at zero local rotation inherits its parent’s matrix, regardless of pivot and axis. Changing either now updates the skeleton without touching vertex buffers. The live test counts zero `poseRig` calls for neutral axis and pivot edits and five parent jumps. Overlay and UI work still apply.
- **Performance:** open `index.html?test#rigbench` in Edge without virtual time. [120 posed frames](../tests/rig-benchmark.js) took **49.70 ms** rotating rigid normals and rebuilding the softened patches versus **158.90 ms** recalculating them from every triangle. Maximum component difference was 0.00028396 across the loop. Median of seven runs after warmup; excludes picking, rendering, overlays and GPU uploads. After O(V + F) setup, pose and normal evaluation cost O(V + J × log(2 + K) + Fₚ), with V vertices, J joints, K keys per joint (≤119) and Fₚ faces in the affected normal patch. Changing which joints blend, rebinding or changing topology rebuilds the patch; large patches fall back to all faces. This includes more work than the earlier rigid-only figure. This is a CPU measurement, not a frame-rate promise.

## Smoother Standard and Clay strokes

**Small-part stroke setup:** Standard and Clay in Steady mode, plus Layer, freeze the starting normals. For a restricted selection below 75% of active points, subsequent strokes reuse one full-length scratch buffer but only copy eligible triples: O(S) for S selected points instead of O(V) for all active vertices. [Ink Dancer’s live test](../tests/figure.js) checks buffer identity, an untouched hidden sentinel, actual deformation, hidden-part protection and undo. Initial allocation, whole-model snapshots and display work remain separate costs.

**Zoom without losing the brush target.** After panning, the on-screen −/+ controls now keep the viewport center fixed instead of pulling it back toward the model origin. With canvas focus, keyboard −/+ zooms about the keyboard brush tip. The wheel keeps its pointer anchor. The [input test](../test.js) compares the picked XYZ before and after both button and keyboard zoom within `10⁻⁶` working units, including a cursor offset of (+31, −16) px.

**Brush alignment after panning.** A vertical pan used to move the hit test in the opposite direction from the rendered surface. A 41 px pan could miss the intended point by 82 px. The [regression](../test.js) pans by (12, 41) px and checks that the newly projected point hits the same XYZ coordinates within `10⁻⁶` working units. The fix applies to shared picking across input devices.

**Keyboard control:** while a keyboard Move or Stamp is active, comma/period now update strength and the anchored preview immediately (±5 points, Shift ±1). Use Home/End for independent pressure. Freehand strokes do not receive extra dabs.

**Stamp cursor fix:** refreshing the controls could shrink the ring to the default radius while a cached Stamp still covered a larger area. The regression checks the actual dragged ring width after a slider refresh for Relief, Mask and Paint.

**Repeated input:** an identical Stamp sample used to restore and redraw geometry. The browser test now counts zero repeated preview calls for Relief, Paint and Mask. A changed Paint color or pressure still invalidates the preview. A second regression caught stationary Move ignoring strength changes; its reuse check now includes strength and falloff.

**Move without jitter work.** Constrained Move skips deformation when only the ignored axis changes at constant pressure. The Surface normal regression measures zero additional GPU buffer bytes for that sideways sample. Changes in pressure still update the anchored stroke.

**Flatten near a protected edge.** A fully masked neighbor used to tilt the brush plane even though it could not move. Flatten and classic Clay now weight each nearby normal by the unmasked fraction, as Polish already did. The [two-normal regression](../tests/exchange.html) checks that a locked perpendicular surface causes no lateral Flatten drift and a half mask reduces it. This is a local plane calculation, not a guarantee against folds.

**Stamp rotation and preview cost.** Set Rotation before a tap or press **R / Shift+R** during a keyboard Stamp to turn it ±15°. A drag adds its direction. Reversing the angle or shrinking an imprint restores the old footprint first, with no accumulation. Desktop and compact tests check Relief, Paint and Mask, including a fresh-stroke comparison after shrinking.

[Full Turn CPU benchmark](../tests/stamp-benchmark.html): 100 warm Mask previews with changing pressure, median of seven runs in Chromium Headless Shell, **141.70 → 2.00 ms**. At radius .035, the cached list reduced each restore and dab from 169,758 to 1,204 candidates. Every final Float32 mask value matched. This isolates vertex work with a simple radial alpha, excluding footprint setup, image lookup, UI, shading, GPU transfer and display latency. Rebuilding still scans eligible vertices; a broad stamp can cover the entire mesh.

**Rapid pen movement.** A Ctrl drag on the background could still erase protection when the browser combined an outward movement and its return into one event. The handler now checks the intermediate points too. Both layout tests send a 14 px excursion and return in one batch and require unchanged mask values and history.

**Mask safety.** Ctrl + right drag used to clear the mask before panning. Only a completed Ctrl + primary tap on empty space now clears it. Moving more than six pixels, Escape, lost pointer capture or a second finger cancels the pending clear. The regression compares every mask weight and the undo depth before and after cancellation.

**Sample surface.** In Paint or a Paint stamp, choose **Sample surface** and tap the model, or press **C** at the cursor. Keyboard users can also arm the button, move with arrows and press Enter. Escape cancels. The sampler interpolates all three vertex colors and the base material at the hit point before lighting or mask shading. No screen capture, history step or GPU readback. The live test samples an isolated facial component and checks its color announcement, rig and project. The brush suite also checks a triangle with different red, green and blue corners.

**Stamp eraser.** The inverted tip previously panned even when Stamp was active. It now cuts Relief, removes Mask or erases Paint with the selected alpha. Tests check negative direction and byte-identical project restoration after cancelling each target.

**Pen eraser.** Flip a compatible pen in Standard, Clay or Layer to carve at the reported pressure instead of panning. In Paint and Mask it erases; in Stamp it subtracts from the selected target. The input test checks that the surface moves inward for all three sculpting brushes and cancellation restores the project. Ctrl + eraser removes mask, not pigment. Previously the inverted tip triggered Pan. The desktop and compact tests send synthetic Pointer Events button 5, compare the complete project against an equivalent subtract stroke with Reverse already on, check that the camera stayed still, then check that mask removal leaves paint untouched. Drivers that do not expose an eraser button can use Reverse instead.

**Pen stabilizer.** A pen moved six pixels with a twelve-pixel stabilizer used to keep the old pressure for the next segment. The synthetic regression changes pressure from 50% to 100% during that movement and requires the new force without an extra mask dab. This is event-level evidence, not a physical tablet measurement.

**Quick strokes and interruptions.** A freehand stroke used to drop the last segment if the pointer moved between the final move event and release. ClayMaker now uses the release position and last contact pressure, rather than the pen’s zero release pressure. Unexpected loss of pointer capture cancels tentative strokes instead of saving a partial edit. The [input test](../test.js) compares every paint byte of a 50 px pen flick with an explicit move at 70% pressure and verifies that capture loss leaves paint and undo depth untouched. Move uses displacement from its original anchor, not freehand dabs. It used to ignore a quick drag delivered entirely on pen-up. The regression compares every coordinate after a 28 × 17 px flick at 32% pressure against an explicit Move event. A second case changes pressure to 86% before lifting and checks the final shape is unchanged. A release at the last sampled point skips a redundant Move deformation. Stamp also used to miss the release position on quick drags. It now uses the final radius and angle with the last contact force. The test compares the complete project after a 70% pen-pressure flick against an explicit preview for **Relief, Mask and Paint**. Unchanged releases skip a second stamp pass.

**Light pressure in Paint.** Repeated dabs below half a byte of opacity used to round to zero every time, leaving no mark. The brush now accumulates floating-point coverage during the stroke, blending against the starting paint before rounding for display. This costs four temporary bytes per vertex while painting. The [input regression](../test.js) replays a synthetic 0.3% pressure stroke and checks that it leaves paint and that cancellation removes it. This is not physical tablet certification.

**Small movements count.** All freehand dab brushes, including Paint and Mask, now follow the distance along the sampled path instead of cutting across a corner. At 3.2 px spacing, a 2 px move right then 2 px down used to miss a dab because the diagonal is only 2.83 px. The [regression](../test.js) requires a dab along that 4 px path. This applies to pen, mouse, touch and keyboard strokes through the shared pointer handler.

The same test covers a 5 px right turn followed by 5 px down in Paint and Mask. Broad strokes skip building a spatial grid when the brush would immediately fall back to a full scan. Samples that miss the model or the locked part no longer trigger normal rebuilding. Move and Stamp keep their original drag anchors.

**Steady buildup is on by default.** Drag back and forth to shape one ridge. Lift and start a new stroke to add height. Turn it off in the brush panel for the original Standard behavior or Clay’s plane-based buildup. For thin pieces, also try **Front faces only**. These settings prevent some new folds; they do not repair existing intersections.

![Same full-pressure stroke on identical spheres. Classic produces angular folds on the left, Steady produces rounded relief on the right.](../ridges.png)

**Reproduce the comparison:** open `index.html?test#ridges` locally at 1280 × 820. The [replay](../tests/ridges.js) sends the same 96 synthetic pen movements through the canvas handlers for each sphere: two figure eights, full pressure and strength, 64 px radius, 5% spacing, symmetry and stabilizer off. The panels are WebGL captures from that run, not illustrations.

| Brush | Classic: inward or flat triangles | Steady: inward or flat triangles |
|---|---:|---:|
| Standard | 190 | **0** |
| Clay | 80 | **0** |

The test checks each triangle’s signed orientation relative to the sphere center. This detects folds on this outward-relief fixture, not every possible self-intersection. Counts can vary with viewport size. It also requires the new stroke to change the mesh.

**What changed?** Repeated dabs used to chase the displaced surface. Recomputing normals between input events also made the result depend on how a browser grouped pen samples. Steady picks and displaces against the geometry and normals at stroke start. Pressure accumulates toward a smooth limit of 34% of radius for Standard and 26% for Clay, before masking. Clay uses a broader footprint. Steady caps requested spacing at 14% of radius (1 px minimum) and reduces flow for closely spaced dabs. Extremely long jumps are limited to 256 interpolated dabs per segment.

## Full Turn: sculpt and animate 169,758 points

**New → Atelier · Three-axis turn → Ctrl+D → Animate → Play.** This is a subdivision of the editable figurine, not a video loaded into the viewport. The split preserves 307 parts, 26 joints and four animated sculpt layers. Linear subdivision adds sampling density, not new anatomy.

![Full Turn after global subdivision, frames 0, 32, 45 and 65](../full-turn.png)

1. Before splitting, check the forecast: **338,288 triangles**. Afterward, expect room for 10,488 more points and 22,160 triangles. Try the lighter original on a slower machine.
2. Inspect Head → Joint close-up at **32** (lean), **45** (blink) and **65** (smile). Check the ribbons, pendants and brush in the full view. The [browser test](../tests/figure.js) reads back all **509,274 WebGL position components** at 65 and requires movement above vertex 150,000.
3. Cancel Animate. Set Input & accessibility → Mouse & touch force to 50%. Choose Move and lift the cheek slightly. Undo the pull, then undo subdivision. On both layouts an eight-pixel facial pull with simulated mouse and touch input matched half-pressure pen coordinates exactly, including new points. The test checks each undo. Pointer capture is stubbed for these synthetic contacts; no physical tablet claim.
4. Save a `.clay.obj` for both levels. Use **Save motion** for playback. [Rebuild from the CLI](workshops.md#full-turn) and compare the [direct OBJ imports](../tests/interop-results.txt), [animated pose checks](../tests/models-results.txt) and [editable returns](../tests/mcp-results.txt).

| What was verified | Result |
|---|---|
| Project as OBJ | Assimp, Babylon and Three read all 338,288 triangles. Assimp GLB2 max coordinate error `3.31e−24`. |
| Editable return | 24,449,334-byte project re-encoded exactly. Both project and animated GLB restored all joint and layer reports. GLB carries only the active resolution. |
| Animation | Three.js r128 evaluated 27 tracks at 120 frames × 169,758 vertices = **20,370,960 vertex poses**. Max component error `8.557e−8`, limit `1e−6`. |
| Morph shading | All four decoded normal offsets matched full ClayMaker rebuilds. A one-byte edit to a sparse normal stream was rejected on editable reimport. |

### Live test: compare a blink in both directions

Start with Full Turn above. In Animate, select Head → Joint close-up → Follow motion. Scrub to **32**, open Preview loop and press **In**. Scrub to **65**, press **Out** and select **Back and forth**. Choose ½×, return to 32 and press Play. Look for the same eyelid shape at 45 on both passes. Switch to Reverse to study just the return.

[Watch the rendered 4.4-second loop](../return.webp) or scrub the still poses in the app. The loop uses frames 32…65 and 64…33: 66 samples at 15 samples/second. It was assembled from the renderer’s poses, not captured in real time. The [desktop and compact browser tests](../tests/figure.js) advance a controlled animation clock to steps 13, 33, 53 and 66, read the WebGL buffer at each stop, compare the two blinks and the return to 32, and require byte-identical **Save motion** output before and after preview. This checks skipped-frame timing and geometry, not sustained frame rate.

**A real export failure:** the first dense GLB was 32,008,624 bytes, **8,624 bytes too big to reopen**. For new clips above 131,148 points, ClayMaker now writes standard glTF sparse morph accessors when their vector payload is smaller. Position and normal streams use separate indices. Smile has 977 changed positions but 1,120 changed normals. The result is **16,436,192 bytes**, 48.7% smaller, without changing the 32 MB input limit. Older-sized clips retain their original layout. A reader needs glTF sparse morph and skin support; use the project’s evaluated OBJ for static exchange.

**A test failure mattered too.** The reference calculation used moving ribbon positions to recompute radial weights. On refined points that gave `6.6701e−6` error. Like glTF skinning, the app binds at rest, then applies morphs before joint motion. The [independent calculation](../tests/models.js) now uses fixed rest coordinates for the weights. The tolerance stayed at `1e−6`. This tests geometry and motion, not pixel appearance or third-party rig editing.

## Full Glance: sculpt and animate the complete figure

**New → Glance · facial animation → Subdivide → Animate → Play.** Use Glance for this test, not the larger Atelier mesh. One global split refines all 290 parts. The Subdivision panel forecasts 261,136 triangles before you commit. After the split you have **131,148 points, 49,098 free points and 99,312 free triangles**. Another global split cannot fit, but you can refine the face separately.

![Full Glance at frames 0, 30, 45 and 65, rendered from the subdivided mesh](../full-glance.png)

1. Choose **Head → Joint close-up**. Scrub to 45 for Blink and 65 for Smile. The 21 joints remain editable. Blink now drives 12,040 points and Smile drives 450. Linear subdivision adds sampling density, not a smoother silhouette by itself.
2. Cancel Animate. Try Move on the face, then undo the pull and undo subdivision. The [live test](../tests/figure.js) exercises these controls on both layouts, checks all **393,444** GPU position components at frame 45, requires actual movement above vertex 100,000, compares Move shading to a full normal rebuild and requires exact project restoration at each undo. [Results](../tests/browser-results.txt).
3. [Reproduce with MCP or CLI](workshops.md#full-glance). The 17,666,620-byte `.clay.obj` and 17,470,052-byte animated GLB reopened with matching joint and layer reports. [Assimp, Babylon and Three](../tests/interop-results.txt) separately read the project as OBJ and checked the evaluated geometry. Assimp via GLB2 returned all 261,136 triangles with maximum measured coordinate error `3.31e−24`. This does not test rig editing in other applications.

## Dense Bow: live sculpt, animation and exchange test

**New → Dense Bow · refined face → Animate → Play.** For a closer look, choose Head → Joint close-up → Follow motion. Watch the head tilt at 30, the eyes close at 45, the ribbons peak separately at 48 and 54, the second blink at 59 and the smile at 65. Frame 95 shows the recovery. Cancel the preview, then undo once to restore your previous project.

![Dense Bow portrait at frames 0, 30, 45, 48, 54, 59, 65 and 95, read left to right](../dense-bow.png)

**Build the same project manually:** New → Atelier · Bow animation → Island → part 87 → Refine part 87 twice. The original 65,538-point ceiling stopped after one refinement at 48,660 points. The second now completes. Check the Subdivision panel for **108,546 points and 218,276 triangles remaining**. A third face split now fits: 163,860 points and 326,492 triangles at level four. Undo it to continue the three-level test.

| Stage | Total points | Total triangles | Face triangles |
|---|---:|---:|---:|
| Bow | 42,900 | 84,572 | 3,840 |
| First face split | 48,660 | 96,092 | 15,360 |
| Second face split | **71,700** | **142,172** | **61,440** |

1. In **Animate**, choose Head → Joint close-up → Follow motion. Scrub to frame 45. The head dips while the eyes close. Cancel, then undo twice to return to the original Bow.
2. Run `index.html?test#figure` locally. On both layouts the [test](../tests/figure.js) verifies the three-level project text after reopening, checks every original animated coordinate at frame 45 within `1e−6`, reads back all **215,100 WebGL position components** and compares them to the CPU, then checks exact undo. The shortcut must produce the same project as the manual steps, return focus to the canvas and match the complete GPU buffer at seven more timeline stops (30, 45, 48, 54, 59, 65 and 95), with actual movement of newly added face points at each stop. Linear subdivision adds editable resolution, not new anatomical detail.
3. [Rebuild with the CLI](workshops.md#dense-bow). The [MCP test](../tests/mcp-results.txt) reopens both project and animated GLB, checks the same 25 joint reports and four sculpt tracks, then applies Move to part 87. The same tip changes **5 points before refinement and 63 after**. The dense brush selected 64 points; one displacement of about `1.06e−8` rounded away in Float32. Selection and changed-point counts are not interchangeable.
4. [Independent readers](../tests/interop-results.txt) opened the **10,886,675-byte** `.clay.obj` directly. Three.js and Babylon checked every ordered triangle corner; Assimp’s GLB2 output had maximum coordinate error `3.31e−24`. This proves evaluated rest geometry in those readers, not editable rigs outside ClayMaker. Use GLB for playback.

**Does the exported motion play outside ClayMaker?** The [model verifier](../tests/models.js) generates both clips, opens each with Three.js r128 and evaluates all 120 frames at 30 fps. It checks the four morph timings and applies the exported position targets before Three.js bone transforms. A separate calculation uses the authored sparse offsets, hinge rotations and parent weights. Each XYZ component must agree within `1e−6` working units. [Recorded results](../tests/models-results.txt):

| Generated animated GLB | Bytes | Tracks | Vertex poses checked | Worst component error |
|---|---:|---:|---:|---:|
| Bow | 8,118,892 | 26 | 5,148,000 | 8.097e−8 |
| Dense Bow | 13,402,116 | 26 | 8,604,000 | 8.097e−8 |

These are 25 rotation tracks plus one shared weights track. The check covers **13,752,000 vertex poses** across two generated clips, not downloaded inputs or rendered pixels. It does not establish third-party rig editability, shading equivalence or playback speed.

**Exact ceiling test.** Eleven separate detail-3 spheres fill both budgets: **180,246 points and 360,448 triangles**. [Exchange tests](../tests/exchange.html) require exact project text after reopening, check all corners after OBJ, OFF, PLY, STL and GLB returns within `1e−5` in source coordinates, and reject an OBJ that exceeds either limit by one. [MCP](../tests/mcp.py) independently builds the assembly and reopens both project and GLB. These are generated ClayMaker tests, not extra downloaded files. The point and triangle limits are tested separately. These checks measure correctness, not frame rate or multi-million-polygon performance.

## Set up your input

**Reproduce a pressure-sensitive stroke without a tablet.** [Run the pressure study](workshops.md#pressure-study) through the same MCP tool an AI client uses. The top line uses constant pressure and the bottom ramps up and down. Each uses 81 centers for Paint and again for Layer. Open the project and hide Relief: the tint stays while the raised geometry disappears. [The regression](../tests/mcp.py) checks the four changed-point counts (432, 437, 388, 429) and 866 stored offsets, not just the image.

![Constant and tapered pressure applied to painted relief](../pressure-study.png)

**Move automation:** the [face test](../tests/mcp-results.txt) moved five vertices and copied **60 bytes instead of 23,064** for its position backup. At the finest level, the tool now selects from the original surface before copying. Backup and comparison are O(S) for S selected points, rather than O(P) for the whole part. Finding those points still scans the part for ordinary Move; this is not a total memory or runtime measurement. Coarse editing still backs up the channel for detail propagation.

**Mid-stroke resizing and pen input.** A shrinking radius used to leave more distance in the brush accumulator than the new dab spacing. This could place dabs behind the cursor or trigger an invalid pick while stationary. ClayMaker now preserves the fraction traveled: 12 of 14 px becomes 3 of 3.5 px, so the next dab lands 0.5 px ahead. In the [16-sample pen regression](../test.js), cursor updates fell from 16 to **one per batch** on both layouts. Geometry still processes each sample, including out-and-back motion. This is a count of UI updates, not a latency estimate or a physical tablet test.

**Choose paint without relying on color alone.** Swatches have names and hex values. Tab into Paint colors, browse with arrows, jump to the ends with Home/End, then press Enter or Space to select. A check mark identifies the active swatch separately from keyboard focus. Larger controls also enlarges the swatches.

**Change a pull’s direction.** With Move selected and the canvas focused, **R** cycles Free → Depth → Horizontal → Vertical → Surface normal. **Shift + R** steps back. During a keyboard pull the direction changes immediately, using the original surface normal rather than the already deformed surface. The [regression](../test.js) switches through all five constraints and checks that returning to the original direction restores every coordinate. A separate test caught a trackpad bug: 19 pixels of Alt-wheel travel before pen contact plus one after cancellation changed strength. Contact now clears the fractional wheel adjustment, even if the pen lifts in less than 400 ms.

**Fine-tune a pull without starting over.** Choose Move, focus the canvas and press Enter over the surface. Pull with an arrow key. Press **Q** for precision travel (25% by default) and again for full travel. Each switch recalculates from the original contact, so toggling back restores the same shape. Use Alt + arrows for one-pixel steps. Enter commits, Escape cancels. Mouse, pen and touch users can select the Precision button before contact. The shortcut respects the single-key shortcuts setting.

**Fast strokes and sparse pointer events.** An 8 px Mask brush moving 201 px at 2 px spacing used to sample just 24 times in one event. It now samples **100** times, carries the remaining pixel, and produces the same mask values as three 67 px events. The [regression](../test.js) also sends a 601 px jump, checks the 128-sample limit and verifies that the next dab lands on the original spacing grid. Very long jumps still skip dabs. Processing more of a fast path can cost more CPU; this fixes coverage rather than guaranteeing lower latency. The test uses simulated pen events, not physical tablet hardware.

**Steadier lines without leaving the canvas.** With canvas focus, Alt + comma reduces the stabilizer and Alt + period increases it by 5 px. Add Shift for 1 px. During a keyboard stroke this changes the next stroke, not the current line. The status announces Off or the new distance. The labeled slider and fine buttons work without shortcuts.

**Keyboard brush shaping.** Focus the canvas and use **Alt + [ / ]** for Move core or Layer height (5 percentage points; add Shift for 1). During a keyboard Move, pull with arrows and adjust core without moving the cursor. Return to the original core for an exact retrace. Layer height applies on the next stroke so the current ridge keeps its ceiling. The live status announces deferred changes.

**Adjust without leaving the canvas.** Between strokes, Shift + wheel changes radius and Alt + wheel changes strength. **Shift + Alt + wheel** changes Move core or Layer height without resizing the brush. Reversing at a slider limit no longer has to overcome leftover scroll. Scroll up to increase. Fine trackpad movement accumulates within a gesture and resets after a 400 ms pause; Shift-scroll events reported horizontally also work. Plain scrolling still zooms at the cursor. During a stroke the wheel does nothing, so a stray scroll cannot change the brush or camera. Use the sliders or keyboard shortcuts if the OS intercepts a modifier.

**Fast pen turns:** a single historical sample used to disappear when a pen moved away and returned within one dispatched event. Standard and Clay now test the excursion and the final pointer position. The batch shares a viewport measurement and normal refresh.

**Mask safety:** a Ctrl-background gesture that travels beyond the tap threshold and returns must not clear protection. The browser regression covers both one historical sample and multiple coalesced samples. Stabilized freehand motion also uses a normalized displacement directly instead of converting the direction back through sine and cosine.

**Keyboard sculpting fix:** Home/End during a freehand stroke now sets the starting pressure of the next segment immediately. Previously it interpolated from the old pressure even after you had changed it while stationary. The regression checks the stored force and verifies that changing it alone deposits no clay.

**Pinch with an inverted pen:** the eraser end spreads vertices apart instead of panning. Use Reverse for the same effect with a mouse, touch or keyboard. The live input test checks outward movement and exact cancellation.

**Crease with an inverted pen:** the eraser tip now raises a ridge instead of panning. The browser regression checks for positive displacement and exact cancellation. This is simulated pen input, not hardware certification.

**Arrow travel.** In Input & accessibility, choose 1–40 CSS pixels per arrow press (default 10). Try 2 for eyelid edits without holding a modifier, or 25 to cross a large model with fewer presses. Alt+arrows still move one pixel, including mid-stroke. This changes cursor travel, not dab spacing or orbit speed.

**Keyboard pressure.** With the canvas focused, Home lowers force and End raises it in 10-point increments (10–100%, initially 100%). Hold **Shift + Home/End** for one percentage point at a time. This works during a pull without moving the cursor. The status line announces the percentage. Change pressure before starting or mid-stroke. Freehand strokes deposit nothing while stationary. Anchored Move and Stamp now update the current preview immediately instead of requiring another arrow movement. A regression pulls with Move at 100%, presses Home to verify 90% displacement and End to restore it exactly. Pressure multiplies strength and does not change pen, mouse or touch input. The live test compares light and full dabs, adjusts force while drawing, then cancels. A second regression catches Escape after a mouse or pen drag leaving the keyboard cursor at the old start point. Enter now starts at the visible ring.

**Mouse or pen to keyboard:** with the viewport focused, hover over a point, then press Enter to sculpt there. Previously Enter could jump back to an old keyboard target. Desktop and compact tests compare the stroke center to the visible hit within `1e−6` working units and verify exact project restoration on Escape.

**Brush navigation:** with the viewport focused, Page Up / Page Down cycles through all 13 brushes, wraps at the ends and announces the tool and its position. Enter starts and ends a keyboard stroke. Quick Pan and Orbit gestures now include the release location even when the browser sends no intermediate move. Cancellation never applies that extra movement.

**Fine keyboard control:** `[` / `]` change brush radius by 5 px. Hold Shift (`{` / `}` on a US keyboard) for 1 px. Use comma / period for −5 / +5 percentage points of strength, or Shift (`<` / `>`) for one point. The status region announces the result without moving focus. Ctrl/Cmd+Z and redo now stay in editable text and number fields instead of undoing the sculpt while you rename a part.

Open **Input & access** in the top bar. Settings are saved locally when browser storage is available. Try larger controls, high contrast, or a left-handed layout. You can also turn off single-key shortcuts.

- **Stroke setups:** choose **Detail** for narrow, stabilized strokes, **Broad** for a gentle wide brush, or **Balanced** for the defaults. Select **Store** to replace **My setup** with your current radius, strength, stabilizer, falloff, Move core and Layer height. Choose **My setup** to restore them without switching tools or colors. Built-ins and older four-value saves leave core and height alone. It stays in this browser when local storage is available.
- **Precise adjustments:** use **− / +** beside Radius, Strength and Stabilizer to adjust by one pixel or one percentage point without dragging. These buttons work in both the inspector and the Space menu.
- **Any input:** turn on **Reverse stroke** to carve with Standard, erase paint, or remove a brushed mask without holding a key. The setting stays on across compatible brushes; **Alt** temporarily flips it. Move, Smooth and Relax ignore it, and region masks have their own Subtract control.
- **Mouse or trackpad:** choose **Orbit** or **Pan** to drag anywhere, even over the model. Use **− / +** to zoom and **Draw** to return to the brush.
- **Live strength:** during a stroke, the white arc outside the brush shows strength multiplied by the pressure response. Half a circle means 50% input strength, before falloff and masks. It updates even when a pen changes pressure without moving.
- **Pen:** try **Light touch** for more strength at low pressure, **Firm** for a gentler stroke, or **Constant** to ignore pressure. Lower stroke spacing for denser marks. Closely spaced marks build up faster.
- **Touch:** pinch to zoom and drag with two fingers to pan. Adding a second finger cancels the first finger’s unfinished stroke. Enable **Finger input navigates only** to reserve sculpting for a pen or mouse.
- **Keyboard:** press **Tab** then **Enter** on the skip link to focus the canvas. Move with arrows (hold **Alt** for single pixels). Press **Enter** to start a stroke, move, then **Enter** to finish. **Escape** or leaving the canvas cancels an unfinished keyboard stroke. **Shift + arrows** orbit when idle; **+ / −** zoom.

![Input settings with larger controls, high contrast and a left-handed layout](../access.png)

## Recover a sculpt

Open **Drafts** and click a thumbnail to restore its geometry, subdivision levels, masks, and paint. Restoring a draft is undoable. The green dot means the last draft write finished, not that a project file was downloaded.

- Autosave keeps the **three most recently edited sculpts** in this browser. Opening another project or importing a model starts a new draft. The oldest draft is replaced when a fourth is saved.
- Turn off **Autosave edits** to use **Save current draft** manually. Turning it off leaves existing drafts in place. Delete removes a local draft, not your downloaded files.
- Drafts don’t include history, pins, camera, or studio settings. A different browser, moving the app, private browsing, or clearing browser storage can make drafts unavailable. **Save project** is still the way to keep a permanent copy.

![Local draft recovery with three recent sculpts](../drafts.png)

## Share a model sheet

Press **L** to open Studio and choose **Create model sheet**. Start with **Technical** for orthographic reference views or **Showcase** for angled views. Each dropdown matches a corner of the preview. Choose **Current** to include your working angle.

ClayMaker centers the active subdivision level in each tile at a shared scale. Paint, material, and lighting are included. Choose a dark, light, or transparent background and toggle labels before downloading. Your working camera stays in place.

![Model sheet preview with four views of a twisted column](../sheet.png)

## Protect the back of a thin surface

Turn on **Front faces only** in the brush panel. Start on a thin fin, ear or plate. Only vertices whose normals face the camera at the beginning of that stroke are eligible, including for symmetry copies. Rotate and start another stroke to work on the other side. The switch works with a pen, mouse, touch or keyboard and does not write a mask.

This is an orientation test, **not** an occlusion test. Two overlapping surfaces facing you can both be edited. Combine it with **Stay on part** to isolate one connected piece. Inverted face winding can make a surface appear protected. Region masks and whole-model actions have separate controls.

![Front faces only and Stay on part enabled together in the compact workspace](../front-only.png)

**Performance test:** open `tests/part-benchmark.html?duel&front&polish`. For 80 Polish dabs on a 2,802-point skull, a pre-existing protective back mask took **20.00 ms** versus **16.90 ms** with a frozen list of 1,400 front-facing points. Edge medians over seven runs after warmup. Both paths recalculated the same part normals and produced identical positions and normals. The second timing includes building the list once. Neither includes rendering, picking or history. Selection is linear in candidate points; a single dab may not recover that cost. Painting from a lower level also computes fine normals at stroke start.

## Polish raised areas without filling the grooves

Choose **Polish** beside Flatten, or press **Space** and select it from the palette. Start with low strength and a radius wide enough to cover the ridge and its surroundings. Each dab estimates a local plane from nearby positions and normals. Fully masked vertices do not contribute. Polish trims only points above that plane; **Reverse stroke** fills only the low side. Hold **Alt** to flip the mode temporarily. Use **Stay on part** near overlapping surfaces.

The active brush scrolls into view even on compact screens. The panel and footer distinguish **Trim peaks** from **Fill valleys**, so the current setting is visible without relying on color.

![Polish selected in the compact workspace with Stay on part enabled](../compact-polish.png)

**Reproduce the Polish benchmark:** open `tests/part-benchmark.html?duel&polish`. On the Dragon Duel skull, 80 dabs plus normals took **298.80 ms** scanning the whole masked assembly versus **15.50 ms** using cached part data. Both paths ended with identical positions and normals. These are seven-run Edge medians after warmup, excluding setup, picking, history and rendering. Fitting the plane is a linear pass over candidate vertices. The improvement comes from considering 2,802 points instead of 65,528, not a faster worst case on a single connected surface.

## Even out point spacing with Relax

**Keep an open rim from shrinking.** Select Move, Smooth or Relax and turn on **Pin borders**. Move can pull the interior of a sheet without shifting its rim, even with a wide Move core. Points on edges used by one triangle or more than two triangles stay fixed. Interior points still read those neighbors. The setting also applies when holding Shift to smooth. It does not protect a closed silhouette or a crease between two triangles. For those, use a mask.

[Regression fixture](../tests/exchange.html): four triangles surround an off-center interior point. Both brushes must move the center while keeping every border coordinate identical. A closed sphere has zero pinned points. [MCP verification](../tests/mcp.py) also checks an open triangle: zero points moved with all three pinned brushes, three with ordinary Smooth. Multi-center Crease now refreshes the edited component’s normals between dabs; the test requires identical project bytes for a two-center path and two individual strokes.

Choose **Relax** beside Smooth, or press **Space** and choose it from the brush palette. Use low strength over crowded points after a Move stroke. Turn on **Stay on part** when surfaces overlap. Relax removes the normal component of each smoothing displacement, so points move along the local tangent plane instead of directly flattening the surface. Repeated strokes can still change curved surfaces and open boundaries. It does not add vertices or remesh.

Relax uses the same pressure, strength, stabilization, masks and symmetry as other strokes. **Shift** temporarily switches to regular Smooth. With a pen, changing pressure without moving now sets the starting strength for the next segment without adding another dab.

![Relax brush on Woodland, with Stay on part enabled](../relax.png)

## Paint and sculpt one side of a fold

Turn on **Surface dabs** for Standard, Clay, Layer, Crease, Pinch, Flatten, Polish, Smooth, Relax, Paint or brush Mask. Each sampled contact starts a fresh search through linked vertices inside the brush. This differs from **Stay on part**, which restricts the entire stroke to its starting component. Combine both to prevent crossing onto another part as you drag. Move has its own Follow surface switch. Stamp, fills and region masks do not use Surface dabs.

![Two columns showing front and back of a folded strip. Ordinary Paint bleeds through on the left, Surface dabs leaves the back clean on the right.](../surface-paint.png)

**Reproduce the comparison:** [generate the folded OBJ and run the Paint job](workshops.md#connected-freehand-brushes). This is **one** connected 3,782-point strip. Top row: front, bottom: back. Left: ordinary Paint changed 1,745 vertices. Right: Surface dabs changed 959. The same five centers and pigment were used. A path through a bend inside the radius can still reach both sides. This is not an occlusion test.

**Performance:** [surface query benchmark](../tests/surface-benchmark.html), Edge without virtual time, median of seven alternating runs. On 65,538 vertices, 150 local queries with five radii visited 15,840 points. Recreating traversal scratch for each dab took **9.00 ms** versus **1.00 ms** reusing it. Both used cached adjacency and checked ownership. This compares two implementations of connected selection, not connected versus ordinary sculpting. Excludes picking, deformation, normals, GPU and rendering. [Complexity and exceptions](../SPEC.md#surface-dabs).

**Eight-way symmetry:** the same benchmark places eight seeds around the equator and cycles radii 0.05–0.09 for 150 queries. Scanning for every seed took **464.10 ms**, versus **20.10 ms** with lazy spatial buckets including setup. Both produced 114,000 visits with the same ordered vertex/owner checksum. This is a selection benchmark on stationary coordinates, not a frame-rate claim. Paint, brush Mask, Layer and Steady Standard/Clay can reuse the buckets. A single tap does not build them. Live-changing geometry still uses the scan.

**Keyboard fix:** brackets now resize a running freehand keyboard brush without depositing an extra dab. Fixed-radius strokes still defer the size change to the next stroke. Tests check the ring diameter and unchanged mask before further movement.

## Move one side of a fold

**Move → Follow surface** restricts a drag to points reachable along mesh edges inside the original brush radius. It defaults off. Unlike Stay on part, this can separate two sheets of the **same** connected piece. Try it on a bent sleeve, an ear or tightly spaced lips.

![Top view of one folded strip: original, ordinary Move pulling both sides, and Follow surface leaving the blue side straight](../connected-move.png)

**Live comparison:** [generate the strip and repeat these jobs](workshops.md#move-one-side-of-a-fold). This is one 3,782-point part, not two separate objects. Left: rest. Middle: regular Move changed **1,217 points**. Right: Follow surface changed **657**, leaving the other 560 alone. Same radius, strength, anchor, core and displacement. Each render is framed independently. The exchange suite also checks a tiny fold with exact expected vertex IDs, a larger radius that reaches the bridge, an excluded contact and overlapping mirrors. The MCP suite checks six versus three changed vertices on a separate folded OBJ.

The picked triangle anchors the main stroke. Mirrors, radial copies and automation use the nearest eligible point to each center. A path through the fold inside the radius can still reach both sides. Masks reduce movement but do not block traversal. With Edge distance off, the filter uses ordinary radial falloff. Adjacency is cached per topology; reachability and falloff are frozen per drag. See [implementation bounds](../SPEC.md#connected-move).

### When the brush reaches around a bend

Enable **Move → Follow surface → Edge distance** to measure reach and falloff along triangle edges. This uses the shortest path on the mesh graph, not an exact geodesic across triangle interiors. On sparse or directionally triangulated meshes, expect a more angular footprint. Turn it off for a smoother radial pull.

![Same wide pull: straight-line falloff bends both sheets; edge distance limits the pull on the upper sheet](../edge-move.png)

[Repeat this wide-radius test](workshops.md#edge-distance). Both jobs have Follow surface on. The radius now reaches the bridge, so ordinary connected Move changes **3,288 points**. Edge distance changes **1,663**. Some blue vertices near the bridge still move. This is reduced reach, not collision prevention. The exchange suite independently computes shortest paths by repeated edge relaxation on a mirrored curved cage, checks every selected ID and compares path lengths and owner costs within `1e−10`. The heap is used only at contact; repeated samples reuse the selection and weights.

**Keyboard feedback fix:** comma/period now adjust strength during freehand keyboard sculpting without an extra dab. Shift gives one-point steps. The live regression compares the entire position buffer before and after a stationary adjustment. While aiming, the strength arc now follows comma/period changes while aiming, without waiting for another arrow key. The live input test checks the drawn force against keyboard pressure × strength.

## Move a broad form without pinching the center

Choose **Move → Move core**. At 0% the original soft pull is unchanged. At 50%, points inside half the brush radius travel together; the outer half blends into the surrounding surface. Try 30–50% for a jaw or cheek, 70–80% for a blocky projection. Larger cores leave less room for stretching. Pressure, masks, symmetry seams and locks still apply. This is not a physics or collision solver.

![Right profile of three identical spheres after one Move stroke, core off, 50% and 80%](../move-core.png)

**Reproduce:** run the [Move core recipe](workshops.md#move-core) with `core` 0, 0.5 and 0.8. Each changed the same 2,117 points. Only the spatial weights changed. For a keyboard stroke, Enter starts, arrows pull, Home/End adjust pressure and Escape cancels. Brackets can now queue a radius for the next keyboard Move, Layer or Steady stroke without misrepresenting the frozen footprint. The status line announces the deferred change.

## Move straight without holding a key

**Move → Surface normal** lifts a patch along the direction the surface faces at contact. Drag up to pull, down to push. A sloping cheek moves both outward and sideways. Sideways hand drift is ignored. The initial triangle’s interpolated normal is normalized once and held through the stroke; a zero-length normal falls back to the camera direction. Pressure, Precision, symmetry and keyboard movement still work. Check the profile before committing, especially on imported meshes with reversed normals.

**Move → Depth** pulls the surface toward you on an upward drag and pushes it away on a downward drag. Horizontal jitter does nothing. Try the front view, use Precision at 25% travel, then check the silhouette from the side. On the focused canvas press Enter, use ↑ or ↓, and finish with Enter or cancel with Escape. Depth follows the camera, not the vertex normal.

Choose **Move** and set **Drag direction** to **Horizontal** or **Vertical**. The brush ignores motion across the chosen direction, which helps with touch drift or an unsteady pointer. The constraint follows the screen, not a fixed model axis. It also works with keyboard strokes and symmetry. Choose **Free** to unlock it.

Turn on **Precision** to reduce Move travel without changing the brush strength. In Input & accessibility, choose **Precision Move travel** from 5–75% (default 25%). Try 12% for eyelid corrections, or 60% if a long drag is uncomfortable. The button and status show your setting. The keyboard test switches a live pull to 12% and back, requiring the exact original displacement after switching back.

![Precision Move with vertical lock and mirrored editing](../precision.png)

## Raise a ridge without building a lump

Select **Layer** or press **B**. Drag over the same spot several times without lifting. Each point keeps the strongest brush influence from that stroke instead of adding every pass. This makes it easier to trace a shape slowly or correct a shaky line.

- **Height** sets the maximum displacement as a fraction of the brush radius. Use the slider or **− / +** buttons. Strength, pressure, falloff and masks reduce the result.
- Use **Reverse stroke** to carve. Lift and start a new stroke to build up another pass. Each stroke is one undo step.
- This brush edits geometry. It does **not** create separately editable sculpt layers.

![Layer brush creating two mirrored ridges at 35% height](../layer.png)

## Repeat a stroke

Open **Symmetry** in the Sculpt panel or press **Space** over the viewport. Choose **Mirror** to combine X, Y, and Z reflections, or **Radial** to repeat a stroke 2–16 times around a single axis. Choose **Off** to work on one area.

Try **Front → Radial → Z** with eight repeats. Draw one curved line with Clay, then use Crease to cut a groove down the center. The orange dots show the projected centers of the other brushes. Each stroke is one undo step, and overlapping copies don’t build up extra strength.

![Eight radial copies of a curved stroke with guide dots](../symmetry.png)

## Edit one connected part

### Solo: sculpt a hidden piece without changing the mask

Open **Ink Dancer → I → Part 217 → Solo part 217**. Press **W** to see the gold fitting’s 34 vertices and 64 triangles. Solo hides the other 277 components, frames the selection and puts keyboard focus on the canvas with Standard active. Orbit around the piece, or press **F** to reframe it. Press **Escape** during a stroke to cancel it. Press Escape again or **Exit Solo** to restore the assembly and previous camera.

![Ink Dancer brush fitting isolated in Solo with wireframe and the exit control](../solo.png)

- **Scope:** Solo is a temporary view, not a mask or a project edit. Picking, brush symmetry, region masks, mask filters and paint fills use the selected component. Same-topology stroke undo stays in Solo. Changing the part, changing levels, opening Animate or starting a transform leaves Solo. Use Transform part for a component-specific pose.
- **Saving:** project and ordinary geometry exports still include the entire assembly. Use **Save part** for an individual mesh. Viewport PNGs and four-view sheets show just the visible piece.
- **Cost:** after component caching, the triangle index buffer and picking bounds use only selected faces. Rebuilding the projected pick index takes O(selected points + selected faces), with a worst-case linear scan of selected faces per query. Camera orbit uses a cached pivot. The shared full-size vertex arrays, undo snapshots and some GPU uploads still scale with the complete sculpt.
- **Regression:** [two overlapping plates](../test.js) test picking the hidden back surface, multi-level fill and mask filters. A separate thin shell checks mirrored box selection, paint and Steady deformation with Stay on part disabled. An initial resize test moved an off-center fitting partly offscreen; pan now scales with viewport size.

### Find, name and frame a part

![Ink Dancer with the parts browser filtered to brush components](../browse-parts.png)

1. Open Ink Dancer, press **I** and expand **Browse parts**. Search for `Brush`, `Head` or `pendant`. Search ignores case and matches part number, custom name or the joint bound to the component’s first vertex.
2. Pick a row with the pointer or keyboard. This updates the part number without applying a mask. **Frame selected** keeps your current viewing angle. **F** returns to the whole sculpt. Framing does not hide neighboring surfaces.
3. Type a name, then press Enter or **Rename**. Leave it blank to restore the automatic label. Undo, project save, subdivision and editable extraction keep labels; a duplicate starts with its source label. Plain geometry exports do not store them.

The list shows up to 100 matches; narrow the query or use the numeric selector for any part. After component discovery, the browser builds its labels in one pass over parts and binding runs. Each filter scans the cached labels, not the mesh, and renders at most 100 options.

Press **I** or choose **Mask → Island**. Select **Add mask**, **Remove mask** or **Edit only**. Edit only replaces the existing mask and protects every other part. Switch back to a sculpting brush to work on the unmasked geometry.

- Tap a surface, or focus the canvas and press **Enter** once. Release outside the part to cancel. Only the frontmost hit is selected, even with symmetry enabled.
- For a hidden part or a small target, choose a number with **− / +** or type it, then select **Apply to part**. Numbering follows vertex order, not object names.
- Parts are connected by shared vertex indices. Touching surfaces with separate indices remain independent. This is one mesh with masks, not a stack of separate objects. Each change covers all subdivision levels and is undoable.

**Try it:** from the starting sphere, press **I → Open example → Apply to part**. The Woodland example has 11 parts. Only its cap is editable; the stem and nine spots are protected. Undo twice to return to the sphere.

### Sculpt without touching neighboring pieces

Turn on **Stay on part** in the brush settings. Start a stroke on a spot and even a large brush won't edit the cap underneath. Drawing strokes pause when the cursor crosses onto a different piece and resume on the starting piece. Lift and start on the cap to work there next. Move and Stamp stay anchored at their initial hit. The lock follows the first hit of each stroke, including symmetry copies, without adding a mask. Existing masks still protect the surface. This works with pointing devices and keyboard strokes. It does not separate folded surfaces on the same connected piece, or constrain whole-model actions such as Fill.

### Duplicate or remove a connected part

Press **I** and set **On selection → Select only**. Tap a surface, press **Enter** over it on the canvas, or choose its number. Select only leaves masks and history untouched.

- Choose a direction and press **Duplicate part**. The new part becomes the numbered selection, and **Stay on part** turns on. Switch to a sculpt brush to edit it. The copy inherits the original’s masks, paint and fine detail, so unmask it first if needed.
- Directions follow the model axes in front view. Copies move 110% of their finest-level extent along that axis (at least 0.1 internal units). This separates the copy from its source but does not check for collisions with other parts. The view reframes; depth copies open in side view.
- **Remove part** deletes just that connected component. The last part cannot be removed. Copying is disabled if it would exceed the point or triangle limit. Each edit takes one undo step. Part numbers can change after removal.

**Try it:** open Woodland, enter part **3**, choose **Up · +Y**, then **Duplicate part 3**. This creates spot 12 without changing the cap.

![Woodland with a duplicated spot and the numbered part controls](../parts.png)

### Save one part without changing the model

Press **I** and choose a part number. Under **Export part**, choose a format and press **Save part**. You don't need to apply a mask first. Saving leaves the assembly open and does not add an undo step.

- **Project · .clay.obj** keeps all subdivision levels, active level, mask and paint. Ordinary OBJ readers see the finest geometry.
- **OBJ, OFF, STL, PLY or GLB** use the active level and the same format rules as whole-model export. All six options keep the part in its original coordinate system. The format menu comes from `geometryWriters` in `app.js`.

![Woodland with the cap selected for separate project export](../part-export.png)

## Protect part of a sculpt

![Mirrored mask stroke with the white strength arc at 45%](../force.png)

Press **M** and choose Brush, Box, Ellipse, or Lasso. With a shape selected, drag anywhere in the viewport. Release to apply the mask across all subdivision levels, or press **Esc** to cancel. **Shift-drag** orbits while a shape is active.

- Choose **Add** or **Subtract**. Hold **Alt** to reverse it for one selection.
- **Through mesh** includes the back of the model. **Front-facing only** checks surface direction, not occlusion: hidden surfaces facing you can still be selected.
- Region masks use the same mirror or radial settings as brushes and paint. **V** hides the shading without removing protection. Use **Blur** to soften a hard edge.

![Freehand mask selection and depth controls](../regions.png)

## Stamp a detail

Press **A** and pick a pattern. Click to stamp at the current radius or drag out from the center to size and rotate the preview. Release to apply it as one undo step, or press **Esc** to cancel.

- **Relief** raises the surface. Hold **Alt** as you start to carve instead.
- **Paint** uses the selected color. **Mask** protects the stamped area. Alt erases paint or subtracts from the mask.
- **Load image** accepts PNG, JPEG, or WebP up to 8 MB. Use a square image: white applies the most strength, black or transparent pixels apply none. The pattern is clipped to a circle.

For finer details, subdivide first. Projects keep the stamped result, not the original image or an editable stamp layer.

![Bloom and Rings stamps on a slate sphere](../stamps.png)

## Paint a sculpt

Press **P**, pick a swatch or click the color bar for a custom color, then drag on the mesh. Hold **Alt** to erase. **Fill** and **Clear** affect all unmasked vertices, restricted to the visible component in Solo. **Ctrl+Z** undoes a stroke or fill.

Paint lives on vertices, not a texture. No UVs are needed. Subdivide before painting small details. A stroke affects points across the subdivision stack, so step up to the highest level to inspect the result.

![Paint workspace with Detail stroke settings and color export options](../color.png)

The project stores paint in OBJ comments. Regular OBJ readers see geometry only. **Export color OBJ** blends paint with the current base material and writes the resulting RGB without lighting or masks. ClayMaker can import those colors again, but they’ll be opaque.

![Paint palette and a patterned sphere](../paint.png)

## Move, rotate, or resize

**Work on one connected part:** press **I**, choose **Select only**, then tap the part, press Enter over it or enter its number. Choose **Transform part**. The panel says **Part N only**. Use Position and Deform together, then Apply once. Cancel or Escape restores the original. Other parts stay in place even if unmasked. A fully masked part must be unmasked first.

**Fine steps without dragging:** choose a Move, Rotate or Scale axis under **Fine steps**. Press **−** or **+** to adjust by 0.01 working units, 1° or one percentage point. The control follows the last slider or movement handle you use. Linked scale changes all three axes. These controls also work in the regular whole-mesh Transform panel.

![Transforming just the third part of Woodland using fine Y steps](../part-pose.png)

Press **T**. Drag a colored axis to move the mesh, or use the sliders for each axis. Orbit to reveal an axis pointing toward the camera. Switch **Linked** to **Independent** to change just one dimension. Double-click a slider to reset it.

Mask areas you want to protect before opening Transform. A partial mask blends the change. Choose **Unmasked center** to rotate around the editable points, or **Local origin** to rotate around the workspace origin. Transforms use local coordinates, not brush symmetry.

**Apply** updates every subdivision level in one undo step. **Cancel** restores the original mesh and view.

![Transform workspace with axis handles and independent scaling](../transform.png)

## Twist, taper, bulge, or bend

Press **G**, choose an axis, then try **Twist**, **Vase**, **Arch**, or **Waist**. Each preset sets four sliders you can adjust individually. For a twisted column, start with a tall box, choose Y, then set Twist to 150°, Bulge to −23%, and Bend to 35°.

Deform runs before Position. Switch between the tabs to combine the two, then **Apply** once. Both respect masks and update all subdivision levels. A tight bend can fold the inside of the mesh; reduce Bend or Bulge if you see a warning.

![Deform controls and a twisted box](../deform.png)

## Try a different direction

Open **History** and drag the slider or select an edit to revisit it. ClayMaker keeps up to 32 undo steps. Editing from an earlier step replaces the later steps.

Before experimenting, give the current version a name and click **Pin**. You can pin up to five versions, including their masks and subdivision levels. Click a pin to restore it. That restoration is itself undoable.

### Mix pinned shapes

Pin a version before sculpting. After a stroke, use **J → Mix** beside the pin to blend back toward it without restoring the pin’s paint, mask, rig or camera. At 35% an unmasked point retains 65% of the new stroke. The mix respects current locks and masks across all subdivision levels. Escape cancels; Apply creates one undo step. The pin remains available. Opening a mix exits Solo.

![Mixing a nose study back toward its pinned shape](../shape-mix.png)

The two versions need identical indexed triangles at every level. ClayMaker cannot tell whether matching indices have the same artistic meaning. Use versions of the same sculpt, not unrelated models with similar topology. **Apply mix** commits geometry once; **Keep as layer** retains the offset for later adjustment. [Automation](../tools/README.md) supports the same operation between workspace files.

**Performance:** [the benchmark](../tests/mix-benchmark.html) changes 813 of 65,538 points and evaluates 100 slider positions. In Edge the seven-run medians were **62.20 ms** scanning the whole mesh vs **1.20 ms** using the changed points, including **0.30 ms** setup. Final positions matched exactly. The kernel excludes normals, snapshots, rendering and GPU uploads. Setup checks O(V + F) data in the worst case, skipping shared face arrays. Each slider evaluation costs O(S) for S eligible differing points, up to O(V). The viewport separately refreshes affected normals, with a full fallback for broad changes.

### Persistent sculpt layers

**Compare and continue.** In History, **Hide** subtracts one layer’s contribution. **Show** restores its saved strength, even after reopening a `.clay.obj`. Other sliders stay untouched. Ordinary exports reflect the visible surface. **Flatten layers discards hidden contributions**, so save a layered master first.

Select a visible 100% layer → **Resume recording** to continue it without creating another slider. Earlier layers stay in place. Finish with **Stop recording** or Escape between strokes. If the button is missing, apply 100% first and reopen the layer. Unlock affected parts before changing visibility or recording.

![Ink Dancer with Nose hidden and Cheek available for continued sculpting](../layer-visibility.png)

**Reproduce the live check:** open `index.html?test#figure`. The test hides a 62.5% facial layer, checks focus and the underlying surface, saves and reopens it, restores the exact percentage and compares every coordinate within `1e−6`. It undoes both visibility actions, resumes a full-strength study and undoes that stroke. The [exchange tests](../tests/exchange.html) also check that resuming the first of two layers leaves the second untouched. Visibility evaluates only the layer’s stored offsets, but undo still copies the mesh and normal patch discovery scans faces.

**Record directly:** choose a geometry brush, press **J → Record next stroke**, then sculpt. The canvas receives keyboard focus. One changed stroke creates one adjustable 100% layer. Choose its name in History to fade it. Mask and Paint do not create geometry layers. Escape cancels; Undo removes the stroke and slider together. For a longer study, choose **Record multiple strokes** or use MCP `recordLayer`.

**Try a two-stroke study.** In Ink Dancer, frame the face and choose Standard. Open History → Record multiple strokes. Add a light stroke to each cheek, then Stop recording. Select **Study · 1**, type **Cheek contours**, preview at 45% and Apply. One slider adjusts both strokes. Undo backs out one edit at a time. Mask and paint changes remain separate.

![Two strokes previewed as one named layer on Ink Dancer](../record-series.png)

**Live regression:** the [figure test](../tests/figure.js) records two overlapping strokes, saves and reopens the evaluated shape, checks every position at zero strength, renames the layer, then verifies both earlier states by exact project comparison. Opening an MCP layer at 62.5% used to round its preview to 63%; opening or renaming now preserves the original value. Only moving the slider selects a whole percent.

The recording merge walks two ordered lists once, O(A + B) for A existing and B incoming offsets, without sorting or changing the undo snapshot. Exact cancellations drop out. This is per stroke, not constant time across a growing session; validating the layer stack and capturing the stroke still cost time.

![Recorded Standard stroke previewed at 60% on Ink Dancer](../record-stroke.png)

**What the live test does:** `index.html?test#figure` records a stroke on the face, reopens the project, fades the layer to zero and checks every coordinate against the original within `1e−6`. It also checks keyboard focus, undo, cancellation and graduated enamel on both animated pendants. This uses the application handlers and actual mesh, not the screenshot.

**Cost:** direct recording reuses the stroke snapshot. On the finest cage it compares the eligible points (S), or all V for an unrestricted stroke. Coarse strokes compare all V after propagation. Including validation of D stored entries this is O(S + D) or O(V + D), with four numbers stored per changed point. This excludes normal updates, the existing undo snapshot and drawing.

**Try it on the figurine.** Pin the current face as “Original nose”, sculpt a small change, then choose **Mix → 35% → Keep as layer**. Use **History → Sculpt layers** to change the amount again. The layer points *toward the pin*: 0% keeps the new nose, 100% brings back the original wherever protection allowed. To make the new stroke the positive direction, pin the finished stroke instead, undo the stroke and mix toward that pin. See the [artist guide](../guide.html).

![Adjusting a saved nose layer from 35% to 60%](../sculpt-layers.png)

- Store up to **eight named layers** with **32,000 changed-point entries total** in `.clay.obj`. Repeated edits to the same point on separate layers count separately. The 32 MB project input limit still applies. A layer may be stored at zero strength.
- Capture respects current masks and locks. Later mask changes do not reweight the layer. If a layer touches a now-locked part, unlock it before adjusting. Changes are additive working-space XYZ offsets, not brushes replayed against a new surface. They do not rotate automatically after later transforms. Small Float32 rounding differences are possible.
- **Subdivide without flattening.** Each new edge point gets the mean of its two endpoint offsets, treating missing entries as zero. Opposing edits can cancel. A duplicate shares the original layer slider; removing a part drops its entries. Editable part projects keep the applicable layers. Empty layers disappear. Ordinary geometry and static GLB carry evaluated positions only. Animated GLB can include up to four animated layers.
- **Bake this layer** keeps the previewed strength and removes only that slider. At 0% this discards the offset. Undo restores the layer. **Flatten layers** bakes all sliders at once. Save a layered master first. The **Layer brush** is separate.
- **Cost and limits:** one reusable four-byte lookup per original vertex. For L layers, V original points, D stored entries and N new edges or output vertices, remapping costs O(V + D + LN) excluding mesh rebuilding. Over 32,000 entries? The operation stops before replacing the sculpt. Bake one layer and retry.
- **Live check:** the Ink Dancer test bakes a facial change at 70%, verifies focus and exact undo, extracts the editable face and subdivides it with its 17-joint rig intact. The [independent exchange run](../tests/interop-results.txt) follows four right-side offsets through two splits to 34 entries, then checks extraction, duplication, removal and posing with three OBJ readers. Only ClayMaker reconstructs the sliders.
- **Live verification:** [Ink Dancer](../tests/figure.js) saves a 35% layer, checks exact project reserialization, moves it to 100%, compares every position with the pinned face within `1e−6`, undoes, flattens and checks the rig. [Exchange regressions](../tests/exchange.html) check two independent layers, partial protection, locked edits and five malformed records. Updating a layer scans its S recorded points in O(S) after lock lookup; the UI still takes a preview snapshot and updates shading.
- **External proof:** the [generated fixture](../tests/interop.js) stores `Lift · 高` at 50% on an offset quad. Assimp, Three.js and Babylon.js read the evaluated project geometry. Assimp reported zero maximum coordinate error. ClayMaker reopened the 328-byte project and returned the plane to its original height at 0%. This is part of the existing generated suite, not another downloaded model. [Raw log](../tests/interop-results.txt).

**Pins and history stay in this tab only.** To keep a version, restore it and save it as a separate project.

![History panel with a sculpted floral relief and two pinned versions](../history.png)

<details>
<summary>More sculpting tips</summary>

Choose **＋ New** for a sphere, box, cylinder, capsule, or torus. Adjust proportions and starting level in the preview. Escape cancels. Creating a sculpt replaces the current mesh in one undoable step.

Use Move for broad shapes, Clay for buildup, and Crease for narrow cuts. Pen pressure controls strength. Soft, Classic, and Firm change the brush edge. Increase Stabilizer to smooth jitter; the brush trails the pointer by the selected distance.

Work at a low subdivision level for proportions and a higher level for details. Subdivision splits triangles without smoothing. Large bends can distort fine details because their offsets don’t rotate with the surface.

Open **Studio** to try Classic, Side, Overhead, or Low key lighting. Adjust direction, tilt, fill, and highlights before downloading a PNG. Lighting and material choices affect the image, not the OBJ geometry.

![Studio lighting controls](../studio.png)
![Base-mesh preview](../builder.png)
![OBJ import review](../import.png)

</details>

## Development

ClayMaker edits one mesh at a time. It does not yet support native ZBrush projects, remeshing, layers that add or delete geometry independently, or UV texture painting. See the [product specification](../SPEC.md) for planned features and parity goals.

### Development and performance checks

Use a failing test first for changed behavior, then implement and refactor with the suite green. Run `python tests/browser.py` for both workspace sizes and the exchange tests offline (same browser argument as above). Open `index.html?test` in a separate tab for workspace regressions and [tests/exchange.html](../tests/exchange.html) for binary STL and PLY layout, source coordinates and brush math. Both titles should change to `PASS`. The workspace tests modify the mesh in that tab. Register geometry readers in `meshReaders` and writers in `geometryWriters` in `app.js`; test the bytes and an independent reader before claiming compatibility.

**Smooth regression benchmark:** [tests/smooth-benchmark.html](../tests/smooth-benchmark.html) times 40 broad dabs on 65,538 points. The new loop reads each neighbor index once for XYZ rather than three times. Edge medians over seven runs after warmup: **113.30 ms** with `mesh.js` from `1a34718` versus **89.70 ms** now. For the baseline, put that earlier `mesh.js` alongside a temporary `tests/` folder containing the same benchmark. Both runs matched the scalar reference at every final coordinate. This excludes normal reconstruction, picking and rendering.

Smooth and Relax cache triangle neighbors per topology. With **V** vertices, **F** triangles and **S** symmetry copies, setup costs O(V + F) time and space. A warm dab scans vertices and visits only the selected neighbors: O(V × S + selected neighbor entries). It still has a full-mesh worst case. Binary STL writing is O(F) with exactly 84 + 50 × F output bytes. Reading and welding takes expected O(F) time with a coordinate map and O(V + F) storage. These bounds apply to those operations, not the entire app.

**Repeated brush queries.** Paint, Mask and frozen-surface brush grids now use integer keys for ordinary cells instead of formatting coordinate strings. Distant cells keep distinct string keys. Extreme coordinates fall back to scanning rather than risk a cell counter that stops advancing. Expected build work and storage stay O(V); queries visit the requested cells and their candidate points, not necessarily only points inside the brush.

**Dense detail strokes.** On ≥65,536 eligible points with an initial brush radius ≤0.125 working units, stationary grids use cells 1/32 unit wide instead of 1/8. Broad strokes start with the coarser grid. A stroke keeps its cell width; if the brush grows too large, the query falls back to scanning. This trades more buckets for fewer false hits, not a better worst-case bound.

[Grid benchmark](../tests/grid-benchmark.html): 240 mirrored queries on Full Glance (131,148 points) went from 3,515,443 to 1,259,704 candidate visits (−64%). The candidate list intentionally differs, so the [stroke benchmark](../tests/detail-benchmark.html) also checks every output value against a full scan. Both brushes used 120 mirrored dabs at radius 0.035 and strength 0.08.

| CPU work including grid build | [9521a47](https://github.com/pensiveparrot/claymaker/commit/9521a47) | Finer grid | Changed entries matching full scan |
|---|---:|---:|---:|
| Paint | 31.10 ms | 20.60 ms | 17,302 RGBA bytes |
| Mask | 24.00 ms | 15.10 ms | 7,141 Float32 values |

Open `tests/detail-benchmark.html` locally in Chromium without virtual time. Copy that page into the baseline checkout to compare. Median of seven after one warmup in Chromium Headless Shell 1260; snapshot creation, reference scan, equality checks, GPU and display latency excluded. Timings vary by device and footprint.

**Project reopening.** The decoder reads records without keeping a separate array of every line. It checks OBJ faces directly against replayed topology in a second pass, avoiding a second list of 426,516 corner indices on Dense Bow. Time remains linear in input length plus project reconstruction. The input string, metadata and mesh still occupy memory. [Benchmark](../tests/decode-benchmark.html): on the same 10,886,675-byte Dense Bow project, median of seven decodes after one warmup in Chromium Headless Shell 1260 fell from **102.40 ms to 81.20 ms**. Every result re-encoded exactly. Disk I/O, re-encoding and GPU setup were not timed. Copy the benchmark into `tests` at [17a9db0](https://github.com/pensiveparrot/claymaker/commit/17a9db0) for the baseline.

**Subdivision benchmark.** [Run locally](../tests/subdivide-benchmark.html) without a virtual clock. Chromium Headless Shell build 1260, median of seven batches of ten splits, before ([69abcec](https://github.com/pensiveparrot/claymaker/commit/69abcec)) → now: sphere **127.20 → 55.40 ms**; first Bow face refinement **92.00 → 33.00 ms**. To repeat the baseline, copy the benchmark into the old checkout’s `tests` directory. Both runs produced matching lengths and FNV-1a checksums (`bf798ca` and `2600e51`). Encoding and rendering are outside the timer. These timings are not a frame rate.

Triangle output now goes straight into an exact-size typed array. A shared-edge map determines the final point count before position and weight allocation. Expected geometric work remains O(V + F), plus layer and rig remapping. Capacity checks use the worst-case three new points per triangle when safe; otherwise count distinct edges once per immutable topology and selection and reuse the count. More capacity still costs memory, especially with undo history, previews and animation.

**Small strokes on large parts.** Stay on part used to recalculate shading for an entire component at every Move sample. On Full Turn’s face (part 87), the [cheek benchmark](../tests/face-benchmark.html) selects 127 points. The new path includes their immediate neighbors and recalculates **174 normals instead of 7,682**. Both paths matched a full Float32 normal rebuild at the end of every run.

| CPU work, Chromium Headless Shell 1260 | Whole face | Local neighborhood |
|---|---:|---:|
| 120 position edits and shading updates, median of seven warm runs | 29.90 ms | 1.30 ms |
| Normals per update | 7,682 | 174 |

Open `tests/face-benchmark.html` locally without virtual time. First local patch setup took **3.70 ms** separately. A fresh part-only index stored **863,356 bytes** of typed arrays versus **4,738,492** for an assembly-wide index. This is not total memory, GPU time or pointer latency. Small freehand strokes on large components share this index. Large edits can rebuild the component instead. The [browser regression](../tests/figure.js) also verifies actual 8 px Move pulls with simulated mouse, touch and pen, plus a Standard stroke and cancellation on the subdivided figure.

**Starting a small Move.** Previously, building the normal update region scanned every triangle twice, even for a tiny selection. Small fixed regions now reuse the same vertex-to-face index as freehand strokes. Open [the benchmark](../tests/patch-benchmark.html) locally without a virtual clock. It compares 100 changing footprints on a 65,538-point sphere (12,572 selected point visits). It checks identical affected vertex sets, upload spans and Float32 normals against a full rebuild before timing.

- Chromium Headless Shell build 1260, median of seven runs: **111.00 ms** for 100 scan-based region builds versus **5.00 ms** with the index warm. First indexed build alone: **12.90 ms** including setup.
- The index costs O(V + F) time and `4 × (V + 1 + 3F)` retained bytes, shared per immutable topology. For at least 4,096 vertices and fewer than V/24 selected, warm setup visits the selected points and their incident corners, with expected constant-time set insertion. Normal evaluation still visits the incident corners of the expanded region. Large selections use the prior scan or full rebuild.
- These timings exclude picking, Move selection, displacement, undo, GPU transfer and rendering. A first tap can cost more than scanning. This is not a frame rate or a claim about multi-million-polygon scenes.

**Local Move history.** The [browser test](../test.js) pulls a 16,386-point sphere, checks the saved arrays, changes subdivision level, and compares serialized projects after Undo and Redo. A full position backup was 196,632 bytes. The new desktop pull stores **4,880 bytes** (305 points); compact stores **9,808** (613 points). [Raw output](../tests/browser-results.txt). Each entry costs 4 bytes for the point ID and 12 for XYZ. On the finest level, backup, comparison and history swaps cost O(S) for S selected points. This does **not** make selection, normal setup, rendering or project saving O(S). Replaying a sparse entry now exchanges S triples rather than swapping one array reference. At ≥75% selection, on coarse levels or while recording a sculpt layer, Move retains a full channel instead. No frame-rate claim follows from these byte counts.

**Brush history memory.** A stroke previously copied positions, masks and paint on contact, even when painting one dot. It now copies only the channel the brush can change, and transfers that array between Undo and Redo. On the [16,386-point browser fixture](../tests/browser-results.txt), the retained channel data went from **327,720 bytes** to **65,544** for Mask or Paint (80% less) and **196,632** for geometry (40% less). This is still O(V) in finest-level vertices. The counts exclude metadata, runtime overhead and temporary brush buffers. History jumps transfer each channel by reference; final installation still rebuilds rendering state. Non-brush operations may still store full snapshots. The Dragon Duel test checks mixed brush history by undoing and redoing the sequence and comparing the serialized projects.

**Stroke completion.** A stationary Move used to compare every position before deciding not to add history. Release now compares only the frozen Move selection, or the eligible points of a scoped stroke. Worst-case comparison is O(S) for S eligible points, O(V) when unrestricted. The browser test intercepts a full-array comparison and checks history remains unchanged. This does not remove the channel backup, subdivision propagation or rendering costs.

**What changed after studying [SculptForge](https://github.com/islandmed/SculptForge) and the [InspirationTuts review](https://www.youtube.com/watch?v=Z7Ifb1XH560)?** The review emphasizes reliable brush behavior and high-density performance over feature counts. The repository describes a programmable brush workflow. Here the same Move kernel serves the canvas and structured AI jobs. Instead of testing mirror seams and radial-axis locks on every drag, ClayMaker records three permitted directions per point at contact. A stale stationary-pointer check also used to skip live core edits. [The regression](../tests/exchange.html) compares exact positions with an exhaustive evaluation across masks, zero pressure, three-axis mirrors, radial copies and centered contacts.

On the same Chromium headless shell (Playwright build 1260), the cached-weight case below took **36.30 ms before** ([4b91b3a](https://github.com/pensiveparrot/claymaker/commit/4b91b3a)) and **15.70 ms after**. The current recompute case took 35.60 ms. These are seven-run medians, not a frame-rate or million-polygon claim. The application still caps meshes at 65,538 points. The latest automated suites used this shell because local Edge returned empty output even on `about:blank`; pass the executable path to the Python test runners and set `CLAY_BROWSER` for MCP.

**Reference coverage:** reviewed the transcript and 92 storyboards at 10-second intervals for the critique, and 141 storyboards at 5-second intervals for the [gameplay showcase](https://www.youtube.com/watch?v=gXh8yhcbLrY). The latter show the alternate dark outfit around 4:15–5:00 and sweeping turquoise strokes during combat. These are sampled previews, not every decoded frame. The attached figurine, not a gameplay camera projection, guides the staff, bristles and pose.

**Move core benchmark (earlier Edge baseline):** open [tests/move-benchmark.html](../tests/move-benchmark.html) directly in a browser without virtual time. On a 65,538-point sphere with X symmetry, 300 drags of the same 4,859 selected points at 50% core took **63.70 ms recomputing weights vs 38.10 ms reusing them** (Edge, median of seven runs, alternating order). Final positions matched exactly. Both paths include selection and deformation; neither times normal updates, GPU uploads, undo or rendering. This measures arithmetic reuse, not a change in asymptotic complexity or a whole-app speedup.

**Move benchmark:** [tests/move-benchmark.html](../tests/move-benchmark.html) compares 100 mirrored drag samples on 65,538 vertices. All three paths cache the selection and include setup, deformation and normal recalculation. In Edge the median of seven runs was **389.70 ms** rebuilding all normals, **17.20 ms** updating affected normals and **14.60 ms** with local normals plus frozen symmetry ownership and falloff. Small differences can vary between runs. For N eligible points, S selected points and M symmetry copies, selection remains O(NM); each subsequent Move deformation goes from O(SM) to O(S + M), before normals. The current cache adds one owner byte, one axis byte and eight weight bytes per selected point plus the stamp centers. Changing falloff recalculates weights without another symmetry search. Dragging now reads original positions directly instead of restoring them in a separate pass. A regression caught changing symmetry during a stroke invalidating cached indices: Move now keeps the starting symmetry until release. Final positions and normals matched exactly. Picking, GPU uploads and rendering are not timed.

For K selected points, selection and neighborhood setup cost O(V × S + F) time and O(V + F) extra space. Subsequent samples cost O(K × S + A), where A counts affected vertices and their incident triangles. A brush covering most of the model falls back to a full normal update; the worst case remains O(V × S + F). GLB export takes O(V + F) time and space.

**Part transforms:** open [tests/pose-benchmark.html](../tests/pose-benchmark.html) locally. On one Woodland spot (1,026 of 29,718 points), 80 translation, rotation and scale previews including normals took **117.20 ms** with the rest masked versus **7.40 ms** for the part workspace. Each run ended with identical Float32 positions and normals. Edge medians of seven alternating runs after warmup. This excludes workspace creation, undo, UI and rendering. [pose.js](../pose.js) gathers all levels of the part once, then writes back only its vertices. Each preview costs O(part vertices + active part faces); opening and committing still involve whole-mesh work.

**Surface picking:** [tests/pick-benchmark.html](../tests/pick-benchmark.html) compares the existing 64-triangle bounds with a second level grouping 16 blocks. For 3,000 warm queries on a 131,072-triangle sphere, Edge medians over seven runs were **22.20 ms vs 4.90 ms**. Both paths returned identical depths and misses. The offline suite also compares hit vertices with and without displacement padding. Projection setup is O(V + F); overlapping bounds can still require O(F) per query. This measures picking only, not camera changes or whole strokes.

**Stay on part:** open [tests/part-benchmark.html](../tests/part-benchmark.html) locally. On Woodland’s first spot (1,026 of 29,718 vertices), 80 Standard dabs plus normal updates took **106.20 ms** using a full scan with the rest masked versus **6.20 ms** using the cached part. Positions and normals matched exactly after every run. Edge median of seven runs after warmup; excludes topology setup, picking, history and rendering. Building the part lists costs O(V + F) time and space per level. With one brush center, this kernel then visits O(vertices + faces in the part) per dab. For one large connected mesh the worst case remains linear in the whole mesh. This is not an end-to-end frame rate measurement.

**Mask filters:** [tests/filter-benchmark.html](../tests/filter-benchmark.html) times ten cycles of Grow, Blur and Shrink on 65,538 points. Median of seven runs in Edge: **229.90 ms** traversing triangle edges vs **31.10 ms** with cached neighbors. Final weights matched exactly. This measures repeated filtering after setup, not history snapshots or rendering. Each pass remains O(V + F), but reuses scratch storage. Island discovery also costs O(V + F) once per topology. A cached surface hit maps to its part in O(1); changing a mask still needs an undo snapshot.

**Steady buildup benchmark:** [Run the comparison](../tests/paint-benchmark.html) locally in Edge. On a 65,538-vertex sphere, 100 mirrored dabs at radius 0.08 took **73.60 ms full scan vs 8.30 ms indexed** for Standard and **75.60 ms vs 8.70 ms** for Clay. Each indexed run reproduced the full scan’s vertex positions exactly. Medians of seven runs after warmup, including grid construction on the second dab; excludes snapshot, picking, normal updates, drawing and history. This compares two implementations of Steady, not Classic versus Steady. Building the grid takes expected O(V) time and O(V) space. With fixed symmetry, queries visit overlapping cells and their candidates, falling back to a linear scan for broad brushes. Worst case remains O(V) per dab.

**Local brush benchmark:** open [tests/paint-benchmark.html](../tests/paint-benchmark.html) in Edge. For 100 mirrored dabs on 65,538 vertices, the median of seven runs including grid construction was:

- Mask: **80.80 ms** scanning every vertex vs **7.70 ms** with the grid.
- Paint with fractional coverage: **102.90 ms** vs **9.90 ms**.

All mask values and RGBA bytes matched. This measures brush calculations, not picking, rendering or frame rate. Mask strokes index the active level; painting indexes all levels. Binary PLY import processes vertex and face records in O(V + F) time and space for a fixed layout.

The first dab scans all points. On larger meshes the next dab builds a stroke-local grid in expected O(V) time and space. Later local dabs cost expected O(C + K × S), where C counts cells queried across symmetry copies and K counts candidate vertices. Very large brushes fall back to scanning. Short strokes may not recover the setup cost; the worst case remains O(V × S) per dab.

**Freehand performance after the [SculptForge critique](https://www.youtube.com/watch?v=Z7Ifb1XH560).** The review prioritizes responsiveness on dense meshes. A small Standard stroke used to rebuild normals and upload geometry for the entire active mesh. The new path records affected vertices, adds their immediate neighbors, then sums all incident triangles in original face order. The same path covers Clay, Layer, Pinch, Crease, Flatten, Polish, Smooth and Relax. Component-restricted and small meshes keep their existing paths.

- **CPU:** open [the freehand benchmark](../tests/freehand-benchmark.html) in Chromium without virtual time. A 65,538-point sphere, 120 changing footprints and 26,738 point visits took **227.70 ms full vs 3.60 ms indexed** (seven-run medians). First indexed pass including construction: **15.60 ms**. Final Float32 normals matched exactly. Timings include applying the same small displacements and normal maintenance, not selection, picking, WebGL, undo or display. These are not frame rates or a comparison against another application.
- **GPU:** [browser results](../tests/browser-results.txt) for a 24 px Standard stroke on 16,386 points: desktop **21,432 bytes** and compact **23,088**, down from **393,264** on each. The [live test](../test.js) reads positions and normals back from WebGL and compares every value with the CPU positions and an independent full normal rebuild. It checks queued events and a second draw within a stroke.
- **Cost:** the cached incidence index takes O(V + F) setup and `4 × (V + 1 + 3F)` typed-array bytes. V is the active vertex count; F is the number of triangles indexed (the selected part or the whole mesh). One index per topology is cached. A complete index serves every part, otherwise switching parts replaces the previous partial index. A stroke adds V mark bytes and a working list. After collecting edits, local work scales with the incident corners of the edited points and their neighbors, not all faces. Large patches fall back to the full rebuild. High-valence points, initial indexing, and other full-mesh work still matter.

**Move GPU transfers:** `python tests/browser.py` measures a constrained Move stroke on a 16,386-point sphere. In the recorded desktop test it sent **27,840 instead of 393,264 bytes** for positions and normals (92.9% less); the compact test sent **38,544 bytes** (90.2% less). The tests read both GPU buffers back and compare every value with the CPU mesh. These figures depend on the brush footprint and vertex ordering. The app batches nearby updates into at most 32 spans per buffer and falls back to full uploads when coverage reaches 75% or more, or queued edits require it. This is a bandwidth measurement, not a frame-rate claim.

**Paint and Mask GPU transfers:** before this change, even a short stroke on the 16,386-point sphere uploaded 65,544 bytes per channel. The [real WebGL regression](../test.js) now measures **4,664 bytes for Mask and 6,660 for Paint** at desktop size; **7,148 and 8,220** on compact. [Raw output](../tests/browser-results.txt). It reads each buffer back and checks every value, including a pending Paint stroke followed by Fill. Per changed point, extending a block takes O(1) work. At draw time at most 32 spans are submitted per channel; covering 75% triggers a full upload. The brush search, history snapshot and rendering costs are not included.

The browser tests count bytes submitted to WebGL vertex buffers. A full mesh upload transfers 32 bytes per vertex. A full paint-only or mask-only update transfers 4 (87.5% less), and a full geometry update transfers 24 (25% less). Partial updates depend on the covered ranges, with linear worst-case transfers. These measurements exclude index buffers and do not measure frame rate.
