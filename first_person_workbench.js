/* First Person Workbench — standalone Blockbench plugin, no build step. */
(function () {
    'use strict';
    const ID = 'first_person_workbench';
    // Vanilla player.entity.json scripts.scale; Cinnabar actor_publication HAND_FOV_DEGREES.
    const PLAYER_SCALE = 0.9375;
    const HAND_FOV = 70;
    // Standing eye height, expressed in Blockbench's 16 model units per block.
    const EYE_HEIGHT = new Float32Array(new Uint32Array([0x3fcf5c7d]).buffer)[0] * 16;
    const ROOT_LIFT = 16 / 128;
    const OWNER_BONES = ['root', 'waist', 'body', 'head', 'hat', 'rightArm', 'rightItem',
        'rightSleeve', 'leftArm', 'leftItem', 'leftSleeve', 'rightLeg', 'leftLeg',
        'rightPants', 'leftPants', 'cape'];
    const state = {
        active: false, uprightMovement: true,
        bindingOverride: '', ownerBones: OWNER_BONES,
        notice: '', diagnostics: [], attackSetup: ''
    };
    const listeners = [];
    let panel, style, action, session;

    function tell(message) {
        state.notice = message;
        Blockbench.showQuickMessage(message, 3500);
    }
    function listen(event, callback) {
        Blockbench.on(event, callback);
        listeners.push([event, callback]);
    }
    function captureModel(model) {
        return {position: model.position.clone(), quaternion: model.quaternion.clone(), scale: model.scale.clone()};
    }
    function restoreModel(model, saved) {
        model.position.copy(saved.position);
        model.quaternion.copy(saved.quaternion);
        model.scale.copy(saved.scale);
        model.updateMatrixWorld(true);
    }
    function captureCamera(p) {
        return {
            position: p.camera.position.clone(), target: p.controls.target.clone(),
            isOrtho: p.isOrtho, aspect: p.aspect_ratio, angle: p.angle,
            fov: p.camPers.fov, near: p.camPers.near,
            persZoom: p.camPers.zoom, orthoZoom: p.camOrtho.zoom,
            rotate: p.controls.enableRotate, pan: p.controls.enablePan, zoom: p.controls.enableZoom
        };
    }
    function restoreCamera(p, saved) {
        p.aspect_ratio = saved.aspect;
        p.setProjectionMode(saved.isOrtho);
        p.setLockedAngle(saved.angle);
        p.camera.position.copy(saved.position);
        p.controls.target.copy(saved.target);
        p.camPers.fov = saved.fov;
        p.camPers.near = saved.near;
        p.camPers.zoom = saved.persZoom;
        p.camOrtho.zoom = saved.orthoZoom;
        p.controls.enableRotate = saved.rotate;
        p.controls.enablePan = saved.pan;
        p.controls.enableZoom = saved.zoom;
        p.resize();
        p.camPers.updateProjectionMatrix();
        p.camOrtho.updateProjectionMatrix();
        p.controls.update();
    }
    function switchNativeMode(mode) {
        if (Project.bedrock_animation_mode === mode) return;
        BarItems.bedrock_animation_mode.set(mode);
        BarItems.bedrock_animation_mode.onChange();
    }

    // Neutral first-person owner skeleton, in Blockbench's X-mirrored, upward-Y model frame.
    // Only transform facts are included; no Minecraft geometry, textures, or animation assets.
    // First-person empty_hand moves rightArm [13.5,-10,12] in authored coordinates,
    // rotates it [95,-45,115], and moves both item pivots by [0,0,-1].
    function ownerFrames() {
        const frames = new Map();
        const bone = (name, parent, translation, rotation = [0, 0, 0]) => {
            const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
                ...rotation.map(v => v * Math.PI / 180), 'ZYX'
            ));
            const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...translation), q, new THREE.Vector3(1, 1, 1));
            if (parent) matrix.premultiply(frames.get(parent));
            frames.set(name, matrix);
        };
        bone('root', null, [0, 0, 0]);
        bone('waist', 'root', [0, 12, 0]);
        bone('body', 'waist', [0, 12, 0]);
        bone('head', 'body', [0, 0, 0], [0, -180, 0]);
        bone('hat', 'head', [0, 0, 0]);
        bone('rightarm', 'body', [-8.5, -12, 12], [-95, 45, 115]);
        bone('rightitem', 'rightarm', [1, -7, 0]);
        bone('rightsleeve', 'rightarm', [0, 0, 0]);
        bone('leftarm', 'body', [-5, -2, 0]);
        bone('leftitem', 'leftarm', [-1, -7, 0]);
        bone('leftsleeve', 'leftarm', [0, 0, 0]);
        bone('rightleg', 'root', [1.9, 12, 0]);
        bone('leftleg', 'root', [-1.9, 12, 0]);
        bone('rightpants', 'rightleg', [0, 0, 0]);
        bone('leftpants', 'leftleg', [0, 0, 0]);
        bone('cape', 'body', [0, 0, 3]);
        return frames;
    }
    function roots() {
        return Group.all.filter(g => g.parent === 'root' || g.parent === undefined);
    }
    function boundOwner(group, useOverride = true) {
        if (useOverride && state.bindingOverride) return state.bindingOverride.toLowerCase();
        const binding = group.bedrock_binding?.trim();
        if (!binding) return null;
        // Resolve the vanilla slot expression and literal bone bindings without guessing
        // arbitrary expressions or silently placing an unresolved root in the right hand.
        if (/^(?:q|query)\.item_slot_to_bone_name\(\s*(?:c|context)\.item_slot\s*\)$/i.test(binding)) return 'rightitem';
        const literal = binding.match(/^['"]([a-z_][a-z_0-9]*)['"]$/i);
        return literal ? literal[1].toLowerCase() : undefined;
    }
    function applyOwnerFrames() {
        if (!session || !state.active || Project !== session.project ||
            Project.bedrock_animation_mode !== 'attachable_first') return;
        const model = Project.model_3d;
        // Replace the legacy one-transform-for-all-roots approximation. The player scale
        // and root lift are engine defaults, never user calibration or authored channels.
        model.position.set(0, PLAYER_SCALE * ROOT_LIFT, 0);
        model.quaternion.identity();
        model.scale.setScalar(PLAYER_SCALE);
        const activeRoots = new Set();
        for (const group of roots()) {
            const mesh = group.mesh;
            if (!mesh) continue;
            const binding = boundOwner(group);
            const named = !state.bindingOverride && !group.bedrock_binding && session.owner.has(group.name.toLowerCase());
            const parent = session.owner.get(binding || (named ? group.name.toLowerCase() : ''));
            if (!parent) continue; // Unmatched roots retain the owner actor frame.
            activeRoots.add(group);
            let entry = session.wrappers.get(group);
            if (!entry) {
                const wrapper = new THREE.Group();
                wrapper.name = 'fpw_owner_' + group.name;
                wrapper.matrixAutoUpdate = false;
                entry = {wrapper, mesh, originalParent: mesh.parent};
                session.wrappers.set(group, entry);
            }
            // Give the owner frame its own scene node so transform tools see the same
            // parent space as in-game animation channels, rather than a baked root pose.
            entry.wrapper.matrix.copy(parent);
            entry.wrapper.matrix.multiply(new THREE.Matrix4().makeTranslation(
                ...(named ? group.origin.map(n => -n) : [0, -24, 0])
            ));
            model.add(entry.wrapper);
            entry.wrapper.add(mesh);
            entry.sample = captureModel(mesh);
            // Animator reset/sampled these channels immediately before this event.
            // Geometry remains relative to its authored pivot throughout.
            if (named) {
                mesh.rotation.x -= group.rotation[0] * Math.PI / 180;
                mesh.rotation.y -= group.rotation[1] * Math.PI / 180;
                mesh.rotation.z -= group.rotation[2] * Math.PI / 180;
            }
            mesh.updateMatrix();
        }
        for (const [group, entry] of session.wrappers) {
            if (!activeRoots.has(group)) { releaseWrapper(entry); session.wrappers.delete(group); }
        }
        model.updateMatrixWorld(true);
        Transformer.updateSelection();
    }

    function releaseWrapper(entry) {
        if (entry.mesh.parent === entry.wrapper && entry.originalParent) entry.originalParent.add(entry.mesh);
        if (entry.sample) restoreModel(entry.mesh, entry.sample);
        entry.wrapper.removeFromParent();
    }
    function installContext() {
        const globals = Animator.MolangParser.global_variables;
        const defaults = {
            'context.item_slot': 'main_hand',
            'context.is_first_person': 1,
            'query.is_first_person': 1,
            'query.item_slot_to_bone_name': slot => slot === 'off_hand' ? 'leftItem' : 'rightItem'
        };
        session.context = Object.entries(defaults).map(([key, value]) => {
            const descriptor = Object.getOwnPropertyDescriptor(globals, key);
            Object.defineProperty(globals, key, {configurable: true, enumerable: true, writable: true, value});
            return {key, descriptor};
        });
        session.globals = globals;
    }
    function protectGeometryExport() {
        const codec = Codecs.bedrock;
        const original = codec.compile;
        const wrapped = function (...args) {
            const current = session;
            if (!current || Project !== current.project) return original.apply(this, args);
            const model = Project.model_3d;
            const placed = captureModel(model);
            const roots = [...current.wrappers.values()].map(entry => ({
                entry, matrix: entry.wrapper.matrix.clone(), pose: captureModel(entry.mesh)
            }));
            try {
                // Native calculateVisibleBox reads mesh world matrices and grows Project.visible_box.
                // Compute that in the model frame, excluding this plugin's temporary owner scene.
                for (const {entry} of roots) {
                    entry.wrapper.matrix.identity();
                    if (entry.sample) restoreModel(entry.mesh, entry.sample);
                }
                model.position.set(0, 0, 0); model.quaternion.identity(); model.scale.set(1, 1, 1);
                model.updateMatrixWorld(true);
                return original.apply(this, args);
            } finally {
                for (const {entry, matrix, pose} of roots) {
                    entry.wrapper.matrix.copy(matrix); restoreModel(entry.mesh, pose);
                }
                restoreModel(model, placed);
            }
        };
        session.exportHook = {codec, original, wrapped};
        codec.compile = wrapped;
    }

    function start() {
        if (session) return;
        if (!Project || Format.id !== 'bedrock') return tell('Open a Bedrock model first.');
        if (Project.multi_file_ruleset) return tell('Use the attachable as a standalone Bedrock model. Linked owner-rig projects are not supported yet.');
        if (!BarItems.bedrock_animation_mode || !Preview.selected) return tell('This version does not expose the Bedrock attachable preview.');
        if (!Modes.animate) Modes.options.animate.select();
        const preview = Preview.selected;
        session = {
            project: Project, preview, original: captureModel(Project.model_3d),
            camera: captureCamera(preview), mode: Project.bedrock_animation_mode || 'entity',
            owner: ownerFrames(), wrappers: new Map()
        };
        try {
            installContext();
            protectGeometryExport();
            switchNativeMode('attachable_first');
            state.active = true;
            installMovementControls();
            refresh();
            inspect();
        } catch (error) { stop(); tell('Could not start preview: ' + error.message); }
    }
    function stop() {
        if (!session) return;
        const previous = session;
        const changedNativeMode = Project === previous.project && Modes.animate &&
            Project.bedrock_animation_mode !== 'attachable_first';
        session = undefined;
        state.active = false;
        restoreMovementControls(previous);
        previous.wrappers.forEach(releaseWrapper);
        previous.context?.forEach(({key, descriptor}) => {
            if (descriptor) Object.defineProperty(previous.globals, key, descriptor);
            else delete previous.globals[key];
        });
        if (previous.exportHook?.codec.compile === previous.exportHook.wrapped) {
            previous.exportHook.codec.compile = previous.exportHook.original;
        }
        if (!changedNativeMode) previous.project.bedrock_animation_mode = previous.mode;
        if (Project === previous.project) {
            if (!changedNativeMode) {
                Project.bedrock_animation_mode = 'attachable_first';
                if (Modes.animate) switchNativeMode(previous.mode);
                Project.bedrock_animation_mode = previous.mode;
                BarItems.bedrock_animation_mode.set(previous.mode);
            }
            // Reset all temporary per-root mesh transforms from the project data.
            if (Modes.animate) Animator.preview();
            else Canvas.updateAllBones();
        }
        if (!changedNativeMode) restoreModel(previous.project.model_3d, previous.original);
        if (Project === previous.project && !Modes.animate) {
            previous.project.model_3d.position.set(0, 0, 0);
            previous.project.model_3d.rotation.set(0, 0, 0);
        }
        restoreCamera(previous.preview, previous.camera);
        if (Project) Transformer.updateSelection();
    }
    function setCamera() {
        if (!session) return;
        const p = session.preview;
        if (p.isOrtho) p.setProjectionMode(false);
        // Facing +Z removes the equivalent 180-degree actor facing conversion in Cinnabar.
        p.camera.position.set(0, EYE_HEIGHT, 0);
        p.controls.target.set(0, EYE_HEIGHT, 16);
        p.camPers.fov = HAND_FOV;
        p.camPers.near = 0.01;
        p.camPers.zoom = 1;
        // Native letterboxing and layout changes can leave camera.aspect stale.
        // Follow the displayed canvas so the projection keeps square pixels.
        const bounds = p.canvas.getBoundingClientRect();
        if (bounds.width > 0 && bounds.height > 0) {
            p.camPers.aspect = bounds.width / bounds.height;
        }
        p.camPers.updateProjectionMatrix();
        p.controls.enableRotate = p.controls.enablePan = p.controls.enableZoom = false;
        p.controls.update();
    }
    function refresh() {
        if (!session) return;
        setCamera();
        Animator.preview();
    }
    function syncMovementSpace() {
        if (!session?.movementHook) return;
        const hook = session.movementHook;
        const upright = state.active && state.uprightMovement && Project === session.project &&
            Modes.animate && Project.bedrock_animation_mode === 'attachable_first' &&
            Toolbox.selected?.id === 'move_tool';
        if (upright) {
            if (hook.saved === undefined) hook.saved = hook.control.value;
            if (hook.control.value !== 'global') hook.control.set('global');
        } else if (hook.saved !== undefined) {
            hook.control.set(hook.saved);
            hook.saved = undefined;
        }
    }
    function installMovementControls() {
        const control = BarItems.transform_space;
        if (!control) return;
        const original = Transformer.center;
        const wrapped = function (...args) {
            // Use the native global Move path: it draws upright axes and converts
            // drags back into the bone's parent space when writing position keys.
            syncMovementSpace();
            return original.apply(this, args);
        };
        session.movementHook = {control, original, wrapped};
        Transformer.center = wrapped;
    }
    function restoreMovementControls(previous) {
        const hook = previous.movementHook;
        if (!hook) return;
        if (hook.saved !== undefined) hook.control.set(hook.saved);
        if (Transformer.center === hook.wrapped) Transformer.center = hook.original;
    }
    function changeBinding() {
        if (session) {
            session.wrappers.forEach(releaseWrapper);
            session.wrappers.clear();
        }
        refresh();
        inspect();
    }
    function centerBone() {
        if (!session || !state.active || Project !== session.project || !Modes.animate) return tell('Start first-person preview first.');
        const group = Group.first_selected;
        const animation = Animation.selected;
        if (!group?.mesh) return tell('Select a bone to center.');
        if (!animation) return tell('Select an animation to store the centered pose.');
        Timeline.pause();
        const time = Timeline.snapTime(Timeline.time);
        Timeline.setTime(time);
        refresh();
        const animator = animation.getBoneAnimator(group);
        const weight = animation.blend_weight ? Animator.MolangParser.parse(animation.blend_weight) : 1;
        if (!animator || animator.rotation_global || animator.muted.position || animator.muted.rotation || weight !== 1) {
            return tell('Centering needs unmuted position/rotation channels, local rotation, and animation blend weight 1.');
        }
        const mesh = group.mesh;
        mesh.updateWorldMatrix(true, false);
        const parent = mesh.parent;
        if (Math.abs(parent.matrixWorld.determinant()) < 1e-12) return tell('Cannot center a bone under a zero-scale parent.');
        // Center the pivot on the viewing ray, keeping its current depth when visible.
        // A pivot behind the camera is brought one block in front of it.
        const world = mesh.getWorldPosition(new THREE.Vector3());
        const direction = session.preview.controls.target.clone().sub(session.preview.camera.position).normalize();
        const depth = world.clone().sub(session.preview.camera.position).dot(direction);
        const target = session.preview.camera.position.clone().addScaledVector(direction, depth > 0.01 ? depth : 16);
        const positionDelta = parent.worldToLocal(target).sub(mesh.position);
        // Cancel the inherited binding and ancestor orientation to make local +Y upright.
        const upright = new THREE.Euler().setFromQuaternion(
            parent.getWorldQuaternion(new THREE.Quaternion()).invert(), mesh.rotation.order
        );
        const position = animator.interpolate('position') || [0, 0, 0];
        const rotation = animator.interpolate('rotation') || [0, 0, 0];
        const values = {
            position: position.map((n, i) => n + positionDelta.getComponent(i)),
            rotation: rotation.slice(0, 3).map((n, i) => n + (upright.toArray()[i] - mesh.rotation.toArray()[i]) * 180 / Math.PI)
        };
        if (!Object.values(values).flat().every(Number.isFinite)) return tell('Could not calculate a finite centered pose.');
        const existing = ['position', 'rotation'].flatMap(channel => animator[channel].filter(k => Math.abs(k.time - time) < 1e-6));
        const edited = [];
        animator.select();
        Undo.initEdit({keyframes: existing});
        for (const channel of ['position', 'rotation']) {
            const [x, y, z] = values[channel];
            let keyframe = existing.find(k => k.channel === channel);
            if (keyframe) keyframe.extend({data_points: [{x, y, z}]});
            else keyframe = animator.createKeyframe({x, y, z}, time, channel, false, false);
            edited.push(keyframe);
        }
        Undo.finishEdit('Center bone in first-person preview', {keyframes: edited});
        refresh();
        tell('Centered ' + group.name + ' upright at ' + time + 's.');
    }
    // Invert T(attack) Rz Ry Rx T(grip), then restore the neutral pose. Separate
    // helper bones preserve multiplication order; negating one Euler triple does not.
    // Formula source: pinned Mojang player_firstperson.animation.json attack_rotation.
    function attackCancelChannels() {
        const a = 'math.clamp(variable.attack_time, 0.0, 1.0)';
        const f = `math.sin((1.0 - ${a}) * 180.0)`;
        const swing = `math.sin(${f} * (1.0 - ${a}) * (1.0 - ${a}) * 280.0)`;
        const sx = `math.sin(${f} * ${a} * 112.0)`;
        const px = `math.clamp(-15.5 * ${sx}, -7.0, 999.0) * ${sx}`;
        const py = `math.sin(${f} * (1.0 - ${a}) * (1.0 - ${a}) * 200.0) * 7.5 - ${f} * ${a} * 15.0`;
        const pz = `math.sin(${f} * ${a} * 120.0) * 1.75`;
        return {
            fp_cancel_ungrip: {position: [1, 7, 0]},
            fp_cancel_inverse_x: {rotation: [`-(95.0 + (${swing} * -60.0))`, 0, 0]},
            fp_cancel_inverse_y: {rotation: [0, `-(-45.0 + (${swing} * 40.0))`, 0]},
            fp_cancel_inverse_z: {rotation: [0, 0, `-(115.0 + (${swing} * 20.0))`]},
            fp_cancel_untranslate: {position: [`-(${px})`, `-(${py})`, `-(${pz})`]},
            fp_cancel_restore_z: {rotation: [0, 0, 115]},
            fp_cancel_restore_y: {rotation: [0, -45, 0]},
            fp_cancel_restore_x: {rotation: [95, 0, 0]},
            fp_cancel_regrip: {position: [-1, -7, 0]}
        };
    }
    function attackCancellationSetup(name, suffix = '') {
        const alias = 'fp_cancel_attack' + suffix;
        return JSON.stringify({animations: {[alias]: name}, scripts: {
            pre_animation: ['variable.attack_time = context.owning_entity->variable.attack_time;'],
            animate: [alias]
        }}, null, 2);
    }
    function createAttackCancellation() {
        if (!Project || Format.id !== 'bedrock') return tell('Open a Bedrock attachable model first.');
        if (Project.multi_file_ruleset) return tell('Attack cancellation needs a standalone attachable model.');
        let root = Group.first_selected;
        if (!root) return tell('Select the attachable bone to protect from attack swing.');
        while (root.parent instanceof Group) root = root.parent;
        const generated = root.name.match(/^fp_cancel_ungrip(_\d+)?$/i);
        if (generated) {
            const name = 'animation.attachable.cancel_first_person_attack' + (generated[1] || '');
            if (Animation.all.some(a => a.name === name)) state.attackSetup = attackCancellationSetup(name, generated[1]);
            return tell('This bone already has an attack-cancel helper chain.');
        }
        if (boundOwner(root, false) !== 'rightitem') {
            return tell("The selected root must have a saved main-hand slot binding or literal 'rightItem' binding. Preview overrides do not change its saved binding.");
        }
        const subtree = Group.all.filter(g => {
            let parent = g.parent;
            while (parent instanceof Group) { if (parent === root) return true; parent = parent.parent; }
            return false;
        });
        if (subtree.some(g => g.bedrock_binding)) return tell('Remove descendant bindings before generating attack cancellation.');
        const channels = attackCancelChannels();
        const baseName = 'animation.attachable.cancel_first_person_attack';
        let suffix = '', number = 1;
        while (Object.keys(channels).some(name => Group.all.some(g => g.name.toLowerCase() === name + suffix)) ||
            Animation.all.some(a => a.name === baseName + suffix)) suffix = '_' + (++number);
        const resume = !!session;
        const previousAnimation = Animation.selected;
        const selected = Group.first_selected;
        const time = Timeline.time;
        if (resume) stop();
        // Record the structural edit in Edit mode. Native Undo restores that mode
        // before removing helper parents, avoiding motion-trail sampling of a
        // temporarily incomplete hierarchy in Animate mode.
        Modes.options.edit.select();
        Timeline.pause();
        const groups = [root], animations = [];
        const aspects = {outliner: true, groups, animations, selection: true};
        Undo.initEdit(aspects);
        try {
            let parent;
            for (const name of Object.keys(channels)) {
                const helper = new Group({name: name + suffix, origin: [0, 24, 0],
                    bedrock_binding: parent ? '' : root.bedrock_binding});
                groups.push(helper);
                helper.addTo(parent || 'root').init();
                parent = helper;
            }
            root.bedrock_binding = '';
            root.addTo(parent);
            Canvas.updateAllBones();
            const animation = new Animation({name: baseName + suffix, loop: 'loop', length: 1,
                blend_weight: "context.is_first_person && context.item_slot == 'main_hand' && variable.attack_time > 0.0 ? 1.0 : 0.0"});
            animations.push(animation);
            animation.add();
            animation.select();
            for (const [index, data] of Object.values(channels).entries()) {
                const animator = animation.getBoneAnimator(groups[index + 1]);
                for (const [channel, values] of Object.entries(data)) {
                    // Authored Bedrock values must be mirrored into Blockbench's
                    // keyframe coordinates; its exporter mirrors these axes back.
                    const [x, y, z] = values.map((value, axis) => {
                        if (!(channel === 'position' ? axis === 0 : axis < 2)) return value;
                        return typeof value === 'number' ? -value : value.startsWith('-(') ? value.slice(1) : `-(${value})`;
                    });
                    animator.createKeyframe({x, y, z}, 0, channel, false, false);
                }
            }
            root.select();
            Undo.finishEdit('Create first-person attack cancellation', aspects);
            state.attackSetup = attackCancellationSetup(animation.name, suffix);
            tell('Created ' + animation.name + '. Export the geometry and animation, then merge the setup below into your attachable description.');
        } catch (error) {
            Undo.cancelEdit(true);
            previousAnimation?.select();
            selected?.select();
            tell('Could not generate attack cancellation: ' + error.message);
        } finally {
            Timeline.setTime(time);
            if (resume) start();
            else { Modes.options.animate.select(); Animator.preview(); }
        }
    }
    function inspect() {
        const notes = [];
        for (const g of roots()) {
            const owner = boundOwner(g);
            if (!state.bindingOverride && g.bedrock_binding && (!owner || !session?.owner.has(owner))) {
                notes.push(g.name + ': unsupported binding ' + g.bedrock_binding + '. This root is not previewed faithfully.');
            }
        }
        if (Group.all.some(g => g.bedrock_binding && !roots().includes(g))) notes.push('A descendant has a binding. Only root bindings are supported.');
        if (!state.bindingOverride && Group.all.some(g => !g.bedrock_binding && roots().includes(g) && !session?.owner.has(g.name.toLowerCase()))) {
            notes.push('Unmatched roots stay in the actor frame, as in the game. They are not automatically attached to a hand.');
        }
        notes.push('Owner: standard wide-arm player, fully equipped and idle. Swing, movement bob, use-item owner poses and custom player packs are not simulated.');
        notes.push('Attachable animations use Blockbench playback. Full game render controllers, materials and arbitrary binding expressions remain outside this preview.');
        state.diagnostics = notes;
    }
    Plugin.register(ID, {
        title: 'First Person Workbench', author: 'Blockbench FP contributors',
        description: 'Preview Bedrock attachables with a fixed first-person projection and automatic vanilla idle-player scale and bone frames.',
        icon: 'view_in_ar', version: '0.4.0', min_version: '4.12.0', variant: 'both',
        tags: ['Minecraft: Bedrock Edition', 'Animation'],
        onload() {
            style = Blockbench.addCSS(`
                #panel_first_person_workbench .fpw_body { padding: 10px; overflow-y: auto; }
                #panel_first_person_workbench .fpw_primary { width: 100%; background: var(--color-accent); color: var(--color-accent_text); }
                #panel_first_person_workbench .fpw_hint { font-size: 11px; color: var(--color-subtle_text); line-height: 1.5; margin: 8px 0; }
                #panel_first_person_workbench .fpw_label { display: block; margin-top: 14px; font-weight: 600; }
                #panel_first_person_workbench button { min-height: 28px; }
                #panel_first_person_workbench select { width: 100%; margin: 8px 0; }
                #panel_first_person_workbench textarea { width: 100%; min-height: 180px; margin-top: 8px; font-family: monospace; }
            `);
            panel = new Panel(ID, {
                name: 'First Person Workbench', icon: 'view_in_ar', condition: () => Format.id === 'bedrock',
                default_position: {slot: 'right_bar', height: 400}, resizable: true, growable: true,
                component: {
                    data() { return state; },
                    methods: {
                        toggle() { session ? stop() : start(); }, refresh, inspect, changeBinding, centerBone, createAttackCancellation,
                        changeMovement() { syncMovementSpace(); Transformer.updateSelection(); }
                    },
                    template: `<div class="fpw_body">
                        <button class="fpw_primary" @click="toggle">{{ active ? 'Stop first-person preview' : 'Start first-person preview' }}</button>
                        <p class="fpw_hint">Vanilla idle-player scale and bone placement are automatic. The attachable projection stays fixed when editor/world FOV changes.</p>
                        <label class="fpw_label" for="fpw_binding">Preview binding</label>
                        <select id="fpw_binding" v-model="bindingOverride" @change="changeBinding">
                            <option value="">Default — use bone binding</option>
                            <option v-for="bone in ownerBones" :key="bone" :value="bone">{{ bone }}</option>
                        </select>
                        <p class="fpw_hint">Override all root bindings in this preview. Saved bone bindings stay unchanged.</p>
                        <button :disabled="!active" @click="centerBone">Center selected bone upright</button>
                        <p class="fpw_hint">Writes position and rotation keys at the playhead. Centers the bone pivot at its current depth and makes it upright. Undo restores the previous pose.</p>
                        <p class="fpw_hint"><label><input type="checkbox" v-model="uprightMovement" @change="changeMovement"> Upright position movement</label></p>
                        <p class="fpw_hint">Keep Move axes upright in the preview, regardless of bone or binding rotation.</p>
                        <label class="fpw_label">Attack swing cancellation</label>
                        <button @click="createAttackCancellation">Create attack-cancel animation</button>
                        <p class="fpw_hint">Experimental vanilla desktop, main hand. Adds 9 helper bones above the selected root and an animation. Undo removes the generated rig and restores the binding. Export both geometry and animation.</p>
                        <details v-if="attackSetup"><summary>Attachable setup</summary><p class="fpw_hint">Merge these entries into your attachable description, keeping its existing animations and scripts. Use a different short name if fp_cancel_attack is already used. The preview shows the idle owner pose; test attacking in-game.</p><textarea aria-label="Attack cancellation attachable setup" readonly :value="attackSetup" @focus="$event.target.select()"></textarea></details>
                        <details style="margin-top:14px"><summary @click="inspect">Supported owner state and bindings</summary><p class="fpw_hint" v-for="note in diagnostics">{{ note }}</p></details>
                        <p v-if="notice" class="fpw_hint" role="status">{{ notice }}</p>
                    </div>`
                }
            });
            action = new Action(ID + '_toggle', {name: 'Toggle First Person Workbench', icon: 'view_in_ar',
                condition: () => Format.id === 'bedrock', click() { session ? stop() : start(); }});
            MenuBar.addAction(action, 'view');
            listen('display_animation_frame', applyOwnerFrames);
            listen('render_frame', () => {
                if (!session || !state.active) return;
                if (Project !== session.project || !Modes.animate || Project.bedrock_animation_mode !== 'attachable_first') { stop(); return; }
                setCamera();
            });
            listen('select_project', () => { stop(); state.bindingOverride = ''; state.attackSetup = ''; }); listen('unselect_project', stop);
            listen('undo', () => { state.attackSetup = ''; });
            listen('select_mode', () => { if (session && !Modes.animate) stop(); });
        },
        onunload() {
            stop(); listeners.splice(0).forEach(([event, callback]) => Blockbench.removeListener(event, callback));
            action?.delete(); panel?.delete(); style?.delete();
        }
    });
})();
