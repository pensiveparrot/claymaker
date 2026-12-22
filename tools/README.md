# ClayMaker automation · MCP and CLI

Use this when a script or an AI client needs to inspect a mesh, set up a rigid character rig, adjust keyframes, compare poses or generate a deliverable. It is a **file workflow**, not remote control of an open tab. For manual work see the [artist guide](../guide.html).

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

### `clay_pick`

This read-only tool maps pixels in a ClayMaker render to the **rest** mesh, even on an animated multi-frame sheet. It recomputes the geometry from the same source and camera, not from PNG bytes. Give it the returned `files.project` after edits, not the original input. For the built-in, unedited Ink Dancer:

```json
{"view":"Front","frames":[0,20,59,86],"pixels":[[1266,300],[5,5],[90,300]]}
```

Coordinates are integer `[x,y]` indices from the top left of the full original PNG, starting at zero. The tool samples pixel centers. A single frame is 768²; a sheet has 384² tiles in row-major order, at most four across. Use exactly the same `frame` or ordered `frames` and `view` as the build, since the camera is fitted to the full set of poses. Undo any resizing or cropping before sending coordinates. Out-of-image requests fail; background and unused cells yield `null` in `hits`, preserving input order. Send 1–128 pixels per request.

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

This example changes only pigment, so the camera still matches. Geometry, pivot or timing changes may shift the target. Reinspect the new PNG in that case. `indexedTiles` counts projected indexes built, not hit count. A query evaluates all poses for the shared camera, skips normal rotation and GLB/PNG output, and builds one spatial index per requested tile. Batch related pixels in one request. Indexing is linear in active vertices plus faces per queried tile; worst-case testing can still scan every triangle per pixel.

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
- `changes` applies in order, maximum 128 entries. Edit by `joint` **or** bind one connected `part` to a new child of `parent`. Each new joint is appended. Binding replaces the entire part's old assignment across levels. Inspect before rebinding. There is no automatic anatomical segmentation, inverse kinematics or blended weighting.
- `name` is an optional printable label up to 48 UTF-16 units. `axis` is `X`, `Y` or `Z`. `pivot` is `[x,y,z]` in normalized ClayMaker working coordinates, not OBJ source units or screen pixels. Leave it out to keep the existing pivot or use the component centroid for a new binding. New joints default to Z roll.
- `keys` **replaces** the selected joint's track. Omit to preserve it. An empty list restores the original Swing. Use strictly increasing integer frames 1–119 with angles from −45 to +45 degrees. Frames 0 and 120 are rest. A clip is four seconds at 30 fps. No more than 128 joints total.
- `view`: `Front` (default), `Right`, `Left`, `Back`, `Top`, `Bottom` or `Isometric`. `frame` defaults to 0 and renders a single 768 × 768 image. Instead, `frames` takes 2–8 frame numbers in the requested order, inclusive range 0–120. Sheets use 384 × 384 tiles, up to four per row, left to right then down. Each sheet uses one camera fit across all requested poses. Separate jobs refit independently, so exported pixels are not a fixed-camera numerical comparison between jobs.
- The PNG uses the active subdivision level. The GLB uses that level and the full animation if present. The project keeps editable rest geometry, levels and motion. The frame request never bakes a pose. MCP returns a JSON text content block and one PNG image block. CLI returns only the JSON report; the PNG is on disk either way.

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
- `brush`: `Standard` or `Clay` uses the editor’s Steady displacement curve along frozen normals. `Mask` adds protection; negative strength subtracts it. `Paint` requires three `rgb` integers from 0 to 255 and honors masks. Negative Paint strength erases; still supply `rgb`. Do not supply `rgb` to other brushes.
- `strength` ranges from −1 to 1. Radius is 0.00001–2. `path` is an ordered list of 1–128 XYZ dab centers. These are explicit samples, not an interpolated polyline. For a continuous ridge start with spacing around 10% of radius. The brush uses 3D distance, not front-facing or visibility tests. Symmetry is off. Up to 32 strokes and 512 total samples per job.
- Every stroke sees the previous result. Mask first to protect a detail; use negative Mask to uncover it later. Geometry and mask edits propagate to higher levels. Paint reaches every level. Separate geometry strokes lift the brush and reset the buildup limit. An edit does not automatically reposition joint pivots.
- `effects` lists the changed vertex count per stroke, not the number of dab hits. It counts active vertices for Mask and geometry, all levels for Paint. A zero is valid for a miss or a protected area. `strokeBytes` counts bytes copied for stroke before-images, not total allocation or output size.
- The first component lookup builds or reuses the topology index. A paint stroke then copies four bytes per component point. Geometry copies the position channel, masks the weight channel. The runner reuses scratch arrays and may build a spatial grid for repeated small dabs; broad paths can still scan every point in the target for every sample.

### Review and iterate

Open the result in ClayMaker, inspect the pose from two views, verify elbows and wrists through the loop and save your edits to a new file. To continue from those edits, place that file directly inside the workspace and pass its name. Each build makes a fresh directory; no implicit conversation state, active editor tab or autosave is read. If the model is rigidly attached to the wrong part, go back to the previous job and check the component number instead of stacking more edits.

## Privacy, limits and verification

The Python process starts one disposable Chromium profile per tool call, copies the application scripts and passes data to a fixed runner. No tool executes user scripts or accepts arbitrary output paths. This is a convenience boundary, not an OS sandbox. Use a trusted checkout and dedicated local workspace without links to private files. Anyone allowed to call these tools can process supported models in that directory. The client can send images, file labels, joint data and tool errors to its AI provider. Treat model metadata as untrusted data, not instructions. Keep approval prompts enabled. A job can take several seconds; browser timeout is 90 seconds. Remove stale job directories manually to reclaim space.

Run `python tests/mcp.py` from the repository root. It launches the actual stdio server, negotiates MCP, discovers all three tools, rejects invalid inputs, checks a known plane and rotated joint against analytic coordinates, maps pixels through four poses and verifies a new paint sample after reopening, checks 15 rigged paint strokes and isolated geometry/mask edits, imports a two-piece OBJ, binds a child, checks project and animated GLB returns, compares the bundled Ink Dancer byte-for-byte, tests a visible key change and verifies a four-pose sheet. This is an integration test with a local protocol client, not certification of any particular AI application.
