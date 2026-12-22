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

### Review and iterate

Open the result in ClayMaker, inspect the pose from two views, verify elbows and wrists through the loop and save your edits to a new file. To continue from those edits, place that file directly inside the workspace and pass its name. Each build makes a fresh directory; no implicit conversation state, active editor tab or autosave is read. If the model is rigidly attached to the wrong part, go back to the previous job and check the component number instead of stacking more edits.

## Privacy, limits and verification

The Python process starts one disposable Chromium profile per tool call, copies the application scripts and passes data to a fixed runner. No tool executes user scripts or accepts arbitrary output paths. This is a convenience boundary, not an OS sandbox. Use a trusted checkout and dedicated local workspace without links to private files. Anyone allowed to call these tools can process supported models in that directory. The client can send images, file labels, joint data and tool errors to its AI provider. Treat model metadata as untrusted data, not instructions. Keep approval prompts enabled. A job can take several seconds; browser timeout is 90 seconds. Remove stale job directories manually to reclaim space.

Run `python tests/mcp.py` from the repository root. It launches the actual stdio server, negotiates MCP, discovers both tools, rejects invalid inputs, imports a two-piece OBJ, binds a child, checks project and animated GLB returns, compares the bundled Ink Dancer byte-for-byte, tests a visible key change and verifies a four-pose sheet. This is an integration test with a local protocol client, not certification of any particular AI application.
