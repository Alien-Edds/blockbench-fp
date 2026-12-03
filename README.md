# First Person Workbench

A standalone Blockbench plugin for **Minecraft Bedrock attachable animations**, informed by Cinnabar's rendering pipeline.

**Scale, position, rotation, and the first-person projection are automatic. There are no calibration sliders.** The preview uses the standard vanilla player's neutral, fully equipped first-person owner pose and resolves each attachable root's parent frame separately.

## Install

1. Keep [`first_person_workbench.js`](first_person_workbench.js) somewhere permanent.
2. In Blockbench, open **File → Plugins → Load Plugin from File** and select that file. Accept Blockbench's local-plugin prompt.
3. Open your attachable as a standalone **Bedrock Model**. In the **First Person Workbench** sidebar panel, click **Start first-person preview**.

The plugin opens Animate mode. Use your usual animation timeline and keyframe tools. **View → Toggle First Person Workbench** also starts/stops it. There is no build step or runtime dependency.

Verified in **Blockbench Desktop 5.2.4**. Declared minimum: 4.12.0; older versions and the web version have not been verified. Linked/multi-file owner projects are currently rejected to avoid evaluating their owner transforms twice.

## What changes automatically

- The vanilla player model scale is **0.9375**. Blockbench's legacy global attachable translation/rotation is replaced by the owner actor frame.
- The first-person pass uses a fixed **70° vertical projection**, independent of editor/world FOV. Orbit, pan, and zoom are locked during the preview.
- Projection aspect follows the displayed canvas dimensions, including native letterboxing and layout changes, so a stale camera aspect cannot stretch the model.
- The standing camera height and post-scale owner-root lift follow Cinnabar's reference frame. Blockbench's mirrored coordinate convention is retained.
- Roots bound with `q.item_slot_to_bone_name(c.item_slot)` or its full namespace spelling inherit the neutral main-hand `rightItem` transform. Quoted literal vanilla bone names, such as `'rightItem'`, are also supported.
- Explicit bindings use the bound-root **Y pivot minus 24 model units** convention. Roots whose names match vanilla owner bones inherit those bones with their root defaults cleared. Other roots remain in the owner actor frame.
- Parent frames use temporary scene nodes so keyframe tools see the inherited parent space. Previewing does not edit geometry, pivots, bindings, or animation keyframes.
- First-person MoLang context and the main-hand slot are set while active, then restored.

Stopping restores the native preview, camera, controls, and temporary root nodes. Switching projects or leaving Animate also stops the preview. Scale from the Variable Placeholders `preview.scale` controls is ignored while active because it is an editor-only adjustment, not vanilla player scale. Bone scale animation is preserved.

## Preview binding and centering

**Preview binding** lists all 16 supported vanilla owner bones. **Default — use bone binding** follows each root's saved binding (including the existing owner-name fallback). Choosing a bone overrides all attachable roots for this preview without changing their saved bindings. The override resets when switching projects.

To place a bone in the middle of the view, select the bone and an animation, move the playhead to the desired time, and click **Center selected bone upright** while the preview is active. The button writes or updates position and rotation keys at the snapped playhead time. It uses the current binding and animated parent transforms to center the bone's **pivot** on the crosshair and align its axes with the upright world axes. Visible pivots keep their depth; pivots at or behind the camera move 16 world units in front of it. Geometry, bone defaults, and scale keys stay unchanged.

Centering pauses playback and supports Undo as one edit. Existing position/rotation values at that time are replaced with numeric values, including expressions and pre/post values; keys at other times are preserved. Use unmuted position/rotation channels, local rotation, and an animation blend weight of 1. Returning to Default after centering with an override can change the visible pose because the keys were calculated for the chosen preview binding.

## Upright position movement

**Upright position movement** is enabled by default. While the preview and Move tool are active, it uses Blockbench's Global movement space so dragging follows upright world axes regardless of the selected bone's rotation or inherited binding. Blockbench converts these movements to the bone's local position keyframes.

Turn the toggle off to use your usual movement space. The previous space is restored when you switch away from Move or stop the preview. Rotate and Scale keep their usual behavior. The preview uses Blockbench's built-in crosshair; there are no plugin screenshot, crosshair, or safe-frame overlays.

## Generate attack swing cancellation (experimental)

Select a bone within a main-hand attachable root and click **Create attack-cancel animation**. The root must have a saved `q.item_slot_to_bone_name(c.item_slot)` binding (full namespace spelling also works) or a quoted `'rightItem'` binding. The preview binding override alone is not sufficient. Descendant bindings and linked owner projects are rejected.

The button adds nine helper bones above that root, transfers its binding to the first helper, and creates `animation.attachable.cancel_first_person_attack`. Your original bone names, pivots, rotations, geometry, and animation keys are preserved. Only the selected root's subtree is wrapped; other roots are left alone. Names receive a numeric suffix when needed, and clicking again within an existing helper chain does not add another one.

The helper animation applies the inverse attack translation and rotation, then restores the neutral held-item frame. Separate single-axis helper bones preserve the rotation multiplication order, which cannot be reversed by simply negating an Euler triple. This compensates the **attachable**, not the visible player arm. The generated animation is gated to first person, main hand, and an active attack.

After generation:

1. Export **both the changed geometry and the generated animation** into your resource pack.
2. Expand **Attachable setup** in the panel and merge those entries into your attachable's `description`. Keep its existing animation aliases, `scripts.pre_animation`, and `scripts.animate` entries. Rename the generated short alias if it conflicts with one already in your attachable.
3. Run the generated animation alongside your usual item animations. The setup copies the owner's public `variable.attack_time` into the attachable before animation evaluation.
4. Test attacking in Bedrock. The workbench still previews a neutral idle owner; it does not simulate the player's attack.

One Undo removes the generated animation and helpers and restores the original binding and hierarchy; Redo restores them. Undo/Redo of this structural edit returns to Edit mode so Blockbench does not sample motion trails while helper parents are being removed.

The math targets the ordinary **desktop, main-hand, standard wide-arm vanilla swing** from the pinned Mojang sample below. It does not compensate VR, offhand, item-use/spear/map-specific poses, custom player animations, walking bob, or every possible skin/arm variant. It has numerical and Blockbench export/Undo checks, but **has not been verified against an in-game capture**. The owner must expose `variable.attack_time` publicly; the pinned vanilla player definition does so. Older or modified player definitions may require additional setup.

## Supported scope

This implements a **neutral vanilla owner pose**, not the complete Bedrock renderer. The attachable's own animations still run through Blockbench.

- Standard wide-arm player; main-hand context; standing, fully equipped, no swing, use action, walking bob, or breathing bob. Literal left-hand bindings resolve their neutral vanilla bone, but a separate offhand item context is not simulated.
- Custom player packs, slim-arm differences, dynamic player controllers, arbitrary binding expressions, descendant bindings, use-item-specific owner poses, and linked owner projects are not supported.
- Blockbench's existing geometry, texture, interpolation, and MoLang support remains in use. Full game render-controller selection, texture meshes, enchantments, material shaders, and lighting are not reproduced.
- Unsupported bindings are identified under **Supported owner state and bindings**. They are not silently interpreted as main-hand bindings. Their rendering remains incomplete.
- The implementation has not yet been compared against a version-matched Bedrock game capture. The automatic defaults have source references and regression checks; pixel-for-pixel parity is not claimed.

## Source references

The reference snapshot of Cinnabar is [`9c6f9965551f7ad72ce5b8b7af9228984f60de45`](https://github.com/cinnabar-mc/cinnabar/tree/9c6f9965551f7ad72ce5b8b7af9228984f60de45).

- [Cinnabar held attachables](https://github.com/cinnabar-mc/cinnabar/blob/9c6f9965551f7ad72ce5b8b7af9228984f60de45/docs/reference/held-attachables.md): owner inheritance and bound/unbound root behavior.
- [Cinnabar first-person publication](https://github.com/cinnabar-mc/cinnabar/blob/9c6f9965551f7ad72ce5b8b7af9228984f60de45/crates/client-presentation/src/actor_publication.rs): fixed 70° hand projection.
- [Cinnabar hand frame](https://github.com/cinnabar-mc/cinnabar/blob/9c6f9965551f7ad72ce5b8b7af9228984f60de45/crates/client-presentation/src/actor_publication/hand.rs): camera-relative actor placement and post-scale lift.
- [Cinnabar neutral arm reference](https://github.com/cinnabar-mc/cinnabar/blob/9c6f9965551f7ad72ce5b8b7af9228984f60de45/crates/render-model/src/viewmodel/geometry.rs): standing eye-height representation and neutral owner transform.
- Mojang's Bedrock sample snapshot [`4d30ae63750467771b6eccda105f732c6cb77ff7`](https://github.com/Mojang/bedrock-samples/tree/4d30ae63750467771b6eccda105f732c6cb77ff7), pinned by Cinnabar: [player scale and public attack-time variable](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/entity/player.entity.json), [owner bone hierarchy](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/models/entity/humanoid.custom.geo.json), and [first-person neutral pose and attack transforms](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/animations/player_firstperson.animation.json). This is the `v1.26.60.30-preview` sample snapshot, not an assertion of parity with every released Bedrock version.

This is an original JavaScript implementation of the documented transform behavior. It does not embed Cinnabar's Rust engine or ship Minecraft meshes, textures, or animation files.

## Development

To create the shareable plugin and a ZIP with installation instructions and the license, run `npm run build` on Windows. Distribution files are written to `dist/`; recipients install `first_person_workbench.js` directly and do not need Node.js. The attack-cancel generator is included in the plugin; the example JSON files under `attack_cancel/` are development fixtures and are not required at runtime.

```sh
npm ci
npm run check
npm test
```

The automated integration harness uses real Three.js transforms with mocked Blockbench APIs. Tests cover binding overrides, upright centering and key reuse, movement-space toggling and restoration, parent frames and local animation deltas, root-origin conventions, fixed projection, scale drift, untouched model data, MoLang restoration, and lifecycle cleanup.

For a real desktop smoke test, launch an isolated Blockbench instance using a disposable `--userData` directory named `blockbench-fp-test-profile` and `--remote-debugging-port=9229`, then run:

```sh
node tests/desktop-smoke.cjs
```

The script refuses to modify a normal profile. It loads the plugin into the test profile, creates a synthetic bound attachable, checks repeated animation samples and unchanged exports while previewing, exercises native upright Move dragging and toggle restoration, tests centering under every binding plus an animated parent, verifies attack-cancel generation and exported formulas against the numerically tested fixture, checks Undo/Redo and restored controls, and saves an ignored screenshot under `artifacts/`.
