// Optional integration check against an isolated, running Blockbench desktop instance.
// Launch Blockbench with a disposable --userData directory and --remote-debugging-port=9229.
// This script never connects to the user's ordinary Blockbench profile.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

async function main() {
    const targets = await (await fetch('http://127.0.0.1:9229/json/list')).json();
    const target = targets.find(t => t.type === 'page' && /index\.html/.test(t.url));
    if (!target) throw new Error('No Blockbench renderer on test port 9229.');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let serial = 0;
    const pending = new Map();
    ws.onmessage = message => {
        const packet = JSON.parse(message.data);
        if (!packet.id) return;
        const p = pending.get(packet.id); pending.delete(packet.id);
        packet.error ? p.reject(packet.error) : p.resolve(packet.result);
    };
    const send = (method, params) => new Promise((resolve, reject) => {
        const id = ++serial; pending.set(id, {resolve, reject}); ws.send(JSON.stringify({id, method, params}));
    });
    const evaluate = async expression => {
        const result = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
        if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
        return result.result.value;
    };
    try {
        const isolation = await evaluate(`Plugins.path.replace(/[\\\\/]plugins[\\\\/]?$/, '')`);
        assert.equal(path.basename(isolation), 'blockbench-fp-test-profile', 'Refusing to modify a normal user profile');
        console.log('Blockbench', await evaluate('Blockbench.version'));
        const pluginPath = path.resolve(__dirname, '../first_person_workbench.js');
        const loaded = await evaluate(`(async () => {
            if (Plugins.registered.first_person_workbench) Plugins.registered.first_person_workbench.unload();
            await new Plugin().loadFromFile({path: ${JSON.stringify(pluginPath)}, name: 'first_person_workbench.js', content: ''}, false);
            return !!Panels.first_person_workbench;
        })()`);
        assert.ok(loaded, 'Plugin panel registered');
        console.log('Panel registered');
        const result = await evaluate(`(() => {
            if (typeof open_dialog !== 'undefined' && open_dialog && typeof open_dialog.hide === 'function') open_dialog.hide();
            newProject(Formats.bedrock);
            Project.name = 'First Person Workbench Test';
            const root = new Group({name: 'item', origin: [0,24,0], bedrock_binding: 'q.item_slot_to_bone_name(c.item_slot)'}).init();
            new Cube({name: 'test_item', from: [-1,24,-1], to: [1,26,1]}).addTo(root).init();
            new Animation({name: 'animation.test.idle', length: 1, loop: 'loop'}).add().select();
            window.fpwGeometryBefore = JSON.stringify(Codecs.bedrock.compile());
            window.fpwAnimationBefore = JSON.stringify(Animator.buildFile());
            const vm = Panels.first_person_workbench.inside_vue;
            vm.toggle();
            return {active: vm.active, scale: Project.model_3d.scale.toArray(),
                mode: Project.bedrock_animation_mode, fov: Preview.selected.camPers.fov,
                panel: document.querySelector('#panel_first_person_workbench').textContent};
        })()`);
        assert.ok(result.active, JSON.stringify(result));
        assert.deepEqual(result.scale, [0.9375, 0.9375, 0.9375]);
        assert.equal(result.mode, 'attachable_first');
        assert.match(result.panel, /Vanilla idle-player scale/);
        assert.doesNotMatch(result.panel, /Scale multiplier|Position offset|rotation offset/);
        console.log('Preview enabled', JSON.stringify({scale: result.scale, fov: result.fov}));
        const playback = await evaluate(`(() => {
            window.fpwRootWorldBefore = Group.all[0].mesh.matrixWorld.toArray();
            for (let i = 0; i < 120; i++) { Timeline.time = i / 20; Animator.preview(); }
            const scale = Project.model_3d.scale.toArray();
            Preview.selected.camPers.fov = 110;
            Blockbench.dispatchEvent('render_frame', {});
            return {scale, fov: Preview.selected.camPers.fov, parentName: Group.all[0].mesh.parent.name,
                noDrift: JSON.stringify(window.fpwRootWorldBefore) === JSON.stringify(Group.all[0].mesh.matrixWorld.toArray())};
        })()`);
        assert.deepEqual(playback.scale, [0.9375, 0.9375, 0.9375]);
        assert.equal(playback.noDrift, true);
        assert.match(playback.parentName, /^fpw_owner_/);
        assert.equal(playback.fov, result.fov);
        const shape = await evaluate(`(() => {
            const p = Preview.selected;
            const canvas = p.canvas.getBoundingClientRect();
            const cube = Cube.all[0];
            cube.mesh.updateWorldMatrix(true, false);
            const e = cube.mesh.matrixWorld.elements;
            cube.mesh.geometry.computeBoundingBox();
            const box=cube.mesh.geometry.boundingBox;
            const origin=box.min.clone().applyMatrix4(cube.mesh.matrixWorld);
            const edges=['x','y','z'].map(axis=>{
                const endpoint=box.min.clone(); endpoint[axis]=box.max[axis];
                return endpoint.applyMatrix4(cube.mesh.matrixWorld).sub(origin);
            });
            return {cameraAspect: p.camPers.aspect, canvasAspect: canvas.width / canvas.height,
                canvas: [canvas.width, canvas.height], buffer: [p.canvas.width, p.canvas.height],
                size: [p.width,p.height], edgeLengths: edges.map(v=>v.length()),
                edgeDots: [edges[0].dot(edges[1]),edges[1].dot(edges[2]),edges[0].dot(edges[2])],
                scale: [Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10])]};
        })()`);
        console.log('Shape diagnostics', JSON.stringify(shape));
        for (const axisScale of shape.scale) assert.ok(Math.abs(axisScale-0.9375)<1e-8);
        for (const edge of shape.edgeLengths) assert.ok(Math.abs(edge-2*0.9375)<1e-8);
        for (const dot of shape.edgeDots) assert.ok(Math.abs(dot)<1e-8);
        assert.ok(Math.abs(shape.cameraAspect-shape.canvasAspect)<1e-8);
        const squarePixels = await evaluate(`(() => {
            const p=Preview.selected;
            p.camPers.aspect=1; p.camPers.updateProjectionMatrix();
            Blockbench.dispatchEvent('render_frame', {});
            const bounds=p.canvas.getBoundingClientRect();
            const a=new THREE.Vector3(-1,-1,-16).applyMatrix4(p.camPers.projectionMatrix);
            const b=new THREE.Vector3(1,1,-16).applyMatrix4(p.camPers.projectionMatrix);
            return {width:(b.x-a.x)*bounds.width/2, height:(b.y-a.y)*bounds.height/2, fov:p.camPers.fov};
        })()`);
        assert.ok(Math.abs(squarePixels.width-squarePixels.height)<1e-7);
        assert.equal(squarePixels.fov,70);
        console.log('Square-pixel projection verified after stale aspect recovery');
        const movement = await evaluate(`(() => {
            const vm = Panels.first_person_workbench.inside_vue;
            const root = Group.all[0];
            root.select();
            Timeline.setTime(0.5);
            BarItems.move_tool.select();
            vm.uprightMovement = false; vm.changeMovement();
            BarItems.transform_space.set('local');
            Transformer.updateSelection();
            const native = BarItems.transform_space.value;
            vm.uprightMovement = true; vm.changeMovement();
            const upright = BarItems.transform_space.value === 'global' && !Transformer.rotation_ref;
            const start = root.mesh.getWorldPosition(new THREE.Vector3());
            const module = TransformerModule.active;
            module.previous_value = 0;
            module.onStart({});
            module.onMove({point: new THREE.Vector3(0,1,0), axis: 'y', axis_number: 1, value: 1});
            module.onEnd({keep_changes: true, has_changed: true});
            const delta = root.mesh.getWorldPosition(new THREE.Vector3()).sub(start).toArray();
            Undo.undo();
            vm.uprightMovement = false; vm.changeMovement();
            const restored = BarItems.transform_space.value;
            vm.uprightMovement = true; vm.changeMovement();
            BarItems.rotate_tool.select();
            Transformer.updateSelection(); // Run the selection update normally queued for the next UI tick.
            const rotateSpace = BarItems.transform_space.value;
            BarItems.move_tool.select();
            Transformer.updateSelection();
            const moveAgain = BarItems.transform_space.value;
            const result = {native, upright, delta, restored, rotateSpace, moveAgain,
                noOverlay: !document.querySelector('.fpw_overlay, .fpw_reference, .fpw_crosshair'),
                geometryUnchanged: window.fpwGeometryBefore === JSON.stringify(Codecs.bedrock.compile()),
                animationUnchanged: window.fpwAnimationBefore === JSON.stringify(Animator.buildFile())};
            // Keep local as the preference restored when the preview stops.
            return result;
        })()`);
        assert.equal(movement.native, 'local');
        assert.equal(movement.upright, true);
        assert.ok(Math.abs(movement.delta[0]) < 1e-6);
        assert.ok(Math.abs(movement.delta[1] - 0.9375) < 1e-6);
        assert.ok(Math.abs(movement.delta[2]) < 1e-6);
        assert.equal(movement.restored, 'local');
        assert.equal(movement.rotateSpace, 'local');
        assert.equal(movement.moveAgain, 'global');
        assert.equal(movement.noOverlay, true);
        assert.equal(movement.geometryUnchanged, true);
        assert.equal(movement.animationUnchanged, true);
        assert.doesNotMatch(result.panel, /Compare with Bedrock|Load screenshot|safe frame/);
        console.log('Upright native Move drag, toggle, tool switching, and unchanged exports verified');
        const centering = await evaluate(`(() => {
            const vm = Panels.first_person_workbench.inside_vue;
            const root = Group.all[0];
            root.select();
            Timeline.setTime(0.5);
            const results = [];
            for (const binding of vm.ownerBones) {
                vm.bindingOverride = binding;
                vm.changeBinding();
                vm.centerBone();
                const mesh = root.mesh;
                const world = mesh.getWorldPosition(new THREE.Vector3());
                const q = mesh.getWorldQuaternion(new THREE.Quaternion());
                results.push({binding, world: world.toArray(), upright: q.angleTo(new THREE.Quaternion())});
            }
            const ba = Animation.selected.getBoneAnimator(root);
            const keyCounts = [ba.position.length, ba.rotation.length];
            const before = JSON.stringify(Animator.buildFile());
            vm.centerBone();
            const repeated = before === JSON.stringify(Animator.buildFile());
            Undo.undo();
            const undo = before === JSON.stringify(Animator.buildFile());
            vm.bindingOverride = '';
            vm.changeBinding();
            // A descendant must also account for its animated parent, not just the binding.
            const child = new Group({name: 'child', origin: [2,25,3], rotation: [12,23,34]}).addTo(root).init();
            child.select();
            Animator.preview();
            vm.centerBone();
            const childWorld = child.mesh.getWorldPosition(new THREE.Vector3()).toArray();
            const childUpright = child.mesh.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion());
            Undo.undo();
            const childBA = Animation.selected.getBoneAnimator(child);
            const childUndo = !childBA.position.length && !childBA.rotation.length;
            return {results, keyCounts, repeated, undo, childWorld, childUpright, childUndo,
                binding: root.bedrock_binding, eye: Preview.selected.camera.position.y};
        })()`);
        for (const sample of centering.results) {
            assert.ok(Math.abs(sample.world[0]) < 1e-6, JSON.stringify(sample));
            assert.ok(Math.abs(sample.world[1] - centering.eye) < 1e-6, JSON.stringify(sample));
            assert.ok(sample.world[2] > 0, JSON.stringify(sample));
            assert.ok(sample.upright < 1e-6, JSON.stringify(sample));
        }
        assert.deepEqual(centering.keyCounts, [1, 1]);
        assert.equal(centering.repeated, true);
        assert.equal(centering.undo, true);
        assert.ok(Math.abs(centering.childWorld[0]) < 1e-6);
        assert.ok(Math.abs(centering.childWorld[1] - centering.eye) < 1e-6);
        assert.ok(centering.childUpright < 1e-6);
        assert.equal(centering.childUndo, true);
        assert.equal(centering.binding, 'q.item_slot_to_bone_name(c.item_slot)');
        console.log('All binding overrides, upright centering, descendant transforms, key reuse, and undo verified');
        const image = await send('Page.captureScreenshot', {format: 'png'});
        const screenshot = path.resolve(__dirname, '../artifacts/desktop-smoke.png');
        fs.mkdirSync(path.dirname(screenshot), {recursive: true});
        fs.writeFileSync(screenshot, Buffer.from(image.data, 'base64'));
        console.log('Screenshot:', screenshot);
        const stopped = await evaluate(`(() => {
            Panels.first_person_workbench.inside_vue.toggle();
            return {active: Panels.first_person_workbench.inside_vue.active,
                mode: Project.bedrock_animation_mode, scale: Project.model_3d.scale.toArray(),
                moveSpace: BarItems.transform_space.value, overlay: !!document.querySelector('.fpw_overlay'), zoom: Preview.selected.controls.enableZoom};
        })()`);
        assert.equal(stopped.active, false);
        assert.equal(stopped.overlay, false);
        assert.equal(stopped.mode, 'entity');
        assert.equal(stopped.zoom, true);
        assert.equal(stopped.moveSpace, 'local');
        console.log('Restoration verified');
        const generation = await evaluate(`(() => {
            newProject(Formats.bedrock);
            const root = new Group({name: 'weapon', origin: [3,29,-2], rotation: [12,23,34],
                bedrock_binding: 'q.item_slot_to_bone_name(c.item_slot)'}).init();
            new Cube({from: [2,28,-3], to: [4,30,-1]}).addTo(root).init();
            const other = new Group({name: 'other', origin: [0,24,0], bedrock_binding: "'leftItem'"}).init();
            const idle = new Animation({name: 'animation.test.hold', length: 1, loop: 'loop'}).add().select();
            const ba = idle.getBoneAnimator(root);
            ba.createKeyframe({x:2,y:3,z:4}, 0, 'position', false, false);
            ba.createKeyframe({x:5,y:6,z:7}, 0, 'rotation', false, false);
            const beforeGeometry = JSON.stringify(Codecs.bedrock.compile());
            const beforeAnimation = JSON.stringify(Animator.buildFile());
            const vm = Panels.first_person_workbench.inside_vue;
            root.select(); vm.toggle();
            const beforeWorld = root.mesh.matrixWorld.toArray();
            vm.createAttackCancellation();
            const generated = Animation.selected;
            const exported = Animator.buildFile().animations[generated.name];
            const groups = Group.all.filter(g => g.name.startsWith('fp_cancel_'));
            const hierarchy = groups.map(g => ({name:g.name, parent:g.parent?.name || 'root',
                origin:g.origin.slice(), binding:g.bedrock_binding}));
            const generatedGeometry = Codecs.bedrock.compile();
            idle.playing = true; Animator.preview();
            const afterWorld = root.mesh.matrixWorld.toArray();
            const rootIntact = root.name === 'weapon' && root.origin.join() === '3,29,-2' &&
                root.rotation.join() === '12,23,34' && !root.bedrock_binding && root.parent === groups.at(-1);
            const otherIntact = other.bedrock_binding === "'leftItem'" && other.parent === 'root';
            const setup = JSON.parse(vm.attackSetup);
            root.select(); vm.createAttackCancellation();
            const noDuplicate = Group.all.length === 11 && Animation.all.length === 2;
            Undo.undo(); Animator.preview();
            const undone = {groups:Group.all.length, animations:Animation.all.length,
                binding:Group.all.find(g => g.name === 'weapon')?.bedrock_binding,
                geometry:JSON.stringify(Codecs.bedrock.compile()) === beforeGeometry,
                animation:JSON.stringify(Animator.buildFile()) === beforeAnimation};
            Undo.redo(); Animator.preview();
            const redone = {groups:Group.all.length, animations:Animation.all.length,
                boneCount:Object.keys(Animator.buildFile().animations[generated.name]?.bones || {}).length};
            if (vm.active) vm.toggle();
            return {name:generated.name, exported, generatedGeometry, hierarchy, beforeWorld, afterWorld,
                rootIntact, otherIntact, setup, noDuplicate, undone, redone};
        })()`);
        assert.equal(generation.name, 'animation.attachable.cancel_first_person_attack');
        const expected = require('../attack_cancel/cancel_first_person_attack.animation.json').animations[generation.name];
        assert.deepEqual(generation.exported, expected);
        assert.equal(generation.hierarchy.length, 9);
        generation.hierarchy.forEach((g, i) => {
            assert.deepEqual(g.origin, [0,24,0]);
            assert.equal(g.parent, i ? generation.hierarchy[i-1].name : 'root');
            assert.equal(g.binding, i ? '' : 'q.item_slot_to_bone_name(c.item_slot)');
        });
        generation.beforeWorld.forEach((v,i) => assert.ok(Math.abs(v-generation.afterWorld[i]) < 1e-6));
        assert.equal(generation.rootIntact, true);
        assert.equal(generation.otherIntact, true);
        assert.equal(generation.noDuplicate, true);
        assert.equal(generation.setup.animations.fp_cancel_attack, generation.name);
        assert.match(generation.setup.scripts.pre_animation[0], /context.owning_entity->variable.attack_time/);
        assert.deepEqual(generation.undone, {groups:2, animations:1, binding:'q.item_slot_to_bone_name(c.item_slot)', geometry:true, animation:true});
        assert.deepEqual(generation.redone, {groups:11, animations:2, boneCount:9});
        console.log('Attack-cancel generation, exact formulas, idle pose, binding transfer, duplicate guard, and undo/redo verified');
    } finally { ws.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
