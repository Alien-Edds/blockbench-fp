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
- Parent frames use temporary scene nodes so keyframe tools see the inherited parent space. Geometry, pivots, bindings, and animation keyframe data are not edited.
- First-person MoLang context and the main-hand slot are set while active, then restored.

Stopping restores the native preview, camera, controls, and temporary root nodes. Switching projects or leaving Animate also stops the preview. Scale from the Variable Placeholders `preview.scale` controls is ignored while active because it is an editor-only adjustment, not vanilla player scale. Bone scale animation is preserved.

## Compare with the game

**Load screenshot** adds a local translucent reference image. Use an uncropped screenshot with the standard player idle and fully equipped, at the same attachable animation pose. Its dimensions automatically set the viewport aspect ratio. Adjust image opacity or hide the overlay to compare silhouettes. The image is not uploaded, saved into the project, or used to alter model placement.

The screenshot is for checking the implementation against Bedrock. There are no scale, offset, rotation, FOV, or calibration-profile settings to tune the rendering by eye.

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
- Mojang's Bedrock sample snapshot [`4d30ae63750467771b6eccda105f732c6cb77ff7`](https://github.com/Mojang/bedrock-samples/tree/4d30ae63750467771b6eccda105f732c6cb77ff7), pinned by Cinnabar: [player scale](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/entity/player.entity.json), [owner bone hierarchy](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/models/entity/humanoid.custom.geo.json), and [neutral first-person pose](https://github.com/Mojang/bedrock-samples/blob/4d30ae63750467771b6eccda105f732c6cb77ff7/resource_pack/animations/player_firstperson.animation.json). This is the `v1.26.60.30-preview` sample snapshot, not an assertion of parity with every released Bedrock version.

This is an original JavaScript implementation of the documented transform behavior. It does not embed Cinnabar's Rust engine or ship Minecraft meshes, textures, or animation files.

## Development

To create the shareable plugin and a ZIP with installation instructions and the license, run `npm run build` on Windows. Distribution files are written to `dist/`; recipients install `first_person_workbench.js` directly and do not need Node.js. The package contains only the preview plugin, not experimental attack-cancellation files.

```sh
npm ci
npm run check
npm test
```

The automated integration harness uses real Three.js transforms with mocked Blockbench APIs. Tests cover parent frames and local animation deltas, root-origin conventions, fixed projection, scale drift, untouched model data, MoLang restoration, and lifecycle cleanup.

For a real desktop smoke test, launch an isolated Blockbench instance using a disposable `--userData` directory named `blockbench-fp-test-profile` and `--remote-debugging-port=9229`, then run:

```sh
node tests/desktop-smoke.cjs
```

The script refuses to modify a normal profile. It loads the plugin into the test profile, creates a synthetic bound attachable, checks repeated animation samples, tests the screenshot overlay, verifies unchanged exported geometry/animation JSON and restored controls, and saves an ignored screenshot under `artifacts/`.
