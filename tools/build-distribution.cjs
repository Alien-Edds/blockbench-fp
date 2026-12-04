const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const {version} = require('../package.json');
const source = path.join(root, 'first_person_workbench.js');
const output = path.join(root, 'dist');
const check = spawnSync(process.execPath, ['--check', source], {stdio: 'inherit'});
if (check.status !== 0) process.exit(check.status || 1);
const text = fs.readFileSync(source, 'utf8');
if (!text.includes(`version: '${version}'`)) throw new Error('Plugin and package versions differ.');
fs.mkdirSync(output, {recursive: true});
fs.copyFileSync(source, path.join(output, 'first_person_workbench.js'));
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(output, 'LICENSE'));
fs.writeFileSync(path.join(output, 'README.txt'), `Bedrock First Person Preview ${version}

INSTALL
1. Keep first_person_workbench.js somewhere permanent.
2. In Blockbench, open File > Plugins > Load Plugin from File.
3. Select first_person_workbench.js and accept the local-plugin prompt.
4. Open your attachable as a standalone Bedrock Model.
5. Click Start first-person preview in the Bedrock First Person Preview panel.

If you already have the plugin, replace its existing JS file and reload the
plugin, or restart Blockbench. Avoid installing duplicate copies.

FEATURES
Automatic vanilla idle-player scale and bone placement, preview binding overrides,
upright centering with timeline keys, animation mirroring and binding remapping,
fixed first-person
projection, and restoration of the editor view on stop.
No additional downloads or Node.js installation are needed to use the plugin.

SUPPORT
Verified with Blockbench Desktop 5.2.4. Declared minimum: 4.12.0.
Uses the standard wide-arm, idle, main-hand owner pose. Linked/multi-file owner
projects, arbitrary bindings, custom owner rigs, and dynamic owner attack/use
poses are not supported. Full in-game visual parity is not guaranteed.
Previewing does not edit model data. The preview uses Blockbench's built-in crosshair.
Center selected bone upright explicitly writes position and rotation keys at the
playhead, using the chosen preview binding. Undo restores the previous keys.
Mirror current animation reflects existing keys without changing scale. A
zero-length holding clip with all root keys at time zero mirrors its full pose
across screen center, including binding offset and rest rotation. Animated
clips mirror relative motion without applying the binding offset again.
For waist motion, negate position X and rotation Y/Z. Mirror holding
and attack separately. Other rotated bindings
can produce different rotation paths when their layers are mirrored separately.
Remap animation uses the current
Preview binding as its source and the adjacent dropdown as its destination,
preserving screen placement and switching the preview to that destination.
Both tools convert existing root keys in place, preserving timestamps,
interpolation types, and pre/post points. No per-frame keys are generated.
Bezier control values are converted while retaining handle timing. Rotation
and mixed-axis Bezier paths between keys can change after conversion.
Remapping or holding-pose mirroring can add one constant key at time zero to
previously unkeyed channels when necessary. Motion mirroring adds none.
Child, scale and effect tracks stay intact. Root rotations must be numeric.
Simple Molang position expressions (including sine-wave bobbing) are converted
symbolically and remain live, without baking. Scripts, assignments, random
values and expressions using "this" are rejected. Unmuted, local position and
rotation channels and blend weight 1 are required; stop other animations first.
Undo restores animation
keys. Restore the Preview binding separately after undoing a remap.
Remapping leaves saved bone bindings unchanged because they affect all
animations. Set the destination binding in your attachable for in-game use.

The ZIP contains this guide, the standalone plugin, and its MIT license.
Install the JS file after extracting the ZIP.
`, 'utf8');
const archive = path.join(output, `first_person_workbench_v${version}.zip`);
const quote = value => "'" + value.replace(/'/g, "''") + "'";
const inputs = ['first_person_workbench.js','README.txt','LICENSE'].map(name => quote(path.join(output,name))).join(',');
const zipped = spawnSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',
    `Compress-Archive -LiteralPath ${inputs} -DestinationPath ${quote(archive)} -Force`], {stdio: 'inherit'});
if (zipped.status !== 0) process.exit(zipped.status || 1);
console.log(`Built ${path.join(output,'first_person_workbench.js')}`);
console.log(`Built ${archive}`);
