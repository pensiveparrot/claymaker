# ClayMaker product specification

[Back to the user guide](README.md)

The remaining sections describe targets, not current support. Animate supports compound rotations through independently keyed parent axes, precise numeric angles and a gaze and eyebrow example with simultaneous Smile and Blink morphs. Up to four additive sculpt tracks each have a primary rise and return plus optional ordered fractional keys. Sample between consecutive anchors and keys with linear interpolation; protect anchors and clip endpoints from collisions. Export samples the sorted union of breakpoints as one glTF weights channel; a single target retains the original metadata layout. Inverse kinematics and nonlinear morph curves remain targets. The prototype currently edits one mesh and supports vertex painting and up to eight sparse additive sculpt layers with direct single-stroke, multi-stroke or MCP batch recording, editable names, persistent visibility, resumed full-strength recording, individual baking, linear subdivision and part remapping but does not yet include remeshing, texture painting, or native ZBrush project support.

## What counts as parity?

Parity means matching the artist's actions, the resulting geometry or image, and what remains editable afterward. For example, a brush that produces a similar ridge with a mouse but ignores pen pressure does not pass. Neither does a subdivision command that produces a smooth mesh but discards the editable base cage.

Before testing, pin a desktop ZBrush version, operating system, input device, and default preferences. Track each reference command, setting, shortcut, and workflow against that baseline. Document differences between releases rather than mixing behaviors from different versions.

- **Input:** Match shortcuts, pen modifiers, drag direction, cursor feedback, and context-sensitive actions.
- **Behavior:** Match defaults, parameter ranges, tool interactions, destructive operations, and undo boundaries.
- **Output:** Compare topology, silhouette, surface detail, color, materials, and exported data on shared test models.
- **Responsiveness:** Measure stroke latency and viewport frame times on the same hardware and meshes. Report results by active and visible point count.

Use an independent implementation and original artwork, icons, presets, and sample models. Workflow parity does not imply native file or binary plugin compatibility.

## A sculpt from start to finish

### Capacity and pressure calibration

Limit the assembly to 4,200,000 points, 8,400,000 triangles and 12 levels. Accept input files up to 480,000,000 bytes. Apply the same mesh limits to project replay, OBJ, OFF, STL, PLY, GLB, duplicate, subdivision and MCP assembly. Preserve existing small projects. Report remaining room on the finest topology. Reject oversized splits before installing them. Cache distinct edge counts by immutable faces or component patch when a worst-case bound cannot certify fit. Allocate typed triangle output directly, then size attributes from the actual edge count.

Three-axis turn starts from Bow and inserts Z roll above Head 4, retaining X tilt 3 and shifting the Y head controller to 5. Preserve rest positions and independent boot motion. Test exported animation over 120 poses. All figurine presets share a full-width button style.

Offer Dense Bow as one undoable example, exactly matching Bow with two successive refinements of face part 87. Verify canvas focus, motion of added points and GPU position readback. Compare Bow and Dense Bow animated GLB to independent pose calculations at all 120 frames, tolerance 1e−6 per component.

Forecast global triangle count before splitting. Do not suggest local refinement when no points or fewer than three triangles remain. Expose remaining finest-level capacity and additional level slots through MCP build and inspect. Fill both limits with eleven detail-three spheres and reject one extra point or triangle. Globally split Three-axis turn, preserve all four animated layers and verify motion above 150,000 points. Project decode verifies every face against reconstructed topology without retaining a duplicate face list. Preserve CRLF support and reject fractional and overflowing face indices.

Stationary brush grids choose 1/32-unit cells for at least 65,536 candidates at initial radius ≤0.125, otherwise 1/8 unit. Use the built scale for all queries and scan instead if cell enumeration becomes excessive. Compare Paint and Mask values against exhaustive selection.

For animated GLB above 131,148 active points, emit nonempty sparse morph vectors when 16 bytes per changed point beats 12 bytes per point. Use sorted Uint32 IDs and Float32 triples independently for POSITION and NORMAL. Keep prior dense byte layout for earlier resolutions. Require exact clip reconstruction and reject modified streams. Validate radial weights against bind positions, not animated offsets.

Persist Mouse & touch force (10–100%, default 100%) separately from pen and keyboard pressure. Persist canvas arrow travel from 1 to 40 CSS pixels, default 10. Keep Alt+arrows at one pixel and orbit increments independent. With canvas focus, Shift + Home/End changes keyboard pressure by one percentage point; unmodified keys change it by ten. Keep force in 10–100% and announce the new value. Ignore force up to sets a pen threshold of 0–20% (default 0%). Full strength at maps a selectable 25–100% of pen force to the chosen strength. Remap the interval from threshold to ceiling to [0,1]. Normalize and clamp before Linear, Light touch or Firm. Constant bypasses calibration. Persist with input options and reset to 0% and 100% respectively. Do not change keyboard, mouse or touch behavior.

### Border-aware smoothing and automation

Pin borders defaults off. Snapshot the switch when Move, Smooth (including Shift) or Relax begins. For Move, skip pinned vertices before displacement without changing symmetry ownership or graph reachability. Pin a vertex if any undirected incident edge occurs once or more than twice. Read pinned neighbors normally. Reuse smoothLinks adjacency; count occurrences per vertex and clear only touched counters. First request O(V + F) time with 4V bytes temporary and V bytes retained per face buffer, then one indexed check per candidate. This is edge incidence, not a full manifold test.

Automation accepts the editor’s Soft, Classic (default) and Firm profiles. Crease, Relax, Flatten and Polish update component normals between explicit centers; Steady and Layer freeze them. Pinch does not need normals. A path of K live-normal dabs pays O(K(Vpart + Fpart)) normal work. The Tide regression bounds displacement of 15 overlapping components independently of stroke order.

### Brush sampling and history

Ordinary freehand strokes process up to 128 scheduled dabs per segment, Steady up to 256. Beyond that budget sample evenly distributed integer step indices ending at the last due dab. Retain fractional travel even on overflow. With 2 px spacing and constant pressure the mask after a 201 px move must equal three successive 67 px moves.

On finest-level Move outside layer recording, freeze the selection first. When 16S < 12V for S selected out of V points, copy just the selected XYZ triples in selection order. Store Uint32 vertex IDs at commit. Swap the triples in place for undo and redo; restore the requested active level even when jumping from a coarser view. No propagation is needed. Use full backups for wide, recorded and coarse pulls. Precision Move travel persists in Input & accessibility from 5–75%, default 25%. Q with canvas focus toggles full and selected precision travel between strokes or during a keyboard Move, recomputing from the original anchor. Ignore repeats and honor disabled shortcuts.

Otherwise brush contact copies one full finest-level channel (weights, paint or positions), selected by effective target including Stamp. Keep other channels read-only. Coarse propagation skips unchanged arrays. On commit store that channel, immutable levels, active level and history label. Reverse a stroke by exchanging its channel and metadata, not by reconstructing deltas. Mixed history must support full snapshots, jumps, redo, cancellation and recording layers.

### Wheel input

Between strokes Shift + wheel controls radius and Alt + wheel controls strength on the sculpt canvas. Respect Ctrl/Meta zoom and preview modes. Accumulate 20 CSS pixels per step (16 per line, viewport height per page); use horizontal delta for Shift wheel when vertical delta is zero. Shift + Alt + wheel adjusts Move core or Layer height independently of radius. Clear excess motion at slider limits. Refresh only the changed slider for individual input; announce radial repeats as a count without units. Reset residuals on mode change, reversed timestamps or an event gap over 400 ms. Ignore wheel during strokes. O(1) accumulator storage and no slider writes before a whole step.

MCP `includeChildren:true` requires `focusJoint` and uses the Animate branch selector. Visit joints in parent-first order, then intersect selected runs with active vertices, O(J + R + S) for joints, runs and selected points. Camera choice affects preview and picking only. Follow tracks the root of the chosen branch, not each child independently.

### Direction and gesture boundaries

With canvas focus, Move uses R and Shift + R for forward and backward constraint cycling. Respect the single-key preference and ignore repeat events. During keyboard pulls sample the face normal at contact, change direction without moving the anchor, and recompute even at unchanged aim and pressure. Pointer contact clears partial wheel travel independently of the 400 ms timeout.

For fixed normal patches on V ≥ 4,096 with S < V/24, reuse freehand incidence. Deduplicate the edited vertices and their one-ring neighbors, bound unsorted upload ranges in 32 blocks and reconstruct each affected normal in face order. Retain the scan and full-rebuild paths for broad selections.

### Layer key navigation

Previous and Next layer key pause playback and visit the selected active track’s interior anchors and extra keys, never 0 or 120. Resolve strictly earlier and later neighbors via one binary search plus constant-time anchor comparisons. Do not mutate timing. Disable missing directions and return focus to the timeline if the activated button becomes disabled. Announce layer, frame and effect fraction on manual jumps only.

### Atelier figurine

Feature Atelier · Filigree in New and via exclusive MCP selector filigree:true. Derive it from Three-axis turn with the original 42,900 rest points in order, 22 appended components, and two six-key Z controllers under Head 5. Left and Right tassels 26/27 bind 662 same-side points apiece; delay the right by four frames. Never bind the opposite ear or eye white. Reopen projects and motion GLBs and compare the latter to the bundled example.

For repeated frame numbers in a single automation request, retain tile order but share posed geometry and first rendered pixels. Report uniquePoses on builds, indexedTiles and indexedPoses on picks. Keep distinct frame numbers separate even if their poses coincide. No cross-job caching.

New → Atelier · Bow animation and the exclusive MCP selector `bow:true` build the original Atelier, insert a neutral X parent at Head (3), then key it at (30,−8°), (45,14°), (65,−6°), (95,3°). Original joints 3 and above shift by one. Keep the original Atelier unchanged. Require identical GLB bytes to the manual Animate workflow and the MCP insertion recipe, exact frame-45 preview and undo back to the original.

Freehand Mask and Paint retain separate dirty intervals in 32 blocks per channel. Mark changed values after quantization, excluding hidden fine-level paint from active uploads. Merge pending edits until draw. Full writes take precedence and installation discards stale intervals. Use full transfer at ≥75% coverage. Swatches expose name and hex, distinguish focus from selection, support arrows and Home/End without applying pigment, and retain native button activation.

Atelier Balance blends with Plinth from row 397 (parent) through row 337 (child). Check planted shoe drift for 120 frames and all eight strap ends against part 5. Refined boot geometry changes vertex order, not component IDs. MCP focusPart frames active component vertices across all requested poses, with consistent build and pick cameras. One-based, incompatible with focusJoint or follow:true. It does not change visibility or export content.

Preview loop direction is Forward, Reverse or Back and forth. Reverse enters at Out when outside the range. Reflect clock phase over twice the endpoint distance without duplicate endpoints; keep the return leg on pause/resume and speed changes. Reset phase on scrub or range change. Show mode and endpoints in the collapsed summary and describe Play with them. Reset direction on opening Animate. Preserve forward export bytes.

For a restricted component of at least 4,096 points, use one-ring Move shading below both one eighth of the part and one twenty-fourth of the active mesh. For freehand geometry on those parts, use localized edits with the fallback based on part size. When building incidence from scratch index just the selected component’s face offsets; replace rather than accumulate partial caches, and reuse a full index where available. Preserve original face order by filling end offsets backwards without a separate cursor array.

On unrestricted freehand geometry strokes with at least 4,096 active vertices, cache vertex-to-triangle incidence by immutable face array. Store corners in original order. Deduplicate edited points, expand once to neighbors and rebuild each normal including contributions from all incident triangles with Float32 rounding. Fall back to full normals at one sixth of active vertices. Merge pending GPU spans across events in 32 blocks; never narrow a pending full upload. Check both buffers against full recomputation. With canvas focus Alt + comma/period sets stabilizer for the next stroke by 5 px, Shift by 1 px.

Atelier adds Left flutter and Right flutter after Smile and Blink, retaining topology. Both displace all five lower ribbon components on their respective sides before skeletal posing. Triangular time windows [24,48,72] and [30,54,78] use all four animation slots. Verify the weights and resulting positions independently at all 120 poses.

For freehand spacing changes rescale unspent travel by newSpacing/oldSpacing. At zero distance update pressure without picking or dividing. For coalesced input, replay distinct historical samples but update the visible cursor and stabilizer only for the final event. O(samples) path processing plus dabs, O(1) cursor publications per event.

Motion copy accepts a signed whole-frame key offset, default zero. Require keys for nonzero offsets and validate both end keys before modifying the destination. Never wrap, clip or move rest endpoints. Copy in O(K) time and space. MCP frameOffset requires copyFrom. Atelier pendant 12 copies 11 with +5 frames. Each drop uses 391 mixed points and a fixed stud. Check shoulder cap versus right drop in front projection for all 120 poses. The revised chains keep part IDs but change vertex order.

My setup stores [radius, power, stabilize, falloff, moveCore, layerHeight]. Accept validated four-value legacy saves without changing brush-specific values. Reject partial or out-of-range records. Mark edited stored controls Custom across keyboard, fine buttons and wheel. Built-in setups only own the first four controls.

Automation strokes may supply one pressure per path center in [0,1]. Multiply signed strength before each dab. Skip zero force; compute frozen normals at the first contributing sample. Select Move on unmodified coordinates and copy only selected positions at the finest level. Compare effects on the same selection. Keep full backups below the finest level for propagation. Scratch allocation remains proportional to channel length.

Atelier Smile adds 115 cheek points to 114 lip points using a compact squared elliptical falloff, transformed as vectors with the head. Blink stays independent; retain the gaze pivots, vertex order and two GLB targets. Test cheek lift direction and magnitude, eye height and all posed positions.

Alt + brackets on the focused canvas change Move core or Layer height by five percentage points (Shift: one). Re-evaluate keyboard Move from the original selection, even at stationary pressure and position. Layer retains its initial height until release. For unprojected anchored Move, freeze three permitted coordinate bits per point from rest positions and the initial symmetry group. Use one byte per selected vertex; repeat deformation remains O(S + M). Validate against exhaustive evaluation with masks, radial and mirror symmetry, and zero force.

Atelier Bristles (13) has a 30-ring core and fourteen raised sweeps sharing endpoint landmarks. Apply blendAlong from design (101,344) to (62,395.5) in the XY plane. Test the 1,717 mixed points and 120 posed core ring directions. Old projects retain their stored topology. Report boundPoints by summing clipped run lengths for all joints regardless of part pagination, including zero for unbound controllers. O(joints + runs + painted vertices), no second full point scan.

Atelier Brocade (14) uses a 30-ring, 20-sided sweep plus two poles. Anchor to Balance through design row 185, blend to full Brocade by row 245, using the same height function on both edges and all eight decorative curls. Check the 2,097 mixed vertices independently and test ring advancement for 120 frames. Part IDs persist; the new vertex stream is not interchangeable with older shapes.

MCP `changes[].blendAlong` projects each directly bound rest vertex onto a directed segment A→B of length ≥1e−6. Clamp the projection fraction t to [0,1]; store round(255 × (1 − t²(3 − 2t))) as painted parent weight. Require a parent; mutually exclusive with radial or mask capture per edit. Include all levels, preserve protection and other bindings. O(runs + bound points) after initial O(vertices) weight allocation. No per-frame gradient evaluation.

The featured New example derives from Glance with a new continuous sleeve, appended trim, a Crown curl track under Head and a fitted rest pose. Glove elbow (22) inherits Glove (9). A 38-ring sweep with two poles and 20 points per ring uses quantized smoothstep parent weights across the bend. The cuff follows the elbow; the shoulder cap stays with the parent. Validate ring direction and sleeve-to-rod axis distance over 120 frames. Raised knee (23) inherits Lifted leg (6). Sweep the folded thigh and calf in the sagittal plane, rotate into working coordinates and blend 11 rings of 24 vertices. Check ring advance and the projected knee gap in the Balance frame at each integer playback frame. Both limb revisions change topology: older projects remain loadable but are not shape-mix targets for this revision. MCP counts painted bindings in one pass over active runs and their painted vertices, O(J + R + P) time with O(J) report storage; no per-joint vertex rescans. Map the head and facial pivot coordinates together. Use only the linear portion for additive Smile and Blink vectors. Keep earlier model presets unchanged. Test projected iris bounds, rest clearance, timeline movement, cancellation and undo. Verify the animated GLB against independent Three.js playback, not against image similarity.

### Surface dabs

Opt-in local reachability for all eleven freehand brushes. Reuse the connected Move flood, but reseed at each sample. Cached adjacency costs O(V + F) to build; per-stroke marks and owners cost O(V) to initialize. Reset only previous output IDs. For a single interactive triangle seed, each query costs O(P + 1 + E) for P previous points and E incident adjacency entries scanned. Additional symmetry stamps and XYZ jobs scan eligible points to find seeds. Coarse Paint scans the hit island on the finest graph. With M copies and N seed candidates, worst-case query cost O(P + MN + M² + ΣEᵢ). Ownership is nearest among reachable copies, not simply the nearest center. Masks attenuate edits without severing edges. Smooth and Relax snapshot the affected one-ring before writing. For stationary seed coordinates (Paint, Mask, Layer and Steady), a second or later query with at least 2,048 candidates can build a stroke-local grid. Only proximity seeds use it, never the picked triangle or coarse island. Expected O(N) bucket construction, O(V) extra rank storage for restricted sets, O(cells + bucket population) per indexed seed. Preserve candidate order on distance ties. Fall back for large bounds and moving positions. Global completion checks, snapshots and shading may still touch the full mesh.

Keyboard focus restores the pressure arc from the selected force and strength. Blur clears it. Kingfisher appends two keyed Z controllers under Head and 26 parts to Glance without changing its vertex prefix. Use the same generator in New and MCP; test all 120 poses against Three.js.

### Connected Move

Follow surface is opt-in. Build active-level adjacency once in O(V + F) time and storage. For M ≤ 16 symmetry copies, use distinct visit marks and breadth-first traversal. The primary seed is the nearest eligible in-radius corner of the hit triangle. Copies and XYZ jobs search N eligible vertices. Resolve overlaps by nearest reachable stamp, breaking ties in stamp order. Scan vertex IDs in ascending order for sparse recording. Selection costs O(V + MN + ΣEᵢ + M²) including duplicate-center checks, where Eᵢ counts incident adjacency entries visited for stamp i. Temporary traversal memory is O(V + M). The ordinary single picked stamp needs no global nearest search, but still scans V for ordered output. Repeat drag evaluation remains O(S + M) for S selected points, excluding normals, rendering and snapshots. Euclidean falloff is unchanged; full masks do not split connectivity.

**Edge distance (optional):** radius-bounded multi-source Dijkstra with an indexed binary heap. The picked triangle seeds each eligible corner with its distance from contact. Symmetry copies and automation seed at the nearest eligible point. Lower symmetry index wins equal path costs. Distance is shortest along edges after the initial segment, not continuous across triangles. With cached links, V active points, M copies, N eligible vertices, S reached vertices and E adjacency entries scanned, setup costs O(V + MN + M² + (S + E) log(2 + S)) time and O(V) temporary space. One heap slot per reached point at most. Store eight extra bytes per selected point for distance; changing the curve reuses these distances. Repeated deformation remains O(S + M), excluding normals, GPU and snapshots.

**Current Move brush:** a frozen core fraction `c` from 0 to 0.9 remaps normalized radial distance `r` to `max(0, r − c)/(1 − c)` inside the brush. Apply the existing falloff to that distance. At zero use the original squared distance directly. Cache per-selected-point influence independently of pressure, masks and direction. This preserves broad forms without promising volume conservation or remeshing.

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

### Component-local refinement

Refine only an unlocked connected component at the finest level. Append one shared level. Replace selected triangles with four children per triangle and reuse one midpoint per undirected edge. Copy other triangles unchanged in stream order. Components share no indices, so this introduces no split boundary within a component. No welding, smoothing or adaptive remeshing. Commit only after geometry and layer limits pass. Exit Solo and restore part-number focus. Keyboard stroke release retains the pressure-adjusted cursor.

Project `splits` is optional: one entry per transition, null for global or strictly increasing zero-based component IDs. Empty lists preserve unchanged levels after extraction/removal. Copy, extract and remove must remap IDs. Reconstruct parents before restoring attributes. Each finer split doubles mask filter passes only on affected components.

Expected linear geometry work in input vertices and faces with hashed edges, plus existing rig and layer remaps. Still copies whole buffers. Additional edge map scales with selected edges; assembly-wide topology and undo storage remain. Regression: Porcelain 38,982 vertices / 76,804 triangles, 290 components, four morph tracks, two levels in project and one in GLB.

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

For each test, record the reference build, input mesh, initial settings, exact gestures or pen samples, expected result, measured ClayMaker result, tolerance, and pass/fail status. Keep the smallest reproducible scene with each failure.

For brushes, compare cross-sections along a recorded stroke, not just shaded screenshots. For remeshing, compare silhouette error, holes, disconnected components, and polygon distribution rather than expecting identical vertex ordering. For editing operations, check what undo restores and what survives a save/reload cycle.
