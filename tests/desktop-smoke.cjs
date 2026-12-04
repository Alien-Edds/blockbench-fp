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
            Project.name = 'Bedrock First Person Preview Test';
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
        const transforms = await evaluate(`(() => {
            const vm = Panels.first_person_workbench.inside_vue;
            const animation = Animation.selected;
            const root = Group.all[0];
            const animator = animation.getBoneAnimator(root);
            const channels = ['position', 'rotation', 'scale'];
            channels.forEach(c => [...animator[c]].forEach(k => k.remove()));
            animation.length = 1; animation.snapping = 20;
            [[0, [3, 4, 5], [15, 30, 40]], [0.45, [8, -3, 12], [80, -40, 120]], [1, [-2, 8, 3], [170, 60, 200]]].forEach(([t, p, r]) => {
                animator.createKeyframe({x:p[0], y:p[1], z:p[2]}, t, 'position', false, false);
                animator.createKeyframe({x:r[0], y:r[1], z:r[2]}, t, 'rotation', false, false);
                animator.createKeyframe({x:1.2, y:0.8, z:1.5, uniform:false}, t, 'scale', false, false);
            });
            root.rotation = [12, 23, 34]; root.preview_controller.updateTransform(root);
            const times = [0, 0.45, 1];
            const sample = () => times.map(t => {
                Timeline.setTime(t); Animator.preview(); root.mesh.updateWorldMatrix(true, true);
                return root.mesh.matrixWorld.clone();
            });
            const error = (a, b) => Math.max(...a.elements.map((v,i) => Math.abs(v-b.elements[i])));
            vm.bindingOverride = 'rightItem'; vm.changeBinding();
            const initial = sample();
            const original = JSON.stringify(animation.getUndoCopy());
            const topology = () => JSON.stringify(channels.map(c => animator[c].map(k => [k.uuid, k.time, k.interpolation, k.data_points.length])));
            const originalTopology = topology();
            let remapError = 0;
            for (const target of vm.ownerBones.filter(b => b !== 'rightItem')) {
                vm.remapTarget = target; vm.remapAnimation();
                if (!vm.notice.startsWith('Remapped')) throw new Error(vm.notice);
                if (topology() !== originalTopology) throw new Error('Remap replaced existing keys or changed key timing');
                sample().forEach((m, i) => remapError = Math.max(remapError, error(m, initial[i])));
                Undo.undo();
                if (JSON.stringify(animation.getUndoCopy()) !== original) throw new Error('Remap undo changed animation');
                vm.bindingOverride = 'rightItem'; vm.changeBinding();
            }
            root.rotation = [0, 0, 0]; root.preview_controller.updateTransform(root);
            vm.bindingOverride = 'waist'; vm.changeBinding();
            const mirrorInitial = sample();
            const originalScale = JSON.stringify(animator.scale.map(k => k.getUndoCopy()));
            vm.mirrorAnimation();
            if (!vm.notice.startsWith('Mirrored')) throw new Error(vm.notice);
            if (topology() !== originalTopology) throw new Error('Mirror replaced existing keys or changed key timing');
            const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
            let mirrorError = 0;
            sample().forEach((m, i) => mirrorError = Math.max(mirrorError, error(m, mirrorInitial[i].clone().premultiply(reflection).multiply(reflection))));
            if (JSON.stringify(animator.scale.map(k => k.getUndoCopy())) !== originalScale) throw new Error('Mirror changed scale keys');
            vm.mirrorAnimation();
            let twiceError = 0;
            sample().forEach((m, i) => twiceError = Math.max(twiceError, error(m, mirrorInitial[i])));
            Undo.undo(); Undo.undo();
            const undo = JSON.stringify(animation.getUndoCopy()) === original;
            animator.rotation[0].data_points[0].x = 'q.anim_time * 2';
            vm.mirrorAnimation();
            const rejected = /Molang/.test(vm.notice);
            animator.rotation[0].data_points[0].x = 15;
            return {remapError, mirrorError, twiceError, undo, rejected};
        })()`);
        assert.ok(transforms.remapError < 1e-5, JSON.stringify(transforms));
        assert.ok(transforms.mirrorError < 1e-5, JSON.stringify(transforms));
        assert.ok(transforms.twiceError < 1e-5, JSON.stringify(transforms));
        assert.equal(transforms.undo, true);
        assert.equal(transforms.rejected, true);
        console.log('Existing key preservation, remapping across all bindings, mirror, double mirror, undo, and expression guards verified', transforms);
        const symbolic = await evaluate(`(() => {
            const vm = Panels.first_person_workbench.inside_vue;
            const animation = Animation.selected, root = Group.all[0];
            const animator = animation.getBoneAnimator(root);
            ['position', 'rotation', 'scale'].forEach(c => [...animator[c]].forEach(k => k.remove()));
            animator.createKeyframe({x:'-17.51351', y:'16.88417 + math.sin(q.life_time * 45.0) * 0.5', z:'-26.45838'}, 0, 'position', false, false);
            animator.createKeyframe({x:'255.2699', y:'-16.4386', z:'-171.811'}, 0, 'rotation', false, false);
            const original = JSON.stringify(animation.getUndoCopy());
            const globals = Animator.MolangParser.global_variables;
            const descriptor = Object.getOwnPropertyDescriptor(globals, 'query.life_time');
            const times = [0, 1, 2, 5, 9];
            const sample = () => times.map(time => {
                Object.defineProperty(globals, 'query.life_time', {configurable:true, enumerable:true, writable:true, value:time});
                Timeline.setTime(0); Animator.preview(); root.mesh.updateWorldMatrix(true, true);
                return root.mesh.matrixWorld.toArray();
            });
            try {
                vm.bindingOverride = 'waist'; vm.changeBinding();
                const before = sample();
                const bobDistance = Math.abs(before[0][13] - before[2][13]);
                let maxError = 0;
                for (const target of ['rightItem', 'leftItem', 'head']) {
                    vm.remapTarget = target; vm.remapAnimation();
                    if (!vm.notice.startsWith('Remapped')) throw new Error(vm.notice);
                    if (animator.position.length !== 1 || animator.rotation.length !== 1 || animator.scale.length) throw new Error('Changed halberd key counts');
                    if (!animator.position[0].data_points.some(p => ['x','y','z'].some(axis => p[axis].includes('math.sin(q.life_time * 45.0)')))) throw new Error('Baked the halberd expression');
                    sample().forEach((m, i) => m.forEach((v, j) => maxError = Math.max(maxError, Math.abs(v - before[i][j]))));
                    Undo.undo();
                    if (JSON.stringify(animation.getUndoCopy()) !== original) throw new Error('Expression undo failed');
                    vm.bindingOverride = 'waist'; vm.changeBinding();
                }
                animation.length = 0;
                root.rotation = [12, 23, 34]; root.preview_controller.updateTransform(root);
                let holdingMirrorError = 0;
                const holdingOriginal = JSON.stringify(animation.getUndoCopy());
                for (const binding of ['leftItem', 'rightItem', 'waist']) {
                    vm.bindingOverride = binding; vm.changeBinding();
                    const heldBefore = sample();
                    vm.mirrorAnimation();
                    if (!vm.notice.startsWith('Mirrored animation holding pose')) throw new Error(vm.notice);
                    const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
                    sample().forEach((m, i) => {
                        const expected = new THREE.Matrix4().fromArray(heldBefore[i]).premultiply(reflection).multiply(reflection).elements;
                        m.forEach((v, j) => holdingMirrorError = Math.max(holdingMirrorError, Math.abs(v - expected[j])));
                    });
                    if (animator.position.length !== 1 || animator.rotation.length !== 1 || animator.scale.length) throw new Error('Holding mirror changed key counts or scale');
                    Undo.undo();
                    if (JSON.stringify(animation.getUndoCopy()) !== holdingOriginal) throw new Error('Holding mirror undo failed');
                }
                return {maxError, bobDistance, holdingMirrorError};
            } finally {
                if (descriptor) Object.defineProperty(globals, 'query.life_time', descriptor);
                else delete globals['query.life_time'];
            }
        })()`);
        assert.ok(symbolic.maxError < 1e-5, JSON.stringify(symbolic));
        assert.ok(symbolic.bobDistance > 0.1, JSON.stringify(symbolic));
        assert.ok(symbolic.holdingMirrorError < 1e-5, JSON.stringify(symbolic));
        console.log('Live halberd Molang bob, remap key preservation, and undo verified', symbolic);
        const image = await send('Page.captureScreenshot', {format: 'png'});
        const layouts = await evaluate(`(() => {
            const panel = Panels.first_person_workbench.node;
            const body = Panels.first_person_workbench.inside_vue.$el;
            const originalStyle = panel.style.cssText;
            const results = [];
            try {
                for (const width of [180, 240, 360]) for (const height of [140, 240, 560]) {
                    Object.assign(panel.style, {width: width + 'px', height: height + 'px', flex: 'none', minHeight: '0'});
                    const children = [...body.children].filter(e => e.getBoundingClientRect().height);
                    const overlaps = children.some((element, i) => {
                        const next = children[i + 1];
                        if (!next) return false;
                        const range = document.createRange();
                        range.selectNodeContents(element);
                        return range.getBoundingClientRect().bottom > next.getBoundingClientRect().top + 1;
                    });
                    results.push({width, height, overlaps, horizontalOverflow: body.scrollWidth > body.clientWidth + 1,
                        fontSize: getComputedStyle(body.querySelector('.fpw_hint')).fontSize});
                }
            } finally { panel.style.cssText = originalStyle; }
            return results;
        })()`);
        for (const layout of layouts) {
            assert.equal(layout.overlaps, false, 'Text overlap: ' + JSON.stringify(layout));
            assert.equal(layout.horizontalOverflow, false, 'Horizontal overflow: ' + JSON.stringify(layout));
            assert.equal(layout.fontSize, '11px');
        }
        console.log('Panel text wraps without overlap at nine sidebar sizes');
        const screenshot = path.resolve(__dirname, '../artifacts/desktop-smoke.png');
        fs.mkdirSync(path.dirname(screenshot), {recursive: true});
        fs.writeFileSync(screenshot, Buffer.from(image.data, 'base64'));
        console.log('Screenshot:', screenshot);
        const stopped = await evaluate(`(() => {
            Panels.first_person_workbench.inside_vue.toggle();
            return {active: Panels.first_person_workbench.inside_vue.active,
                mode: Project.bedrock_animation_mode, scale: Project.model_3d.scale.toArray(),
                overlay: !!document.querySelector('.fpw_overlay'), zoom: Preview.selected.controls.enableZoom};
        })()`);
        assert.equal(stopped.active, false);
        assert.equal(stopped.overlay, false);
        assert.equal(stopped.mode, 'entity');
        assert.equal(stopped.zoom, true);
        console.log('Restoration verified');
    } finally { ws.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
