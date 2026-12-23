# Workshops from earlier versions

> **Written for earlier versions.** These notes are kept because the steps and the studies still work: the examples they use are in **New → Older studies**. Limits, counts and timings in them belong to the version they were written for. Today’s numbers are in the [README](../README.md) and the [guide](../guide.html).

- [In the app](#in-the-app): step-by-step studies with the older examples.
- [With the tools](#with-the-tools-worked-examples): requests for the command line and MCP tools. Field names are today’s.

## In the app

### Set up your hands and camera

Open **Input & access**. Try Larger controls, High contrast or Left-handed layout independently. Disable single-key shortcuts if a speech or assistive tool types letters into the page. These preferences are local, not project data.

**Calm a shaky line.** Start with the stabilizer at 10 px. When the canvas has focus, Alt + comma or period changes it by 5 px. Add Shift for 1 px. The tip trails the pointer; lower the value for sharp turns. Changes during keyboard drawing take effect on the next stroke. For touch or pen, use the Stabilizer slider or its minus and plus buttons. Move is anchored and does not use the stabilizer.

**Adjust stroke spacing.** In Input & access, smaller percentages put dabs closer together. Try 14% for a continuous ridge. A smaller brush shortens the distance between dabs. If you resize during freehand drawing, the next dab keeps the fraction already traveled. Pausing the tip does not deposit more material. Steady caps spacing at 14%; fixed-radius strokes keep their original footprint until you lift.

**Keep your preferred brush feel.** Set Move core to 45%, switch to Layer and set its height to 12%. Choose your radius, strength, stabilizer and falloff, then Store. Change the settings and choose My setup to bring all six values back. The tool, color and symmetry stay as they are. Store replaces the one saved setup in this browser, not the sculpt file. Older saves only restore the original four values until you store again.

![Two painted relief strokes. The upper stroke is even and the lower one fades at both ends.](../pressure-study.png)

*To taper a ridge, start lightly, press harder in the middle, then ease off. With keyboard sculpting, use Home and End to lower and raise pressure as you travel. [Reproduce the comparison programmatically.](#pressure-study)*

- **Mouse and trackpad:** Drag on a surface to draw. For lighter marks without altering your pen setup, try Input & accessibility → Mouse & touch force at 50%. This halves brush strength for mouse-like trackpad input and finger strokes too. Reset to 100% for full strength. Drag empty space to orbit. Right-drag to pan. Scroll over the detail you want to enlarge. Between strokes, keep the pointer over the detail and hold Shift while scrolling to size the brush, or Alt to adjust strength. Scroll up to increase. On a trackpad, use a short two-finger scroll. Pause for half a second before a new gesture to discard any leftover fraction of a step. With canvas focus, Alt + [ and Alt + ] change Move core or Layer height by 5 percentage points. Add Shift for one point. Try Enter, an arrow, then Alt + ] while pulling with Move: the center broadens without another drag. Alt + [ restores it. Escape cancels. During Layer, a changed height waits for the next stroke. If the OS intercepts these keys, use the labeled slider and its fine controls. With Layer, hold Shift and Alt together while scrolling to set height between strokes. Try 10% for a shallow ridge, then 25% for a taller one at the same radius. With Move, the same gesture adjusts the core. A larger core pulls more points the full distance without changing the outside radius. The Move core slider does the same thing without modifiers. Release the modifier to zoom. If your system intercepts Alt, use comma and period instead. If the model fills the screen, switch Draw to Orbit or Pan, then return to Draw. F frames the model.

- **Pen:** Start with Linear. For stray marks, raise Input & accessibility → Ignore force up to in small steps. At 10% with Full strength at 50%, the pen is quiet through 10%, reaches half strength at 30% and full strength at 50%. Constant bypasses both settings. If pressing hard is uncomfortable, go to Input & accessibility → Full strength at and try 50%. Half pressure now reaches the brush strength you selected. Increase this setting if you reach full strength too soon. Constant ignores it. Light touch reaches stronger marks with less effort; Firm gives more room at low pressure. Constant is useful if the driver reports erratic pressure. An inverted pen tip carves with Standard, Clay and Layer, and subtracts in Paint, Mask and Stamp when the driver reports an eraser. Start lightly. Carving changes the current surface; it does not restore a previous version like Undo. Reverse stroke is a hands-free alternative to holding Alt.

- **Touch:** Use one finger with Draw, Orbit or Pan. Pinch for zoom and move two fingers together to pan. Adding the second finger cancels the unfinished stroke. Enable Finger input navigates only when drawing with a stylus.

- **Keyboard:** Tab to the skip link and press Enter. Arrows move the brush ten pixels by default. Set Input & accessibility → Arrow travel to 1–40 pixels. Try 2 for facial detail without holding a second key. Alt+arrows always move one pixel. Enter starts a stroke; move, then Enter finishes. Escape or leaving the canvas cancels. Shift+arrows orbit while idle. + and − zoom around the keyboard cursor. Island selection takes just one Enter.

For mixed input, focus the canvas, hover with a mouse or pen and press Enter to start at the visible brush ring. Use Alt+arrows for one-pixel corrections, then Enter to finish or Escape to cancel.

**Simulate pressure without a pen.** Focus the canvas and press <kbd>Home</kbd> to reduce keyboard pressure, or <kbd>End</kbd> to raise it. Each press changes force by 10 percentage points, from 10% to 100%. Hold Shift with Home or End for one percentage point. During Move you can watch the pull change without moving the cursor. Listen for the announced percentage. For a light mark, press Home five times from full pressure, then Enter. Move with arrows. Press End twice, keep moving and compare the marks. Freehand pressure changes alone deposit nothing. During Move or Stamp, Home and End immediately adjust the anchored preview without another movement. Use Escape to discard the trial. Keyboard pressure multiplies brush strength and resets to full on reload.

Keep focus on the canvas. Use <kbd>Page Up</kbd> or <kbd>Page Down</kbd> to step through brushes without reaching for the sidebar. Listen for the brush name and position. Finish or cancel a stroke before switching. On a small keyboard, <kbd>Space</kbd> opens the brush palette. <kbd>[</kbd> and <kbd>]</kbd> change radius by five pixels; hold Shift for one pixel on layouts producing { and }. Use comma or period to lower or raise brush strength by five percentage points. Hold Shift for one point on layouts producing < and >. The status line announces the result. H toggles Focus. Use 1, 3, 7 for front, right and top, Shift with those keys for opposite views, and 5 for isometric.

### Choose the right brush

First set Radius large enough to reach several triangles. Strength changes the effect of a dab; falloff controls the transition at its edge. Lower spacing fills gaps but can increase buildup. Increase Stabilizer for long flowing lines; reduce it for short hooks or corners. Use Store to keep a personal setup.

#### Paint a thin surface without painting through it

![Two painted strips seen from the front and back. Only the left strip has unwanted paint on the back.](../surface-paint.png)

*Ordinary Paint at left. Surface dabs at right. Compare the underside in the bottom row.*

1. Choose Paint, a contrasting swatch and a medium radius. Turn symmetry off. Enable Surface dabs. Draw a short line on the visible side, then orbit to inspect the reverse.
2. Each dab follows edges inside its own radius. If you cross a silhouette, the next dab can land on another surface. Add Stay on part for a separate piece or Solo to hide its neighbors. If you reach a connecting bend, reduce the radius.
3. Try the same switch with Clay to build material or Smooth to soften it. Smooth and Relax still read adjacent points outside the dab to calculate the transition but only write eligible points. Brush masks work too. Stamp, whole-surface fills and area selections are separate.
4. If a small brush misses, increase the radius or refine the mesh. On a lowered cage, Paint selects the nearest eligible fine point on the picked island. For precise folds, paint at the finest level. A mask protects points but does not split the mesh.

Mouse, pen and touch in Draw mode share this control. For keyboard use, focus the canvas, aim with arrows, press Enter to start, then use brackets to resize and comma or period to change strength. The last dab stays unchanged until you travel. For fixed-size strokes the status line says when the next size will apply.

#### Paint an animated face

Open [Rose](../rose.glb) through Open / Import. In Animate choose Head → Joint close-up. Compare the cheek color at frames 0, 45 and 65. Close the preview to paint at rest. Choose Paint → Surface dabs and use low strength for a soft tint. Reopen Animate to check how the color follows the skin. Save the editable project before exporting a new animated GLB.

#### Separate a fold without cutting the mesh

![A folded strip, both sides pulled together, then just the brown side pulled](../connected-move.png)

*Left: rest. Middle: ordinary Move. Right: Follow surface keeps the blue sheet straight.*

1. Choose Move and enable Follow surface. Turn symmetry off for the first comparison. Approach the fold from the side you want to edit. Start on the surface, not in the gap.
2. Use a radius that covers the detail but stops short of the bend joining the two sides. Choose Depth and drag upward. With keyboard input aim with arrows, press Enter, use Up, then Enter to commit or Escape to cancel.
3. Orbit to check the other side. If both sides move, undo and reduce the radius. If nothing moves, the brush may not reach an eligible corner of the starting triangle. Increase the radius or subdivide first.

Use Stay on part for a separate component, Front faces only to exclude back-facing points and Follow surface for a folded component. They can be combined. A mask protects points but is not a cut in the surface. Symmetry copies start at nearby vertices and may land on a different sheet.

#### Control how far Move travels around a bend

![Two folded surfaces viewed from above. The left pull moves both sheets; the right pull mostly spares the upper sheet.](../edge-move.png)

*Follow surface is on in both views. Edge distance is on at right.*

1. If a wide brush reaches the connecting bend and drags both sides, undo. Keep Follow surface on and enable Edge distance.
2. Start on the side you want to pull. The brush now spends its radius traveling along edges. Move core also uses that path length. The ring still shows the maximum radius, not the exact set of affected vertices.
3. Compare the silhouette from another angle. A sharp or uneven footprint can come from coarse or skewed triangles. Try a smaller movement or switch back to radial distance. Turning Follow surface off also resets Edge distance.

**Keyboard tip:** during a freehand keyboard stroke, press comma or period to change strength before moving again. Shift gives finer steps. Adjusting the value alone does not deposit another dab. Home and End still adjust keyboard pressure independently.

#### Animate your sculpt

Open [Cheek lift](../cheek-lift.glb) through Open / Import. In Animate select Head → Joint close-up. Pause at 65, choose Animate sculpt layer → Cheek lift and toggle it off and on. Watch the cheeks, not the mouth: Smile still plays. For your own variation record both pulls in History → Record multiple strokes, stop, set the new layer to 0%, then animate it to 100% at 65. Save a project to preserve the full stack.

**Study a moving fringe.** Open [Breeze](../breeze.glb), select Head in Animate and enable Joint close-up. Choose Breeze under Animate sculpt layer. Compare the hair above the left eyebrow at frames 12, 32 and 48, then watch the smaller movement at 60. At frame 32 turn the layer off and back on to separate the hair motion from the head turn. The clip already uses all four track slots; turn one off before adding another.

#### Move a jaw, muzzle or broad cheek

![Sphere pulled into a tip, then two increasingly broad projections](../move-core.png)

*Same drag, same affected points. Move core Off, 50% and 80%, from left to right.*

1. Choose Move. Size the brush to cover the form and a margin around it. Start with Move core at 50%. The center half of the radius travels together, with the remaining rim blending the movement away.
2. Drag a short distance with the mouse or pen, or choose Draw for touch. With a keyboard, aim with arrows, start with Enter and pull with arrows. Use Alt + arrows for single pixels. Press Enter again to finish or Escape to cancel.
3. If the tip is too pointed, undo and increase the core. If the rim stretches sharply, enlarge the radius or decrease the core. For a precise silhouette, turn on Precision and inspect the side view.
4. Core and radius are sampled at contact. During keyboard Move, Layer and Steady strokes, bracket keys queue a new radius for the next stroke. The current ring keeps its actual size. Pressure and strength still affect the active Move.

Core is a fraction of radius, not a force setting. Masked points move less, and the mirrored seam stays constrained. On crowded assemblies use Stay on part or Solo. Return core to Off for the original soft pull.

**Change direction without releasing.** Focus the canvas with Move active. Press Enter and an arrow, then R to cycle Free, Depth, Horizontal, Vertical and Surface normal. Shift + R goes back. A sideways pull disappears in Vertical mode because that mode only uses up/down travel. Switch back to Free to recover it. Surface normal always uses the starting surface. Press Escape to cancel. With a mouse, pen or touch, choose the labeled direction before contact.

**Switch precision while pulling.** With Move selected and the canvas focused, press Enter, then an arrow to pull. Press Q to reduce the whole pull to the selected fraction. In Input & accessibility, Precision Move travel ranges from 5% to 75% (default 25%). Try 12% for fine face adjustments and 60% if large arm motions are difficult. This changes displacement, not the size of the brush. Press Q again to return to full travel. Alt + arrows move the cursor one pixel at a time. Enter accepts the shape; Escape cancels. If single-key shortcuts are off or you use a pen, mouse or touch, select Precision before starting instead.

**Shape a cheek without turning the camera.** Select Move → Surface normal. Start on the slope of a cheek and drag up to lift or down to press. The direction stays fixed from the first touch. Precision reduces movement to the fraction you set in Input & accessibility. If you work by keyboard, aim over the slope, press Enter, tap Up or Down, then Enter to finish. Try Depth for comparison: it always moves toward or away from the camera. Check the side view and undo if the form became too sharp.

- **Pinch with a pen:** Use the tip to draw points together. Flip to the eraser to spread them apart, or use Reverse with other devices.
- **Crease with a pen:** Use the tip to carve a fold. Turn the pen over to raise a ridge with an eraser-capable stylus, or use Reverse. Escape cancels a tentative stroke.
- **Move:** Pull a region from the initial contact point. It does not keep collecting new vertices as you drag. Use Horizontal or Vertical and ¼ speed for silhouette cleanup. To add depth without turning the camera, choose Depth. Drag up to pull toward you or down to push away. Sideways drift is ignored. Try it on a cheek, then check the profile from the right. If using keys, hover or aim with the arrows, press Enter, tap Alt+Up for fine control and press Enter again. Escape cancels. Return to Free for ordinary screen-plane moves.

- **Standard and Clay:** Standard lifts a rounded ridge. Clay builds a broader mass. Steady limits buildup relative to the starting surface within a stroke. Lift and draw again for more height. Turn Steady off to compare classic accumulation.

- **Layer:** Lay down a capped strip with the strongest influence per point. Use it for seams or appliqué. This is a brush, not a stack of independently adjustable sculpt layers.

- **Crease and Pinch:** Cut a narrow fold with Crease; draw existing surface points toward a line with Pinch. Use low strength to avoid bunching triangles.

- **Pin borders:** Choose Move, Smooth or Relax on a sheet, torn garment or imported surface with holes. Turn on Pin borders. With Move, center the ring just inside the edge and drag outward. The interior should stretch while the rim stays fixed. Use Precision for small adjustments. With Smooth or Relax, work across the rim at low strength, then toggle wireframe to check the edge. Open edges and edges shared by more than two triangles stay fixed. Their neighbors can still move. Shift smoothing remembers the switch even after changing brushes. Switch it off before reshaping an open edge. On a closed solid use a mask to protect a silhouette.

- **Smooth and Relax:** Smooth softens forms. Relax redistributes points along the local tangent plane to reduce crowding without another subdivision. Neither creates new topology.

- **Flatten and Polish:** Flatten establishes a plane. Polish trims high areas against a local plane; Reverse fills valleys. Mask adjoining ridges before sharpening a bevel.

- **Mask, Paint and Stamp:** Protect areas, apply vertex color, or project a reusable shape. See sections 5 and 6.

### Manage detail, repetition and thin surfaces

Work from large forms to small. Ctrl+D subdivides at the highest level. Shift+D goes down and D moves back up. Edit the coarse shape, then check the fine level again. Higher levels retain offsets relative to their parent edges; subdivision is linear and does not automatically round a box. A level is not a separate object.

Use X, Y and Z for mirror planes or choose Radial for repeated details. Confirm the preview markers before painting ornaments. A mirrored stamp can reach another component unless restricted. **Front faces only** tests normal direction at stroke start, not visibility through intervening surfaces. For a thin shell or nearby costume piece, combine it with Stay on part or Solo.

Limits per assembly: 180,246 points, 360,448 triangles and four levels. The Subdivision panel shows remaining room at the finest level, even when editing a lower cage. If the whole model does not fit, try Refine part. Input files can be up to 32 MB. Older versions may not open larger projects.

**Refine a whole character.** Choose New → Glance · facial animation. Read the forecast below Subdivide: 261,136 triangles. Press Ctrl+D once. You have used 131,148 points. You can still refine the face separately. Animate → Head → Joint close-up lets you inspect the blink at frame 45. Cancel Animate and undo the split to recover the lighter model. Use the smaller local split below if you want room to edit other parts later.

![Subdivided Glance turns her head, blinks and smiles](../full-glance.png)

*Full Glance at 0, 30, 45 and 65. Subdivision adds editable points without rounding the original facets.*

**Pose the head on three axes.** Open New → Atelier · Three-axis turn → Animate. Select Head → Joint close-up and scrub to 32, 45 and 65. The head leans, bows and smiles. Choose Roll · Head to change the sideways lean independently of Tilt · Head (nod) and Head (turn). Cancel the preview to leave the keys unchanged.

![Eight poses showing the head lean left and right as the eyes blink](../turn.png)

*Three-axis turn. [Play the four-second portrait](../turn.webp) or use the timeline to view one pose at a time.*

**Try Full Turn.** Start with Three-axis turn, press Ctrl+D once, then Animate → Play. This refines all 307 parts to 169,758 points. Save a project to retain the original cage. Save motion uses sparse morph targets at this resolution; if another viewer cannot play them, export the lighter original or use the static OBJ.

**Try a dense portrait.** Choose New → Dense Bow · refined face. To build it manually instead, open New → Atelier · Bow animation. Press I, choose part 87 and press Refine part twice. The face now has 61,440 triangles. The whole figure uses 71,700 points and 142,172 triangles. Try a small Move on the nose, then Animate → Head → Joint close-up. Pause at 45 for the blink. Cancel Animate before undoing sculpt edits. Save a project to retain the coarser levels.

#### Refine a face without dividing the costume

1. Open Rose (or New → Ink Dancer). Press I and enter part 87. Check the triangle estimate below Refine. You must be at the highest level and the part must be unlocked. A mask protects strokes, not topology.
2. Choose **Refine part 87**. Focus returns to the part number. Refining exits Solo. Re-enter Solo and press W. Use Shift+D for the coarse cage and D to return to fine detail. The new triangles follow the original surface exactly.
3. On the fine level, turn symmetry off. Use Move with Follow surface and Precision to shape the nose. Switch to Paint with Surface dabs to tint the tip. Exit Solo to check the silhouette with the eyes and lips visible. Undo strokes before undoing refinement.

![Solo wireframe: large triangles before, four smaller triangles per face after](../refine-face.png)

*One connected piece gets denser. Every part still shares the four-level budget. Point or layer limits may prevent the split even if the triangles fit.*

Save project to keep both levels. Open [Porcelain](../porcelain.clay.obj) through Open / Import for the finished version. In Animate, select Head and Joint close-up, then compare frames 45 and 65.

### Protect, find and isolate parts

- **Mask:** M or Ctrl-drag paints protection. Alt reverses. Use a rectangle, ellipse or lasso for broad areas and check the depth option. Grow or shrink the boundary, blur to feather it, sharpen to tighten it. Ctrl+I inverts. V hides shading, not protection. Clear removes the mask.
- **Island:** Press I, choose Select only, then pick a connected piece. Connectivity follows shared vertex indices, not appearance. Browse parts searches numbers, names and rig labels. Rename a selection to make later searches easier. Ctrl+Z or Cmd+Z inside the name field edits text rather than undoing the model.
- **Stay on part:** Each stroke is limited to the surface where it began. It is not a persistent lock.
- **Lock part:** Keep a piece visible while protecting its sculpt and paint. Search Locked or choose Unlock all. Masks and animation still work. Locks survive project saves.
- **Solo:** Select part 217 on Ink Dancer, enter Solo, then W. Only the small staff fitting is drawn and pickable. F reframes it. Escape cancels a stroke first, then exits Solo. Ordinary model exports still include the assembly. Use Save part for a separate file.

Duplicate along a chosen direction or remove an unwanted piece. Copies retain their binding. Rebind a copy if it must move independently. Undo is safer than deleting and trying to reconstruct the original placement.

> Ctrl + right drag pans without erasing your mask. To clear with a pointer, Ctrl + primary tap the empty background, then release. Escape or a movement of more than six pixels cancels the pending clear. The Clear button works without a modifier.

### Paint an ornament

Use Tab to reach the swatches. Left and Right move one color, Up and Down switch rows, Home and End jump to Ivory and Rose. Browsing does not change the brush. Press Enter or Space to choose the focused color. The check mark shows your selection and the status announces its name and hex code. If you prefer larger touch targets, turn on Larger controls in Input & access. You can also choose a custom color above the swatches.

1. Pick a costume component and enter Solo. Press P. Select a color with the picker or a swatch. Fill establishes a base; the mask protects untouched regions.
2. Use short lighter strokes to layer color. Reverse reveals the material underneath. Color lives on vertices, so a coarse surface cannot hold sharp texture detail.
3. Press A for Stamp. Choose a pattern or load a PNG, JPEG or WebP. Choose Relief for geometry, Mask for protection, or Paint for color.
4. To make a precise impression without dragging, set **Rotation** with the slider or its one-degree buttons. Positive angles turn clockwise. Tap once. If you drag instead, the direction adds to your preset; drag straight right to retain it. Set 0° to return to ordinary drag rotation.
5. For a keyboard stamp, focus the canvas, aim and press Enter. Use R for 15° clockwise or Shift+R for 15° counterclockwise. Adjust pressure with Home/End. Enter commits; Escape cancels. The angle stays set for the next stamp in this session.
6. Press at the center, drag outward to size and rotate, then release. Escape cancels. Try reversing Relief to engrave a mark. Inspect from the side before continuing.

#### Workshop: a flower that follows a smile

Open [Blossom](../blossom.clay.obj) as a project in ClayMaker. In Animate, select Head, use Joint close-up and scrub from 32 to 65. Watch the petals turn and the eyes close. Back in sculpting, lower Petal relief to zero. Only the height changes: color lives on vertices, not on the layer. Undo to restore it.

To make your own, start with Filigree. Select the cheek in Island, check that it is part 87 and refine that part twice. Turn off mirrors and keep Stay on part enabled. Use Bloom at 17° for a small relief, then tap the same place in Paint with a deep red. Finish with a smaller gold Star. For a repeatable center use the [automation recipe](../tools/blossom.py). Save a project to keep the relief layer separately editable.

#### Match a color already on the model

Choose Paint, or Stamp with Paint as the target. Choose **Sample surface**, then tap a painted area. With a mouse or pen you can instead hover over it and press C. The selected color includes the material showing through translucent paint, but ignores studio lights, shadows and dark mask overlays. It is not a screenshot color.

Keyboard: activate Sample surface, move the canvas cursor with the arrow keys and press Enter. Listen for the hex value or read the status line. Escape cancels sampling. Try it in Solo to avoid picking a piece in front. A sample changes the current pigment, not your project or undo history.

### Transform without changing the rig

T opens Transform for the model. For just one accessory use Island → Transform part. Pick the selection center or origin as pivot. Drag an axis, use numerical nudges, rotate, or unlink scale for independent axes. G opens Deform for twist, taper, bulge and bend. Inspect both sides for folds. Reset and try a smaller amount if surfaces cross.

Apply commits a static change; Escape cancels the preview. Masks attenuate edits. Static movement does not automatically reposition existing joint pivots. For motion over time, use Animate instead.

### Direct Ink Dancer

#### Workshop: animate the Filigree hair ornaments

Start with New → Atelier · Filigree. Save your previous sculpt first. The new study keeps the articulated knees, clothing, staff, eyes and facial animation. Two new controllers swing the gold chains beneath the dark enamel pins.

Frames 0, 32, 45 and 65. [Watch the portrait](../filigree.webp) or inspect individual poses in Animate. [Download the animated GLB](../filigree.glb).

1. **Find the moving parts.** Choose Animate, select Head and choose Joint close-up → Follow motion. Play at ½×. The head rolls, bows and turns; the chains should swing rather than remain aligned to the camera.
2. **Check the binding.** Pause and choose Left tassel. Turn on Spotlight joint. The highlighted set should include the long drops but not the face, ear or eye. Compare Right tassel. If the close-up crops the tip, return to the full figure. Choose Go to parent to verify that both hang from Head.
3. **Read the timing.** Select Left tassel and step between its keys. Compare +8° at 30 and −7° at 42. The right side reaches those angles at 34 and 46. Set Preview loop In to 30, Out to 50 and choose Back and forth.
4. **Try a longer delay.** Select Right tassel as the destination. Open Copy motion, choose Left tassel as the source, leave inversion off and enter 8 for the frame offset. Apply. Check the right keys at 38 and 50. This replaces the destination track; it does not add eight more frames to the previous delay.
5. **Keep or reject.** Cancel to abandon the change. To keep it, choose Save motion, then save a new project. Reopen and check the right track. Use the motion GLB for playback in a compatible viewer. An ordinary OBJ reader sees the evaluated geometry but cannot recover this motion.

**Shape a single drop.** Outside Animate, choose Move, turn off mirrors, leave Stay on part enabled and select Precision. Aim over a drop and pull sideways a few pixels. Check the side view before committing more edits. Undo if the pieces separate. Use the joint instead of Move when you need the whole chain to travel together.

![The posed face fills the available viewport, with Joint close-up enabled](../close-up.png)

*Frame 24: the face turns while the ribbons follow behind.*

#### Workshop: inspect the face without baking a pose

1. Open Animate and choose Head in the Joint menu. Scrub to frame 24. Activate Joint close-up with a click, tap or keyboard. Playback pauses. You can still see the collar, shoulders and hair because no surfaces were hidden.
2. Switch from Front to Right. Check whether the nose, fringe and eye details meet the face. Switch back and enable Include child joints to widen the view to the trailing hair and pendants. Spotlight is independent: it dims surrounding surfaces rather than cropping the view.
3. Leave Follow motion unchecked to judge travel against a stationary camera. If a small accessory leaves the picture, enable Follow motion to pan with it. Turn it off to restore the wide scale. Cancel restores the camera you used before Animate.
4. To edit the actual surface, use Save & sculpt joint. In the rest pose, select a cheek and use Solo to avoid painting the eyelashes. The blush is color on the face, so use Paint rather than Move to soften its edge. Save a separate project before experimenting.

#### Workshop: check the brush attachment

![Follow motion enabled under Joint close-up, showing the tapered ink brush and gold ferrule](../tracking.png)

*Follow the moving brush without changing the size of the shot.*

1. Choose Bristles, enable Joint close-up and check Follow motion. With a keyboard, Tab to the checkbox and press Space. Press Play at quarter speed. Watch where the white fibers meet the metal collar rather than judging the moving background.
2. Try Right and Front. Pause near frame 35, then move to 49. The tip should swing while the root stays seated. Turn off Spotlight if the metalwork is too dark to judge.
3. Choose Go to parent and include children to examine the entire staff. Tracking follows the selected joint; children can move beyond the initial bounds. Switch off tracking for a fixed reference or disable Joint close-up to see the whole character. Tracking is a preview, not a camera track exported to GLB.

![The embroidered panel is lit while the rest of the figure is dimmed](../brocade.png)

*Study follow-through: choose Brocade and turn on Spotlight joint. Step from frame 33 to 78. The robe stays with the body while the gold-edged panel swings from the belt.*

For a quieter movement, choose the key at frame 33 and change −4° to −2°. Update the key, play at half speed and check the embroidery against the skirt. Use Go to parent to see how Balance moves the entire figure. Cancel to discard the experiment, or save the motion and then save a project. Check for intersections from the side as well; there is no collision solver.

![Ink Dancer with the skeleton visible and Brush staff selected at frame 20](../preview-loop.png)

*The highlighted pivot belongs to the selected joint. The other dots remain selectable.*

1. Open Ink Dancer → Animate. The four-second clip starts paused. Press Play and switch from Front to a three-quarter view to see depth motion.
2. Select Bristles and turn on Spotlight joint. Watch at ¼ speed. Go to parent selects Brush staff. Include child joints to highlight both. Spotlight never overwrites saved mask data.
3. Scrub to frame 20. Expand Preview loop → Loop key interval. Frames 20–38 repeat. Alternatively mark In and Out yourself. Reset restores the full range. Preview speed and range do not change export timing.
4. Choose Direction → Reverse to play from Out toward In. Back and forth turns around at both ends without repeating the end frames. Pause and resume or change speed to keep the current direction. Scrub to start a fresh outward pass. Closing Animate resets direction to Forward. Save motion always exports the full forward clip.
5. For an eyelid check, open Three-axis turn, subdivide once and choose Animate → Head → Joint close-up → Follow motion. Mark In at 32 and Out at 65. Choose Back and forth at ½×. Compare frame 45 in both directions. [Watch the rendered example](../return.webp) or use the timeline for still frames.
6. At frame 20 adjust Key angle slightly. Earlier and Later move a key one frame without crossing its neighbors. Jump with numbered key buttons. Key here samples the current angle on an unoccupied frame.
7. Choose Save motion to keep the animation on the rest mesh, then Save project. Export animated GLB for playback elsewhere. Bake pose instead freezes the current frame and removes the rig. Save a copy first.

#### Find a joint without knowing its name

Play the figure and press directly on the white bristles. The preview pauses and the joint selector changes to Bristles. Enable Spotlight joint to see the affected surfaces. Press the handle to select Brush staff instead. Choosing a surface never moves the pivot. If a skeleton marker covers the surface, hide the skeleton first. A press on empty space leaves playback alone.

![The brush hairs are bright while the rest of the figure is dim, with Bristles selected](../pick-joint.png)

*One joint controls 1,162 bristle vertices. Use Go to parent to inspect the staff.*

With the keyboard, use the joint selector or Tab to a skeleton marker and press Enter or Space. Arrows on a marker move its pivot, not the camera. Use the selector to reach a part behind another surface.

#### Workshop: retouch an existing bend

![Left ribbon selected and Save and edit as mask focused](../edit-weights.png)

*Start from the current attachment rather than repainting it from scratch.*

1. Open Ink Dancer or an animated GLB exported by ClayMaker. Enter Animate and select a joint with a radius or painted influence. A rigid joint has no blend to load.
2. Expand Painted weights and choose Show influence. Inspect the joint at several keyframes. Choose Save & edit as mask. This saves the current motion and replaces protection on this joint only. Undo reverses both actions together.
3. The view returns to the rest pose and frames the joint. Add a little mask near the root or use Reverse to free more of the tip. Loading weights does not isolate geometry: use Stay on part if adjacent surfaces are close. Keep symmetry off for a one-sided correction.
4. Return to Animate, reselect the same joint and choose Use mask as weights. Play the result. Save motion, then save the editable project. Until you recapture, mask changes do not change the motion.

> When starting from an animated GLB this reconstructs only the stored skin blend. It cannot recover unrelated sculpt protection or subdivision history. Painted influence uses 256 levels; radial influence is recomputed at the rest positions.

#### Workshop: paint a flexible hair attachment

![Left ribbon showing a dark root and bright free end, with a count of 896 affected points](../painted-weights.png)

*Show influence uses shading, not a change to the model’s paint. Dark areas of the selected joint follow its parent. Everything outside the joint is dimmed.*

1. Open Ink Dancer. Before opening Animate, press M for Mask. Leave symmetry off. Paint the left tail near its gold hairpin. Keep the tip clear. Try a broad, light stroke first. Turn off Stay on part if you want nearby strands to share the stroke. Use Reverse to remove excess. For keyboard painting, focus the canvas, aim with the arrow keys, press Enter to start, move and press Enter to finish.
2. Open Animate, choose Left ribbon, and jump to key 39. Expand Painted weights. Choose Use mask as weights. Check the announced count. Zero means no masked points on this joint. Cancel and try another stroke if necessary.
3. Turn on Show influence. Scrub to key 96. Dark roots should follow Head; the bright tip should swing freely. Midtones combine both movements. Spotlight and Show influence replace one another. Neither changes the saved colors.
4. Only the selected joint captures the mask, across all subdivision levels. Including children does not extend this operation. A full mask makes the surface follow the parent entirely. Roots have no parent, so choose a child first.
5. Save motion. You can now clear the sculpt mask without changing the captured animation. For another pass, edit the mask and capture again. Each capture replaces this joint’s previous weights, not just the area of the most recent stroke.
6. Reset to rigid removes the blend. Enter a radius to replace the painted mode with a distance-based one. Save the project to retain both protection and animation. Animated GLB preserves the skin but not the editable protection mask.

#### Workshop: soften hair at an attachment

![Parent blend radius set to 0.30 for Left ribbon at frame 39](../parent-blend.png)

*The lock turns less near the hairpin than at the tip.*

1. Open Ink Dancer → Animate. Select Left ribbon. Jump to frame 39 and enable Spotlight joint. Use Joint close-up to see the hairpin more clearly.
2. Set Parent blend radius to 0. Press Enter or leave the field. Scrub between keys 39 and 96. Every point now turns as one rigid piece. This is useful for a sword or earring.
3. Try 0.30 and play at ¼ speed. At the pivot, points follow Head. At 0.15 working units they mix equally; at 0.30 and beyond they follow Left ribbon alone. The field accepts 0–20 in steps of 0.01. Use arrow keys to make small changes.
4. If a lock slides away, check the pivot from Front and Right. If too little swings, reduce the radius. A large radius can soften unrelated pieces assigned to this joint. A sharp bend can lose volume. Use rigid mode for hard parts.
5. Save motion, then save the editable project. Export animated GLB for playback elsewhere. A root has no parent, so the field is disabled. Detaching a joint resets blending. Copy motion only transfers timing and angles, not these attachment settings.

#### Workshop: direct a glance

#### Atelier: pose the figure and test the rig

Check the planted foot

Open Atelier → Animate. Select Balance and switch to the left camera. Pause at 30 and 90. The brush moves but the shoe stays seated on the plinth. Turn on Show influence under Painted weights. The dark boot follows the parent (Plinth), while the shin blends into Balance. Turn the overlay off before checking the straps. Cancel to leave the example unchanged.

![The boot remains still against the purple base while the brush changes position](../boot.png)

*Part 5 from the left at 0, 30, 60 and 90, rendered with the same camera. This tests the authored clip, not every possible pose.*

Watch the hair settle

1. Open Atelier → Animate. Select Left ribbon, then Joint close-up and Follow motion. Play at ¼ speed. Pause at frame 48.
2. Select Left flutter in the sculpt layer controls. Toggle Animate selected layer off and on. Look at the ends of all five strands, then at the pin. The joint still swings when flutter is off.
3. Choose Right ribbon and Right flutter. Scrub to 54. The right side follows six frames later. To make the sweep subtler set the target to 50%. Cancel to experiment without saving.

![The left ribbon bends outward at the ends, then returns toward the body](../flutter.png)

*Atelier uses four motion slots: Smile, Blink and both flutter layers. Disable a track before adding another.*

Give jewelry a delay

1. Open New → Atelier → Animate. Select Right pendant. Choose Joint close-up and Follow motion. Watch the top bead stay on the ear as you scrub to frames 36 and 99.
2. Open Copy motion, choose Left pendant as the source, leave Invert angles off and enter 0 for Key offset. Copy to selected joint. Switch to Head and compare both earrings during playback.
3. Return to Right pendant and copy again with offset 5. Now the right side reaches −13° at frame 36 instead of 31. The keys are independent, so later edits to the left do not change the right.
4. Try 9: the final source key at 111 would land on the closing frame. The editor reports the allowed range without replacing the track. Use Save motion to retain changes, or Cancel to leave the project alone.

![The gold stud remains seated while the turquoise pendant moves left and right](../pendant.png)

*Right pendant at frames 0, 36, 53 and 99. A positive offset delays keys; negative advances them. Use zero on a Swing without keys.*

Start with a facial close-up. Choose New → Atelier → Animate, then Head → Joint close-up. Pause at 65. Choose Smile in the layer controls. Toggle Animate selected layer off, then on again. Watch the highlights lift below both eyes while the mouth widens. At 45 and 59 the separate Blink layer closes the eyes by different amounts. Use Cancel to leave the example unchanged.

Open New → Atelier → Animate. Choose Bristles → Joint close-up, then Follow motion. Pause at 12, 49 and 73. Compare the point against the gold collar. Under Painted weights, turn on Show influence. The dark root stays with the staff while the bright tip swings. Turn the overlay off. Set the frame 12 key to zero to compare a stiffer stroke, then cancel.

![The tapered brush turns under the brass fitting in four tracked views](../nib.png)

*Atelier’s brush at 0, 12, 49 and 73. Follow motion moves the camera, not the model.*

Open New → Atelier → Animate. Choose Brocade → Joint close-up. Scrub from frame 33 to 78. Watch the lower point against the red staff, then look at the clasp: only the hem should swing freely. Under Painted weights, turn on Show influence. The dark end follows Balance and the bright end follows Brocade. Notice how the edging and gold curls change shade alongside the fabric. Turn the overlay off and cancel to restore the original pose.

![Gold curls and ivory piping move with a dark hanging panel](../silk.png)

*Brocade at frames 0, 33, 57 and 78. This is a painted joint blend, not simulated cloth.*

![Full character at frames zero, thirty, forty-five and sixty-five](../atelier.png)

*The raised leg, embroidered flap, brush, hair and trails are separately controlled.*

1. Save your current work. Choose New → Atelier · posed figurine. Orbit once to check the profile, then press 1 for Front. Open Animate and play once. Pause at frame 30.
2. Choose Crown curl. Its parent is Head. Change the key angle from −12° to −4° and compare frames 15, 30 and 48. Use Spotlight to check which points belong to the curl. Turn it off to judge how the curl joins the hair.
3. Select Head and use Joint close-up. Compare the tilted eye line at rest with the blink at frame 45. Watch the eyebrows separately from the lashes. At 65 inspect the smile. Switch off the close-up to see the brush and supporting foot.
4. Choose Save motion to keep your edits, then Save project. To rehearse without keeping the keys, use Cancel instead. Export animated GLB for another viewer; check it supports both skinning and morph targets.

#### Practice: bend a continuous sleeve

![Four views of the gloved arm bending across the torso](../elbow.png)

*The hand moves with the forearm while the top of the same sleeve follows the shoulder.*

1. Open a fresh Atelier. In Animate select Glove elbow and Joint close-up. Expand Painted weights and enable Show influence. Observe the transition from the dark shoulder to the bright cuff. Inspect frames 30 (+9°) and 80 (−7°).
2. Turn off Show influence. At 30, try +4°. Look at the cuff and fingers, then check the brush clearance around 80. Cancel to restore the demonstration.
3. To customize the transition, reopen Animate, select Glove elbow and choose Save & edit as mask. With symmetry off, use low-strength Mask on the upper sleeve to increase parent influence. Erase to give the elbow more control. Reopen Animate, select Glove elbow and choose Use mask as weights. Inspect the bend before saving.
4. Save a new project. The new sleeve changes vertex order compared with earlier Atelier versions. Use matching versions for shape mixing.

#### Practice: direct the raised leg

![Four left views showing the folded leg and tucked boot](../knee.png)

*Use a side view to judge depth. The front silhouette alone hides most of this movement.*

1. In a fresh Atelier, open Animate. Select Raised knee, choose Joint close-up and orbit until the tucked shoe is in profile. Scrub to frame 30 (+11°) and frame 80 (−9°).
2. Open Painted weights and turn on Show influence. Dark points follow Lifted leg. Bright points follow Raised knee. The gradual transition at the bend prevents a hard hinge. Turn off the overlay before checking the shape.
3. Try +5° at frame 30. Check that the shoe follows the calf and the thigh stays with the parent. Watch the inside of the bend for creases. Return to Front and check the gap between knees.
4. Cancel to discard, or Save motion and save a new project. Earlier versions of Atelier have a different leg topology. Do not use their vertex indices or mix their shapes with this version.

#### Animate a flexible brush tip

![Four close-ups of an inked tuft bending and releasing](../tide.png)

*Follow the tuft rather than the camera: frames 0, 38, 67 and 86.*

1. Download [Tide](../tide.glb). Open / Import → Animate. Select Bristles. Enable Joint close-up and Follow motion. Scrub to frame 38.
2. Select Brush flex under Animate sculpt layer. Turn animation off for this layer and compare the tip, not the staff. Re-enable it. The primary bend starts at 10, peaks at 38 and releases at 67.
3. At frame 86, change the extra key from 65% to 30% and choose Set layer key. Play to compare the return. Cancel to start over or Save motion and save a project to retain your edit.

#### Animate the two hairpins

![Gold-edged feathers tilt at each temple as the figure glances, blinks and smiles](../kingfisher.png)

*Kingfisher at frames 0, 30, 45 and 65. The two pins share a parent but not their timing.*

1. Choose New → Kingfisher · animated hairpins. Open Animate. Choose Head, use Joint close-up and play. Pause when you can see both ornaments.
2. Select Left kingfisher. Use Spotlight to distinguish its three feathers and enamel center from the fixed chain. Turn Spotlight off before judging the silhouette.
3. At frame 26, replace the +12° key angle with +4°. Compare Right kingfisher at frame 32. Its −12° key follows six frames later. Keep this delay for a less synchronized movement.
4. Scrub back and forth across frame 45. Check the blink still closes and the chains stay with the head. Cancel to rehearse without saving, or Save motion and save a new project. Export animated GLB for playback elsewhere.

![Four face close-ups with changes in eye direction and eyebrow height](../glance.png)

*Glance at frames 0, 30, 45 and 65.*

1. Choose New → Glance · facial animation. Open Animate. Select Head, use Joint close-up and play once. Watch the pupils move before the brows settle. Pause and return to the wider view if you lose the face.
2. Choose Left gaze. The labels refer to screen left and right in the front rest view. Jump to key 30. Type −6.125 in Exact degrees and press Enter. Use the same value on Right gaze to keep both eyes looking together. Large differences can make the eyes cross.
3. For a questioning expression, choose Left brow and compare frames 23 and 65. Change just one angle, then play the interval. Compare with Right brow at 95. The two pivots are on opposite sides, so equal lifts use opposite signs.
4. Use the slider for half-degree edits. Exact degrees accepts finer values within ±45°. Between keys, the readout is rounded to three decimals and cannot be edited until you choose Key here. A joint without keys edits Swing instead. Check the side view for intersections before saving.
5. Save motion, save a .clay.obj master, then export animated GLB for playback elsewhere. Cancel discards the motion preview. Undo after saving restores the prior rig. The ordinary Ink Dancer button still opens the original study.

#### Workshop: sculpt a smile and animate it

![Glance with Blink selected at frame 59 and two tracks active](../animate-layer.png)

*Smile changes the mouth shape before the head turns.*

1. Open New → Glance → Animate. Expand Animate sculpt layer. Select Smile and compare frames 0, 65 and 120. Toggle Animate selected layer off to compare with the same head animation. Turn it back on.
2. Keep Smile selected. Type 30 in Target frame and 75 in Target strength (%). Press Tab after each edit. Scrub to 30 or play. A smaller frame number makes the expression arrive sooner. A smaller strength reduces the smile on this zero-strength resting layer.
3. Choose Save motion, then Save project. The resting mouth is unchanged. Export animated GLB for a player that supports both skinning and morph targets. A static export does not play the smile. Bake pose produces a still and removes the clip.
4. For your own model, choose Move and reduce its radius. Open History → Record multiple strokes. Lift each mouth corner, stop recording and name the layer. Preview at zero, then Apply. In Animate select your layer, press Animate selected layer and use 100% at frame 60. Compare from the side before saving.

#### Bow: play the finished performance

Choose New → Atelier · Bow animation → Animate → Play. Select Head, then Joint close-up and Follow motion. Pause on frame 45 to see the nod coincide with the first blink. Switch to Tilt · Head and enable Include child joints to frame the whole branch. The Tilt controller has no vertices of its own. Use the original Atelier, not Bow, for the workshop below.

![The head lifts, dips during a blink and turns while the pendants swing](../bow-portrait.png)

*Bow at 0, 30, 39, 45, 51, 59, 65 and 95. The original Head still turns underneath the new tilt.*

#### Bow: add a nod to Atelier

1. Start with New → Atelier → Animate. Choose Head. In Edit selected joint choose Additional rotation → X · Tilt, then Add parent axis. Do not change the original Rotation axis.
2. Keep Tilt · Head selected. Turn on Include child joints, Joint close-up and Follow motion. The controller has no surface of its own; its children supply the camera bounds.
3. At frame 30 choose Key here, then enter −8 in Exact degrees. Repeat at 45 with 14, at 65 with −6, and at 95 with 3. Commit each number before changing frames.
4. Play slowly. The eyes close as the head dips. Save motion keeps the controls. Cancel returns to the untouched example.

![Atelier tilts her head up, bows with eyes closed and lifts her gaze](../bow.png)

*Bow · frames 0, 30, 45 and 65. Tilt acts above the original head turn.*

#### Find a facial key without scrubbing

In Atelier, select Head, then Joint close-up and Follow motion. Pause at frame 0. Choose Blink in the layer list. Use Next layer key to jump to the start (39), closure (45), opening (51) and extra keys (55, 59, 64). Previous layer key brings you back to 59. The status reads 85% of the effect. These buttons move the playhead; they do not change timing. Joint keys have separate controls.

![Two rows of Atelier facial poses. The eyes close at 45 and blink again at 59.](../atelier-keys.png)

*Top: 0, 39, 45, 51. Bottom: 55, 59, 64, 65.*

The buttons skip the loop endpoints and stop at the first or last interior key. Focus then returns to the timeline. If both are disabled, check that the selected layer is animated. Select Left flutter instead to visit 24, 48 and 72. Cancel to leave the original clip unchanged.

#### Overlap a blink with a smile

1. Pause Glance at 45. Select Blink. Start 39, target 45 and end 51 give six frames to close and six to reopen. Turn this track off and on to compare without changing Smile.
2. Try 50% target strength for a partial squint. For a slower first opening, change End to 54, just before the extra key at 55. Tab out to commit each number. Start must precede the peak and End must follow it. To shift the interval later, extend End first.
3. To remove just one track, turn it off and Save motion. Its layer stays in History. To mute temporarily across sessions instead, hide the layer in History. Offsets on overlapping points add together; check for intersections at the combined peak.

#### Time a second expression

![Glance at frames 45, 55, 59 and 64](../double-blink.png)

*Full closure, open hold, softer closure and recovery. Both blinks use the same sculpt layer.*

1. Start with a fresh Glance. Select Blink and scrub to 59. Remove layer key. The first blink still plays, but the second disappears.
2. At 59 type 85 under % of effect. Press Enter or Set layer key. The existing zero keys at 55 and 64 bound the second blink. Try 40 for a subtler movement. Set again to overwrite, not duplicate.
3. For a third blink, set 0% at 90, 100% at 95 and 0% at 100. Repeated zero keys hold the eyes open. Use adjacent equal nonzero values to hold an expression. Check the result at quarter speed.
4. Choose Save motion and save a project. To move a key, note its value, remove it and set it on the new frame. Frames 0 and 120, Start, Target frame and End are reserved. Move an extra key out of the way before moving an anchor onto it.

> Schedule up to four layers including hidden tracks. Target strength is absolute: if rest and target are identical, nothing changes. A layer saved at 100% can fade to zero and return. Show hidden layers in History before selecting them. Extra keys are relative to the effect, not the absolute strength. With rest at 100% and target at 20%, a 25% key gives 80% strength. Interpolation is linear, independent of joint curves. Keep a layered project before baking.

#### Workshop: nod and turn at the same time

![Ink Dancer looking forward, nodding down, then lifting her chin](../compound.png)

*Head turn plus a separately keyed tilt. Frames 0, 24 and 84.*

1. Open Ink Dancer → Animate. Select Head and scrub to frame 24. Look at the existing Y turn. Changing Rotation axis would replace its direction. Instead expand Edit selected joint, choose X · Tilt under Additional rotation and press Add parent axis.
2. The frame and pose stay put. Focus moves to the new Tilt · Head controller. It shares the starting pivot with Head but has no geometry of its own. Keep Include child joints checked for close-ups or Spotlight. If selecting the face takes you back to Head, choose Go to parent.
3. At 24 press Key here. Set the angle to 12°. At 84 press Key here and set −9°. Choose Smooth and play. Check from the right as well as the front. Reduce the angles if the chin clips the collar. To change the side-to-side turn, select Head again.
4. Save motion and save the project. Export animated GLB to share both rotations. Cancel discards the preview; Undo after saving restores the earlier rig. To add a third direction, repeat with Z · Roll on the outer controller.

> Order matters: the inner motion happens first. Pivots start together but editing one does not move the other. Parent influence now follows the inserted axis. Save a copy before changing a rig used by automation: the original selection and later joint numbers all move up by one.

#### Workshop: animate matching accessories

![Right ribbon receives inverted motion from Left ribbon at frame 39](../copy-motion.png)

*Copy motion creates independent tracks. The destination keeps its axis and pivot.*

1. Open Ink Dancer → Animate. Select the destination first: Right ribbon. Set frame 39 and expand Copy motion. Opening the section pauses playback.
2. Choose Left ribbon as the source. Check Invert angles, then Copy to selected joint. The angle now reads −10°. Inverting angles changes the direction, not the key times. It does not reflect geometry.
3. Change this key to −11°. Select Left ribbon to confirm its key is still +10°. Try a different timing mode on just the right side. If the pair moves oddly, compare the hinge axes and moving parents.
4. Copying replaces every target key, timing and Swing. An unkeyed source clears the target keys. Save motion commits the preview as one undo step. Cancel discards all edits since opening Animate.

#### Workshop: block out a pose before smoothing it

![The Brush staff timing menu set to Hold](../curves.png)

*Hold keeps the selected hinge still between keys. A moving parent can carry it across the screen.*

1. Choose Brush staff. Jump to key 20. Find Between keys below Remove key. With the selector focused, use the arrow keys to change timing. On an unkeyed joint, choose Key here at a frame from 1 to 119 first.
2. Choose Hold and step from frame 37 to 38. The angle changes in one step. Use this mode to compare silhouettes and plan the rhythm without being distracted by intermediate poses.
3. Try Linear to see a constant-speed rotation, then Smooth to slow the approach to each key. These choices change all intervals on this joint, not the whole character. Try a moving accessory with Follow motion enabled.
4. Save motion, then save the project. Export animated GLB to share playback. To start over, remove each key. When the last key is gone the selector disables and the original Swing returns.

> Frames 0 and 120 are the same rest pose. Hold can jump back to rest at the end. Add a zero-angle key before the seam to give the model time to settle. A short preview range may also jump at the boundary.

### Rig a separate accessory

#### Workshop: change which motion an accessory inherits

![Waist eddy selected in the skeleton with its parent set to Ink trails](../edit-joint.png)

*The teal pivot belongs to the waist curl. Its connector points to Ink trails.*

1. Open Ink Dancer, choose Animate and switch on Show skeleton. Select Waist eddy, pause at frame 33 and open Edit selected joint. Note the current parent, Ink trails.
2. Try the name Belt flourish and choose Balance in Parent. Press Update joint. The curl now follows the body instead of the ink group. Its local keys still rotate it in depth. Use Go to parent to check the new connection.
3. Choose Belt flourish again and try No parent. Only its own animation remains. The line to the parent disappears, but the marker is still available. Switch the parent back to Ink trails to reconnect it.
4. To keep the change, press Update joint before switching selections, then Save motion and save your project. Cancel discards the preview. Undo after saving motion restores the previous rig.

**Why is a parent missing?** The list only includes earlier joints. This prevents a joint from becoming its own ancestor. Create parents before children. Changing parents keeps the rest pivot, keys and bound pieces, not the old moving path. Compare Front and Right at several frames before committing.

#### Bind an unrigged part

Use a mesh with disconnected pieces, such as a character with a separate hat. Each piece has one primary joint. Each joint has one rotation axis and can share influence with its parent near the pivot. You can paint influence between this joint and its parent, but cannot mix arbitrary bones or independently assign sections of one continuous mesh.

1. In Island select the accessory and note its number. Verify the selection with Frame selected. If the whole model highlights, the accessory may not be a separate component.
2. Open Animate. For an unrigged model, set the whole-model Swing to zero if you want a stationary body. Select the joint that should carry the accessory.
3. Expand Rig a part, check the part number and name the joint. For a single piece, leave Also bind empty. For a hand made of separate fingers and a palm, select the palm as the main part and enter the finger numbers separated by commas. Do not repeat the palm. Choose Bind child joint. If any number is missing from the model or repeated, correct the list and try again; nothing was partly rebound.
4. The whole group now follows one hinge. Its starting pivot averages all selected vertices. A dense cuff can pull that point away from the wrist, so check it before adding keys. For independent motion, bind each finger separately with the hand as parent instead.
5. Show skeleton. Drag the new dot to the attachment point. Arrow keys nudge a focused marker one pixel, Shift+arrows ten. Escape cancels a pending drag. Check depth from the side or enter Pivot Z.
6. Choose X for tilt, Y for turn or Z for roll. Set keys at frames 30 and 90, for example +12° and −12°. Check the parent and child together before saving.
7. To sculpt only that branch, Save & sculpt joint masks the others. To protect the branch instead, Save & lock parts keeps your existing mask. Include child joints changes the scope.

### Render, share and reopen

Open Studio with L. Adjust lighting and material. Export a transparent PNG for one view or a four-view sheet for review. Choose Technical for standard views, Showcase for angled views, then adjust labels and background. Model sheets use the same scale across views.

- **Keep editing here:** Save `.clay.obj`. It contains highest-level OBJ triangles plus ClayMaker comments for the editable state. Keep the original: another editor may discard those comments. Duplicating the file is safer than round-tripping the only copy.

- **Share a static mesh:** Plain OBJ exports the active level. OFF and STL carry geometry, not paint. STL does not declare units. PLY carries vertex RGB. GLB carries indexed geometry, normals and colors. Vertex RGB in OBJ is a nonstandard option.

- **Share animation:** Use Export animated GLB in Animate, not the static export. ClayMaker reopens its own verified motion metadata. Arbitrary third-party skins, compressed GLBs and modified animation tracks may fail. Convert to uncompressed static triangles if only geometry is needed.

Open or drop one model at a time. Review counts and colors before importing. Check scale in the destination application. ClayMaker preserves original coordinates where supported; it cannot infer units, restore missing UVs or guarantee compatibility with every application. Direct ZBrush compatibility has not been tested.

### History is not a backup

Ctrl+Z undoes and Ctrl+Shift+Z redoes. Open History with J to inspect up to 32 steps and pin up to five versions for the current session. Drafts stores up to three local recovery entries when browser storage is available. Save current draft before a risky experiment. A different browser profile, storage cleanup or private browsing may leave no recovery data. Save named project files at milestones.

#### Workshop: dial back a sculpting pass

![A close-up of Ink Dancer with 35 percent pinned shape selected](../shape-mix.png)

*At 35% pinned share an unprotected point keeps 65% of the latest changes.*

1. Frame the head. Open History with J and pin the current version as Before nose study. Make a small Standard stroke on the bridge. If you want to compare both endpoints later, pin this version too.
2. Click Mix beside the first pin, not the pin name. The name restores the whole version. Mix changes only shape. The slider receives keyboard focus; use arrows for small adjustments, Home for the current shape and End for the pinned shape.
3. Try 35%. Protect areas you want to keep by masking or locking them before you open Mix. A half mask halves the effect. Paint, masks and rig controls remain those of the current model. The count includes finer levels even if you are viewing a coarse cage.
4. Press Escape to cancel or Apply mix to commit once. Undo restores the full stroke. Pins remain usable during this tab session. Save the result and any endpoints you need as separate projects.

> Mix needs identical vertex and triangle ordering at every level. Pin again after a topology change. Mix exits Solo and operates on the assembly. Apply mix does not create a saved layer. Choose Keep as layer instead.

#### Workshop: record a stroke directly

1. Open Ink Dancer and choose Standard. Frame a cheek or sleeve. Set a small radius and low strength. Mask any edge you want to protect.
2. Press J for History and choose **Record next stroke**. The button changes to Cancel recording. Focus returns to the canvas. Draw normally, or aim with arrows, press Enter, move with arrows and press Enter again.
3. Look under Sculpt layers for the brush name and 100%. Select it, then compare 0%, 50% and 100%. Apply keeps that strength editable. Escape closes the preview without applying. Save a .clay.obj to keep the slider.
4. Only the next stroke that moves geometry is recorded. Paint, Mask, navigation and misses do not count. Escape disarms recording. Cancelling a sculpt stroke or switching models also disarms it. Undo after a recorded stroke removes the slider and its geometry in one step.

![Standard stroke recorded at 100 percent and previewed at 60 percent on the face](../record-stroke.png)

*Try reducing an exaggerated stroke before baking it.*

> If a stroke exceeds the entry budget, it rolls back. Try a smaller radius or isolate a part. At eight layers, bake a finished layer to free a slot. Recording the Layer brush stores its actual capped displacement, not a second application of the mask.

#### Workshop: build a named multi-stroke study

1. Choose Standard, frame the face and reduce the radius. Open History → **Record multiple strokes**. Make two gentle passes across the cheeks. You can change brushes between strokes. A single Study slider accumulates the geometry, not the paint or protection.
2. Choose Stop recording or press Escape between strokes. Escape during a sculpt cancels that stroke and stops recording. Undo, changing levels or opening a layer also ends the recording session. Earlier committed strokes remain editable. Saving a project keeps their offsets, not the armed state.
3. Select the Study slider. Name it Cheek contours. Preview at 45%, compare with 0%, then choose Apply. To rename without changing the surface, edit only Layer name. Cancel discards the preview. Baking instead removes the slider.
4. Undo steps back one stroke or layer edit at a time. Starting another series creates another layer. If strokes cancel exactly, their entries disappear. If a stroke exceeds the layer budget, only that stroke rolls back.

![Renaming a two-stroke facial study Cheek contours at 45 percent](../record-series.png)

*One slider controls the combined displacement of both passes.*

For a keyboard Move or Stamp, press Enter to anchor it, then aim with arrows. Try comma or period to change strength while previewing. Hold Shift for one percentage point. Home and End change keyboard pressure separately. Enter commits; Escape cancels.

#### Compare layers and continue an earlier pass

1. Record two separate studies and name them Cheek and Nose. Open History and press **Hide** beside Nose. The percentage beside its name is the strength you will recover. Use Show to restore it. Keyboard focus stays on the toggle, so you can compare repeatedly with Space or Enter.
2. Save a .clay.obj while Nose is hidden. Reopen it and choose Show. Hiding changes the evaluated surface in renders and exports, not just the display. The project remembers the hidden offset. Flattening instead keeps only what you see.
3. Select Cheek. If it is below 100%, set it to 100%, Apply and reopen it. Choose **Resume recording**. Continue with Standard, Clay or Move. Stop recording between strokes. The earlier slider now includes the new work; Nose keeps its own slider. Undo removes just your last change.

> Unlock affected parts first. Hide and Show stop recording. If the effect looks unchanged, check whether the saved strength is zero. For a clean comparison do not sculpt between toggles. Repeated subtraction and addition may introduce small floating-point differences.

#### Workshop: combine several strokes using a pin

![Editing the strength of a nose refinement layer in History](../sculpt-layers.png)

*The list shows the saved strength. The slider previews the next value until you apply it.*

1. Sculpt one pass, such as a cheek, seam or wrinkle. Open History and pin the finished shape under a short descriptive name. Undo just that stroke. The pin stays available.
2. Choose Mix next to the finished pin. Start at 50%. Choose Keep as layer. In this direction, 0% removes the detail and 100% restores it. If you pinned the original instead, increasing strength restores more of the original shape.
3. Make another pass, pin it, undo it and repeat. Select either name under Sculpt layers. Use arrows to fine-tune, Home for zero or End for full strength. Escape cancels. Apply commits one edit. You can store a layer at zero and raise it later.
4. Save a .clay.obj project and reopen it. The layers remain in History even when the original session pins are gone. Ordinary OBJ readers see the current surface without the editable controls.
5. Try Ctrl+D to refine the surface. New edge points average both endpoint offsets. A duplicate responds to the same slider. An editable part export keeps just the applicable layers. Removing a part removes its offsets, including any layer left empty.
6. If subdivision or copying would exceed the entry limit, save a layered copy. Select one layer, adjust its preview and choose **Bake this layer**. This keeps the preview and removes just that slider. Bake at zero to discard that contribution. Flatten layers removes all sliders at their current strengths. Undo can reverse it in this session. Consider flattening before rotating or bending a finished piece because saved offsets stay aligned with the original working axes.

> Limit: eight layers and 32,000 point entries across them. Mask or lock areas before creating the layer to limit its effect. Repainting the mask later does not change the saved offset. Unlock affected parts before adjusting. Layer adjustments change geometry only, not color or animation keys.

## With the tools: worked examples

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

For `clay_inspect`, `clay_build` and `clay_pick`, `demo: "Filigree"` selects the featured character. Omit other model selectors, including `source` and `primitives`. On a later job, use the returned project as `source` **instead** of `demo: "Filigree"` to retain edits. This example is exercised by [the stdio tests](../tests/mcp.py).

**1. Inspect before editing.** Send to `clay_inspect`:

```json
{"demo":"Filigree"}
```

Expect 45,580 points, 89,844 triangles, 329 parts, 28 joints and four layers. The first 100 components are only one page. Use `firstPart:308` for the appended pieces. Head 5 parents Left tassel 26 and Right tassel 27. Each binds 662 points, including existing chains. `boundPoints` covers all parts, not just this page.

**2. Render a reversible study.** Send to `clay_build`:

```json
{"demo":"Filigree","focusJoint":5,"follow":true,"frames":[0,32,45,65,45,32]}
```

The [first four tiles](../filigree.png) are row one. Frame 45 repeats in row two. `frames` retains request order; `uniquePoses` is 4. Pose buffers and GPU renders are reused within this job only. With U unique frames, F requested tiles and V active vertices, pose arrays take O(UV) rather than O(FV); output pixels still scale with tile count. This is not a persistent session. Recorded SHA-256:

- Project (7,606,279 bytes): `eaec1b8f10169fbe1c2fed1bf2eb8ffc29d45fb181dfc79efee5e7f1629f41ff`
- [Animated GLB](../filigree.glb) (8,602,300 bytes): `9e5cbf36cae00cc2d98d4568f1a017ed1faf1213a064ff4447f165b10293bfd8`

**3. Check pixel-to-surface targeting.** Send to `clay_pick` on the original six-tile layout, not the cropped illustration:

```json
{"demo":"Filigree","focusJoint":5,"follow":true,"frames":[0,32,45,65,45,32],"pixels":[[960,192],[192,576]]}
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
{"demo":"Atelier","focusJoint":3,"follow":true,"frames":[0,39,45,51,55,59,64,65]}
```

[Rendered sheet](../atelier-keys.png). Read left to right, four frames per row. In Animate, start at 0, select Blink and press Next layer key six times to visit the six middle tiles. For a client generating its own list, read `layers[].pulse` via `clay_inspect`, combine the peak, start, end and extra key frames, then exclude 0 and 120 and sort numerically. Build accepts at most eight frames per sheet. Changing the camera or frame list does not trim the exported clip; this job produced a byte-identical `atelier.glb`.

Pass `demo: "Atelier"` to `clay_inspect`, `clay_pick` or `clay_build` instead of `source`, `primitives` or another `demo`. The default remains Ink Dancer for existing clients. Reproduce the [full-body sheet](../atelier.png) and [animated GLB](../atelier.glb):

```json
{"demo":"Atelier","frames":[0,30,45,65]}
```

For the [portrait sheet](../atelier-face.png), use the same frames and fit to Head:

```json
{"demo":"Atelier","focusJoint":3,"frames":[0,30,45,65]}
```

Expect 42,900 vertices, 307 components, 24 joints, Smile, Blink and two flutter tracks. Joint 21 is Crown curl here, **not** Kingfisher’s left ornament. Inspect the joint names before transferring edits. When picking, repeat the same camera and frame order. For a follow-up job set `source` to `files.project` and omit `atelier` so the agent keeps prior edits.

**Glove elbow.** Joint 22 inherits Glove (9) and carries a continuous sleeve with a painted transition. Use `clay_build` for the [four-frame study](../elbow.png):

```json
{"demo":"Atelier","focusJoint":22,"frames":[0,30,64,80]}
```

To recover the attachment for editing, copy the current `atelier.glb` to the workspace and run:

```json
{"source":"atelier.glb","maskFromJoint":22,"focusJoint":22,"frames":[0,30,80]}
```

Use the returned project for Mask strokes, then `changes` with `joint:22` and `blendFromMask:true` to commit the new weights. Check `joints[22].parent` is 9 and `blendFromMask` is true first. Older Atelier projects have no joint 22. The new continuous sleeve replaces two pieces; do not mix shapes or reuse old vertex indices across revisions.

### Full Glance

Run `clay_build` to subdivide all 290 components once:

```json
{"demo":"Glance","subdivisions":1,"focusJoint":3,"frames":[0,30,45,65]}
```

[Rendered sheet](../full-glance.png). Expect 131,148 points, 261,136 triangles, 21 joints, Smile (450 offsets) and Blink (12,040). In the recorded run the project was 17,666,620 bytes, SHA-256 `aad251d05d41a3bae3cfa267fb9f0f3db5661fbe063c4003e3c31545866428a5`; the GLB was 17,470,052 bytes, SHA-256 `e5be2285a504ae34ddd9e9eefe89bbff758036c8469dad0aad2489b11ee2eee8`.

`clay_build` and `clay_inspect` now report `remaining` in finest-level points, triangles and additional subdivision levels. This project has `{"points":49098,"triangles":99312,"levels":2}`. Its GLB has three level slots remaining because only the active resolution was exported. Neither file can be split globally again, but a face split fits. These counts do not estimate layer or file-size growth.

### Three-axis turn

Start with Bow and insert a Z roll **above Head 4**, leaving the existing X tilt at 3. The new controller is 4; Head becomes 5 and later IDs shift by one. This `clay_build` recipe reproduces the desktop example’s motion and [portrait](../turn.png), without changing the original Bow preset:

```json
{"demo":"Bow","insertAxis":{"joint":4,"axis":"Z"},"changes":[{"joint":4,"keys":[[18,-4],[32,-7],[45,5],[65,8],[82,-3],[102,2]]}],"focusJoint":5,"follow":true,"frames":[0,18,32,45,59,65,82,102]}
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
{"demo":"Bow","refinePart":87,"subdivisions":2,"focusJoint":4,"follow":true,"frames":[0,30,45,48,54,59,65,95]}
```

The two flutter peaks are six frames apart. Changing the camera or preview schedule does not trim the four-second GLB. The [Three.js report](../tests/models-results.txt) covers all 8,604,000 Dense Bow vertex poses, not only these eight views.

Build beyond the old point ceiling with two face-only levels. Run `clay_build`:

```json
{"demo":"Bow","refinePart":87,"subdivisions":2,"focusJoint":4,"follow":true,"frames":[0,30,45,65]}
```

Expect 71,700 points, 142,172 triangles, 307 components and 25 joints. The face has 30,722 points. The Smile layer grows from 229 offsets to 2,362. In the recorded run the three-level project was 10,886,675 bytes (`1e3571f4a3c3197a320fd991eee59754f5e3066a8c11582c77cce8e47e67a926` SHA-256). The active-level animated GLB was 13,402,116 bytes (`3e2345180d829a06f22e18985ac6bd160de3654aa76bcd9bbc4bdc1d667b7aa1`). Reopen either with `clay_inspect` to compare joints and layers. Only the project retains the coarse cages.

To reproduce the localized Move test, substitute the returned project path in a second `clay_build`:

```json
{"source":"job-REPLACE/scene.clay.obj","strokes":[{"brush":"Move","part":87,"path":[[0.1200457289814949,0.7129064798355103,0.15356190502643585]],"strength":0.5,"radius":0.012,"delta":[0,0.005,0]}]}
```

Expect `effects:[63]` and `strokeBytes:768`. The backup contains 64 XYZ triples, but one shift rounds away at Float32 precision.

### Bow: frame a joint branch

Pass `demo: "Bow"` to `clay_inspect`, `clay_build` or `clay_pick` instead of other model selectors. This is the same 25-joint scene as New → Atelier · Bow animation. The new tilt is 3, Head is 4, and all later Atelier IDs shift up by one. This `clay_build` request follows the inner Head for a tight portrait:

```json
{"demo":"Bow","focusJoint":4,"follow":true,"frames":[0,30,39,45,51,59,65,95]}
```

[Portrait sheet](../bow-portrait.png). The GLB was byte-identical to the manual rig recipe below. Do not insert another X axis into joint 3 on the finished preset. Use `demo: "Atelier"` when starting from the original 24-joint rig.

`includeChildren:true` requires `focusJoint` and matches Animate → Include child joints. This lets `clay_build` and `clay_pick` use controllers that have no direct bindings. Run `clay_build`:

```json
{"demo":"Atelier","insertAxis":{"joint":3,"axis":"X"},"changes":[{"joint":3,"keys":[[30,-8],[45,14],[65,-6],[95,3]]}],"focusJoint":3,"includeChildren":true,"follow":true,"frames":[0,30,45,65]}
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
{"demo":"Atelier","focusPart":5,"view":"Left","frames":[0,30,60,90]}
```

![Atelier’s planted boot from the side](../boot.png)

The shared camera fits the active vertices of part 5 across the requested poses. It does not isolate the part, alter geometry, or affect the GLB. Nearby parts can still obscure the target. Do not combine `focusPart` with `focusJoint` or `follow:true`. Use the same frame order, view and focus in `clay_pick`:

```json
{"demo":"Atelier","focusPart":5,"view":"Left","frames":[0,30,60,90],"pixels":[[192,192],[576,192],[960,192],[1344,192]]}
```

Each center hit returns part 5, Balance joint 1 and `parentWeight:1`. All four rest and posed positions match at approximately `[0.15186235,-0.71246182,0.04579742]`. The automated test also compares the full GLB against an unfocused build byte for byte. When working on another model or revision, check the returned part before using `rest` as a stroke center.

### Ribbon follow-through

```json
{"demo":"Atelier","focusJoint":4,"follow":true,"frames":[24,39,48,72]}
```

![Left ribbon tracked at four frames](../flutter.png)

The camera follows the primary joint, not the moving tip. `clay_inspect` reports Left flutter at layer 2 (1,271 points, peak 48) and Right flutter at layer 3 (1,380 points, peak 54). Reduce the left sweep to half strength while keeping the other three tracks:

```json
{"demo":"Atelier","layerPulse":{"index":2,"frame":48,"amount":0.5,"start":24,"end":72},"focusJoint":4,"follow":true,"frames":[24,39,48,72]}
```

Compare the frame 48 tiles. Do not use `layerPulses` for this edit: it replaces the whole schedule. All four slots are in use. Reopen the returned project to keep every layer; the animated GLB also carries the four active targets. Older Atelier files may have only two tracks, so inspect names before scheduling edits.

### Stagger a pair of joints

Use `clay_build` to reproduce the right pendant’s animation from the left. Copy the source keys, shift each five frames later and render four tracked views:

```json
{"demo":"Atelier","changes":[{"joint":12,"copyFrom":11,"frameOffset":5}],"focusJoint":12,"follow":true,"frames":[0,36,53,99]}
```

![Tracking the right pendant](../pendant.png)

Check `joints[12].keys`: frames 17, 36, 53, 75, 99 and 116. The −13° key moved from 31 to 36. The returned animated GLB matches the bundled file byte for byte. With a fresh Atelier, try `joint:11`, `copyFrom:12`, `frameOffset:-5` to go the other way. No points need rebinding: each pendant retains its own 1,078 direct assignments and painted gradient.

`frameOffset` requires `copyFrom`. It is a whole frame count; omitted means zero. For ordered keys with first frame A and last B, valid offsets are **1−A through 119−B**. The server rejects out-of-range keys rather than clipping or wrapping. Nonzero shifts require keyed motion, not an unkeyed Swing. The endpoints remain at rest at frames 0 and 120, so the lead-in and return durations change. Use `invert:true` to negate the copied angles as well. Edits are ordered and the tracks are independent after copying.

### Inspect a rig before editing

`boundPoints` counts direct, active-level vertex assignments on every joint, including points fully weighted to the parent. It is not the number of points that move. A controller with zero direct bindings can still move descendants. Sum the counts across joints to check coverage on a rigged asset. `firstPart` pages the component list, not the joint totals.

```json
{"demo":"Atelier","firstPart":201}
```

Run that with `clay_inspect`. Expect 42,900 total; Bristles (13) has 4,350. Now use `clay_build` to clear the painted binding, rebuild it along the shaft and follow the joint:

```json
{"demo":"Atelier","changes":[{"joint":13,"blendRadius":0},{"joint":13,"blendAlong":[[-0.3902439024390244,-0.3821138211382114,0],[-0.5487804878048781,-0.5914634146341463,0]]}],"focusJoint":13,"follow":true,"frames":[0,12,49,73]}
```

![Tracked brush flex](../nib.png)

Check `paintedPoints` for 746 parent, 1,717 shared and 1,887 child vertices. The automated test reconstructs both this and the Brocade gradient in one job, then compares the exported animation bytes to the original. If a browser returns no report, test its `--headless --dump-dom about:blank` output using a disposable `--user-data-dir`. A zero exit code with empty stdout is not a successful render. Set `CLAY_BROWSER` to a working Chromium executable or Chrome Headless Shell.

### Directional bindings

Rebuild Atelier’s Brocade weights from scratch. This `clay_build` first makes joint 14 rigid, then paints a gradual transition from belt to hem:

```json
{"demo":"Atelier","changes":[{"joint":14,"blendRadius":0},{"joint":14,"blendAlong":[[0,0.26422764227642276,0],[0,0.02032520325203252,0]]}],"focusJoint":14,"frames":[0,33,57,78]}
```

![Brocade bends below the clasp](../silk.png)

`blendAlong` takes two rest-space XYZ points in working coordinates. Pick them with `clay_pick` using **rest**, not posed coordinates. The first end follows the parent, the second follows the joint. Swap them to reverse the transition. Extend the distance for a gentler bend. Every vertex bound to this joint, including hidden fine levels and separate trim pieces, uses the same projected distance. The result is stored as painted weights, not a live constraint. It leaves protection masks alone.

Use a non-root joint and separate the ends by at least 0.000001 units. Don't combine with `blendFromMask:true` or `blendRadius` in the same edit. Check `joints[14].paintedPoints`: expect 195 parent, 2,097 shared and 410 child. The stdio regression compares the rebuilt GLB byte for byte to Atelier. To retouch, pass the returned project as `source` with `maskFromJoint:14` in the next build.

### Raised knee

Use `clay_build` to inspect the silhouette from the left, matching [the knee study](../knee.png):

```json
{"demo":"Atelier","focusJoint":23,"view":"Left","frames":[0,30,52,80]}
```

Joint 23 inherits Lifted leg (6). For every painted joint, `clay_inspect` and `clay_build` now include `paintedPoints` with counts of active-level points bound entirely to the parent (`parent`), partially to both (`shared`) or entirely to this joint (`child`). Counts cover all primary bindings, not just the current component page. They are not an anatomical segmentation. Radius blends omit this field.

For this rig expect 529 parent, 264 shared and 795 child points including the shoe. Confirm `joints[23].name` is `Raised knee` before editing. To recover its weights from the current `atelier.glb` in your workspace:

```json
{"source":"atelier.glb","maskFromJoint":23,"focusJoint":23,"view":"Right","frames":[0,30,80]}
```

Use `files.project` as the next source. The restored mask is not an edit to the binding until you submit `blendFromMask:true` on the joint. Older projects may lack the knee or use different vertex ordering.

### Tide

[tools/tide.py](../tools/tide.py) emits two ordinary `clay_build` requests, not a separate renderer. From the repository root with a `jobs` workspace:

```sh
python tools/tide.py | python tools/clay_mcp.py --workspace jobs --run clay_build
python tools/tide.py job-REPLACE/scene.clay.obj | python tools/clay_mcp.py --workspace jobs --run clay_build
```

Replace the second argument path with `files.project` from the first response. The first request applies Soft Paint then Firm Move on parts 201–215 and records Brush flex. Expect 467 paint changes and 522 Move changes. The second sets layer 2 to zero at rest, peaks at frame 38, and adds a 65% return at 86. Follow Bristles (13) while rendering. Use the project between jobs: an unscheduled layer is not carried by the first GLB. Compare with [the finished clip](../tide.glb).

### Kingfisher

Use `demo: "Kingfisher"` with `clay_inspect`, `clay_pick` or `clay_build` instead of `source` or `primitives`. This builds Glance plus articulated ornaments. Reproduce the portrait and [bundled GLB](../kingfisher.glb) with `clay_build`:

```json
{"demo":"Kingfisher","focusJoint":3,"frames":[0,30,45,65]}
```

Expect 316 parts, 23 joints, 36,614 vertices, 71,964 triangles, Smile and Blink. Left kingfisher (21) peaks at +12° on frame 26; Right kingfisher (22) reaches −12° on frame 32. Both inherit Head (3). For an AI-directed edit, inspect the keys first, preserve the six-frame delay and supply complete replacement key lists through `changes`. Use `files.project` as `source` for follow-up jobs instead of restarting the example. Match the camera and frames for picking.

### Direct the Glance facial rig

Set `demo: "Glance"` on `clay_inspect`, `clay_pick` or `clay_build` to start with the 21-joint Glance variation. Do not combine it with `source` or `primitives`. This build creates the four-frame study below:

```json
{"demo":"Glance","focusJoint":3,"frames":[0,30,65,95]}
```

![Glance: changing gaze and brow angles](../glance.png)

Head is 3. The two gaze joints are 17 and 18 (Y); brows are 19 and 20 (Z). Use `changes` to replace tracks. A matched eye pair keeps the pupils moving together:

```json
{"demo":"Glance","changes":[{"joint":17,"keys":[[30,-6.125],[65,7],[95,-3]]},{"joint":18,"copyFrom":17}],"focusJoint":3,"frames":[0,30,65,95]}
```

For subsequent edits or picking use the returned project as `source`, omit `demo`, and keep the same camera and frames for matching pixel coordinates. These joints rotate mesh pieces; they are not blend shapes. The standard 17-joint rig remains the default.

### Animate a sculpt layer

Use `layerPulses` to **replace the entire track list** after stroke recording. This example moves the smile peak to 30 and blinks later while Smile fades:

```json
{"demo":"Glance","layerPulses":[{"index":0,"frame":30,"amount":0.75},{"index":1,"start":50,"frame":55,"end":62,"amount":0.9}]}
```

Use zero to four distinct visible layer indices. `start` defaults to 0, `end` to 120. Both are integer frames with `start < frame < end`. An empty list clears all tracks, not their sculpt layers. Do not combine the plural and singular fields. To check a combined pose, pass the returned project to `clay_pick` at frame 55.

`clay_build` accepts `layerPulse` after stroke recording. Glance already has a Smile layer with resting strength 0 and `pulse: [65,1]`. This changes the target to 75% at frame 30:

```json
{"demo":"Glance","layerPulse":{"index":0,"frame":30,"amount":0.75},"focusJoint":3,"frames":[0,30,65,120]}
```

Or record a relief on a new sphere and fade it out, then back in:

```json
{"primitives":[{"shape":"Sphere","size":[1,1,1]}],"recordLayer":"Relief","strokes":[{"part":1,"brush":"Standard","strength":0.8,"radius":0.25,"path":[[0,0,0.5]]}],"layerPulse":{"index":0,"frame":60,"amount":0},"frames":[0,60,120],"view":"Right"}
```

### Repeated expressions on one layer

This tested job replaces Blink’s timing but leaves Smile alone. It closes fully at frame 45, then reaches 80% of the same deformation at 75:

```json
{"demo":"Glance","layerPulse":{"index":1,"start":39,"frame":45,"end":51,"amount":1,"keys":[[70,0],[75,0.8],[80,0]]},"focusJoint":3,"frames":[45,70,75,80]}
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

**Full example:** `python tools/copperwing.py | python tools/clay_mcp.py --workspace jobs --run clay_build`. To use MCP, send the JSON printed by [the recipe](../tools/copperwing.py) directly as `clay_build` arguments. The server does not accept Python code.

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

The [generator](../tools/pressure.py) emits ordinary JSON. Use it as the arguments to `clay_build` or modify the samples in your client. On a detail-3 slab the first two strokes paint and raise the top row with constant pressure. The bottom pair uses a squared sine envelope. All four paths have 81 points and the same radius and strength. Inspect `effects` for `[432,437,388,429]`, then open `files.project` and vary the Relief layer from zero to full. It stores 866 displacements. The paint is separate. Use the project, not a static GLB, to keep this editable control.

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
{"demo":"Glance","recordLayer":"Cheek lift","strokes":[{"part":87,"brush":"Move","connected":true,"core":0.35,"strength":0.8,"radius":0.035,"path":[[0.06,0.701,0.128]],"delta":[0,0.008,0.006]},{"part":87,"brush":"Move","connected":true,"core":0.35,"strength":0.8,"radius":0.035,"path":[[0.176,0.701,0.128]],"delta":[0,0.008,0.006]}],"focusJoint":3,"frames":[0,30,65]}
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
