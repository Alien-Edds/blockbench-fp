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
fs.writeFileSync(path.join(output, 'README.txt'), `First Person Workbench ${version}

INSTALL
1. Keep first_person_workbench.js somewhere permanent.
2. In Blockbench, open File > Plugins > Load Plugin from File.
3. Select first_person_workbench.js and accept the local-plugin prompt.
4. Open your attachable as a standalone Bedrock Model.
5. Click Start first-person preview in the First Person Workbench panel.

If you already have the plugin, replace its existing JS file and reload the
plugin, or restart Blockbench. Avoid installing duplicate copies.

FEATURES
Automatic vanilla idle-player scale and bone placement, preview binding overrides,
upright centering with timeline keys, optional upright Move axes, fixed first-person
projection, experimental attack-cancel animation generation, and restoration of
the editor view on stop.
No additional downloads or Node.js installation are needed to use the plugin.

SUPPORT
Verified with Blockbench Desktop 5.2.4. Declared minimum: 4.12.0.
Uses the standard wide-arm, idle, main-hand owner pose. Linked/multi-file owner
projects, arbitrary bindings, custom owner rigs, and dynamic owner attack/use
poses are not supported. Full in-game visual parity is not guaranteed.
Previewing does not edit model data. Upright position movement defaults to on;
turn it off to restore your normal movement space. The preview uses Blockbench's
built-in crosshair.
Center selected bone upright explicitly writes position and rotation keys at the
playhead, using the chosen preview binding. Undo restores the previous keys.

ATTACK CANCELLATION (EXPERIMENTAL)
Select a bone under a root with a saved main-hand slot or quoted rightItem binding,
then click Create attack-cancel animation. This adds nine helper bones above the
root and a looping animation. Original bone transforms and animation keys stay
unchanged. Export BOTH geometry and animation. Merge the panel's Attachable setup
entries into your attachable description, keeping its existing scripts/animations.
The setup reads the owner's public variable.attack_time. Run the generated
animation alongside the item's normal animations. Undo removes the generated rig
and animation; Undo/Redo returns to Edit mode for safe hierarchy restoration.
Targets vanilla desktop main-hand attacks, not VR, offhand, custom player packs,
special item-use poses, or walking bob. The workbench previews the idle owner.
Numerically tested and verified in Blockbench; in-game validation is still needed.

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
