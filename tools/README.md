# ClayMaker automation · MCP and CLI

Use this when a script or an AI client needs to inspect a mesh, set up a character rig with rigid or parent-blended joints, adjust keyframes, compare poses or generate a deliverable. It is a **file workflow**, not remote control of an open tab. For manual work see the [artist guide](../guide.html).

## Requirements

- The full checkout, Python 3.10+ and a WebGL 2 capable Chromium browser. Tested on Windows with Python 3.13 and Edge. No pip packages, API keys, cloud account, network listener or model download needed by ClayMaker.
- By default the runner looks for `chromium`, then `google-chrome`, then Edge at its usual Windows path. Override with `--browser "absolute path to executable"` or `CLAY_BROWSER`. Use an actual executable, not a shell command. `python` may be `python3` on your system.
- Use an empty, dedicated directory for each client. Copy only models you are comfortable sharing into it. The directory is created if missing. Do **not** use your home directory or checkout as the workspace.

## Try a build without an AI client

From the checkout root in PowerShell:

```powershell
'{"frames":[0,20,59,86]}' | python tools/clay_mcp.py --workspace jobs --run clay_build
```

In a POSIX shell, use:

```sh
printf '%s\n' '{"frames":[0,20,59,86]}' | python tools/clay_mcp.py --workspace jobs --run clay_build
```

Expect one JSON report on stdout. Look under `files` for three workspace-relative paths in a new `job-...` directory. Open `scene.clay.obj` in ClayMaker, choose Animate and press Play. Open `scene.glb` in a compatible external viewer. `preview.png` is a transparent render, not a screen capture of the editor.

![Four poses rendered by the CLI](../mcp-poses.png)

For a portable scripted call, send a JSON object on stdin. No shell interpolation is needed:

```python
import json, subprocess, sys

def clay(tool, **arguments):
    cmd = [sys.executable, 'tools/clay_mcp.py', '--workspace', 'jobs', '--run', tool]
    return json.loads(subprocess.check_output(cmd, input=json.dumps(arguments).encode()))

scene = clay('clay_inspect')
tip = next(j['id'] for j in scene['joints'] if j['name'] == 'Bristles')
result = clay('clay_build', frames=[0, 20, 59, 86], view='Isometric', changes=[
    {'joint': tip, 'keys': [[20, 7], [59, -6], [86, 3]]}
])
print(result['files'])
# Start the next operation from this result, not the built-in figure.
again = clay('clay_inspect', source=result['files']['project'])
assert again['joints'][tip]['keys'] == [[20, 7], [59, -6], [86, 3]]
```

## Connect an MCP client

Register a **local stdio** server. Clients that use `mcpServers` can use this example for the current Windows checkout. Change paths to match your computer. `command` must resolve inside your client's environment; use an absolute Python executable if the GUI does not inherit PATH. Pass each argument separately. Do not add `--run` for MCP.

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

The client launches the process and sends newline-delimited UTF-8 JSON-RPC. The server supports `initialize`, `ping`, `tools/list` and `tools/call`, ignores notifications and sends tool failures as `isError: true`. It serves calls serially. It does not implement HTTP transport, resources, prompts, streaming progress or live cancellation. A terminal launch without `--run` waits for a client. No AI service is embedded; select a model in the client that supports tools and, if desired, image inputs.

Example instruction for a connected assistant:

> Inspect Ink Dancer. Find Bristles by name and verify its parent. Build a four-frame sheet at 0, 20, 59 and 86. Make a second version changing only the Bristles track, with angles between −7 and +7 degrees. Compare the two sheets using the same camera. Tell me which version you prefer, list the exact keys, and return both project paths. Don't alter unrelated joints.

## Tool contract

### `clay_inspect`

```json
{"source":"robot.obj","firstPart":1}
```

Omit `source` to use the built-in Ink Dancer. Allowed inputs are a single workspace filename ending in `.obj`, `.clay.obj`, `.off`, `.stl`, `.ply` or `.glb`, or a generated `job-.../scene.clay.obj` or `job-.../scene.glb` path. Use forward slashes. No arbitrary nested directories, absolute paths or URLs. Maximum 16,000,000 bytes. The same format restrictions apply as in the editor. Static model import keeps available vertex colors. Use approved, trusted files only.

Returns active-level `vertices`, `triangles`, total `parts`, `components` and `joints`. Part numbers start at **1**, as in the editor. Joint IDs start at **0**; a root's parent is **−1**. Component counts cover the finest topology; `joint` reports the first point's assignment, or null for an unrigged source. Page through groups 100 at a time with `firstPart: 101`, `201`, etc. A reread is a new browser job. Inspect does not write workspace output.

### Fit a joint for inspection

`clay_build` and `clay_pick` accept optional `focusJoint` (zero-based, 0–127). Use `clay_inspect` to resolve the name first. A missing rig, unknown ID or selection without active points is an error. By default only the joint’s own bindings count. Add `includeChildren:true` to include all descendants. Omit this field for a full-scene fit.

```json
{"focusJoint":3,"frames":[0,24,84],"view":"Front"}
```

![Head close-ups on a common scale](../portrait.png)

To sample the first two tile centers of that sheet, reuse the same **three** frames, view, focus joint and returned project path. Do not drop frame 84: it contributes to the shared fit.

```json
{"focusJoint":3,"frames":[0,24,84],"view":"Front","pixels":[[192,192],[576,192]]}
```

The fit uses directly bound vertices only, not descendants. Other objects can still cover them. Check the returned hit joint before applying an edit. The index list is built once per request from binding runs, O(R + S) for R runs and S selected vertices. Bounds then cost O(S) per pose; posing, rendering and picking still use the whole visible assembly. The stdio test compares a two-frame focused export byte for byte with the full-scene GLB and checks both tile centers against Head.

### Track a moving detail

For a small moving part, set `follow` to `true` with `focusJoint`. Use `clay_inspect` first if you do not know the binding. Try this `clay_build` request:

```json
{"focusJoint":13,"follow":true,"frames":[0,20,59,86]}
```

![Tracked brush at four frames](../follow.png)

Use `clay_pick` with the same settings. These are the four tile centers in the original 1536 × 384 image:

```json
{"focusJoint":13,"follow":true,"frames":[0,20,59,86],"pixels":[[192,192],[576,192],[960,192],[1344,192]]}
```

All four should hit Bristles on the built-in example. For edited scenes, add the returned project as `source` to the pick request. A camera target does not guarantee a hit: foreground objects can occlude it. Check the returned `part` and `joint` before painting at `rest`. To compare world-space travel, omit `follow` from both requests instead.

Tracking fits a sphere around the directly bound vertices once, then moves its center with the joint matrix. Magnification stays fixed. Picking inverts the specific tile’s camera, not a shared offset. This is a PNG preview option: the project and GLB do not gain an animated camera. The integration test checks the tracked project against an untracked build byte for byte.

### `clay_pick`

This read-only tool maps pixels in a ClayMaker render to the **rest** mesh, even on an animated multi-frame sheet. It recomputes the geometry from the same source and camera, not from PNG bytes. Give it the returned `files.project` after edits, not the original input. For the built-in, unedited Ink Dancer:

```json
{"view":"Front","frames":[0,20,59,86],"pixels":[[1266,300],[5,5],[90,300]]}
```

Coordinates are integer `[x,y]` indices from the top left of the full original PNG, starting at zero. The tool samples pixel centers. A single frame is 768²; a sheet has 384² tiles in row-major order, at most four across. Use exactly the same `frame` or ordered `frames` and `view` as the build, since the camera is fitted to the full set of poses. Undo any resizing or cropping before sending coordinates. Out-of-image requests fail; background and unused cells yield `null` in `hits`, preserving input order. Send 1–128 pixels per request.

`parentWeight` is the interpolated parent contribution at the hit (0–1). It is zero on rigid or unrigged surfaces, and null for triangles spanning different primary joint IDs. Unlike `mask`, it survives a ClayMaker animated GLB round trip. The picker interpolates the three vertex weights rather than re-evaluating radial falloff at the pixel.

A hit includes `frame`, `part` (one-based), `joint` (zero-based or null), `locked`, `mask` (0 free to 1 protected), `rgb` (unlit color over the default material), `rest` and `posed` in working units. Use `rest` in stroke paths. The nearest front-facing triangle wins. Its interpolation weights map back to the same triangle before animation; no inverse rig solving is needed. As with the editor, the first vertex identifies the controlling joint. Sampling a silhouette or coincident triangles may differ from GPU rasterization at an edge; choose an interior pixel. Masks, locks and color are reported separately.

Using the `clay` Python helper above:

```python
settings = dict(view='Front', frames=[0,20,59,86])
base = clay('clay_build', **settings)
source = base['files']['project']
point = [[1266,300]]
hit = clay('clay_pick', source=source, pixels=point, **settings)['hits'][0]
assert hit and hit['joint'] == 13 and not hit['locked'] and hit['mask'] == 0
mark = dict(part=hit['part'], brush='Paint', radius=.1, strength=1,
            path=[hit['rest']], rgb=[21,98,185])
result = clay('clay_build', source=source, strokes=[mark], **settings)
check = clay('clay_pick', source=result['files']['project'], pixels=point, **settings)['hits'][0]
print(hit['rgb'], check['rgb'], result['effects'])
```

![Comparison of a blue mark painted via a frame-86 pick](../pixel-paint.png)

This example changes only pigment, so the camera still matches. Geometry, pivot or timing changes may shift the target. Reinspect the new PNG in that case. `indexedTiles` counts distinct requested nonempty tile slots, not hits. `indexedPoses` counts distinct frame indexes built. A query evaluates each distinct frame for the shared camera, skips normal rotation and GLB/PNG output, and builds one spatial index per queried frame. Batch related pixels in one request. Indexing is linear in active vertices plus faces per queried frame; worst-case testing can still scan every triangle per pixel.

### `clay_build`

For example, after inspecting a robot with an unrigged, disconnected part 2:

```json
{
  "source":"robot.obj",
  "changes":[
    {"part":2,"parent":0,"name":"Forearm","axis":"X","keys":[[30,25],[90,-25]]}
  ],
  "frames":[0,30,60,90],
  "view":"Right"
}
```

- `source` works like inspection. An empty request builds the original Ink Dancer. For a static source without edits, GLB stays static. The first change on an unrigged model creates a stationary Root joint at ID 0.
- `changes` applies in order, maximum 128 entries. Edit by `joint` **or** bind one connected `part` or a `parts` list of 1–128 distinct one-based indices to a new child of `parent`. A group shares one hinge; its default pivot averages all group vertices, not part centers. Later rebindings win without deleting earlier joints. Each new joint is appended. Binding replaces the entire part's old assignment across levels. Inspect before rebinding. There is no automatic anatomical segmentation, inverse kinematics or blended weighting.
- `name` is an optional printable label up to 48 UTF-16 units. `axis` is `X`, `Y` or `Z`. `pivot` is `[x,y,z]` in normalized ClayMaker working coordinates, not OBJ source units or screen pixels. Leave it out to keep the existing pivot or use the component centroid for a new binding. New joints default to Z roll.
- `keys` **replaces** the selected joint's track. Omit to preserve it. An empty list restores the original Swing. Use strictly increasing integer frames 1–119 with angles from −45 to +45 degrees. Frames 0 and 120 are rest. A clip is four seconds at 30 fps. No more than 128 joints total.
- `view`: `Front` (default), `Right`, `Left`, `Back`, `Top`, `Bottom` or `Isometric`. `frame` defaults to 0 and renders a single 768 × 768 image. Instead, `frames` takes 2–8 frame numbers in the requested order, inclusive range 0–120. Sheets use 384 × 384 tiles, up to four per row, left to right then down. By default one camera fit covers all requested poses; `follow:true` pans between them at constant scale. Separate jobs refit independently, so exported pixels are not a fixed-camera numerical comparison between jobs.
- The PNG uses the active subdivision level. The GLB uses that level and the full animation if present. The project keeps editable rest geometry, levels and motion. The frame request never bakes a pose. MCP returns a JSON text content block and one PNG image block. CLI returns only the JSON report; the PNG is on disk either way.

### Filigree

For `clay_inspect`, `clay_build` and `clay_pick`, `filigree:true` selects the featured character. Omit other model selectors, including `source` and `primitives`. On a later job, use the returned project as `source` **instead** of `filigree:true` to retain edits. This example is exercised by [the stdio tests](../tests/mcp.py).

**1. Inspect before editing.** Send to `clay_inspect`:

```json
{"filigree":true}
```

Expect 45,580 points, 89,844 triangles, 329 parts, 28 joints and four layers. The first 100 components are only one page. Use `firstPart:308` for the appended pieces. Head 5 parents Left tassel 26 and Right tassel 27. Each binds 662 points, including existing chains. `boundPoints` covers all parts, not just this page.

**2. Render a reversible study.** Send to `clay_build`:

```json
{"filigree":true,"focusJoint":5,"follow":true,"frames":[0,32,45,65,45,32]}
```

The [first four tiles](../filigree.png) are row one. Frame 45 repeats in row two. `frames` retains request order; `uniquePoses` is 4. Pose buffers and GPU renders are reused within this job only. With U unique frames, F requested tiles and V active vertices, pose arrays take O(UV) rather than O(FV); output pixels still scale with tile count. This is not a persistent session. Recorded SHA-256:

- Project (7,606,279 bytes): `eaec1b8f10169fbe1c2fed1bf2eb8ffc29d45fb181dfc79efee5e7f1629f41ff`
- [Animated GLB](../filigree.glb) (8,602,300 bytes): `9e5cbf36cae00cc2d98d4568f1a017ed1faf1213a064ff4447f165b10293bfd8`

**3. Check pixel-to-surface targeting.** Send to `clay_pick` on the original six-tile layout, not the cropped illustration:

```json
{"filigree":true,"focusJoint":5,"follow":true,"frames":[0,32,45,65,45,32],"pixels":[[960,192],[192,576]]}
```

Expect two identical non-null hit reports, `indexedTiles:2` and `indexedPoses:1`. Use `rest` rather than `posed` coordinates for sculpting. Re-pick if the source, pose or camera changes.

**4. Direct the right tassel.** Substitute the first build’s returned project path. Send to `clay_build`:

```json
{"source":"job-REPLACE/scene.clay.obj","changes":[{"joint":27,"copyFrom":26,"frameOffset":8}],"focusJoint":27,"follow":true,"frames":[30,38,42,50]}
```

The six new key times should be 22, 38, 50, 68, 89 and 109. The test compares every other joint report and all four layers to the input. Open the new project to accept the change or retain the prior one. Neither build overwrites the source.

### Atelier

To review every interior Blink stop plus the rest pose and Smile peak, use `clay_build`:

```json
{"atelier":true,"focusJoint":3,"follow":true,"frames":[0,39,45,51,55,59,64,65]}
```

[Rendered sheet](../atelier-keys.png). Read left to right, four frames per row. In Animate, start at 0, select Blink and press Next layer key six times to visit the six middle tiles. For a client generating its own list, read `layers[].pulse` via `clay_inspect`, combine the peak, start, end and extra key frames, then exclude 0 and 120 and sort numerically. Build accepts at most eight frames per sheet. Changing the camera or frame list does not trim the exported clip; this job produced a byte-identical `atelier.glb`.

Pass `atelier:true` to `clay_inspect`, `clay_pick` or `clay_build` instead of `source`, `primitives`, `expressive` or `kingfisher`. The default remains Ink Dancer for existing clients. Reproduce the [full-body sheet](../atelier.png) and [animated GLB](../atelier.glb):

```json
{"atelier":true,"frames":[0,30,45,65]}
```

For the [portrait sheet](../atelier-face.png), use the same frames and fit to Head:

```json
{"atelier":true,"focusJoint":3,"frames":[0,30,45,65]}
```

Expect 42,900 vertices, 307 components, 24 joints, Smile, Blink and two flutter tracks. Joint 21 is Crown curl here, **not** Kingfisher’s left ornament. Inspect the joint names before transferring edits. When picking, repeat the same camera and frame order. For a follow-up job set `source` to `files.project` and omit `atelier` so the agent keeps prior edits.

**Glove elbow.** Joint 22 inherits Glove (9) and carries a continuous sleeve with a painted transition. Use `clay_build` for the [four-frame study](../elbow.png):

```json
{"atelier":true,"focusJoint":22,"frames":[0,30,64,80]}
```

To recover the attachment for editing, copy the current `atelier.glb` to the workspace and run:

```json
{"source":"atelier.glb","maskFromJoint":22,"focusJoint":22,"frames":[0,30,80]}
```

Use the returned project for Mask strokes, then `changes` with `joint:22` and `blendFromMask:true` to commit the new weights. Check `joints[22].parent` is 9 and `blendFromMask` is true first. Older Atelier projects have no joint 22. The new continuous sleeve replaces two pieces; do not mix shapes or reuse old vertex indices across revisions.

### Full Glance

Run `clay_build` to subdivide all 290 components once:

```json
{"expressive":true,"subdivisions":1,"focusJoint":3,"frames":[0,30,45,65]}
```

[Rendered sheet](../full-glance.png). Expect 131,148 points, 261,136 triangles, 21 joints, Smile (450 offsets) and Blink (12,040). In the recorded run the project was 17,666,620 bytes, SHA-256 `aad251d05d41a3bae3cfa267fb9f0f3db5661fbe063c4003e3c31545866428a5`; the GLB was 17,470,052 bytes, SHA-256 `e5be2285a504ae34ddd9e9eefe89bbff758036c8469dad0aad2489b11ee2eee8`.

`clay_build` and `clay_inspect` now report `remaining` in finest-level points, triangles and additional subdivision levels. This project has `{"points":49098,"triangles":99312,"levels":2}`. Its GLB has three level slots remaining because only the active resolution was exported. Neither file can be split globally again, but a face split fits. These counts do not estimate layer or file-size growth.

### Three-axis turn

Start with Bow and insert a Z roll **above Head 4**, leaving the existing X tilt at 3. The new controller is 4; Head becomes 5 and later IDs shift by one. This `clay_build` recipe reproduces the desktop example’s motion and [portrait](../turn.png), without changing the original Bow preset:

```json
{"bow":true,"insertAxis":{"joint":4,"axis":"Z"},"changes":[{"joint":4,"keys":[[18,-4],[32,-7],[45,5],[65,8],[82,-3],[102,2]]}],"focusJoint":5,"follow":true,"frames":[0,18,32,45,59,65,82,102]}
```

Expect 26 joints, four sculpt tracks and 42,900 points. The CLI project retains Bow’s base title; the desktop preset is named Atelier · Three-axis turn. Recorded CLI SHA-256: project `e22a8ecec524625cd6fbf5f652bb2a75bf07a3f6c65f1d854372c980126553da`, animated GLB `2000e7ddcdb07fae0918ae23186d68bafca8d86b115814612c8af681bcb65440`. The [stdio test](../tests/mcp.py) checks joint and layer reports on both returns.

### Full Turn

Use the project from [Three-axis turn](#three-axis-turn) as `source`. Replace the sample job directory with the returned one. Run `clay_build`:

```json
{"source":"job-gpojw5g3/scene.clay.obj","subdivisions":1,"frames":[0,32,45,65]}
```

To sample the desktop Back and forth preview, request `frames` `[32,45,65,45,32]` with `focusJoint:5` and `follow:true`. These stops correspond to playback steps 0, 13, 33, 53 and 66. The desktop direction is a preview control only. The exported GLB remains forward; there is no extra reverse clip.

[Full-body sheet](../full-turn.png). For the portrait add `focusJoint:5` and `follow:true`. Both cameras yielded the same animated GLB. The project retains 169,758 points, 338,288 triangles and two levels. The four morphs affect 977, 12,040, 5,137 and 5,568 points respectively. Remaining capacity: 10,488 points and 22,160 triangles. Recorded SHA-256:

- Project (24,449,334 bytes): `cd2a30833ef0d8888f494f2de21402e38da75fe969697a354a248c3ff7460356`
- GLB (16,436,192 bytes): `9a9a9cc1486ba8b27af7c1afb5b46f86861abb36aedcdce115c45b6bff460c19`

Above 131,148 points the GLB writer can store position and normal morph offsets sparsely. This requires a compatible reader, not a separate file or extension. The 32 MB file limit still applies. The [stdio test](../tests/mcp.py) checks restored controls on both files.

### Dense Bow

The desktop shortcut **New → Dense Bow · refined face** builds the same three-level project in one undo step. To reproduce the [eight-frame portrait](../dense-bow.png) with `clay_build`:

```json
{"bow":true,"refinePart":87,"subdivisions":2,"focusJoint":4,"follow":true,"frames":[0,30,45,48,54,59,65,95]}
```

The two flutter peaks are six frames apart. Changing the camera or preview schedule does not trim the four-second GLB. The [Three.js report](../tests/models-results.txt) covers all 8,604,000 Dense Bow vertex poses, not only these eight views.

Build beyond the old point ceiling with two face-only levels. Run `clay_build`:

```json
{"bow":true,"refinePart":87,"subdivisions":2,"focusJoint":4,"follow":true,"frames":[0,30,45,65]}
```

Expect 71,700 points, 142,172 triangles, 307 components and 25 joints. The face has 30,722 points. The Smile layer grows from 229 offsets to 2,362. In the recorded run the three-level project was 10,886,675 bytes (`1e3571f4a3c3197a320fd991eee59754f5e3066a8c11582c77cce8e47e67a926` SHA-256). The active-level animated GLB was 13,402,116 bytes (`3e2345180d829a06f22e18985ac6bd160de3654aa76bcd9bbc4bdc1d667b7aa1`). Reopen either with `clay_inspect` to compare joints and layers. Only the project retains the coarse cages.

To reproduce the localized Move test, substitute the returned project path in a second `clay_build`:

```json
{"source":"job-REPLACE/scene.clay.obj","strokes":[{"brush":"Move","part":87,"path":[[0.1200457289814949,0.7129064798355103,0.15356190502643585]],"strength":0.5,"radius":0.012,"delta":[0,0.005,0]}]}
```

Expect `effects:[63]` and `strokeBytes:768`. The backup contains 64 XYZ triples, but one shift rounds away at Float32 precision.

### Bow: frame a joint branch

Pass `bow:true` to `clay_inspect`, `clay_build` or `clay_pick` instead of other model selectors. This is the same 25-joint scene as New → Atelier · Bow animation. The new tilt is 3, Head is 4, and all later Atelier IDs shift up by one. This `clay_build` request follows the inner Head for a tight portrait:

```json
{"bow":true,"focusJoint":4,"follow":true,"frames":[0,30,39,45,51,59,65,95]}
```

[Portrait sheet](../bow-portrait.png). The GLB was byte-identical to the manual rig recipe below. Do not insert another X axis into joint 3 on the finished preset. Use `atelier:true` when starting from the original 24-joint rig.

`includeChildren:true` requires `focusJoint` and matches Animate → Include child joints. This lets `clay_build` and `clay_pick` use controllers that have no direct bindings. Run `clay_build`:

```json
{"atelier":true,"insertAxis":{"joint":3,"axis":"X"},"changes":[{"joint":3,"keys":[[30,-8],[45,14],[65,-6],[95,3]]}],"focusJoint":3,"includeChildren":true,"follow":true,"frames":[0,30,45,65]}
```

![Atelier bows during the blink](../bow.png)

The new outer tilt is joint 3 and Head becomes 4. The rest of the model stays visible. Follow tracks a fixed sphere on the parent; descendants that move independently may leave that sphere. Omit `follow` to fit all requested poses together. The measured GLB SHA-256 was `db4f48b5f22d0cb00cfcd150e0d1acbafcfe8ca011d134d7d1db16114126dc4a`.

Replace the filename with the returned `files.glb` path in `clay_pick`. Repeat with `files.project` to compare. Do not insert the axis a second time.

```json
{"source":"job-REPLACE/scene.glb","focusJoint":3,"includeChildren":true,"follow":true,"frames":[0,30,45,65],"pixels":[[192,192],[576,192],[960,192],[1344,192]]}
```

The stdio regression checks that all four pixels hit geometry in the requested frames and return identical results from both files. It also rejects focusing the empty joint without child bindings.

### Frame a single part

Use `focusPart` when a joint covers more than the detail you want to inspect. It also works on static meshes without joints. First use `clay_inspect` to find the **one-based** component ID. Run `clay_build`:

```json
{"atelier":true,"focusPart":5,"view":"Left","frames":[0,30,60,90]}
```

![Atelier’s planted boot from the side](../boot.png)

The shared camera fits the active vertices of part 5 across the requested poses. It does not isolate the part, alter geometry, or affect the GLB. Nearby parts can still obscure the target. Do not combine `focusPart` with `focusJoint` or `follow:true`. Use the same frame order, view and focus in `clay_pick`:

```json
{"atelier":true,"focusPart":5,"view":"Left","frames":[0,30,60,90],"pixels":[[192,192],[576,192],[960,192],[1344,192]]}
```

Each center hit returns part 5, Balance joint 1 and `parentWeight:1`. All four rest and posed positions match at approximately `[0.15186235,-0.71246182,0.04579742]`. The automated test also compares the full GLB against an unfocused build byte for byte. When working on another model or revision, check the returned part before using `rest` as a stroke center.

### Ribbon follow-through

```json
{"atelier":true,"focusJoint":4,"follow":true,"frames":[24,39,48,72]}
```

![Left ribbon tracked at four frames](../flutter.png)

The camera follows the primary joint, not the moving tip. `clay_inspect` reports Left flutter at layer 2 (1,271 points, peak 48) and Right flutter at layer 3 (1,380 points, peak 54). Reduce the left sweep to half strength while keeping the other three tracks:

```json
{"atelier":true,"layerPulse":{"index":2,"frame":48,"amount":0.5,"start":24,"end":72},"focusJoint":4,"follow":true,"frames":[24,39,48,72]}
```

Compare the frame 48 tiles. Do not use `layerPulses` for this edit: it replaces the whole schedule. All four slots are in use. Reopen the returned project to keep every layer; the animated GLB also carries the four active targets. Older Atelier files may have only two tracks, so inspect names before scheduling edits.

### Stagger a pair of joints

Use `clay_build` to reproduce the right pendant’s animation from the left. Copy the source keys, shift each five frames later and render four tracked views:

```json
{"atelier":true,"changes":[{"joint":12,"copyFrom":11,"frameOffset":5}],"focusJoint":12,"follow":true,"frames":[0,36,53,99]}
```

![Tracking the right pendant](../pendant.png)

Check `joints[12].keys`: frames 17, 36, 53, 75, 99 and 116. The −13° key moved from 31 to 36. The returned animated GLB matches the bundled file byte for byte. With a fresh Atelier, try `joint:11`, `copyFrom:12`, `frameOffset:-5` to go the other way. No points need rebinding: each pendant retains its own 1,078 direct assignments and painted gradient.

`frameOffset` requires `copyFrom`. It is a whole frame count; omitted means zero. For ordered keys with first frame A and last B, valid offsets are **1−A through 119−B**. The server rejects out-of-range keys rather than clipping or wrapping. Nonzero shifts require keyed motion, not an unkeyed Swing. The endpoints remain at rest at frames 0 and 120, so the lead-in and return durations change. Use `invert:true` to negate the copied angles as well. Edits are ordered and the tracks are independent after copying.

### Inspect a rig before editing

`boundPoints` counts direct, active-level vertex assignments on every joint, including points fully weighted to the parent. It is not the number of points that move. A controller with zero direct bindings can still move descendants. Sum the counts across joints to check coverage on a rigged asset. `firstPart` pages the component list, not the joint totals.

```json
{"atelier":true,"firstPart":201}
```

Run that with `clay_inspect`. Expect 42,900 total; Bristles (13) has 4,350. Now use `clay_build` to clear the painted binding, rebuild it along the shaft and follow the joint:

```json
{"atelier":true,"changes":[{"joint":13,"blendRadius":0},{"joint":13,"blendAlong":[[-0.3902439024390244,-0.3821138211382114,0],[-0.5487804878048781,-0.5914634146341463,0]]}],"focusJoint":13,"follow":true,"frames":[0,12,49,73]}
```

![Tracked brush flex](../nib.png)

Check `paintedPoints` for 746 parent, 1,717 shared and 1,887 child vertices. The automated test reconstructs both this and the Brocade gradient in one job, then compares the exported animation bytes to the original. If a browser returns no report, test its `--headless --dump-dom about:blank` output using a disposable `--user-data-dir`. A zero exit code with empty stdout is not a successful render. Set `CLAY_BROWSER` to a working Chromium executable or Chrome Headless Shell.

### Directional bindings

Rebuild Atelier’s Brocade weights from scratch. This `clay_build` first makes joint 14 rigid, then paints a gradual transition from belt to hem:

```json
{"atelier":true,"changes":[{"joint":14,"blendRadius":0},{"joint":14,"blendAlong":[[0,0.26422764227642276,0],[0,0.02032520325203252,0]]}],"focusJoint":14,"frames":[0,33,57,78]}
```

![Brocade bends below the clasp](../silk.png)

`blendAlong` takes two rest-space XYZ points in working coordinates. Pick them with `clay_pick` using **rest**, not posed coordinates. The first end follows the parent, the second follows the joint. Swap them to reverse the transition. Extend the distance for a gentler bend. Every vertex bound to this joint, including hidden fine levels and separate trim pieces, uses the same projected distance. The result is stored as painted weights, not a live constraint. It leaves protection masks alone.

Use a non-root joint and separate the ends by at least 0.000001 units. Don't combine with `blendFromMask:true` or `blendRadius` in the same edit. Check `joints[14].paintedPoints`: expect 195 parent, 2,097 shared and 410 child. The stdio regression compares the rebuilt GLB byte for byte to Atelier. To retouch, pass the returned project as `source` with `maskFromJoint:14` in the next build.

### Raised knee

Use `clay_build` to inspect the silhouette from the left, matching [the knee study](../knee.png):

```json
{"atelier":true,"focusJoint":23,"view":"Left","frames":[0,30,52,80]}
```

Joint 23 inherits Lifted leg (6). For every painted joint, `clay_inspect` and `clay_build` now include `paintedPoints` with counts of active-level points bound entirely to the parent (`parent`), partially to both (`shared`) or entirely to this joint (`child`). Counts cover all primary bindings, not just the current component page. They are not an anatomical segmentation. Radius blends omit this field.

For this rig expect 529 parent, 264 shared and 795 child points including the shoe. Confirm `joints[23].name` is `Raised knee` before editing. To recover its weights from the current `atelier.glb` in your workspace:

```json
{"source":"atelier.glb","maskFromJoint":23,"focusJoint":23,"view":"Right","frames":[0,30,80]}
```

Use `files.project` as the next source. The restored mask is not an edit to the binding until you submit `blendFromMask:true` on the joint. Older projects may lack the knee or use different vertex ordering.

### Tide

[tools/tide.py](tide.py) emits two ordinary `clay_build` requests, not a separate renderer. From the repository root with a `jobs` workspace:

```sh
python tools/tide.py | python tools/clay_mcp.py --workspace jobs --run clay_build
python tools/tide.py job-REPLACE/scene.clay.obj | python tools/clay_mcp.py --workspace jobs --run clay_build
```

Replace the second argument path with `files.project` from the first response. The first request applies Soft Paint then Firm Move on parts 201–215 and records Brush flex. Expect 467 paint changes and 522 Move changes. The second sets layer 2 to zero at rest, peaks at frame 38, and adds a 65% return at 86. Follow Bristles (13) while rendering. Use the project between jobs: an unscheduled layer is not carried by the first GLB. Compare with [the finished clip](../tide.glb).

### Kingfisher

Use `kingfisher:true` with `clay_inspect`, `clay_pick` or `clay_build` instead of `expressive`, `source` or `primitives`. This builds Glance plus articulated ornaments. Reproduce the portrait and [bundled GLB](../kingfisher.glb) with `clay_build`:

```json
{"kingfisher":true,"focusJoint":3,"frames":[0,30,45,65]}
```

Expect 316 parts, 23 joints, 36,614 vertices, 71,964 triangles, Smile and Blink. Left kingfisher (21) peaks at +12° on frame 26; Right kingfisher (22) reaches −12° on frame 32. Both inherit Head (3). For an AI-directed edit, inspect the keys first, preserve the six-frame delay and supply complete replacement key lists through `changes`. Use `files.project` as `source` for follow-up jobs instead of restarting the example. Match the camera and frames for picking.

### Direct the Glance facial rig

Set `expressive: true` on `clay_inspect`, `clay_pick` or `clay_build` to start with the 21-joint Glance variation. Do not combine it with `source` or `primitives`. This build creates the four-frame study below:

```json
{"expressive":true,"focusJoint":3,"frames":[0,30,65,95]}
```

![Glance: changing gaze and brow angles](../glance.png)

Head is 3. The two gaze joints are 17 and 18 (Y); brows are 19 and 20 (Z). Use `changes` to replace tracks. A matched eye pair keeps the pupils moving together:

```json
{"expressive":true,"changes":[{"joint":17,"keys":[[30,-6.125],[65,7],[95,-3]]},{"joint":18,"copyFrom":17}],"focusJoint":3,"frames":[0,30,65,95]}
```

For subsequent edits or picking use the returned project as `source`, omit `expressive`, and keep the same camera and frames for matching pixel coordinates. These joints rotate mesh pieces; they are not blend shapes. The standard 17-joint rig remains the default.

### Animate a sculpt layer

Use `layerPulses` to **replace the entire track list** after stroke recording. This example moves the smile peak to 30 and blinks later while Smile fades:

```json
{"expressive":true,"layerPulses":[{"index":0,"frame":30,"amount":0.75},{"index":1,"start":50,"frame":55,"end":62,"amount":0.9}]}
```

Use zero to four distinct visible layer indices. `start` defaults to 0, `end` to 120. Both are integer frames with `start < frame < end`. An empty list clears all tracks, not their sculpt layers. Do not combine the plural and singular fields. To check a combined pose, pass the returned project to `clay_pick` at frame 55.

`clay_build` accepts `layerPulse` after stroke recording. Glance already has a Smile layer with resting strength 0 and `pulse: [65,1]`. This changes the target to 75% at frame 30:

```json
{"expressive":true,"layerPulse":{"index":0,"frame":30,"amount":0.75},"focusJoint":3,"frames":[0,30,65,120]}
```

Or record a relief on a new sphere and fade it out, then back in:

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1]}],"recordLayer":"Relief","strokes":[{"part":1,"brush":"Standard","strength":0.8,"radius":0.25,"path":[[0,0,0.5]]}],"layerPulse":{"index":0,"frame":60,"amount":0},"frames":[0,60,120],"view":"Right"}
```

### Repeated expressions on one layer

This tested job replaces Blink’s timing but leaves Smile alone. It closes fully at frame 45, then reaches 80% of the same deformation at 75:

```json
{"expressive":true,"layerPulse":{"index":1,"start":39,"frame":45,"end":51,"amount":1,"keys":[[70,0],[75,0.8],[80,0]]},"focusJoint":3,"frames":[45,70,75,80]}
```

Optional `keys` contains 1–118 strictly increasing `[frame, fraction]` pairs. Use integer frames 1–119 excluding start, target frame and end. Fractions range from 0 (rest) to 1 (target). Extra keys may precede or follow the initial pulse. Omitting `keys` when replacing a track removes its extra keys. Read the fifth `pulse` element for the saved pairs; if absent, there are none. Ordinary joint keys use degrees instead.

The zero-based index refers to the resulting layer stack. Choose one visible layer, an integer frame 1–119 and an absolute strength 0–1. `layerPulse` edits only the selected track. Unrigged models receive a stationary root. The reported `pulse` is `[frame,target]`, `[frame,target,start,end]` or `[frame,target,start,end,keys]`; layer `amount` remains the resting value. The animated GLB includes one target per scheduled visible layer with affected points at the exported level. Reinspect on return: those layers are renumbered from 0 in stack order. Use the project for full editing. `clay_pick` returns the saved surface in `rest` and the morphed, skinned location in `posed`.

### Add an independently keyed rotation

This `clay_build` request adds a nod without replacing Ink Dancer’s head turn:

```json
{"insertAxis":{"joint":3,"axis":"X"},"changes":[{"joint":3,"keys":[[24,12],[84,-9]]}],"focusJoint":4,"frames":[0,24,84]}
```

![Rendered result at frames 0, 24 and 84](../compound.png)

`insertAxis` requires an existing rig and a direction different from that joint's current axis. Use X, Y or Z. Insertion happens after strokes and before `changes`. The new neutral parent takes ID 3 here; old Head 3 becomes 4, and every later ID increases by one. `maskFromJoint` uses the original IDs. `changes` (including parent and copy source) and `focusJoint` use the updated IDs. Focus the inner Head for a face portrait, or use `includeChildren:true` on the outer controller to frame the entire branch. Use `clay_inspect` on the returned project before the next job.

Each insertion uses one of 128 joint slots. Both pivots initially coincide. A child rotates before its new parent; painted or radial influence now blends toward that parent. Use the returned project as a new source to add a third axis. The animated GLB uses standard hierarchical rotation tracks, not a custom multi-axis player.

### Mix two shape studies

```json
{"source":"study.clay.obj","shapeMix":{"source":"before.clay.obj","amount":0.35},"view":"Right"}
```

Place both files in the approved workspace or substitute the two generated project paths. `amount` runs from 0 (current) to 1 (reference). The runner checks both paths with the same file limit and validates indexed faces at every subdivision level. Use matching versions of one sculpt in the same working coordinates. Identical indices do not guarantee compatible anatomy. No alignment, vertex matching or remeshing is attempted.

The current project supplies the paint, masks, locks, source placement and rig. The second supplies positions only. At 0.35 an unlocked point with mask 0.5 moves 17.5% toward the reference. `mixedPoints` counts changed vertices before later transforms and strokes. Each job creates a separate result. Reuse the original two endpoints rather than the last output to compare slider values without compounding changes.

### Record a batch directly

Use `recordLayer` in `clay_build` to capture the net position change from the entire stroke list. This example makes a raised ridge from two strokes, not two sliders:

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1]}],"recordLayer":"Brow","strokes":[{"part":1,"brush":"Standard","strength":0.6,"radius":0.18,"path":[[-0.06,0,0.5]]},{"part":1,"brush":"Clay","strength":0.4,"radius":0.18,"path":[[0.06,0,0.5]]}]}
```

Open the returned project or pass its path as `source`. Inspect `layers`, then set `layerEdit` to `{"index":0,"amount":0}` to remove just the ridge. The new layer starts at 1. Its name must be nonblank and fit 48 UTF-16 units. Earlier transforms and shape mixing are outside the recording. Mask and Paint edits remain separate even when interleaved. Empty batches, no net displacement and layer-limit violations fail without writing output. The extra whole-position copy costs 12 bytes per finest vertex, included in `strokeBytes`; omit `recordLayer` when not needed.

### Compare or resume a stored layer

Hide a layer for an alternative render without erasing its offsets:

```json
{"source":"layered.clay.obj","layerVisibility":{"index":0,"visible":false}}
```

The hidden layer reports `amount: 0` and `restoreAmount` with its saved strength. Use the **returned project** and `visible: true` to restore it. Repeating the same visibility request does nothing. A GLB carries the evaluated surface, not the slider. Show a hidden layer before editing it.

Continue the Brow recipe above using its original full-strength project as `layered.clay.obj`:

```json
{"source":"layered.clay.obj","resumeLayer":0,"strokes":[{"part":1,"brush":"Clay","strength":0.35,"radius":0.14,"path":[[0,0.06,0.5]]}]}
```

`resumeLayer` uses a zero-based index and requires a visible, unlocked layer at 1. It merges the batch into that layer, not the end of the list. Do not combine it with `recordLayer` or baking. A batch without geometric displacement fails. If the new strokes exactly cancel an existing layer, its empty slider disappears; inspect indices again. Both recording modes include the full position copy in `strokeBytes`.

### Create and adjust persisted sculpt layers

```json
{"source":"before.clay.obj","shapeMix":{"source":"study.clay.obj","amount":0.5,"layer":"Cheek"}}
```

The reference here is the finished study. `layer` saves the masked position differences as a named additive offset. Use the returned project as `source` below (replace `layered.clay.obj` with the returned job path, or copy it under that name).

```json
{"source":"layered.clay.obj","layerEdit":{"index":0,"amount":0.8}}
```

To rename and adjust together, use the optional `name` field. For rename only, reuse the exact `amount` from `clay_inspect`. Names are trimmed and must contain 1–48 UTF-16 units. Do not combine rename and bake. Opening this project in History preserves fractional strength until you move the whole-percent slider.

```json
{"source":"layered.clay.obj","layerEdit":{"index":0,"amount":0.625,"name":"Brow · 眉"}}
```

To commit the earlier 80% strength, remove the slider and refine the mesh, use a source with room for one more level:

```json
{"source":"layered.clay.obj","layerEdit":{"index":0,"amount":0.8,"bake":true},"subdivisions":1}
```

`bake` defaults to false. At zero strength, baking discards the offset. Reinspect layer indices afterward. `subdivisions` adds 1–3 linear splits starting at the finest level and makes the new finest level active. Omit it to retain the current level. Remaining layers inherit mean endpoint offsets. The four-level, 180,246-point, 360,448-triangle and 32,000-layer-entry limits still apply. Mixing happens **before** refinement, so use matching source cages. After refinement, inspect again before targeting small features.

Regression: two splits of two disconnected triangles yield 30 points and 32 faces. A single offset expands to ten entries; baking at zero returns the plane. A separate joint-binding plus layer-creation test catches stale rig metadata that previously caused the GLB to omit the new joint.

`clay_inspect` and `clay_build` report `layers` in zero-based order with `name`, `amount` and `points`. `layerEdit` adjusts one existing layer from 0 to 1 without replacing the other layers. If used with `shapeMix`, the adjustment runs first. A locked point blocks an edit of its layer. Later masks do not change the stored offsets. Use up to eight layers, 48 UTF-16 units per name and 32,000 total point entries. The offsets are fixed in working space. Only the editable project stores the whole stack. An animated GLB can restore up to four exported tracks and their active-level layers. PNG reflects the requested pose. Sculpt layers are distinct from the capped Layer brush.

### Load an existing attachment for retouching

```json
{"maskFromJoint":4,"changes":[{"joint":4,"blendFromMask":true}],"frames":[0,39,96]}
```

This converts Left ribbon’s radial blend into painted weights. To retouch an existing ClayMaker project or animation GLB, add `source` and use an existing zero-based joint with a radius or painted weights. `maskFromJoint` loads the parent contribution into the editable mask on that binding across all available levels. It leaves other masks unchanged. Missing, rigid and unrigged targets fail. It runs before transforms and strokes, so the recovered mask can also protect geometry. Use Mask strokes for corrections, then `blendFromMask:true` in `changes` to capture them. Omit the recapture to leave the rig unchanged. Radial values round to bytes on capture; already painted values retain their precision. GLB does not include unrelated protection masks.

### Paint parent weights with a Mask stroke

```json
{
  "primitives":[{"shape":"Sphere","size":[1,1,1],"detail":2}],
  "strokes":[{"part":1,"brush":"Mask","strength":1,"radius":0.45,"path":[[0,0,0.5]]}],
  "changes":[{"part":1,"parent":0,"name":"Bend","blendFromMask":true,"keys":[[30,30],[90,-30]]}],
  "frames":[0,30,90],"view":"Right"
}
```

Masking happens before binding. This creates a stationary Root and a child called Bend, then captures the mask as parent influence on that child. For existing joints use `joint` instead of `part` and `parent`. The whole selected binding is sampled, not just the last stroke. Dark areas follow the immediate parent, clear areas the selected joint. The captured values are rounded to 0–255. Later protection edits do not update them. An empty mask captures zero influence.

Use `blendFromMask:true` **instead of** `blendRadius`. A root cannot capture. Set `blendRadius:0` to restore rigid motion. `clay_inspect` reports `blendFromMask:true` and radius 0 when painted weights are active. Verify `parentWeight` with `clay_pick`; use the project as the next source if you need the original editable mask. A GLB carries the captured weights but not the protection mask.

### Soften a joint attachment

```json
{"changes":[{"joint":4,"blendRadius":0.42}],"focusJoint":4,"frames":[0,39,71,96]}
```

Try a second build with `blendRadius: 0` and compare the ends against the attachment. The radius is a rest-space distance in working units, not a percentage. A positive value up to 20 requires a parent. It applies after any parent and pivot changes, including on a newly bound part. `clay_inspect` reports `joints[id].blendRadius`. Omitting the field preserves the current radius unless you detach the joint, which clears blending.

Near the pivot, the parent has more influence. The child weight is `t*t*(3-2*t)` where `t = min(1, distance / radius)`. Beyond the radius, or with radius zero, the child owns the whole motion. GLB exports the resulting weights. Editing rest geometry changes them. Part reports and `clay_pick` still identify the primary joint. Follow tracks that joint’s rigid transform, not the deformed surface. Use `rest` from a fresh pick before sculpting. This does not import arbitrary third-party skins.

### Transfer a motion track

```json
{"changes":[{"joint":5,"copyFrom":4,"invert":true}],"frames":[0,39,78]}
```

This copies Left ribbon to Right ribbon, reversing local angles. Inspect joint 5 at frame 39: −10° instead of the source’s +10°. `copyFrom` is a different, existing zero-based joint. It copies Swing, keys and interpolation, not parent, pivot, axis, identity or bindings. Each key is independent. An unkeyed source clears target keys. The copy takes O(K) time and space for K source keys, excluding validation and posing. Changes run in order. Use `copyFrom` instead of `keys`; `invert` is optional and requires `copyFrom`. You may override `curve` after a keyed copy in the same change.

### Choose how poses connect

Pass `curve` in `changes` on an existing keyed joint or alongside its first keys. The setting applies to the entire joint. `Smooth` eases at the endpoints, `Linear` keeps constant angular speed between keys, and `Hold` switches at key times. The angle is local to the parent. Frame 120 returns to zero even in Hold mode.

```json
{"changes":[{"joint":8,"curve":"Hold"},{"joint":13,"curve":"Linear"}],"frames":[20,37,38,59]}
```

Inspect the returned project and animated GLB: `joints[8].curve` should be `Hold` and `joints[13].curve` should be `Linear`. Omit `curve` to preserve existing timing. Clearing keys with `keys:[]` removes the setting; unkeyed Swing reports `curve:null`. Assigning a curve without keys fails. Old projects with keys default to Smooth. Linear and Hold export as native glTF quaternion interpolation and STEP tracks, respectively.

### Rename and reparent without rebinding

Use `clay_inspect` to look up zero-based joint IDs on the intended source. This request uses the built-in Ink Dancer and changes only the waist curl, keeping its keys and vertex assignments:

```json
{"changes":[{"joint":15,"parent":1,"name":"Belt flourish"}],"frames":[0,33,63,94]}
```

- With `joint`, omit `parent` to leave it unchanged, set it to `-1` for an independent root, or choose an existing ID **less than** `joint`. Self and later IDs are errors even when a later joint would not form a cycle. The forward-only hierarchy keeps IDs stable. Names must contain non-whitespace text.
- With `part` or `parts`, a new child still requires an existing nonnegative parent. Do not supply `joint` for a new binding.
- The rest pivot, local keys and downstream children remain attached unless explicitly edited. The inherited pose can change. Compare the same frame at the same view before and after. Inspect the returned project to check IDs and use that project as `source` for further refinements.

### Construct and position pieces

<a id="porcelain"></a>

**Porcelain — selective subdivision.** Copy [Rose](../rose.glb) to the workspace. Run this `clay_build` job:

```json
{"source":"rose.glb","subdivisions":1,"refinePart":87,"strokes":[{"brush":"Move","part":87,"connected":true,"path":[[0.118,0.704,0.153]],"radius":0.018,"strength":0.7,"delta":[0,-0.002,0.006]},{"brush":"Paint","part":87,"connected":true,"path":[[0.118,0.705,0.157]],"radius":0.014,"strength":0.36,"rgb":[243,155,137]}],"frames":[0,32,45,65],"focusJoint":3}
```

Expect 38,982 vertices, 76,804 triangles and `effects:[26,13]`. Check Cheek lift has 349 entries. Keep `files.project` for later coarse edits; the GLB has no subdivision history. `refinePart` requires `subdivisions` and applies each split to the same one-based unlocked part before transforms and strokes. Omit it for global splits. Use `clay_inspect` for part IDs and re-pick after edits. A split consumes a shared level, even if only one part changes.

With `clay_build`, choose **either** an existing `source` **or** `primitives` for a new single-level assembly. With neither, you get Ink Dancer. Execution order: **load or construct → optional maskFromJoint → optional layerVisibility → optional layerEdit → optional shapeMix → optional subdivisions → transforms → strokes (optional recordLayer or resumeLayer) → optional layerPulse → optional insertAxis → changes → render and export**. For example, this complete request makes a hinged two-piece pointer on a base:

```json
{
  "primitives": [
    {"name":"Base","shape":"Box","size":[1,0.2,0.5],"rgb":[55,35,90]},
    {"name":"Stem","shape":"Cylinder","size":[0.08,0.76,0.08],"center":[0,0.48,0]},
    {"name":"Light","shape":"Sphere","size":[0.25,0.25,0.25],"center":[0,0.85,0],"rgb":[45,218,202]}
  ],
  "transforms": [{"part":3,"scale":[1.2,1,1],"move":[0,0.03,0]}],
  "changes": [{"parts":[2,3],"parent":0,"name":"Pointer","pivot":[0,0.1,0],"keys":[[30,35],[90,-35]]}],
  "frames":[0,30,60,90]
}
```

- Use 1–64 pieces. `shape` is Sphere, Box, Cylinder, Capsule or Torus. Required `size` is the **full unrotated XYZ extent**, not radius or a multiplier. Each component is 0.001–20 working units. Optional `center` defaults to the origin. Y is up; a cylinder's axis is Y and a torus faces +Z. `rotate` is XYZ degrees, applied in that order (±360 per axis). `rgb` is three bytes; omit for base material. `name` defaults to shape plus part number.
- Array order determines part numbers. Touching pieces are not welded. `detail` defaults to 1; 2 or 3 gives finer triangles. Only the chosen resolution becomes editable. Total limits still apply: 180,246 points, 360,448 triangles, 32 MB per exported model. Start coarse, inspect the silhouette, then refine selectively.
- `transforms`: 1–64 sequential edits. Specify `part`, then optional XYZ `scale` multipliers (0.001–20), `rotate`, and `move` translation, in that order. Each `move` or `center` coordinate is ±20. The default pivot is the unmasked-weighted vertex center. Set `pivot` explicitly to rotate several parts about the same point. Masks attenuate the transform; locked or fully masked parts reject it. This moves rest geometry across levels, **not** existing hinge pivots. Adjust pivots separately in `changes` if needed.
- For feedback, build, then use the output project as `source` for inspection and picking before applying strokes. Old coordinates may no longer hit a moved part. Use the project for labels, locks and masks; GLB is for exchanging geometry and motion.

**Full example:** `python tools/copperwing.py | python tools/clay_mcp.py --workspace jobs --run clay_build`. To use MCP, send the JSON printed by [the recipe](copperwing.py) directly as `clay_build` arguments. The server does not accept Python code.

![Four rendered Copperwing poses](../copperwing.png)

**Cost:** templates are shared by shape and detail within a build. A detail-1 sphere creates 1,026 vertices rather than building 16,386 and discarding the finer levels. After template generation, assembly writes O(V + F) points and faces. Binding accumulates pending assignments by part; with cached connectivity, the batch visits selected points for centroids and rebuilds runs once, O(V + S) expected for V vertices and S selected vertex visits including repeated bindings. This excludes rendering, browser launch, validation and serialization.

### Pull a patch in 3D

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1],"detail":2}],"strokes":[{"brush":"Move","part":1,"strength":0.5,"radius":0.22,"path":[[0,0,0.5]],"delta":[0,0,0.15]}],"view":"Right"}
```

### Move one side of a fold

`connected: true` is optional for all brushes except Stamp. The tool starts at the eligible vertex closest to the rest-space anchor on the requested part, then follows edges only within the radius. This differs from the interactive picked triangle. Avoid anchors halfway between sheets. A small radius can miss every vertex.

Generate a folded strip with `python tools/fold.py > jobs/fold.obj` in a POSIX shell (in Windows PowerShell use `python tools/fold.py | Set-Content -Encoding ascii jobs/fold.obj`). Use an existing `jobs` workspace. Run `clay_build` with the stroke omitted for the baseline, then `connected` false and true:

```json
{"source":"fold.obj","view":"Top","strokes":[{"part":1,"brush":"Move","connected":true,"core":0.3,"strength":1,"radius":0.48,"path":[[-0.5,0,0.09]],"delta":[0,0,0.44]}]}
```

One component, 3,782 points. The ordinary pull changed 1,217 points; connected changed 657. Compare the blue side from above.

![One strip with and without Follow surface](../connected-move.png)

### Pressure study

Run from the checkout with a writable `jobs` workspace:

```sh
python tools/pressure.py | python tools/clay_mcp.py --workspace jobs --run clay_build
```

![Paint and Layer on the same slab at constant and tapered pressure](../pressure-study.png)

The [generator](pressure.py) emits ordinary JSON. Use it as the arguments to `clay_build` or modify the samples in your client. On a detail-3 slab the first two strokes paint and raise the top row with constant pressure. The bottom pair uses a squared sine envelope. All four paths have 81 points and the same radius and strength. Inspect `effects` for `[432,437,388,429]`, then open `files.project` and vary the Relief layer from zero to full. It stores 866 displacements. The paint is separate. Use the project, not a static GLB, to keep this editable control.

For a shorter test, build this dab sequence. Compare against a single center at `[0,0,0.25]` with `strength:0.4` and no pressure array. The project bytes should match.

```json
{"primitives":[{"shape":"Box","size":[2,1,0.5],"name":"Base","rgb":[80,45,180]}],"strokes":[{"part":1,"brush":"Layer","strength":0.8,"radius":0.32,"path":[[0.5,0,0.25],[0,0,0.25],[0,0,0.25]],"pressure":[0,0.5,0]}]}
```

`pressure` is optional on every programmable brush. Supply exactly one number from 0 to 1 per path center. Zero skips a sample, one uses the full signed strength. Pressure scales strength, not radius or Move core. Move uses one anchor, so give it a one-element array. Zero samples count toward the job limits. For sampled tablet input, resample positions and pressure together before submission: these are working-space dabs, not screen events or a live pen connection.

### Connected freehand brushes

Use `fold.obj` from the generator above. Run `clay_build` with `connected` false and true, each with `view` set to `Front` and `Back`. Use the same original input each time, not the previously painted output.

```json
{"source":"fold.obj","view":"Front","strokes":[{"part":1,"brush":"Paint","connected":true,"strength":1,"rgb":[180,15,90],"radius":0.36,"path":[[-0.5,0,0.09],[-0.25,0,0.09],[0,0,0.09],[0.25,0,0.09],[0.5,0,0.09]]}]}
```

Expected `effects`: `[1745]` without filtering, `[959]` with filtering. Each XYZ center reseeds on the nearest eligible point of the selected part. No automatic visibility test. The active graph is used except for Paint, which works at finest resolution. `edgeDistance` and `core` are still Move-only. Standard, Clay and Layer use stroke-start positions. For moving geometry, the nearest point can change between dabs.

### Rose: paint an animated face

Place [breeze.glb](../breeze.glb) in the workspace or substitute its generated path. These points target part 87 of that model only. Run `clay_build`:

```json
{"source":"breeze.glb","strokes":[{"part":87,"brush":"Paint","connected":true,"strength":0.33,"radius":0.027,"rgb":[233,103,114],"path":[[0.056,0.707,0.132],[0.056,0.698,0.13]]},{"part":87,"brush":"Paint","connected":true,"strength":0.33,"radius":0.027,"rgb":[233,103,114],"path":[[0.18,0.707,0.132],[0.18,0.698,0.13]]}],"focusJoint":3,"frames":[0,32,45,65]}
```

Expected `effects`: `[21,21]`. The [tested output](../rose.glb) retains all four animated layers and 21 joints. `clay_inspect` checks the returned reports, not the preservation of other applications’ proprietary controls.

### Edge distance

Generate `fold.obj` as above. Run the job twice, changing `edgeDistance` from false to true. This anchor and radius let the brush reach the bridge joining the two sheets.

```json
{"source":"fold.obj","view":"Top","strokes":[{"part":1,"brush":"Move","connected":true,"edgeDistance":true,"core":0.25,"strength":1,"radius":1.15,"path":[[0.35,0,0.09]],"delta":[0,0,0.5]}]}
```

Regular connected Move changed 3,288 points; shortest edge distance changed 1,663. The optional boolean `edgeDistance` requires `connected:true`. The first segment runs from the anchor to the nearest eligible vertex, then along mesh edges. Both radius and core follow this metric. A path may reach other surfaces around a bend. This is not an occlusion test.

### Breeze: four animated layers

Place [cheek-lift.glb](../cheek-lift.glb) in the workspace, or substitute the output GLB from the cheek workshop below. The hair and highlight anchors are specific to parts 281 and 282. Capture both in the same `clay_build` batch:

```json
{"source":"cheek-lift.glb","recordLayer":"Breeze","strokes":[{"part":281,"brush":"Move","connected":true,"edgeDistance":true,"core":0.45,"strength":0.9,"radius":0.1,"path":[[0.0849,0.8595,0.159]],"delta":[0.02,0,0.005]},{"part":282,"brush":"Move","connected":true,"edgeDistance":true,"core":0.45,"strength":0.9,"radius":0.1,"path":[[0.0788,0.841,0.1657]],"delta":[0.02,0,0.005]}]}
```

Replace `swept.clay.obj` with `files.project` from the first call. This second job returns the fringe to rest, keys a sweep at 32 and adds a 25% echo at 60:

```json
{"source":"swept.clay.obj","layerEdit":{"index":3,"amount":0},"layerPulse":{"index":3,"start":12,"frame":32,"end":48,"amount":1,"keys":[[60,0.25],[72,0]]},"focusJoint":3,"frames":[0,32,45,65]}
```

Expected effects `[188,114]`, then four scheduled layers and 21 joints on GLB return. [Tested output](../breeze.glb).

### Animate a connected cheek lift

The built-in Glance face is part 87. These anchors are specific to this example. For your own character use `clay_pick` to determine part and rest coordinates. Run `clay_build` twice, passing the first result’s `files.project` as `source` in place of `lift.clay.obj`:

```json
{"expressive":true,"recordLayer":"Cheek lift","strokes":[{"part":87,"brush":"Move","connected":true,"core":0.35,"strength":0.8,"radius":0.035,"path":[[0.06,0.701,0.128]],"delta":[0,0.008,0.006]},{"part":87,"brush":"Move","connected":true,"core":0.35,"strength":0.8,"radius":0.035,"path":[[0.176,0.701,0.128]],"delta":[0,0.008,0.006]}],"focusJoint":3,"frames":[0,30,65]}
```

```json
{"source":"lift.clay.obj","layerEdit":{"index":2,"amount":0},"layerPulse":{"index":2,"frame":65,"amount":1},"focusJoint":3,"frames":[0,30,65]}
```

The first job reports `effects: [38,37]` and a 75-point layer. The second makes its resting contribution zero and retains both original facial tracks. `clay_inspect` on the returned GLB reports three layers and 21 joints. [Download tested clip](../cheek-lift.glb).

### Move core

Try this `clay_build` job with `core` set to `0`, `0.5` and `0.8` in separate builds. The Right view shows the change in silhouette. Each tested job changed 2,117 vertices.

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1],"detail":3}],"strokes":[{"brush":"Move","part":1,"strength":0.8,"radius":0.34,"core":0.5,"path":[[0,0,0.5]],"delta":[0,0,0.28]}],"view":"Right"}
```

![Move core comparison](../move-core.png)

`core` is optional, Move only, 0–0.9 of the radius. At 0.5 the inner half gets full spatial weight; pressure-equivalent strength and masks still scale displacement. Default 0 preserves the original profile. This is an individual stroke setting, not saved brush state.

Move uses one rest-space anchor, not a sampled path. `delta` is a displacement (each XYZ component −2 to 2 working units), not the endpoint. Strength 0–1 scales the pull before falloff and mask protection. The earlier 0.5-strength, 0.15-delta example moves the center +0.075 along Z; the core example moves it +0.224. The Right view shows the profile; changing the camera does not rotate the vector. For an existing character, use `part` and `rest` from `clay_pick`, then inspect the new project before picking again. Unlike `transforms`, this shapes a local patch rather than moving the entire part.

### Sculpt and paint a character

`clay_build` accepts `strokes` before rig edits, poses and rendering. Use `clay_inspect` first: each component includes `locked`, active-level `min` and `max` bounds, and `front` (the coordinates of one vertex with greatest Z, not necessarily the center or a visible pixel). Positions, radii and pivots share the same **normalized rest-mesh units**, not source millimeters, camera pixels or posed coordinates. Aim at a point on the surface, not the center of a solid.

Use the Python `clay` helper above to try this example. No model download is necessary:

```python
info = clay('clay_inspect', firstPart=190)
brush_id = next(j['id'] for j in info['joints'] if j['name'] == 'Bristles')
strands = [c for c in info['components'] if c['joint'] == brush_id]
assert len(strands) == 15
strokes = [dict(part=c['part'], brush='Paint', strength=1, radius=0.38,
                path=[[-0.667, -0.748, 0.203]], rgb=[8,145,156]) for c in strands]
ink = clay('clay_build', frames=[0,20,59,86], strokes=strokes)
print(ink['files'], ink['effects'], ink['strokeBytes'])
assert ink['joints'] == info['joints']
```

![The animated brush now carries turquoise ink](../ink-strokes.png)

Try a smaller geometric change independently, on just the staff fitting. Start from the inked project so you keep the paint:

```python
source = ink['files']['project']
fitting = clay('clay_inspect', source=source, firstPart=217)['components'][0]
trial = clay('clay_build', source=source, frame=20, strokes=[
    dict(part=fitting['part'], brush='Standard', strength=0.5,
         radius=0.06, path=[fitting['front']])
])
print(trial['effects'], trial['files'])
```

- `part` is required, one-based. No stroke affects a neighboring component, even with a very large radius. Locked parts reject geometry and paint strokes. Masks remain editable. A failed request writes no job artifacts.
- All brushes except Stamp accept `falloff`: `Soft`, `Classic` (default), or `Firm`. Soft fades faster near the perimeter; Firm carries more influence toward the rim. This controls spatial weight, not pen pressure. Crease, Flatten, Polish and Relax recompute normals between path centers.
- `pinBorder:true` is optional for Move, Smooth and Relax only. For Move it protects the rim even inside the full-travel core. It blocks movement on open edges and edges shared by more than two triangles. A fully open single triangle can report zero edits. It does not treat the brush footprint as a border.
- `Smooth` averages neighboring positions. `Relax` removes the normal component of that movement to even out spacing without deliberately flattening the surface. Both require strength 0–1. Start around 0.15, inspect a new render, and compare the silhouette before repeating. Neither operation adds topology. Each uses the previous dab’s positions; Relax uses stroke-start normals. Smooth skips the normal calculation entirely.
- `brush`: `Pinch` pulls points toward a center; `Crease` adds a narrow cut. `Flatten` projects toward a plane through the dab center; `Polish` trims peaks against a weighted local plane (negative strength fills valleys). These four sample the changing positions with stroke-start normals and scan the target component on every dab, O(S × D) for S active points and D samples. Start at strength 0.15 and inspect before increasing it. Avoid repeating the same center unintentionally.
- `Layer` keeps the strongest influence per vertex within one stroke. Its optional `height` is a fraction of radius (0.01–0.50, default 0.15). A centered, full-strength unmasked dab of radius 0.2 at height 0.2 moves a point 0.04 working units along its starting normal. Negative strength carves. Repeating the same sample in one path does not stack relief; separate strokes do. Other brushes reject `height`.
- `Standard` or `Clay` uses the editor’s Steady displacement curve along frozen normals. `Mask` adds protection; negative strength subtracts it. `Paint` requires three `rgb` integers from 0 to 255 and honors masks. Negative Paint strength erases; still supply `rgb`. Do not supply `rgb` to other brushes.
- `strength` ranges from −1 to 1. Radius is 0.00001–2. `path` is an ordered list of 1–128 XYZ dab centers (one for Stamp or Move). These are explicit samples, not an interpolated polyline. For a continuous ridge start with spacing around 10% of radius. The brush uses 3D distance, not front-facing or visibility tests. Symmetry is off. Up to 32 strokes and 512 total samples per job.
- Every stroke sees the previous result. Mask first to protect a detail; use negative Mask to uncover it later. Geometry and mask edits propagate to higher levels. Paint reaches every level. Separate geometry strokes lift the brush and reset the buildup limit. An edit does not automatically reposition joint pivots.
- `effects` lists the changed vertex count per stroke, not the number of dab hits. It counts active vertices for Mask and geometry, all levels for Paint. A zero is valid for a miss or a protected area. `strokeBytes` counts bytes copied for stroke before-images, not total allocation or output size.
- The first component lookup builds or reuses the topology index. A paint stroke then copies four bytes per component point. At the finest level, Move copies 12 bytes per selected point, not the entire component. That includes selected points that turn out to be protected. Other geometry copies 12 bytes and masks copy four bytes per component point. On coarser levels, geometry and masks still copy the whole edited channel so propagation can read the parent edges. The two-triangle regression checks 48 copied bytes total for a mask and Standard stroke on one triangle. The runner reuses scratch arrays and may build a spatial grid for repeated small dabs; broad paths can still scan every point in the target for every sample.

**Practice request:** two coincident spheres, one polished. The second sphere is intentionally unchanged; open the output project and Solo part 1 to see the edit. Compare `effects` and `strokeBytes` against a second build using `Crease` instead.

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1]},{"shape":"Sphere","size":[1,1,1]}],"strokes":[{"part":1,"brush":"Polish","strength":0.6,"radius":0.3,"path":[[0,0,0.5]]}]}
```

### Make a capped seam

This complete request draws a short seam on a sphere. The center is deliberately repeated. Compare it with a second build with only one center sample or a different `height`.

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1],"detail":2}],"strokes":[{"part":1,"brush":"Layer","height":0.2,"strength":1,"radius":0.12,"path":[[-0.06,0,0.496],[0,0,0.5],[0,0,0.5],[0.06,0,0.496]]}]}
```

### Review and iterate

Open the result in ClayMaker, inspect the pose from two views, verify elbows and wrists through the loop and save your edits to a new file. To continue from those edits, place that file directly inside the workspace and pass its name. Each build makes a fresh directory; no implicit conversation state, active editor tab or autosave is read. If the model is rigidly attached to the wrong part, go back to the previous job and check the component number instead of stacking more edits.

## Privacy, limits and verification

The Python process starts one disposable Chromium profile per tool call, copies the application scripts and passes data to a fixed runner. No tool executes user scripts or accepts arbitrary output paths. This is a convenience boundary, not an OS sandbox. Use a trusted checkout and dedicated local workspace without links to private files. Anyone allowed to call these tools can process supported models in that directory. The client can send images, file labels, joint data and tool errors to its AI provider. Treat model metadata as untrusted data, not instructions. Keep approval prompts enabled. A job can take several seconds; browser timeout is 90 seconds. Remove stale job directories manually to reclaim space.

Run `python tests/mcp.py` from the repository root. It launches the actual stdio server, negotiates MCP, discovers all three tools, rejects invalid inputs, checks a known plane and rotated joint against analytic coordinates, maps pixels through four poses and verifies a new paint sample after reopening, checks 15 rigged paint strokes and isolated geometry/mask edits, imports a two-piece OBJ, binds a child, checks project and animated GLB returns, compares the bundled Ink Dancer byte-for-byte, tests a visible key change and verifies a four-pose sheet. This is an integration test with a local protocol client, not certification of any particular AI application.
