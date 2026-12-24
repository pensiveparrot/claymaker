# ClayMaker

**Sculpt, paint, rig and animate 3D characters in a browser tab.** No install, no account, no server: download the folder and double-click `index.html`.

![A figurine sweeps her brush while her dragon coils around her. Sixty frames of the Flourish clip, drawn by ClayMaker in the Studio look.](docs/battle.webp)

*Ink Storm, one of the built-in examples: 368 parts, 71 joints, two clips. Everything in the picture is built by code in this repository and drawn live in the browser.*

- **Dense:** 4.2 million points, 8.4 million triangles. A brush dab costs the same 1 to 2 ms on 65 thousand points and on 4 million. [Measured](#speed-and-how-the-cost-grows).
- **Complete:** 14 brushes, masks, parts, paint, sculpt layers, remesh, reduce, skeleton fitting, skinning, clips, three looks.
- **Open:** FBX, glTF, USD, OBJ, PLY, STL and OFF, in and out. [255 of 255 checks pass in ten other programs](#proof-that-the-files-open-elsewhere), in public, on every push.
- **For every hand:** mouse, pen, touch, keyboard alone, gamepad, left hand or right, on a desk or a phone. An accessibility audit of 41 screens finds 0 problems, and [240 layouts](#a-window-as-narrow-as-a-phone) are swept for anything that overlaps or hides the model.
- **For AI models too:** [eight MCP tools](#build-with-an-ai-model) model, rig, animate and export characters.
- **Small:** 29 plain script files, 0.8 MB together, no dependencies, no build step.

**[Guide](guide.html)** · [AI tools](tools/README.md) · [Plugins](plugins/README.md) · [Every downloaded test model](docs/corpus.md) · [Specification](SPEC.md)

## Contents

- [Start in ten seconds](#start-in-ten-seconds)
- [Why I made ClayMaker](#why-i-made-claymaker)
- [What it does](#what-it-does)
- [The live test: Ink Storm](#the-live-test-ink-storm)
- [Proof that the files open elsewhere](#proof-that-the-files-open-elsewhere)
- [Speed, and how the cost grows](#speed-and-how-the-cost-grows)
- [The look: one game video, broken down](#the-look-one-game-video-broken-down)
- [The critique: one review video, broken down](#the-critique-one-review-video-broken-down)
- [Build with an AI model](#build-with-an-ai-model)
- [Which file for what](#which-file-for-what)
- [Input and accessibility](#input-and-accessibility)
- [Run the tests](#run-the-tests)
- [Limits](#limits)
- [More to read](#more-to-read)

## Start in ten seconds

1. Download or clone this repository. Unpack it if it came as a ZIP.
2. Open **`index.html`** in a desktop browser with WebGL 2. Every test here runs in Edge and Chrome.
3. Drag on the sphere to sculpt. Hold **Shift** to smooth. Drag the background to turn, right-drag to pan, scroll to zoom.
4. Press **New → Ink figurine** for a finished, rigged character, then **Animate → Play**.
5. **Ctrl+S** saves your project as one file. **Ctrl+K** finds any command by name.

The [guide](guide.html) takes it from there: first sculpt, every brush, rigging, animation, files, plugins and AI tools.

## Why I made ClayMaker

This is pensiveparrot, the author of ClayMaker. If you are curious why ClayMaker was created, please watch [this video](https://www.youtube.com/watch?v=5Xhs11FMI0w).

ClayMaker is designed with interoperability in mind. ClayMaker clayfiles should be usable by any modern 3D software that imports OBJ, ZBrush for example. **ZBrush is untested, because I do not support these companies!** Try it out yourself & see. [See exactly which programs passed and how to repeat the checks.](#proof-that-the-files-open-elsewhere)

## What it does

**Sculpt**

- 14 brushes: Standard, Clay, Layer, Move, Pull, Crease, Pinch, Flatten, Polish, Smooth, Relax, Mask, Paint and Stamp.
- Mirror on X, Y and Z, or 2 to 16 radial copies. Stabilizer, three falloffs, pressure curves, steady buildup.
- Up to 12 subdivision levels. Go down to move big forms, up for detail. Refine one part alone.
- **Remesh** on an even grid and fuse parts into one skin. **Reduce** triangles while paint, names, joints and layers stay.
- Masks by brush, box, ellipse, lasso or part. Lock, solo, name, duplicate and export single parts.
- Sculpt layers: record strokes as a slider, mix shapes, and animate a layer as a blink or a smile.

**Build characters**

- Five base shapes and two finished examples: the Ink figurine and Ink Storm.
- **[Recipes](tools/README.md#recipes-a-character-as-text):** a character as a page of text. Bodies that melt together, hair locks, cloth panels, lathe and plate parts. Paste one into the New panel.
- **Add a file to this sculpt:** open a second model beside the first, with both skeletons and all clips.

**Rig and animate**

- **Fit a person:** 17 joints placed inside any standing figure, even one in a single piece. **Fit a chain** for tails, snakes and strands.
- **Skin to joints:** every point follows the joints around it, measured through the body, with a softness you choose.
- Clips of four seconds. Keys on three axes per joint, four curves, ready-made Idle, Walk, Run and Wave, follow-through for hair and tails.
- Skeletons play on the graphics card, so a rig stays smooth at a million points.

**Show and share**

- Three looks: **Clay** for form, **Anime** with two flat tones and ink outlines, **Studio** with soft light and shadows.
- Four lenses: **Flat** keeps sizes true at any depth. **Long**, **Normal** and **Wide** show the model as a camera would. Every brush, mask and handle works through all of them.
- A finish per part: Matte, Skin, Hair, Cloth, Metal, Lacquer, Glow or Glass.
- PNG snapshots, four-view model sheets, and [eleven export formats](#which-file-for-what). One of them, USDZ, carries the paint as a picture, for phones and for every program that draws no point colors.
- **[Plugins](plugins/README.md):** one `.js` file adds brushes, shapes, file formats and commands.

![The Ink figurine in the Clay, Anime and Studio looks, and her face in the Anime look](docs/looks.jpg)

## The live test: Ink Storm

A sculpting program should prove its limits where you can watch. This test runs in your own browser, on your own hardware, and reports what it measured.

**Run it:** press **New**, then **Watch the live test**. Or open `index.html?live`. It takes a little over a minute and needs a desktop graphics card. Press **Stop** at any time.

**Nine acts:**

1. **She paints a dragon.** The scene is built from code: a figurine, a brush and a dragon. 261,587 points, 368 parts, 71 joints, two clips.
2. **Sixteen times the detail.** Every triangle becomes four, twice: 4,167,623 points and 8,328,768 triangles, just under the limit.
3. **Scales.** A height and a color for each point of the dragon's hide: 689,602 points move.
4. **Every brush, at full density.** Real strokes with 13 brushes on 8.3 million triangles, also in the Anime and Studio looks.
5. **Undo it all, redo it all.** Then every number of every point, mask and color is compared.
6. **Three ways to see it.** The camera flies around the scene in Clay, Anime and Studio.
7. **The battle.** The Flourish clip plays at all three levels of detail.
8. **Save, reopen, compare.** The whole project in one file, then ten other formats, each read back.
9. **Lighter for a game.** Half the triangles, taken from the places that matter least.

![Act 3: the scales carved into the dragon](docs/live-scales.jpg)

![Act 4: brush strokes on 8.3 million triangles](docs/live-strokes.jpg)

**What it measured** on a GeForce GTX 1660 SUPER from 2019, in Edge. The raw report is [`tests/live-results.txt`](tests/live-results.txt).

| Step | Quiet computer, the report | Half busy | All processors busy |
|---|---|---|---|
| Build the scene from code | 2.0 s | 2.1 s | 4.0 s |
| Subdivide twice, to 4,167,623 points | 1.6 s | 1.6 s | 4.2 s |
| Carve and color 689,602 points of scales | 1.4 s | 1.8 s | 3.5 s |
| First touch of a stroke, typical | 3 ms | 3 ms | 12 ms |
| First touch of a stroke, slowest | 66 ms | 83 ms | 47 ms |
| While drawing with 13 brushes | 72 frames a second | 72 | 72 |
| Drawing in the Anime and Studio looks | 29 and 29 frames a second | 29 and 29 | 20 and 24 |
| Undo or redo one stroke | 21 ms | 22 ms | 33 ms |
| Turn the scene, all 8,328,768 triangles | Clay 145, Anime 36, Studio 36 | Clay 145, Anime 36, Studio 29 | Clay 143, Anime 36, Studio 36 |
| Play the battle at 4,167,623 points | 18 frames a second | 16 | 7 |
| Play the battle at 1,043,051 points | 72 | 48 | 29 |
| Play the battle at 261,587 points | 145 | 143 | 105 |
| Save the 419 MB project, then reopen it | 2.7 s and 3.4 s | 3.8 s and 6.3 s | 6.9 s and 8.9 s |
| Halve the triangles of the cage | 0.7 s | 0.9 s | 1.9 s |

Three runs of the same test on the same computer. In the first nothing else ran: ten of its twelve processors were free from start to end. That is the one in the report file and in the picture below, made with the final code. In the second, nine processors were free at the start and six at the end. In the third, other programs kept all twelve busy from start to end. The first line of the report says how busy the computer was. Playing the battle depends most on what else runs: that one act, played alone four times, gave between 21 and 29 frames a second at 4,167,623 points, with this code and with the code of the first run alike, and 18 inside this whole run. Whatever the load, the test **passes every check**.

**What it proved.** All 19 checks pass:

- The scene fills the point limit, and all 13 brushes leave exactly one undo step each.
- Undo restores **every point, mask and color exactly**. Redo brings every stroke back exactly.
- Changing the look changes nothing in the model. Playing the clip leaves the sculpt untouched.
- The reopened project is **identical, bit by bit**.
- glTF, animated glTF, FBX, USD, USDZ, OBJ, OBJ with color, STL, PLY and OFF each return all 2,082,192 triangles of the middle level. The USD file carries the skeleton of 71 joints, both clips and the shape keys: 204 MB, written in 1.4 s. The USDZ package carries the same and the paint of all 2,082,192 triangles as one picture of 4,096 by 2,048 dots: 375 MB, written in 4.3 s.

![The report the live test shows at the end](docs/live-report.jpg)

**The test also found what was slow.** Its first run failed its own goals, and the renderer was rebuilt until it passed:

| | First run | Now, on a quiet computer |
|---|---|---|
| Studio look while turning 8.3 million triangles | 6 frames a second | 36 |
| Anime look | 21 | 36 |
| Playing the rig at 261,587 points | 10 | 145 |
| Playing the rig at 1,043,051 points | 5 | 72 |

What changed: joints now pose the model on the graphics card, moving frames cast their shadows from a coarser level, clear parts have their own short draw list, and the Studio look adapts its samples to the frame rate.

**Automated:** `python tests/live.py --save pictures` runs the same page in a headless browser with the graphics card, saves the pictures above and rewrites the report.

## Proof that the files open elsewhere

Three layers of proof, from strongest to broadest. Each one compares **every corner of every triangle**, never just a count or a bounding box.

### 1. Ten real programs, in public, on every push

A [GitHub workflow](.github/workflows/interop.yml) installs the real programs, opens ClayMaker's files in each, and sends their own exports back into ClayMaker. Results, logs and pictures are committed to the branch [`interop-proof`](https://github.com/pensiveparrot/claymaker/tree/interop-proof), where anyone can read them. Nobody can edit a result by hand without it showing in the history.

**The last run: 255 of 255 checks pass.** 143,233,833 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | FBX | USD | USD in motion | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ✅ | ✅ |  |  |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| OpenUSD 26.11 (Pixar's own library) |  |  |  | ✅ | ✅ |  |  |  |  |  |
| Godot 4.8 | ✅ | ✅ | ✅ |  |  |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7 | ✅ |  |  |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold 4.0.0 (3D printing) |  |  |  |  |  |  |  |  | ✅ |  |

An empty cell means the program does not read that format, or has no command line to prove it with.

OpenUSD does more than open the three USD scenes. It holds each one to its own 30 rules for a well-made file, and finds nothing to complain about. **USD in motion** means the program was asked to play the scene, skeleton and shape keys and all: see [Animation too](#animation-too) below.

And the way back, files **those programs wrote**, opened in ClayMaker:

| Written by | GLB | FBX | USD text | USD binary | USD package | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| OpenUSD |  |  | ✅ | ✅ | ✅ |  |  |  |  |
| OpenUSD, placed |  |  | ✅ | ✅ |  |  |  |  |  |
| OpenUSD, six solids |  |  | ✅ | ✅ |  |  |  |  |  |
| MeshLab |  |  |  |  |  | ✅ | ✅ | ✅ | ✅ |
| Open3D | ✅ |  |  |  |  | ✅ | ✅ |  | ✅ |
| trimesh | ✅ |  |  |  |  | ✅ | ✅ | ✅ | ✅ |

USD comes in three forms: text (`.usda`), packed in binary (`.usdc`, and most `.usd`), and as a package of files (`.usdz`). Blender writes binary unless told otherwise, so that is the form most USD files have. ClayMaker opens all three.

**Placed** is the hard version of the same scene: Z up, centimetres, the model inside a moved and turned group, with a pivot, a quaternion and an uneven scale of its own. ClayMaker has to undo all of it and land every corner where OpenUSD's own arithmetic puts it.

**Six solids** are USD's shapes without points: a sphere is a radius, a cylinder a height, a radius and an axis. OpenUSD writes a sphere, a cube, a cylinder, a cone, a capsule and a sphere with no size given, and works out the room each one takes. ClayMaker's mesh must fill exactly that room and hold the volume of the true solid to within 1%. The rooms agree to 2.8e-09. The volumes fall between 0 and 0.7% short, which is what flat faces leave out of a round shape.

**USD files from elsewhere.** 29 files and scenes from the [usd-wg asset library](https://github.com/usd-wg/assets), the reference collection of the USD working group, in 43 checks. OpenUSD says where each corner stands. ClayMaker must agree, or refuse the file and say why.

Text files. Each is checked twice: as it is, and packed in binary by OpenUSD itself, so the binary reader meets everything the text reader does.

| File | Written by, and what it tests | Triangles | Largest difference |
|---|---|--:|--:|
| `formulaGeo.usda`, `sedanGeo.usda`, `wheelNormalGeo.usda` | USD for Autodesk 3ds Max. All in inches, the wheel with Z up | 268, 415, 236 | 3.8e-08 |
| `McUsd.usda`, `McUsd_10cm.usda` | A Minecraft scene written by Mineways, at two sizes | 880 each | 1.3e-08 |
| `TextureCoordinateTest.usda` | Blender's glTF, converted by guc | 10 | 2.1e-08 |
| `UtahTeapot.usd`, `teapot.usda` | The Utah teapot, as 1,236 four-sided faces and as 25,200 triangles | 2,472 and 25,200 | 3.1e-08 |
| `subdiv.usda` | The standard shader ball. A layer that only adjusts another file | 11,676 | 4.6e-08 |
| `geo.usda` (Pyramid) | A prim built from two others, where the stronger one picks the variant | 28 | 2.0e-08 |
| `primvar_interpolation.usda` | Seven meshes: color for the whole mesh, per face, per point and per corner | 28 | 2.1e-08 |
| `pointsTypes.usda`, `normalsTypes.usda` | Points and normals stored as each number type. Eight meshes have points no program can use: both leave them out | 96 and 204 | 1.0e-08 |
| `NormalsTextureBiasAndScale.usda` | A normal-map test: three meshes among a camera and lights | 36 | 3.1e-17 |

Binary files and packages, as other programs wrote them:

| File | Written by, and what it tests | Triangles | Largest difference |
|---|---|--:|--:|
| `AnimatedTriangle.usdz`, `BoxAnimated.usdz`, `InterpolationTest.usdz` | Apple's Reality Converter, from the glTF sample models. They move, and open at their first moment | 1, 254, 110 | 1.8e-08 |
| `RiggedSimple.usdz`, `RiggedFigure.usdz`, `CesiumMan.usdz` | The same converter. Each carries a skeleton, which stays behind and is named | 188, 256, 4,672 | 2.9e-08 |
| `RoughnessTest.usdz` | Blender 3.2. Z up, six placed meshes | 504 | 2.7e-08 |
| `SoC-ElephantWithMonochord.usdc` | Unity. Three skinned meshes in centimetres | 2,762 | 3.2e-08 |
| `Rook_geom.usd` | The rook of the Open Chess Set: 15,264 four-sided faces, left-handed | 30,528 | 3.1e-08 |

Scenes kept in several files, the way studios keep their work. The files are given together, and each scene is followed through all of them:

| Scene | Files | What it tests | Triangles | Largest difference |
|---|--:|---|--:|--:|
| `Rook.usd` | 4 | A payload whose file lays look and geometry over each other as sub-layers. Its MaterialX file is named as left out | 30,528 | 3.1e-08 |
| `Pyramid.usd` | 4 | The scene picks a variant that lives two files down | 48 | 2.6e-08 |
| `Teapot.usd` | 6 | A variant decides which geometry file the scene builds on. The file of the other variant is never asked for | 2,472 | 3.1e-08 |
| `AlphaBlendSortTest.usda` | 3 | Three.js. Alone it is refused, and the refusal names the two files it needs. With them it opens | 6 | 2.0e-08 |
| `chess_set.usda` | 29 | The whole Open Chess Set: every piece a reference, the sixteen pawns scattered copies of one shape | 1,430,784 | 3.6e-08 |

**The chess set** is by Moeen Sayed and Mujtaba Sayed, given to the MaterialX project by SideFX. Its 29 files are text and binary, and OpenUSD itself works out where each scattered pawn stands. Opened in ClayMaker:

![The Open Chess Set, opened from 29 USD files](docs/usd-chess.jpg)

It also found a mistake. A negative number written with more than fifteen digits lost its minus sign, and half the pieces stood on the wrong side of the board. That is fixed, and a test keeps it so.

One finding about another program came out of this. Blender 5.3.1 cannot write the Ink figurine as USD with its usual settings: its own writer gives up. With materials switched off it writes the file, and that file comes back whole. The run reports this under "Also seen in this run" each time.

<a id="animation-too"></a>**Animation too.** Blender imports the skeleton, plays the clips and lands every corner where ClayMaker does, at three frames of each character:

| Character | File | Bones | Shape keys | Largest difference |
|---|---|--:|--:|--:|
| Fox spirit | Animated GLB | 26 | 2 | 4.7e-07 |
| Fox spirit | FBX | 26 | 2 | 6.8e-07 |
| Fox spirit | USD | 26 | 9 | 5.8e-07 |
| Ink figurine | Animated GLB | 47 | 5 | 3.2e-07 |
| Ink figurine | FBX | 47 | 5 | 3.8e-07 |
| Ink figurine | USD | 47 | 17 | 4.2e-07 |
| Snow friend | Animated GLB | 4 | 0 | 2.3e-07 |
| Snow friend | FBX | 4 | 0 | 3.0e-07 |
| Snow friend | USD | 4 | 0 | 2.2e-07 |

A USD scene keeps a shape for every part that a layer moves. So the fox's two layers arrive as 9 shape keys, and the figurine's five as 17.

**OpenUSD moves the same scenes itself.** Its own routine for the job lays the blend shapes on the points, then turns them by the joints. Asked for the same three frames, it lands every corner where ClayMaker does:

| Character | Joints | Animations | Blend shapes | Largest difference |
|---|--:|--:|--:|--:|
| Fox spirit | 26 | 3 | 9 | 2.6e-07 |
| Ink figurine | 47 | 2 | 17 | 2.8e-07 |
| Snow friend | 4 | 1 | 0 | 2.3e-07 |

An animation is a clip. A USD skeleton plays one of them, the one that was on screen at export. The others are in the file beside it.

One animated GLB each, drawn by ClayMaker on the left and **by Blender on the right**:

![The Ink figurine in ClayMaker and in Blender](docs/proof-figurine.jpg)

![The fox spirit in ClayMaker and in Blender](docs/proof-fox.jpg)

![The snow friend in ClayMaker and in Blender](docs/proof-snow.jpg)

The pictures above are copied from the run for commit `0591f7f`, the numbers from the run for `1967d5b`. The branch always holds the newest.

### 2. 625 files that other programs wrote

Opening your own files proves little. So the test suite downloads **625 models from 81 public repositories**, each pinned to a commit and checked against its SHA-256.

- **623 open and return exact.** 2 are refused, each with a plain reason: a Draco-compressed GLB, and a polygon that crosses itself.
- Each of 460 models is saved as project, GLB, PLY, STL and OFF, and all five must return every corner: **2,300 comparisons**. Then a joint is added and keyed, and Three.js must pose 1,680,592 points where ClayMaker does.
- **163 of 163 FBX files** open, in versions 6.0 to 7.7, text and binary: 107 are compared with the OBJ their own program saved beside them, 56 with the Three.js FBX reader.

Programs that signed these files with their own name:

| Blender | Maya | MeshLab | 3ds Max | ZBrush | MotionBuilder | Rhino | Unity | VTK | Others |
|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 90 | 78 | 53 | 18 | 10 | 7 | 6 | 6 | 5 | 25 |

| Format | Files | Triangles |
|---|--:|--:|
| STL | 206 | 1,588,332 |
| FBX | 163 | 289,120 |
| OBJ | 134 | 363,329 |
| PLY | 67 | 827,276 |
| GLB | 35 | 74,388 |
| OFF | 18 | 193,670 |

**[The full list](docs/corpus.md)** names every file, its source, its size and its largest difference. It is written by a script from the recorded run, and a test fails if the two ever disagree.

### 3. Three more readers, in the browser

`python tests/interop.py` needs no installed program. It loads Assimp (as WebAssembly), Three.js and Babylon.js, pinned by checksum, and passes ClayMaker's files through them:

- **147 independent imports** of projects, OBJ, GLB, FBX, PLY and STL, compared corner by corner.
- **36 returns:** Three.js writes STL, GLB and PLY again, and ClayMaker must read each back with every point, face and color.
- **18 projects** reopen in ClayMaker and save again, byte for byte the same.
- **Animated FBX:** Three.js plays the Ink figurine with 47 bones, 5 shape keys and 2 takes. All 29,860 posed corners land within 0.0000171 cm on a figure 200 cm tall.

### Bugs this testing found

Every one of these passed ClayMaker's own tests. Only another program showed them:

- **Parts shaped like rings** were written as two stacked discs. Blender showed the hole closed.
- **GLB files lacked `byteStride`** where two attributes share one table. The Khronos validator refused them.
- **Bones were named on points they do not move:** 31,248 validator warnings on one file.
- **MeshLab writes OFF colors before normals,** the other way round from the format's own description. ClayMaker now reads both orders, and decides by the whole file.
- **Five solids in one STL** (an OpenFOAM sample) were refused. They now open as one mesh.
- **Extra rotations in FBX files from Maya** were applied where the file marks them as limits only.

### Damaged files

A file can arrive cut short, or with bytes changed on the way. [`tests/formats.html`](tests/formats.html) feeds every reader about 320 such files of its format, some 2,500 in all, made from a fixed seed so every run is the same. Each one must open as a sound model or be refused in words, within two seconds.

That found two more bugs:

- **A stray control character in an OBJ face** sent the reader round in a circle for 17 seconds, until memory ran out.
- **A project file that was cut short** answered "Unexpected end of JSON input". It now says that the file is cut short or damaged.

### What is not proven

- **ZBrush, Maya, 3ds Max, Cinema 4D, Unity and Unreal were not run.** They cost money or have no command line a public test can use. What is proven: files they wrote open here (see the table above), and the FBX and glTF files ClayMaker writes are read by Blender, Godot, Assimp and Three.js.
- Skeletons and animation **from other programs** are not imported. Their files open as shape, paint and named parts at rest. Fit a skeleton in ClayMaker.
- There is no GoZ. Draco-compressed glTF is refused. A USD scene whose files are missing names them and offers **Add its files**, so nothing has to be opened twice.

### Repeat it yourself

```
python tests/interop.py            # three readers in the browser, about 2 minutes
python tests/interop.py --models   # the 625 downloaded files, about 1 minute after the first download
python tests/docs.py               # the full list still matches the recorded run
```

For the ten programs, fork the repository, enable Actions in the fork, and start the workflow **Interoperability** from the Actions tab. It publishes to the `interop-proof` branch of your fork.

## Speed, and how the cost grows

### Before and after

The same strokes, sent as real mouse events by [`tests/dense.py`](tests/dense.py), on one sphere of **4,194,306 points and 8,388,608 triangles**. "Before" is the engine this project had in early December (commit `f0fb0a8`), which was built for 180,246 points.

| At 4.19 million points | Before | Now |
|---|--:|--:|
| Split the model once to this size | 4,589 ms | 254 ms |
| First touch with Standard | 745 ms | 39 ms |
| First touch with Smooth | 1,012 ms | 109 ms |
| First touch with Move | 294 ms | 23 ms |
| Find the point under the cursor after turning | 971 ms | 0.1 ms |
| Undo a stroke | 386 ms | 41 ms |
| Memory held by five strokes of history | 203 MB | 12 MB |

Both columns, and the same strokes at 262,146 and 1,048,578 points, are in [`tests/dense-results.txt`](tests/dense-results.txt). Each line of the "now" part says how many of the twelve processors were free while it was measured: between five and eleven.

This is the hardest case there is: a brush 64 pixels wide on a model at the limit. One such stroke changes 167,910 points. Most of the first touch is the work on those points, which is why the next table holds the brush to a fixed number of points.

### The cost of every operation

A fast run at one size proves little. What matters is how the cost **grows**. [`tests/scaling.py`](tests/scaling.py) runs 65 operations in the real editor at 65,538, 262,146, 1,048,578 and 4,194,306 points, and fits the growth:

- **0** means the size of the model does not matter.
- **1** means twice the model takes twice as long.
- **2** would mean four times as long. Nothing here is allowed near it.

With *n* points in the model and *k* points under the brush:

| Operation | Cost | At 65,538 points | At 4,194,306 points | Fitted growth |
|---|---|--:|--:|--:|
| Each dab of Standard | *k* | 0.8 ms | 1.0 ms | 0.06 |
| Each dab of Clay, Crease, Flatten | *k* | 0.5 to 1.0 ms | 0.8 to 0.9 ms | −0.05 to 0.10 |
| Each dab of Smooth | *k* | 0.9 ms | 1.6 ms | 0.13 |
| Each dab of Move, Paint, Mask | *k* | 0.2 to 0.4 ms | 0.2 to 0.4 ms | −0.03 to 0.00 |
| First touch of a stroke | log *n* + *k* | 1.6 to 6.3 ms | 2.2 to 8.6 ms | 0.02 to 0.21 |
| Lift, and store the undo step | *k* | 0.5 to 3.8 ms | 0.6 to 3.8 ms | 0.00 to 0.21 |
| Undo one stroke | *k* | 0.8 ms | 1.0 ms | 0.04 |
| Find the point under the cursor | log *n* | 0.002 ms | 0.004 ms | 0.11 |
| Memory of one undo step | *k* | 76 KB | 95 KB | |

| Operation | Cost | At 65,538 points | At 1,048,578 points | Fitted growth |
|---|---|--:|--:|--:|
| Subdivide to this size | *n* | 2.9 ms | 47 ms | 1.00 |
| Build the search tree | *n* | 2.0 ms | 31 ms | 0.99 |
| Build the neighbor table | *n* | 2.0 ms | 37 ms | 1.06 |
| Compute every normal | *n* | 2.0 ms | 32 ms | 1.01 |
| Find the separate parts | *n* | 5.0 ms | 79 ms | 1.00 |
| Grow, shrink, blur, sharpen, invert, clear the mask | *n* | 0.4 to 25 ms | 4 to 59 ms | 0.31 to 0.87 |
| Step down or up a level | *n* | 1.2 to 2.6 ms | 9 to 44 ms | 0.73 to 1.02 |
| Join points that a file split | *n* | 6 ms | 82 ms | 0.97 |
| Put two sculpts in one scene | *n* | 11 ms | 159 ms | 0.96 |
| Save or open, in each of ten formats | *n* | 4 to 214 ms | 43 to 2,974 ms | 0.88 to 1.05 |
| Reduce to half the triangles | *n* log *n* | 152 ms | 2,494 ms | 1.01 |
| Remesh on an even grid | *n* + grid | 485 ms | 1,455 ms | 0.40 |
| Fit joints and skin every point | *n* + grid | 272 + 330 ms | 776 + 996 ms | 0.38 and 0.40 |

**These are the lowest costs there are.** A stroke cannot change *k* points in less than *k* steps. A file of *n* points cannot be read in less than *n*. The run fails if a brush, a pick or an undo grows faster than 0.4, or anything else faster than 1.4. All 65 pass. The slowest save is the USDZ package, because its scene says in text where every corner lies in the picture. The raw table is [`tests/scaling-results.txt`](tests/scaling-results.txt).

How it is done:

- **One search tree over the triangles.** A pick walks about 60 boxes and 20 triangles among half a million triangles. A dab asks the same tree for its points.
- **Nothing is rebuilt for a stroke.** Tree, neighbor table, normals and the resting copies of shape, paint and mask are prepared in idle time and patched where a stroke touched them. A test counts rebuilds during five strokes and requires zero, and another that starting a stroke copies no whole channel.
- **History keeps what changed.** An undo step holds the touched points, not a copy of the model.
- **Typed arrays everywhere.** No object per point, so a model of 4 million points is a few large blocks of memory.
- **Drawing cost is the graphics card's.** Every frame draws every triangle. There is no level of detail by distance.

## The look: one game video, broken down

The reference: ["Tower of Fantasy: Liu Huo SSR Gameplay 4K Showcase"](https://www.youtube.com/watch?v=gXh8yhcbLrY), 11 minutes 40 seconds. Its chapters: intro (0:00), base skin (0:20), idle (0:40), character model (1:20), attacks (1:59), discharge (3:44), 3-star skin (4:00), idle (4:25), character model (4:45), attacks (5:25), discharge (7:26), main skill (7:43), open-world combat (7:58), jetpack (10:36).

The two "character model" chapters turn the figure slowly in flat light. That is where the look can be read off, and what the **Anime** look and the Ink figurine were built from.

| What the video shows | What ClayMaker does |
|---|---|
| **Two tones, one edge.** Each surface has one lit color and one shadow color. The border between them is crisp, never a gradient | The Anime look computes two tones per finish with a crisp, smoothed edge. Skin gets a slightly softer one |
| **Shadows are tinted, not darkened.** Skin shadows lean warm and pink, cloth shadows lean violet | Shadow tone is the base color times a warm tint for Skin and a cool violet tint for the rest. Skin adds a warm bleed along the edge |
| **Outlines take the color of what they outline.** Dark brown around skin, near black around dark cloth | Ink outlines are drawn in a darker shade of each part's own color |
| **Hair is chunks with one bright ring.** Flat locks with crisp edges, and a single highlight band that the locks break up | Hair is built from `lock` parts with combed ridges. The Hair finish draws one ring, broken by the locks themselves |
| **Eyes carry the face.** Large violet-blue irises with a gradient, a thick upper lash, small white highlights on the same side | Eyes are layered parts with the Glow finish, which ignores shadow, a lighter tint below, a lash line and two highlights |
| **Gold is banded.** Metal shows three or four hard steps of brightness | The Metal finish draws hard bands of one reflected studio, not a gradient |
| **Lacquer and glass.** Sharp white dots on glossy parts, clear parts that gather color at the rim | Lacquer has one sharp highlight and an edge light. Glass is clear in the middle and colored at the rim |
| **Hard cast shadows,** such as hair onto the face and an arm onto the dress | The Anime look casts hard-edged shadows from one part onto another |
| **A rim of light** on the side away from the lamp, only on rounded forms | Rim light on Skin, Hair, Cloth and Lacquer, none on flat tops |
| **Idle motion** (0:40, 4:25): breathing, weight shifting, hair and tassels following late | The Idle clip moves 45 of her 47 joints. Hair, tassels and ribbons follow with `sway`: each joint of a chain repeats the one before, later and wider |
| **Attacks** (1:59, 5:25): wide sweeps of the weapon with ink trails | The Flourish clip sweeps the brush. Ink trails are parts with the Glass finish |
| **Blinks and expressions** | Five sculpt layers: Glance, Blink, Brows up, Smile and Ink withdrawn. Idle glances once, blinks twice and smiles once in each loop |
| **A camera, not a drawing board.** The game looks at her through a lens: what reaches toward the viewer is larger than what is behind it | [A lens](#the-camera-flat-or-through-a-lens) puts the eye 7, 3.5 or 2.2 model radii away. Flat stays for judging proportions |

![The Ink figurine in the Clay, Anime and Studio looks, and her face in the Anime look](docs/looks.jpg)

![The Ink figurine breathes, blinks and lets her hair follow, in the Anime look](docs/figurine-anime.webp)

*Her Idle clip in the Anime look, as the editor draws it.*

### The camera: flat or through a lens

![The Ink figurine through the Flat, Normal and Wide lens](docs/lens.jpg)

*The same model three times. Through a lens the brush head, which points at the viewer, grows, and the top of the stand comes into view, as in the photograph of the reference figure.*

A sculpting program usually shows a model flat: every sight line runs the same way, so a part keeps its size at any depth. That is right for proportions and wrong for a picture. A game and a photograph both look through a lens.

**Lens**, beside the camera angles, moves the eye to 7 (Long), 3.5 (Normal) or 2.2 (Wide) model radii from the middle. One rule then holds everywhere: a point at depth z toward the eye is drawn 1 / (1 − z / distance) times its flat size. The shaders draw by it, a click finds the surface by it, a brush sizes its reach by it at the depth it touches, masks and handles are placed by it. Flat is the same rule with the eye infinitely far away, and gives the picture it always gave, number for number.

`tests/lens.js` holds this to 95 checks. Among them:

- A ball must look as wide as geometry says, in the picture and under the pointer, within 1.5 pixels, for every lens.
- Of two equal balls the near one must look larger by the predicted amount.
- Where two balls cross, the part under the pointer must be the part in the picture, along a whole row of the screen.
- A dab must cover its ring and no more: 55% of the flat reach on the near side of a ball through the Wide lens.
- Move and Pull must carry clay as far on screen as the pointer went.
- A box mask must take exactly the points inside the box on screen. Front-facing means facing the eye.
- Every joint dot must sit on its joint, and the transform handle on its pivot. Solo must turn around its part.
- Model sheets stay flat. A project keeps its lens. Flat returns the old picture.

### What the studios do, and what ClayMaker took from it

The video shows the result. How it is made is documented by the studios themselves and by people who rebuilt their shaders. The Anime look was checked against those sources, rule by rule:

| Rule, and where it comes from | In ClayMaker's Anime look |
|---|---|
| **The edge between light and shadow is crisp but not razor sharp.** A rebuild of Genshin Impact's character shader blends over a tenth of the light range and notes that the game does not use an extremely hard edge ([breakdown](https://juejin.cn/post/7206577654933569596)). Unity's Toon Shader exposes the same two controls, a step and a feather ([manual](https://docs.unity3d.com/Packages/com.unity.toonshader@0.9/manual/ShadingStepAndFeather.html)) | The edge is feathered over 0.03 of the light range on hard materials, 0.07 on cloth and 0.10 on skin |
| **A shadow is a color of its own, never the base made darker.** The same breakdown gives skin a shadow of (0.87, 0.73, 0.69) times the base. Painters shift shadows toward blue or violet and raise their saturation | Skin shadows are (0.925, 0.715, 0.695) times the base, with a warm glow along the edge. Every other shadow shifts toward violet and gains 18% saturation |
| **Black is not black.** Dark hair and cloth are painted as deep blue-grey, so that two tones still fit inside them | Where the lamp reaches dark clay it turns a little lighter and cooler. A cool edge light keeps black hair apart from a dark room |
| **Lines are the back faces of a slightly larger copy of the model.** Arc System Works has used this "inverted hull" in every fighting game since Guilty Gear Xrd, because the width can then differ from place to place ([their lecture](https://docswell.com/s/ASW_Academy/5LVY67-GG-Toonline-Eng), [GDC talk](https://gdcvault.com/play/1022031/GuiltyGearXrd-s-Art-Style-The)) | The same method. One extra pass, no image filter |
| **Line weight varies.** In that lecture a width of 0.5 is standard, 1.0 doubles it and 0 removes the line: thin for hair and small details, none on lashes | Hair gets 0.72 of the standard line, metal and lacquer 0.8, cloth 1.1. Eyes and glass get none. The line is up to 1.3 times heavier where the form turns away from the lamp, and 0.8 times lighter where it faces it |
| **A line keeps its width on screen.** The lecture scales it with the distance to the camera: 1 to 3 mm on a face in close-up, 7 to 10 mm in a long shot | The line stays between 1.1 and 3.2 pixels, from the whole figure to a close-up of an eye |
| **Faces must stay clean.** Studios edit the shading directions of a face, or paint its shadow as a map as in the breakdown above, because a real nose and real lips throw shadow shapes no one would draw | ClayMaker has neither trick. The face is kept clean in the model instead: a smooth front, a nose of one small bump, a mouth that is a line. The [playbook](tools/playbook.md) tells an AI to build faces this way |
| **A drawing sits on paper.** This one is not from a studio: the reference figure is photographed before a light ground, and black hair needs one | The Anime look lights the room behind the model. Its corners stay dark, so labels keep their contrast |

What can be measured is a check in `tests/studio.js`: a near-black sphere must show two tones at least 26 steps apart with the lit one cooler, a red shadow must be richer in color than its lit side, skin must turn warmer in shadow, hair must get a finer line than cloth, the line must be heavier on the side away from the lamp, and the room must be lighter behind the model.

Not done: painted line widths per point, bloom, and edited face normals.

**Where it stops.** The match is in the rules of the look, not in every pixel:

- ClayMaker has no texture pictures. Color lives on points, so patterns are as fine as the mesh. The game paints faces and embroidery as textures.
- The game adds bloom, depth of field and particle effects after drawing. ClayMaker does not.
- Cloth and hair move by joints and follow-through here. The game simulates them.
- The figurine is an original design after the attached reference figure, with a modest outfit. She is not the game's character.

## The critique: one review video, broken down

The reference: [a review of SculptForge by InspirationTuts](https://www.youtube.com/watch?v=Z7Ifb1XH560), 14 minutes 53 seconds. SculptForge is another new, free sculpting program. The review's praise and complaints apply to any program of this kind, so each point was held against ClayMaker.

**The complaints**

| Time | What the reviewer says | Where ClayMaker stands | Proof |
|---|---|---|---|
| 9:41 | The program "started to lag around 5 million polygons" | 8.3 million triangles sculpt at 72 frames a second. A dab costs the same at 65 thousand and at 4 million points | [Live test](#the-live-test-ink-storm), [growth table](#the-cost-of-every-operation) |
| 9:27 | ZBrush handles hundreds of millions of polygons | **ClayMaker does not.** Its limit is 8.4 million triangles. That is a browser tab's memory, stated plainly | [Limits](#limits) |
| 9:13 | What matters is "how reliably everything works together" | All 14 brushes come from one table and run through one engine. Each leaves one undo step. Undo is exact to the bit, at any density | Live test acts 4 and 5 |
| 10:25 | "Similarly named features" do not mean comparable results | Brushes are measured, not only named: Pull reaches its target within 6%, Move keeps volume within 0.5%, Smooth removes the same share of roughness at 16, 65 and 262 thousand points | `tests/brushes.js` |
| 9:56 | Remeshing results were far from the best tools | Remesh builds an even skin on a grid of 32 to 512 cells and can fuse parts. Reduce removes triangles from flat areas first and keeps paint, names, joints and layers. **Both give triangles.** There is no automatic quad layout | `tests/remesh.html` |
| 12:50 | Speed claims "remain developer measurements" | The live test runs on **your** computer with one click, and shows its numbers | `index.html?live` |
| 13:14 | Improvements must be felt, "not just better numbers on paper" | The measured quantities are the ones a hand feels: first touch, frame time while drawing, and the slowest frame | [`tests/live-results.txt`](tests/live-results.txt) |
| 13:39 | Fix performance, brushes and remeshing "before expanding further into AI" | That was the order here. The engine was rebuilt first. The AI tools are a separate, optional program that uses the same code. Nothing in the editor needs an AI | [Before and after](#before-and-after) |

**The praise.** What the reviewer liked there, and whether ClayMaker has it:

| Time | Feature praised | ClayMaker |
|---|---|---|
| 3:07 | A small download, also for Linux | No install at all. 0.8 MB of scripts, any system with a browser |
| 3:53 | Polygroups to isolate sections | Parts: named, searchable, lockable, with Solo and Stay on part |
| 4:16 | Subtools | Parts again, and **Add a file to this sculpt** for whole models side by side |
| 4:56 | Parts stay separate objects in OBJ and FBX | Yes, and in GLB. Checked in Blender and Godot |
| 5:08 | Polypaint | Yes, paint on points. **No texture painting on UVs and no baking** |
| 5:21 | Voxel remeshing and decimation | Yes, both |
| 5:38 | Sculpt layers that work like blend shapes | Yes. Layers export as shape keys and animate in clips |
| 5:43 | Dynamic topology | **No.** Refine one part, or remesh |
| 6:41 | One-click chains of lighter versions for a game | Reduce and subdivision levels, one at a time. **No one-click chain** |
| 6:54 | FBX, glTF, USD, OBJ, PLY, STL | FBX, glTF, USD, OBJ, PLY, STL and OFF. USD opens as text, binary or package, and is written as text or as a package with the paint as a picture |
| 6:14 | Exchange with ZBrush through GoZ | **No GoZ.** OBJ with polypaint and masks is read and written |
| 8:24 | Pen support | Four pressure curves, pressure to size, the eraser end, a stabilizer |
| 8:28 | A key map you can change | **No.** Single-key shortcuts can be turned off, and Ctrl+K runs any command |
| 12:18 | A plugin interface (planned there) | [Shipped](plugins/README.md): brushes, shapes, formats and commands from one file |

## Build with an AI model

ClayMaker comes with a local [MCP server](tools/README.md). Connect it to an AI client that can use tools, and ask for a character in plain words. The model writes a **recipe**, looks at the picture that comes back, corrects it, then rigs, animates and exports.

```json
{
  "mcpServers": {
    "claymaker": {
      "command": "python",
      "args": ["F:/claymaker/tools/clay_mcp.py", "--workspace", "F:/ClayJobs"]
    }
  }
}
```

| Tool | What it does |
|---|---|
| `clay_model` | Builds a finished, rigged character from a recipe |
| `clay_rig` | Fits, corrects and skins a skeleton, also in a one-piece model |
| `clay_animate` | Writes clips by joint name, with follow-through and face layers |
| `clay_build` | Sculpts, paints, remeshes, transforms and binds parts |
| `clay_inspect` | Reads counts, parts, joints, clips and layers |
| `clay_render` | Takes pictures, turntables and frame sheets in three looks |
| `clay_pick` | Says which part, joint and point a pixel shows |
| `clay_export` | Writes eleven formats for other programs |

- It needs Python and a browser. No packages, no account, nothing uploaded by ClayMaker.
- It works on files in one folder you choose, and never touches your open editor.
- No AI is built in. Without a client, the same tools run from the command line: [try it in one minute](tools/README.md#try-it-in-one-minute).
- Four ready prompts carry the method: `model-character`, `anime-character` (the rules above, as instructions an AI can follow), `rig-and-animate` and `review-model`.
- The fox below was built with nothing but these tools: [28 parts, 26 joints and 3 clips from 14 kB of text](recipes/fox-spirit.recipe.json).

![The fox spirit in ClayMaker and in Blender](docs/proof-fox.jpg)

## Which file for what

Press **Export** for the list. Exports use the level on screen. **Save project** keeps everything.

| Format | Keeps | Use it for |
|---|---|---|
| **Project** `.clay.obj` | Every level, layer, mask, joint and clip | Keeping your work. Other programs still read it as OBJ |
| **glTF** `.glb` | Shape, paint, named parts, materials | Blender, Unity, Unreal, Godot, the web |
| **Animated glTF** `-motion.glb` | The same, with skeleton, shape keys and every clip | The same programs, moving |
| **FBX** `.fbx` | Shape, paint, parts, skeleton, shape keys, every clip | Maya, 3ds Max, Cinema 4D, MotionBuilder, Unity, Unreal |
| **USD** `.usda` | Shape, paint, named parts, a material per finish. With joints: skeleton, shape keys and every clip | Blender, Houdini, Maya, Unreal, Omniverse |
| **USDZ** `.usdz` | The same scene in a package, with the paint as a picture | iPhone and iPad, Keynote, and every program that draws no point colors |
| **OBJ** `.obj` | Shape and part names | Nearly every 3D program |
| **OBJ with color** `-color.obj` | Shape and paint as point colors | ZBrush, MeshLab, Blender |
| **STL** `.stl` | Shape | 3D printing |
| **PLY** `.ply` | Shape and paint | Scanners, MeshLab |
| **OFF** `.off` | Shape | Geometry tools |

**Opening:** drop a file on the window, or press **Ctrl+O**. FBX (6.0 to 7.7, text or binary), GLB, glTF with its `.bin` and pictures, USD in all its forms (text `.usda`, binary `.usdc` and most `.usd`, packages `.usdz`) with the files a scene builds on, OBJ with its `.mtl` and pictures, PLY, STL and OFF. Material colors and pictures become paint. Units and position are restored when you export again. **Add to the current sculpt** puts the file beside what is open.

## Input and accessibility

- **Mouse and trackpad:** scroll zooms or turns, by choice. Fast strokes can press lighter.
- **Pen:** four pressure curves, a quiet zone for stray marks, a full-strength point, pressure to size. The eraser end reverses the brush.
- **Touch:** one finger draws, two pan and zoom. Two-finger tap undoes, three-finger tap redoes. Fingers can be set to navigate only. In Animate, one finger turns the figure, a tap picks a joint, two fingers pan and zoom.
- **Phones:** the brushes sit in a row under the thumb. Options slide in from the side and leave at the next stroke. New, Transform, Animate and the mix of a pinned shape open below the model, not over it, so you see what you change. A page of checks holds it to that, and tells [what it found](#a-window-as-narrow-as-a-phone).
- **Keyboard alone:** sculpt, mask and paint without a pointer. Arrows aim the brush, Enter starts and ends a stroke, Home and End set pressure.
- **Gamepads and adaptive controllers:** left stick aims, right trigger sculpts with its own pressure, right stick turns the view.
- **Seeing and reaching:** high contrast, larger controls, left-handed layout, a status line that announces each change, paint colors with names. `python tests/layout.py` holds large controls and the left hand to the same layout rules as the rest, in 240 layouts.
- **Audited:** `python tests/access.py` runs the axe audit on 41 screens: every panel and dialog of the app at desktop, tablet and phone sizes, with forced colors, and the guide. 0 problems.

## Run the tests

Everything here was built test first. Python 3 and Edge or Chrome are enough for most of it. The audit, the layout sweep, the live test and the two timing runs also need Playwright (`pip install playwright`).

| Command | What it proves | Time |
|---|---|---|
| `python tests/browser.py` | 25 pages of checks: mesh kernel, formats, rig, auto-rig, recipes, FBX, USD skeletons, paint as a picture, brushes, lenses, workspace, the phone layout, plugins, [random use](#random-use), the figurine | 2 min |
| `python tests/access.py` | Accessibility audit of 41 screens: the app and the guide | 40 s |
| `python tests/layout.py` | [240 layouts](#a-window-as-narrow-as-a-phone): twelve window sizes, mouse and touch, ten settings. Nothing overlaps, sticks out, scrolls sideways or covers the model | 25 s |
| `python tests/mcp.py` | 17 scenarios through the MCP server, 157 refused requests, every example of the tool guide | 1 min |
| `python tests/interop.py` | Assimp, Three.js and Babylon.js read ClayMaker's files, and write them back | 2 min |
| `python tests/interop.py --models` | 625 files from other programs | 1 min |
| `python tests/live.py` | The live test at 4.2 million points | 75 s |
| `python tests/scaling.py` | Growth of 65 operations from 65 thousand to 4.2 million points | 90 s |
| `python tests/dense.py` | Real strokes at three sizes, save and open in every format | 4 min |
| `python tests/browser.py --bench` | 17 speed comparisons, each proving the fast path gives the slow path's result | 1 min |
| `python tests/docs.py` | Every link in these documents, every request in the tool guide, the model list | 1 s |
| The [workflow](.github/workflows/interop.yml) on GitHub | Ten real programs, on every push | 10 min |

Recorded results of the last runs are in [`tests/`](tests): `browser-results.txt`, `mcp-results.txt`, `interop-results.txt`, `models-results.txt`, `live-results.txt`, `scaling-results.txt` and `dense-results.txt`.

### Random use

Checks written by hand test what their writer thought of. So one page, [`tests/monkey.js`](tests/monkey.js), lets dice use the app. They drag on whatever lies under the pointer, with a mouse, a pen and one to three fingers. They press any button in reach, move sliders, choose from menus, type into fields, press keys and drop files on the page. Only what a person could do counts: a control that is hidden, switched off or behind a dialog is out of reach.

The dice play 630 actions in seven places: a ball of clay, a rigged figure, Animate, the parts of a figure, Transform, a stroke kept as a layer, and files dropped on the page. A hunt with other dice goes on to nine more: Preferences, a pinned shape and its mix, the model sheet, the list of parts, Animate with every section open, one part of a figure, a sculpt layer opened again, a plugin that the dice add themselves, and keys on one joint. A hunt also stays in one corner of the page for a while, as a person at work does, so that controls which belong together are used one after another. And it runs in a window as narrow as a phone as well as in a wide one. The page keeps the clock, the frames and the timers itself and moves them by the dice, so the same dice give the same run on any computer and a failure can be repeated.

After every action:

- **The model is sound.** Every point and normal is a number, every corner of a triangle is a real point, the mask stays between 0 and 1, the levels agree with each other, and the rig is one that every tool and every file can take.
- **The controls tell the truth.** Undo and Redo are lit exactly when there is a step to take. The level, the brush, the point count and the name of the model on screen are the ones in use. Solo and wireframe are shown exactly while they are on, and in Animate the frame that is read is the frame on the timeline. Every control in reach has a name a screen reader can say. In a hunt, nothing that floats over the picture may lie on another.
- **The copy a stroke starts from is current.** A stale one would make the next Undo return the wrong surface.
- **One new step in the history can be taken back.** Undo returns the model exactly as it was before the action, Redo exactly what the action made.
- **Nothing fails in silence, or in machine words.** No error, no broken promise, and what the app refuses, it refuses in plain words.

Every so often:

- **The picture is the model.** The points, normals, mask and paint held by the graphics card are read back and compared with the model, number by number.
- **What is kept up to date in pieces equals what is made anew.** The normals in use equal normals computed from nothing. The tree that answers every pick gives the same answer to 24 picks as a tree planted anew.
- **The work can be saved.** The project is written, reopened and written again: the same points, mask, paint and levels, and the same file byte for byte.
- **The work can leave.** Every format writes a file and reads it back with the same triangles. A file the app wrote, dropped back on the page, opens.

**What it found.** Five bugs. Two are beyond the reach of a hand but within reach of a plugin or a fast script. The other three are three clicks away.

- **Hidden controls still worked.** An early hunt pressed Subdivide while the New mesh panel showed its preview. The button is hidden then, yet its handler ran, and Undo afterwards returned a broken model. The level, mask, paint and pin handlers now do nothing during a preview or a stroke, as the other handlers already did.
- **A dialog opened again in the instant it closed lost what it showed.** The browser reports a closing a moment later. That late report swept away the model that was already on review again, so Import did nothing, and it blanked a model sheet that was already open again. This one did not show as a failed check. It showed as a run that did not repeat: the same dice ended in two ways, depending on when the report arrived.
- **A motion that did not fit took the shape keys away.** In Animate, a walk is offered to a figure that has no legs. It is refused with the reason, as it should be. But the clip on screen had already been put aside for the new one, so its shape keys stopped moving, and the next frame failed. On the Glance example that is: Animate, Motion, Add. A refused edit now gives back what it took.
- **A plugin's shape could start only at Low.** In New, a shape that a plugin brought comes with one level of detail. The Low, Mid and High buttons assumed three, so Mid and High failed without a word. With the example plugin that is: New, Star, Mid. The finer levels are now made by splitting, and a plugin's shape starts at any level, as the built-in ones do.
- **Solo ended, and the page still said Solo.** With one part shown alone, choosing another part in the list brings all parts back. The point count and the status line went on saying Solo, with the numbers of a part that was no longer alone. Both are read again now.

The hunt also corrected the page itself, four times. An export holds the level on screen, not the finest one. A project file keeps each point at its place in the scene the model came from, so a number too small to show beside that place, such as 0.00000000000000001, reopens as zero. A click made up by a script reaches a button that is switched off, which a person's click never does: the dice no longer send one. And the status line speaks of other things for a moment, such as a new pressure, so it may be silent on Solo while Solo lasts. What it may not do is speak of a Solo that is over.

**What it did not find.** 106 hunts with other dice ran 400,412 actions, heavy models and playback included, a third of them in a window as narrow as a phone. Each bug showed in the first hunts that went where it lived, and stayed away after its fix: the last nine hunts, through all sixteen places, wide and narrow, were clean. In all, the hunts compared the graphics card's copy with the model more than 192,000 times and made 538,864 checks.

### A window as narrow as a phone

The first hunts in a phone-sized window stopped within seconds, at things that needed no dice. So the phone got a page of its own, [`tests/phone.js`](tests/phone.js). Each check in it was written first and failed until the fix was made.

<img src="docs/guide/phone-animate.jpg" width="230" align="right" alt="Animate on a phone: the figure with its joints in the upper half of the screen, the controls in the lower half">

- **The panel covered the model.** New, Transform and Animate opened over two thirds of the screen, on top of the model they change. They now open below it, and so does the small dialog that mixes in a pinned shape or sets the strength of a layer. The picture keeps the upper half, redrawn at its new size, and the brushes step aside until the work is done.
- **Drawing did not put the options away,** though it was meant to. The stroke that began swallowed the press that should have closed them.
- **A model that went out of sight stayed there.** Frame was hidden below 720 px, and a phone has no F key.
- **Exit Solo lay half under the look switch.** With no Escape key, that button is the way out.
- **In Animate, a finger could turn the figure, but nothing could zoom it.** Two fingers now zoom and move the view, as they do while sculpting, and the browser no longer takes those touches for its own scrolling.
- **Around 640 px wide the navigation bar broke into two rows.** It was centered in a way that let it use only half the width.

The page runs at the narrowest window the suite can open, 492 px on Windows, and passes by hand at 320 × 568, 360 × 640, 390 × 780, 412 × 915 and 540 × 720. The accessibility audit covers New, Transform and Animate on a phone as well.

**A sweep of the layout.** One window size proves little about the next. So [`tests/layout.py`](tests/layout.py) opens the app in twelve sizes from 320 to 1600 px, with a mouse and with touch, in ten settings each: as it opens, with a long model name, with large controls, left-handed, in Solo, in Solo with large controls, and with New, Transform and Animate at work, Animate with either hand. In each of the 240 layouts, nothing that floats over the picture may lie on another, stick out of the picture, or make the page scroll sideways, and a panel at work may not cover the picture. The sweep, the dice and a look at the same settings found five things. Three are in settings made for people who need them:

- **Left-handed, the Animate panel covered the whole window.** The options are on the left then, and the panel measured its width from the wrong edge. The figure was gone and the timeline was a sliver. The panel now sits over the options on whichever side they are.
- **With Large controls on, the taller navigation bar ran into the look switch,** and at some widths the look switch ran into Exit Solo. The gaps between them were fixed numbers. They now follow the height of the bars, whether the controls are small, touch-sized or large.
- **The left-handed layout was one pixel wider than the window,** enough for a sideways scrollbar. A heading meant for screen readers stood just past the right edge of the mirrored page.
- **In a window from 1161 to 1256 px wide the look switch lay under the end of the navigation bar.** No test window had that width.
- **A long model name ran under the navigation bar.** It is cut short before the bar now.

Now all 240 layouts are clear.

## Limits

- 4,200,000 points and 8,400,000 triangles in one sculpt. 12 subdivision levels. Files up to 480 MB.
- Color lives on points. There are no UV maps to paint on. Only the USDZ export turns the paint into a picture, with a block of two by two dots for every triangle: right for showing the model, not a map another program can paint on. It holds up to 2,097,152 triangles. The scene inside a USDZ is text, so a figure of 340,000 triangles weighs 60 MB: step down a level for a phone. The package follows Pixar's specification: stored, every file at a multiple of 64 bytes, the scene first. Here it is opened with Python's own zip and picture readers, which find the color of every corner in the picture. Checks in OpenUSD and Blender join the [public proof](#proof-that-the-files-open-elsewhere) with this change, and its page says how they went. It was not tried on an iPhone.
- Triangles only. No quad remeshing, no dynamic topology.
- Skeletons and clips from other programs are not imported. No GoZ, no Draco. USD is written as text (`.usda`). A rig goes into it as a skeleton with the clip on screen playing and the other clips beside it: USD lets a skeleton play one clip, so another program plays that one. USD is read as text, binary and package, with references into other files, variants, scattered copies and USD's own solids (sphere, cube, cylinder, cone, capsule), but without skeletons, materials, curves and point clouds: the import names what it left out.
- A clip is 120 frames, four seconds, and loops.
- Through a lens the eye's distance is measured when the lens is chosen, when a model opens and when it is framed, not while it is sculpted. The eye always looks at the middle of the model. Model sheets are flat.
- Every frame draws every triangle. A weak graphics card will show it in the lit looks first.
- A very large brush on millions of points is slow: one dab then moves 50,000 points or more and takes a twentieth of a second, or more when the computer is busy. Step down a level for big changes.
- All of this runs on one processor core. A browser page opened from a folder may not share memory between threads.
- The phone layout is checked in windows as narrow as a phone, with touch switched on in the browser, not on a phone in the hand.
- Drafts live in the browser's storage and can vanish with it. **Save project** is the copy that counts.
- No program can promise that a file opens in software it was never tried in. The [proof](#proof-that-the-files-open-elsewhere) says exactly what was tried.

## More to read

- **[Guide](guide.html):** the whole program, task by task.
- **[AI tools](tools/README.md)** and the **[playbook](tools/playbook.md)** an AI follows to build good characters.
- **[Plugins](plugins/README.md):** write one in a page of JavaScript.
- **[Every downloaded test model](docs/corpus.md).**
- **[Specification](SPEC.md):** what counts as done, and how costs are bounded.
- **[Notes](docs/older-notes.md)** and **[workshops](docs/workshops.md)** from earlier versions: long studies of single techniques, with the older example characters.
