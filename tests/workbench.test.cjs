const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');

function setup({multi = false} = {}) {
    const events = new Map(), elements = [], messages = [], deleted = [];
    const element = tag => {
        const e = {tag, style: {}, children: [], attrs: {}, removed: false,
            append(...children) { this.children.push(...children); }, remove() { this.removed = true; },
            querySelector(s) { return this.children.find(c => s === 'img' ? c.tag === 'img' : c.className === s.slice(1)); },
            getAttribute(k) { return this.attrs[k]; }, set src(v) { this.attrs.src = v; }};
        elements.push(e); return e;
    };
    const preview = {
        node: element('div'), aspect_ratio: undefined, isOrtho: false,
        camPers: new THREE.PerspectiveCamera(51, 16/9, 1, 30000),
        camOrtho: new THREE.OrthographicCamera(-16,16,9,-9,1,30000),
        get camera() { return this.isOrtho ? this.camOrtho : this.camPers; },
        controls: {target: new THREE.Vector3(0,10,0), enableRotate: true, enablePan: true, enableZoom: true, update() {}},
        setProjectionMode(v) { this.isOrtho = v; }, setLockedAngle(v) { this.angle = v; },
        resize() { this.camPers.aspect = this.aspect_ratio || 16/9; this.camPers.updateProjectionMatrix(); }
    };
    preview.canvas = {getBoundingClientRect() { return {width: 1280, height: 720}; }};
    preview.camera.position.set(30,20,-40);
    const project = {model_3d: new THREE.Group(), bedrock_animation_mode: 'entity', multi_file_ruleset: multi, groups: []};
    const emit = name => { for (const callback of [...(events.get(name) || [])]) callback({}); };
    let metadata, panelOptions, action;
    function resetMeshes() {
        for (const g of project.groups) {
            g.mesh.position.fromArray(g.origin).add(g.sampleOffset);
            g.mesh.rotation.set(...g.rotation.map(n => n*Math.PI/180), 'ZYX');
            if (g.animator) {
                const p = g.animator.interpolate('position');
                const r = g.animator.interpolate('rotation');
                if (p) g.mesh.position.add(new THREE.Vector3(...p));
                if (r) {
                    g.mesh.rotation.x += r[0]*Math.PI/180;
                    g.mesh.rotation.y += r[1]*Math.PI/180;
                    g.mesh.rotation.z += r[2]*Math.PI/180;
                }
            }
            g.mesh.scale.fromArray(g.animator?.interpolate('scale') || [1,1,1]);
            g.mesh.updateMatrix();
        }
    }
    const globals = {'context.item_slot': 'prior_slot'};
    Object.defineProperty(globals, 'query.is_first_person', {configurable: true, get: () => 99});
    const api = {
        THREE, Project: project, Format: {id: 'bedrock'}, Preview: {selected: preview},
        Codecs: {bedrock: {compile() { return project.model_3d.scale.toArray(); }}},
        Group: {all: project.groups}, Canvas: {updateAllBones: resetMeshes},
        document: {createElement: element}, Transformer: {updateSelection() { this.center(); }, center() {
            if (api.Toolbox.selected.id === 'move_tool') {
                this.rotation_ref = api.BarItems.transform_space.value === 'global' ? undefined : api.Group.first_selected?.mesh.parent;
            }
        }},
        Toolbox: {selected: {id: 'move_tool'}},
        Modes: {animate: true, options: {animate: {select() { api.Modes.animate = true; emit('select_mode'); }}}},
        Animator: {MolangParser: {global_variables: globals}, preview() {
            resetMeshes(); project.model_3d.scale.set(1,1,1); emit('display_animation_frame');
        }},
        BarItems: {transform_space: {value: 'parent', set(value) { this.value = value; }}, bedrock_animation_mode: {
            value: 'entity', set(v) { this.value = v; }, onChange() {
                if (api.Project.bedrock_animation_mode === this.value) return;
                api.Project.bedrock_animation_mode = this.value;
                project.model_3d.position.set(...(this.value === 'attachable_first' ? [-8,6,-18] : [0,0,0]));
                project.model_3d.rotation.set(0,0,0); api.Animator.preview();
            }
        }},
        Plugin: {register(id, data) { metadata = data; }},
        Panel: class {constructor(id, options) { panelOptions = options; } delete() { deleted.push('panel'); }},
        Action: class {constructor(id, data) { action = data; } delete() { deleted.push('action'); }},
        MenuBar: {addAction() {}},
        Blockbench: {
            on(e, cb) { if (!events.has(e)) events.set(e, new Set()); events.get(e).add(cb); },
            removeListener(e, cb) { events.get(e).delete(cb); },
            addCSS() { return {delete() { deleted.push('style'); }}; }, showQuickMessage(m) { messages.push(m); }
        }
    };
    vm.runInNewContext(fs.readFileSync(require.resolve('../first_person_workbench.js'), 'utf8'), api);
    metadata.onload();
    return {
        api, project, preview, events, elements, messages, deleted, metadata, globals,
        state: panelOptions.component.data(), methods: panelOptions.component.methods,
        template: panelOptions.component.template, emit, toggle() { action.click(); },
        group(name, binding, origin = [0,24,0]) {
            const mesh = new THREE.Group(); mesh.position.fromArray(origin); project.model_3d.add(mesh);
            const group = {uuid: 'group_' + project.groups.length, name, parent: 'root', bedrock_binding: binding, origin, rotation: [0,0,0], mesh, sampleOffset: new THREE.Vector3()};
            group.preview_controller = {updateTransform() { mesh.position.fromArray(origin); mesh.rotation.set(0,0,0); }};
            project.groups.push(group); return group;
        }
    };
}
function closeVector(actual, expected) {
    actual.forEach((v,i) => assert.ok(Math.abs(v-expected[i]) < 1e-8, `${actual} != ${expected}`));
}

function animateBone(h, g) {
    const edits = [];
    const animator = {
        position: [], rotation: [], scale: [], muted: {}, select() {},
        interpolate(channel) {
            const scalar = value => Number.isFinite(Number(value)) ? Number(value) : vm.runInNewContext(value, {
                math: {sin: angle => Math.sin(angle * Math.PI / 180)}, q: {life_time: h.api.lifeTime || 0, anim_time: h.api.Timeline.time}
            });
            const k = this[channel].find(k => k.time === h.api.Timeline.time);
            if (k) return ['x', 'y', 'z'].map(axis => scalar(k.data_points[0][axis]));
            const sorted = this[channel].slice().sort((a, b) => a.time - b.time);
            const before = sorted.filter(k => k.time <= h.api.Timeline.time).at(-1) || sorted[0];
            const after = sorted.find(k => k.time >= h.api.Timeline.time) || sorted.at(-1);
            if (!before) return false;
            const t = before === after ? 0 : (h.api.Timeline.time - before.time) / (after.time - before.time);
            return ['x', 'y', 'z'].map(axis => scalar(before.data_points[0][axis]) * (1-t) + scalar(after.data_points[0][axis]) * t);
        },
        createKeyframe(value, time, channel) {
            const key = {time, channel, data_points: [value], extend(data) { Object.assign(this, data); },
                remove() { animator[channel].splice(animator[channel].indexOf(this), 1); }};
            this[channel].push(key); return key;
        }
    };
    g.animator = animator;
    h.api.Group.first_selected = g;
    h.api.Animation = {selected: {animators: {[g.uuid]: animator}, getBoneAnimator: () => animator}};
    h.api.Timeline = {time: 0.5, pause() {}, snapTime: t => t, setTime(t) { this.time = t; }};
    h.api.Undo = {initEdit(data) { edits.push({before: JSON.stringify(data)}); }, finishEdit(label, data) {
        edits.at(-1).after = JSON.stringify(data); edits.at(-1).label = label;
    }};
    return {animator, edits};
}

test('every owner override is preview-only and Default restores authored binding and named-root behavior', () => {
    const h = setup();
    const bound = h.group('weapon', "'leftItem'");
    const named = h.group('rightArm', '', [5,22,0]);
    const unbound = h.group('custom', '', [0,0,0]);
    const authored = JSON.stringify(h.project.groups.map(g => [g.bedrock_binding, g.origin, g.rotation]));
    h.toggle();
    const original = h.project.groups.map(g => g.mesh.matrixWorld.toArray());
    assert.equal(h.state.ownerBones.length, 16);
    for (const bone of h.state.ownerBones) {
        h.state.bindingOverride = bone; h.methods.changeBinding();
        assert.ok(h.project.groups.every(g => g.mesh.parent.name.startsWith('fpw_owner_')));
        assert.equal(h.project.model_3d.children.filter(c => c.name.startsWith('fpw_owner_')).length, 3);
    }
    h.state.bindingOverride = ''; h.methods.changeBinding();
    h.project.groups.forEach((g, i) => closeVector(g.mesh.matrixWorld.toArray(), original[i]));
    assert.equal(unbound.mesh.parent, h.project.model_3d);
    assert.equal(JSON.stringify(h.project.groups.map(g => [g.bedrock_binding, g.origin, g.rotation])), authored);
    assert.equal(bound.bedrock_binding, "'leftItem'");
    assert.equal(named.bedrock_binding, '');
});

test('centering writes reusable position and rotation keys that cancel each preview binding', () => {
    for (const binding of ['', 'rightItem', 'leftItem', 'head', 'root']) {
        const h = setup(); const g = h.group('weapon', "'rightItem'", [3,28,2]);
        g.rotation = [12,23,34];
        const {animator, edits} = animateBone(h, g);
        h.state.bindingOverride = binding; h.toggle();
        const depth = g.mesh.getWorldPosition(new THREE.Vector3()).z;
        h.methods.centerBone();
        closeVector(g.mesh.getWorldPosition(new THREE.Vector3()).toArray(), [0, h.preview.camera.position.y, depth > 0.01 ? depth : 16]);
        assert.ok(g.mesh.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion()) < 1e-7);
        assert.equal(animator.position[0].time, 0.5); assert.equal(animator.rotation[0].time, 0.5);
        const p = animator.position[0], r = animator.rotation[0];
        h.methods.centerBone();
        assert.equal(animator.position.length, 1); assert.equal(animator.rotation.length, 1);
        assert.equal(animator.position[0], p); assert.equal(animator.rotation[0], r);
        assert.ok(edits.every(e => e.label === 'Center bone in first-person preview'));
        assert.deepEqual(g.origin, [3,28,2]); assert.deepEqual(g.rotation, [12,23,34]);
    }
});

test('centering requires an active preview, bone, animation, and writable animation channels', () => {
    const h = setup();
    h.methods.centerBone(); assert.match(h.messages.at(-1), /Start first-person/);
    h.api.Animation = {}; h.toggle();
    h.methods.centerBone(); assert.match(h.messages.at(-1), /Select a bone/);
    const g = h.group('weapon', "'rightItem'"); h.api.Group.first_selected = g;
    h.methods.centerBone(); assert.match(h.messages.at(-1), /Select an animation/);
    const {animator, edits} = animateBone(h, g); animator.muted.rotation = true;
    h.methods.centerBone(); assert.match(h.messages.at(-1), /unmuted/); assert.equal(edits.length, 0);
});

test('remapping preserves world transforms at existing key times for destination bindings', () => {
    for (const destination of ['waist', 'leftItem', 'root', 'head', 'rightLeg']) {
        for (const named of [false, true]) {
            const h = setup();
            const g = h.group(named ? 'rightItem' : 'weapon', named ? '' : "'rightItem'", [3, 28, 2]);
            g.rotation = [12, 23, 34];
            const {animator, edits} = animateBone(h, g);
            h.api.Animation.selected.length = 1;
            for (const t of [0, 0.5, 1]) {
                animator.createKeyframe({x: 2 + t, y: -3 * t, z: 8}, t, 'position');
                animator.createKeyframe({x: 15, y: 40 * t, z: 80}, t, 'rotation');
                animator.createKeyframe({x: 1.2, y: 0.8, z: 1.5}, t, 'scale');
            }
            h.toggle();
            const sample = () => [0, 0.5, 1].map(t => {
                h.api.Timeline.time = t; h.api.Animator.preview(); return g.mesh.matrixWorld.toArray();
            });
            const before = sample(); h.api.Timeline.time = 0.5;
            h.state.remapTarget = destination; h.methods.remapAnimation();
            assert.match(h.state.notice, /Remapped animation/);
            sample().forEach((matrix, i) => closeVector(matrix, before[i]));
            assert.equal(h.state.bindingOverride, destination);
            assert.equal(edits.length, 1);
            assert.equal(h.api.Timeline.time, 1);
            assert.equal(g.bedrock_binding, named ? '' : "'rightItem'");
            assert.deepEqual(g.origin, [3, 28, 2]);
        }
    }
});

test('remapping uses the preview override rather than the authored binding in both directions', () => {
    for (const source of ['waist', 'rightItem', 'leftItem', 'head']) {
        for (const destination of ['waist', 'rightItem', 'leftItem', 'head']) {
            if (source === destination) continue;
            const h = setup(); const g = h.group('weapon', "'rightItem'", [3, 28, 2]);
            g.rotation = [12, 23, 34];
            const {animator} = animateBone(h, g);
            for (const time of [0, 0.1875, 1]) {
                animator.createKeyframe({x: time * 6, y: 2, z: time * 10}, time, 'position');
                animator.createKeyframe({x: time * 140, y: time * 9, z: time * 96}, time, 'rotation');
            }
            h.state.bindingOverride = source; h.toggle();
            const sample = () => [0, 0.1875, 1].map(time => {
                h.api.Timeline.time = time; h.api.Animator.preview(); return g.mesh.matrixWorld.toArray();
            });
            const before = sample();
            const keys = [...animator.position, ...animator.rotation];
            h.state.remapTarget = destination; h.methods.remapAnimation();
            assert.match(h.state.notice, /Remapped animation/);
            sample().forEach((matrix, i) => closeVector(matrix, before[i]));
            assert.equal(h.state.bindingOverride, destination);
            assert.equal(g.bedrock_binding, "'rightItem'");
            assert.deepEqual([...animator.position, ...animator.rotation], keys);
            assert.equal(animator.scale.length, 0);
        }
    }
});

test('mirror reflects motion without changing scale and a second mirror restores it', () => {
    const h = setup(); const g = h.group('weapon', "'waist'");
    const {animator} = animateBone(h, g);
    animator.createKeyframe({x: 8, y: 4, z: 3}, 0.5, 'position');
    animator.createKeyframe({x: 10, y: 20, z: 30}, 0.5, 'rotation');
    animator.createKeyframe({x: 1.2, y: 0.8, z: 1.5}, 0.5, 'scale');
    const scale = JSON.stringify(animator.scale);
    h.toggle();
    const before = g.mesh.matrixWorld.clone();
    h.methods.mirrorAnimation();
    assert.match(h.state.notice, /Mirrored animation/);
    const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
    closeVector(g.mesh.matrixWorld.toArray(), before.clone().premultiply(reflection).multiply(reflection).toArray());
    assert.equal(JSON.stringify(animator.scale), scale);
    assert.doesNotMatch(h.template, /mirrorModel|Also mirror model shape/);
    h.methods.mirrorAnimation();
    closeVector(g.mesh.matrixWorld.toArray(), before.toArray());
    assert.equal(h.api.Timeline.time, 0.5);
});

test('time-zero holding poses mirror around screen center for offset and rotated bindings', () => {
    for (const binding of ['leftItem', 'rightItem', 'waist', 'head']) {
        for (const restRotation of [[0, 0, 0], [12, 23, 34]]) {
            const h = setup(); const g = h.group('root', "'rightItem'", [3, 28, 2]);
            g.rotation = restRotation;
            const {animator} = animateBone(h, g);
            h.api.Animation.selected.length = 0;
            const p = animator.createKeyframe({x:'-17.51351', y:'16.88417 + math.sin(q.life_time * 45.0) * 0.5', z:'-26.45838'}, 0, 'position');
            const r = animator.createKeyframe({x:'255.2699', y:'-16.4386', z:'-171.811'}, 0, 'rotation');
            const scale = animator.createKeyframe({x:1.2, y:0.8, z:1.5}, 0, 'scale');
            const scaleBefore = JSON.stringify(scale);
            h.state.bindingOverride = binding; h.toggle();
            const sample = () => [0, 1, 2, 5].map(t => {
                h.api.lifeTime = t; h.api.Animator.preview(); return g.mesh.matrixWorld.clone();
            });
            const before = sample();
            h.methods.mirrorAnimation();
            assert.match(h.state.notice, /Mirrored animation holding pose/);
            const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
            sample().forEach((matrix, i) => closeVector(matrix.toArray(), before[i].clone().premultiply(reflection).multiply(reflection).toArray()));
            assert.equal(animator.position.length, 1); assert.equal(animator.position[0], p);
            assert.equal(animator.rotation.length, 1); assert.equal(animator.rotation[0], r);
            assert.equal(JSON.stringify(scale), scaleBefore);
            h.methods.mirrorAnimation();
            sample().forEach((matrix, i) => closeVector(matrix.toArray(), before[i].toArray()));
        }
    }
});

test('animation tools reject unsupported inputs without editing keys', () => {
    const h = setup(); h.methods.mirrorAnimation(); assert.match(h.state.notice, /Start first-person/);
    const g = h.group('weapon', "'rightItem'");
    const {animator, edits} = animateBone(h, g); h.toggle();
    const key = animator.createKeyframe({x: 'q.anim_time', y: 0, z: 0}, 0, 'rotation');
    const before = JSON.stringify(animator.rotation);
    h.methods.mirrorAnimation(); assert.match(h.state.notice, /Molang/);
    assert.equal(JSON.stringify(animator.rotation), before);
    key.data_points[0].x = 1; animator.muted.rotation = true;
    h.methods.remapAnimation(); assert.match(h.state.notice, /unmuted/);
    animator.muted.rotation = false; h.state.remapTarget = 'rightItem';
    h.methods.remapAnimation(); assert.match(h.state.notice, /same/);
    assert.equal(edits.length, 0);
});

test('halberd position bob remains a live Molang expression after remapping', () => {
    for (const source of ['waist', 'rightItem']) {
        for (const destination of ['waist', 'rightItem', 'leftItem', 'head']) {
            if (source === destination) continue;
            const h = setup(); const g = h.group('root', "'rightItem'");
            const {animator} = animateBone(h, g);
            const position = animator.createKeyframe({x: '-17.51351', y: '16.88417 + math.sin(q.life_time * 45.0) * 0.5', z: '-26.45838'}, 0, 'position');
            position.interpolation = 'bezier';
            position.bezier_left_value = [1, 2, 3]; position.bezier_right_value = [-1, -2, -3];
            animator.createKeyframe({x: '255.2699', y: '-16.4386', z: '-171.811'}, 0, 'rotation');
            h.state.bindingOverride = source; h.toggle();
            const sample = () => [0, 1, 2, 5, 9].map(lifeTime => {
                h.api.lifeTime = lifeTime; h.api.Animator.preview(); return g.mesh.matrixWorld.toArray();
            });
            const before = sample();
            h.state.remapTarget = destination; h.methods.remapAnimation();
            assert.match(h.state.notice, /Remapped animation/);
            assert.equal(animator.position.length, 1); assert.equal(animator.position[0], position);
            assert.equal(position.time, 0); assert.equal(position.interpolation, 'bezier');
            assert.ok(Object.values(position.data_points[0]).some(value => String(value).includes('math.sin(q.life_time * 45.0)')));
            sample().forEach((matrix, i) => closeVector(matrix, before[i]));
            assert.ok(position.bezier_left_value.every(Number.isFinite));
            assert.equal(animator.scale.length, 0);
        }
    }
});

test('position scripts and context-dependent expressions are rejected without edits', () => {
    for (const expression of ['v.test = 2; return v.test;', 'this + 1', 'math.random(0, 1)', 'math.die_roll(2, 0, 1)']) {
        const h = setup(); const g = h.group('root', "'waist'");
        const {animator, edits} = animateBone(h, g); h.toggle();
        animator.createKeyframe({x: 0, y: expression, z: 0}, 0, 'position');
        h.methods.remapAnimation();
        assert.match(h.state.notice, /cannot be converted safely/);
        assert.equal(edits.length, 0);
        assert.equal(animator.position[0].data_points[0].y, expression);
    }
});

test('mirror and remap retain sparse key objects, channel times, interpolation, and pre/post points', () => {
    for (const method of ['mirrorAnimation', 'remapAnimation']) {
        const h = setup(); const g = h.group('weapon', "'rightItem'");
        const {animator} = animateBone(h, g);
        for (const channel of ['position', 'rotation', 'scale']) {
            for (const time of channel === 'position' ? [0.15, 0.7] : [0.2, 1.3]) {
                const key = animator.createKeyframe({x: 1, y: 2, z: 3}, time, channel);
                key.interpolation = channel === 'position' ? 'bezier' : 'catmullrom';
                key.data_points.push({x: 4, y: 5, z: 6});
                key.bezier_left_time = [-0.1, -0.2, -0.3];
                key.bezier_right_time = [0.1, 0.2, 0.3];
                key.bezier_left_value = [1, 2, 3]; key.bezier_right_value = [3, 2, 1];
            }
        }
        const topology = ['position', 'rotation', 'scale'].map(c => animator[c].slice());
        const metadata = topology.flat().map(k => JSON.stringify([k.time, k.interpolation, k.data_points.length, k.bezier_left_time, k.bezier_right_time]));
        h.toggle(); h.state.remapTarget = 'waist'; h.methods[method]();
        assert.match(h.state.notice, /using existing keyframes/);
        assert.doesNotMatch(h.state.notice, /fps|Added/);
        ['position', 'rotation', 'scale'].forEach((c, i) => {
            assert.equal(animator[c].length, topology[i].length);
            animator[c].forEach((k, j) => assert.equal(k, topology[i][j]));
        });
        assert.deepEqual(topology.flat().map(k => JSON.stringify([k.time, k.interpolation, k.data_points.length, k.bezier_left_time, k.bezier_right_time])), metadata);
        assert.equal(h.api.Timeline.time, 0.5);
    }
});

test('remapping unkeyed channels adds only a necessary constant key', () => {
    const h = setup(); const g = h.group('weapon', "'rightItem'");
    const {animator} = animateBone(h, g);
    const position = animator.createKeyframe({x: 2, y: 3, z: 4}, 0.75, 'position');
    h.api.Animation.selected.length = 100;
    h.state.remapTarget = 'waist'; h.toggle(); h.methods.remapAnimation();
    assert.equal(animator.position.length, 1); assert.equal(animator.position[0], position);
    assert.equal(animator.rotation.length, 1); assert.equal(animator.rotation[0].time, 0);
    assert.equal(animator.scale.length, 0);
    assert.match(h.state.notice, /Added 1 constant keys/);
});

test('waist mirror keeps holding and halberd attack additive without adding scale or rest offsets', () => {
    const h = setup(); const g = h.group('root', "'waist'");
    const holding = animateBone(h, g).animator;
    const holdingAnimation = h.api.Animation.selected;
    holding.createKeyframe({x: 4, y: -8, z: 12}, 0, 'position');
    holding.createKeyframe({x: 20, y: 40, z: 60}, 0, 'rotation');
    const attack = animateBone(h, g).animator;
    const attackAnimation = h.api.Animation.selected;
    const frames = [
        [0, [0, 0, 0], [0, 0, 0]],
        [0.0625, [0, 0, 0], [-1.7217, -4.0083, 22.8768]],
        [0.1875, [-6, 0, 10], [140.1603, 9.717, 96.272]],
        [1, [0, 0, 0], [0, 0, 0]]
    ];
    frames.forEach(([t, p, r]) => {
        attack.createKeyframe({x: p[0], y: p[1], z: p[2]}, t, 'position');
        attack.createKeyframe({x: r[0], y: r[1], z: r[2]}, t, 'rotation');
    });
    h.state.bindingOverride = 'waist'; h.toggle();
    const sample = t => {
        h.api.Timeline.time = t;
        const p = holding.interpolate('position').map((v, i) => v + attack.interpolate('position')[i] + g.origin[i]);
        const r = holding.interpolate('rotation').map((v, i) => (v + attack.interpolate('rotation')[i]) * Math.PI / 180);
        return g.mesh.parent.matrixWorld.clone().multiply(new THREE.Matrix4().compose(
            new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'ZYX')), new THREE.Vector3(1, 1, 1)));
    };
    const times = [0, 0.03, 0.0625, 0.12, 0.1875, 0.6, 1];
    const before = times.map(sample);
    h.api.Animation.selected = holdingAnimation; g.animator = holding;
    h.methods.mirrorAnimation();
    h.api.Animation.selected = attackAnimation; g.animator = attack;
    h.methods.mirrorAnimation();
    assert.match(h.state.notice, /Mirrored animation motion/);
    const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
    times.forEach((t, i) => closeVector(sample(t).toArray(), before[i].clone().premultiply(reflection).multiply(reflection).toArray()));
    assert.equal(holding.scale.length, 0); assert.equal(attack.scale.length, 0);
    assert.equal(attack.position.length, 4); assert.equal(attack.rotation.length, 4);
    closeVector(Object.values(attack.position[0].data_points[0]), [0, 0, 0]);
    closeVector(Object.values(attack.rotation[0].data_points[0]), [0, 0, 0]);
    closeVector(Object.values(attack.position[2].data_points[0]), [6, 0, 10]);
    closeVector(Object.values(attack.rotation[2].data_points[0]), [140.1603, -9.717, -96.272]);
});

test('uses automatic vanilla scale with no calibration controls or scale drift', () => {
    const h = setup(); h.toggle();
    for (let i=0; i<120; i++) h.api.Animator.preview();
    assert.deepEqual(h.project.model_3d.scale.toArray(), [0.9375,0.9375,0.9375]);
    assert.deepEqual(h.project.model_3d.position.toArray(), [0,0.1171875,0]);
    assert.doesNotMatch(h.template, /Scale multiplier|Position offset|rotation offset|calibration/);
});
test('pins the 70 degree hand projection independently of editor FOV and viewport shape', () => {
    const h = setup(); h.toggle(); h.preview.camPers.fov = 110; h.emit('render_frame');
    assert.equal(h.preview.camPers.fov, 70);
    h.preview.canvas.getBoundingClientRect = () => ({width:960,height:720});
    h.preview.aspect_ratio = 4/3; h.preview.resize(); h.methods.refresh();
    assert.equal(h.preview.aspect_ratio, 4/3); assert.equal(h.preview.camPers.fov, 70);
    assert.equal(h.preview.controls.enableZoom, false);
});
test('repairs stale camera aspect using the displayed canvas, so square faces keep square pixels', () => {
    const h = setup(); h.toggle();
    h.preview.canvas.getBoundingClientRect = () => ({width:1336,height:747});
    h.preview.camPers.aspect = 1;
    h.emit('render_frame');
    const camera = h.preview.camPers;
    assert.equal(camera.aspect,1336/747);
    const lower = new THREE.Vector3(-1,-1,-16).applyMatrix4(camera.projectionMatrix);
    const upper = new THREE.Vector3(1,1,-16).applyMatrix4(camera.projectionMatrix);
    const pixelWidth=(upper.x-lower.x)*1336/2;
    const pixelHeight=(upper.y-lower.y)*747/2;
    assert.ok(Math.abs(pixelWidth-pixelHeight)<1e-8);
    assert.equal(camera.fov,70);
});
test('explicit hand binding inherits the neutral owner item matrix and bound Y origin once', () => {
    const h = setup(); const g = h.group('weapon', 'q.item_slot_to_bone_name(c.item_slot)'); h.toggle();
    // Independently form the vanilla rightArm/rightItem pose in mirrored model units.
    const ownerRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-95*Math.PI/180,45*Math.PI/180,115*Math.PI/180,'ZYX'));
    const expected = new THREE.Vector3(1,-7,0).applyQuaternion(ownerRotation).add(new THREE.Vector3(-8.5,12,12));
    expected.multiplyScalar(0.9375).add(new THREE.Vector3(0,0.1171875,0));
    closeVector(g.mesh.getWorldPosition(new THREE.Vector3()).toArray(), expected.toArray());
    assert.match(g.mesh.parent.name, /^fpw_owner_/);
    const before = g.mesh.matrixWorld.toArray();
    for (let i=0; i<120; i++) h.api.Animator.preview();
    closeVector(g.mesh.matrixWorld.toArray(), before);
});
test('multiple roots retain different parent frames instead of inheriting a shared hand transform', () => {
    const h = setup(); const held = h.group('held', "'rightItem'"); const unbound = h.group('unbound', '', [0,0,0]); h.toggle();
    assert.notEqual(held.mesh.parent, h.project.model_3d);
    assert.equal(unbound.mesh.parent, h.project.model_3d);
    closeVector(unbound.mesh.getWorldPosition(new THREE.Vector3()).toArray(), [0,0.1171875,0]);
});
test('owner-name matching clears the authored root origin while retaining geometry pivot space', () => {
    const h = setup(); const g = h.group('rightArm', '', [5,22,0]); h.toggle();
    closeVector(g.mesh.getWorldPosition(new THREE.Vector3()).toArray(), [-8.5*0.9375,12*0.9375+0.1171875,12*0.9375]);
    assert.deepEqual(g.origin, [5,22,0]);
});
test('animation channels remain local to the hand parent and model data is unchanged', () => {
    const h = setup(); const g = h.group('weapon', "'rightItem'");
    const original = JSON.stringify({origin:g.origin,rotation:g.rotation,binding:g.bedrock_binding});
    h.toggle(); const before = g.mesh.getWorldPosition(new THREE.Vector3());
    g.sampleOffset.set(1,0,0); h.api.Animator.preview();
    const actualDelta = g.mesh.getWorldPosition(new THREE.Vector3()).sub(before);
    const expectedDelta = new THREE.Vector3(1,0,0).transformDirection(g.mesh.parent.matrixWorld).multiplyScalar(0.9375);
    closeVector(actualDelta.toArray(), expectedDelta.toArray());
    assert.equal(JSON.stringify({origin:g.origin,rotation:g.rotation,binding:g.bedrock_binding}), original);
});
test('scoped first-person Molang context restores original values and property getters', () => {
    const h = setup(); h.toggle();
    assert.equal(h.globals['context.item_slot'], 'main_hand'); assert.equal(h.globals['query.is_first_person'], 1);
    h.toggle(); assert.equal(h.globals['context.item_slot'], 'prior_slot'); assert.equal(h.globals['query.is_first_person'], 99);
    assert.equal(Object.hasOwn(h.globals, 'query.item_slot_to_bone_name'), false);
});
test('stop removes owner nodes and restores native model/camera/navigation state', () => {
    const h = setup(); const g = h.group('weapon', "'rightItem'");
    h.preview.setProjectionMode(true); h.preview.camera.position.set(1,2,3); h.preview.camOrtho.zoom=2.5;
    h.toggle(); h.toggle();
    assert.equal(h.state.active,false); assert.equal(g.mesh.parent,h.project.model_3d);
    assert.equal(h.project.model_3d.children.filter(c=>c.name.startsWith('fpw_owner_')).length,0);
    assert.equal(h.project.bedrock_animation_mode,'entity');
    assert.deepEqual(h.project.model_3d.scale.toArray(),[1,1,1]);
    assert.equal(h.preview.isOrtho,true); assert.equal(h.preview.camOrtho.zoom,2.5);
    assert.deepEqual(h.preview.camera.position.toArray(),[1,2,3]); assert.equal(h.preview.camPers.fov,51);
    assert.equal(h.preview.controls.enableZoom,true);
});
test('unsupported bindings are not guessed as main hand', () => {
    const h=setup(); const g=h.group('special','v.custom_binding'); h.toggle();
    assert.equal(g.mesh.parent,h.project.model_3d);
});
test('leaving animate and changing native mode stops the preview cleanly', () => {
    const h=setup(); h.group('weapon',"'rightItem'"); h.toggle();
    h.api.BarItems.bedrock_animation_mode.set('attachable_third'); h.api.BarItems.bedrock_animation_mode.onChange(); h.emit('render_frame');
    assert.equal(h.state.active,false); assert.equal(h.project.bedrock_animation_mode,'attachable_third');
    h.toggle(); h.api.Modes.animate=false; h.emit('select_mode'); assert.equal(h.state.active,false);
    assert.deepEqual(h.project.model_3d.position.toArray(),[0,0,0]);
});
test('linked owner projects are rejected to avoid applying the owner frame twice', () => {
    const h=setup({multi:true}); h.toggle(); assert.equal(h.state.active,false);
    assert.match(h.messages.at(-1),/Linked owner-rig projects are not supported/);
});
test('project switch and unload restore transient nodes and release all resources', () => {
    const h=setup(); const g=h.group('weapon',"'rightItem'"); h.toggle();
    const next={model_3d:new THREE.Group(),bedrock_animation_mode:'entity'}; next.model_3d.position.set(3,4,5);
    h.api.Project=next; h.emit('select_project');
    assert.equal(h.state.active,false); assert.equal(g.mesh.parent,h.project.model_3d);
    assert.deepEqual(next.model_3d.position.toArray(),[3,4,5]);
    h.metadata.onunload(); assert.ok([...h.events.values()].every(set=>set.size===0));
    assert.deepEqual(h.deleted,['action','panel','style']);
});
test('export runs in model space and restores the placed preview even when compilation throws', () => {
    const h=setup(); const g=h.group('weapon',"'rightItem'");
    let shouldThrow=false;
    const original=function (value) {
        assert.deepEqual(h.project.model_3d.scale.toArray(),[1,1,1]);
        assert.deepEqual(g.mesh.parent.matrix.toArray(),new THREE.Matrix4().toArray());
        if (shouldThrow) throw new Error('Compilation failed');
        return value;
    };
    h.api.Codecs.bedrock.compile=original; h.toggle();
    const placed=g.mesh.matrixWorld.toArray();
    assert.equal(h.api.Codecs.bedrock.compile('result'),'result');
    closeVector(g.mesh.matrixWorld.toArray(),placed);
    shouldThrow=true; assert.throws(()=>h.api.Codecs.bedrock.compile(),/Compilation failed/);
    closeVector(g.mesh.matrixWorld.toArray(),placed);
    h.toggle(); assert.equal(h.api.Codecs.bedrock.compile,original);
});
test('unselecting a project works while the global Project is temporarily unavailable', () => {
    const h=setup(); const g=h.group('weapon',"'rightItem'"); h.toggle();
    h.api.Project=undefined;
    assert.doesNotThrow(()=>h.emit('unselect_project'));
    assert.equal(h.state.active,false); assert.equal(g.mesh.parent,h.project.model_3d);
    assert.deepEqual(h.project.model_3d.scale.toArray(),[1,1,1]);
});
