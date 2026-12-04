### Yes this is entirely vibecoded, but it is very useful. The icon for it was NOT ai-generated, i used photopea.

# Bedrock First Person Preview

This plugin makes making first person attachables a LOT easier, since this is actually accurate to what it will look like in the game.

This adds a tab when you are in the animate section, which lets you start previewing what that would look like in first person. It also lets you overwrite the binding that it uses for the preview.

It looked at cinnabar for values that it could find for how first person renders, that is why it is so accurate.

Start first-person preview and select an animation to use the animation tools:

- **Mirror current animation** mirrors existing root motion keys and leaves scale unchanged. With a `waist` binding, position becomes `[-x, y, z]` and rotation becomes `[x, -y, -z]`. This preserves additive holding and attack layers, zero keys, rotation winding, and interpolation. Mirror each original animation separately.
- **Remap animation** uses the current Preview binding as the source. Choose a destination beside the button (for example, `waist` or `leftItem`) to keep the animation in the same screen position under that binding. The preview switches to the destination automatically. With Default selected, all roots must resolve to the same supported binding.

Both tools edit only the selected animation and support Undo. They convert existing root position and rotation keys in place, preserving key timestamps, interpolation types, and pre/post points. Scale stays unchanged. They do not generate keys at a fixed frame rate. Bezier control values are converted while retaining handle timing. Converted Euler rotations and mixed-axis Bezier curves can follow a different path between keys; the conversion preserves poses at existing channel keys rather than guaranteeing the entire interpolated path. Child and effect tracks stay intact.

Mirroring leaves scale unchanged. Zero-length holding clips whose root keys are all at time zero mirror their full pose across the screen center, including the preview binding offset and authored rest rotation. Animated clips mirror relative motion so the binding offset is not applied again to an attack layer. Holding-pose mirroring or remapping can add one constant key at time zero for an unkeyed root channel when its default value must change. Animated motion mirroring adds no keys. For rotated bindings, mirroring layer rotations independently may differ from mirroring their combined pose. Root rotation keys must be numeric. Simple Molang position expressions, such as `16.88417 + math.sin(q.life_time * 45.0) * 0.5`, are converted symbolically and stay live without baking. Scripts, assignments, random values, and expressions using `this` are rejected. Position/rotation channels must be unmuted and use local rotation; stop other animations and use blend weight 1 while converting. The animations can play together afterward. The `anim_time_update` expression is left unchanged.

Remapping does not change saved bone bindings, since those apply to every animation. Set the destination binding in your attachable for use in-game. Undo restores animation keys; restore the Preview binding separately after undoing a remap. The conversion uses this plugin's neutral first-person owner pose.
