/* Bedrock First Person Preview — standalone Blockbench plugin, no build step. */
(function () {
    'use strict';
    const ID = 'first_person_workbench';
    // Embedded from bedrock first person preview.png to keep installation to one JS file.
    const ICON = 'data:image/png;base64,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';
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
        active: false,
        bindingOverride: '', remapTarget: 'leftItem', ownerBones: OWNER_BONES,
        notice: ''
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
    function boundOwner(group) {
        if (state.bindingOverride) return state.bindingOverride.toLowerCase();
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
            refresh();
        } catch (error) { stop(); tell('Could not start preview: ' + error.message); }
    }
    function stop() {
        if (!session) return;
        const previous = session;
        const changedNativeMode = Project === previous.project && Modes.animate &&
            Project.bedrock_animation_mode !== 'attachable_first';
        session = undefined;
        state.active = false;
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
    function changeBinding() {
        if (session) {
            session.wrappers.forEach(releaseWrapper);
            session.wrappers.clear();
        }
        refresh();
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
    function transformAnimation(mirror) {
        if (!session || !state.active || Project !== session.project || !Modes.animate) return tell('Start first-person preview first.');
        const animation = Animation.selected;
        if (!animation) return tell('Select an animation first.');
        const channels = ['position', 'rotation'];
        const target = state.remapTarget.toLowerCase();
        if (!mirror && !session.owner.has(target)) return tell('Choose a destination binding.');
        // An override applies to every root, so remapping must do the same.
        const groups = roots();
        const bindings = groups.map(g => boundOwner(g) || (!g.bedrock_binding ? g.name.toLowerCase() : undefined));
        if (!groups.length || bindings.some(b => !session.owner.has(b))) return tell('Choose a supported preview binding for every root first.');
        if (!mirror && new Set(bindings).size !== 1) return tell('Select a preview binding to remap roots with different bindings.');
        if (!mirror && bindings[0] === target) return tell('The source and destination bindings are the same.');
        if ((Animation.all || []).some(a => a !== animation && a.playing)) return tell('Stop other animations before transforming this animation.');
        if (animation.blend_weight && Number(animation.blend_weight) !== 1) return tell('Use animation blend weight 1 before transforming.');
        const existingAnimators = groups.map(g => animation.animators?.[g.uuid]);
        // A zero-length, time-zero clip supplies a holding pose, rather than an
        // animated delta layer. Its binding/rest offset must be reflected once.
        const rootKeys = existingAnimators.filter(Boolean).flatMap(a => channels.flatMap(c => a[c]));
        const holdingPose = mirror && !animation.length && rootKeys.length > 0 && rootKeys.every(k => k.time === 0);
        const motionOnly = mirror && !holdingPose;
        const numeric = value => Number.isFinite(Number(value));
        const positionExpression = value => numeric(value) || (typeof value === 'string' && value.trim() &&
            !/[;{}]|(?:^|[^=!<>])=(?!=)|\b(?:return|this|loop|for_each|break|continue|nan|infinity)\b|\bmath\.(?:random|die_roll)/i.test(value));
        for (const animator of existingAnimators.filter(Boolean)) {
            if (animator.rotation_global || channels.some(c => animator.muted[c])) return tell('Use unmuted transform channels and local rotation before transforming.');
            if (channels.some(c => animator[c].some(k => k.data_points.some(p => ['x', 'y', 'z'].some(axis => !(c === 'position' ? positionExpression(p[axis]) : numeric(p[axis]))))))) {
                return tell('Use numeric root rotation keys and simple Molang position expressions. Scripts, random values and "this" cannot be converted safely.');
            }
        }
        const updates = [], additions = [];
        const axes = ['x', 'y', 'z'];
        const vector = values => new THREE.Vector3(...values);
        const pointValues = point => axes.map(axis => numeric(point[axis]) ? Number(point[axis]) : point[axis]);
        const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-8);
        Timeline.pause();
        try {
            refresh();
            const reflection = new THREE.Matrix4().makeScale(-1, 1, 1);
            groups.forEach((group, i) => {
                const mesh = group.mesh;
                const animator = existingAnimators[i];
                const wrapper = session.wrappers.get(group)?.wrapper;
                if (!wrapper) throw new Error('Could not resolve the root binding.');
                const named = !state.bindingOverride && !group.bedrock_binding;
                const destination = mirror ? wrapper.matrix.clone() : session.owner.get(target).clone()
                    .multiply(new THREE.Matrix4().makeTranslation(0, -24, 0));
                const conversion = destination.invert();
                if (holdingPose) conversion.multiply(reflection);
                conversion.multiply(wrapper.matrix);
                // Animation layers contain deltas, so reflect them without adding a
                // rest-pose offset or a geometry reflection to every layer.
                const ownerRotation = new THREE.Matrix4().extractRotation(wrapper.matrix);
                const motionReflection = ownerRotation.clone().invert().multiply(reflection).multiply(ownerRotation);
                const diagonal = [0, 5, 10].map(index => motionReflection.elements[index]);
                const axisAligned = diagonal.every(value => Math.abs(Math.abs(value) - 1) < 1e-8);
                const basePosition = mesh.fix_position?.clone() || vector(group.origin);
                const positionMatrix = motionOnly ? motionReflection : conversion;
                const positionOffset = motionOnly ? [0, 0, 0] : basePosition.clone().applyMatrix4(conversion).sub(basePosition).toArray();
                const positionLinear = new THREE.Matrix3().setFromMatrix4(positionMatrix);
                const restRotation = mesh.fix_rotation?.clone() || new THREE.Euler(...group.rotation.map(v => v * Math.PI / 180), mesh.rotation.order);
                const sourceRotation = named ? new THREE.Euler(0, 0, 0, mesh.rotation.order) : restRotation;
                const destinationRotation = mirror ? sourceRotation : restRotation;
                const convert = {
                    position(values) {
                        // Apply the affine conversion symbolically instead of sampling Molang.
                        return axes.map((_, row) => {
                            let constant = positionOffset[row];
                            const terms = [];
                            values.forEach((value, column) => {
                                const coefficient = positionMatrix.elements[column * 4 + row];
                                if (Math.abs(coefficient) < 1e-12) return;
                                if (numeric(value)) constant += Number(value) * coefficient;
                                else terms.push({value, coefficient});
                            });
                            if (!terms.length) return constant;
                            if (!constant && terms.length === 1 && terms[0].coefficient === 1) return terms[0].value;
                            return [constant || '', ...terms.map(({value, coefficient}) =>
                                coefficient === 1 ? '(' + value + ')' : '(' + value + ') * ' + coefficient)]
                                .filter(value => value !== '').join(' + ');
                        });
                    },
                    rotation(values) {
                        // Axis-aligned bindings (including waist) have an exact sign
                        // conversion that also preserves winding and interpolation.
                        if (motionOnly && axisAligned) return values.map((value, axis) => -diagonal[axis] * value);
                        const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(
                            ...values.map((v, axis) => v * Math.PI / 180 + (motionOnly ? 0 : sourceRotation[axes[axis]])), mesh.rotation.order));
                        const result = motionOnly ? motionReflection.clone().multiply(local).multiply(motionReflection) : conversion.clone().multiply(local);
                        if (holdingPose) result.multiply(reflection);
                        const euler = new THREE.Euler().setFromRotationMatrix(result, mesh.rotation.order);
                        return axes.map((axis, index) => {
                            const angle = (euler[axis] - (motionOnly ? 0 : destinationRotation[axis])) * 180 / Math.PI;
                            return angle + 360 * Math.round((values[index] - angle) / 360);
                        });
                    }
                };
                for (const channel of channels) {
                    const keys = animator?.[channel] || [];
                    for (const key of keys) {
                        // Retain each key object, timestamp, interpolation and pre/post points.
                        const data_points = key.data_points.map(point => {
                            const values = convert[channel](pointValues(point));
                            return Object.fromEntries(axes.map((axis, index) => [axis, values[index]]));
                        });
                        const data = {data_points};
                        // Convert Bezier control offsets without replacing the curve type or timing.
                        for (const side of ['left', 'right']) {
                            const handle = key['bezier_' + side + '_value'];
                            if (!handle) continue;
                            if (channel === 'position') {
                                data['bezier_' + side + '_value'] = vector(handle).applyMatrix3(positionLinear).toArray();
                                continue;
                            }
                            const point = key.data_points[side === 'left' ? 0 : key.data_points.length - 1];
                            const original = pointValues(point);
                            const endpoint = convert[channel](original);
                            const control = convert[channel](original.map((v, axis) => v + handle[axis]));
                            data['bezier_' + side + '_value'] = control.map((v, axis) => {
                                let delta = v - endpoint[axis];
                                if (channel === 'rotation') delta -= 360 * Math.round(delta / 360);
                                return delta;
                            });
                        }
                        if (!data_points.every(p => axes.every(axis => channel === 'position' ? positionExpression(p[axis]) : numeric(p[axis])))) throw new Error('Could not calculate finite animation transforms.');
                        updates.push({key, data});
                    }
                    // A channel with no keys has an implicit rest value. Only create a single
                    // constant key when that rest value must change to represent the result.
                    if (!keys.length && !motionOnly) {
                        const rest = [0, 0, 0];
                        const values = convert[channel](rest);
                        if (!close(values, rest)) additions.push({group, channel, values});
                    }
                }
            });
        } catch (error) {
            return tell('Animation unchanged: ' + error.message);
        }
        Undo.initEdit({animations: [animation]});
        try {
            updates.forEach(({key, data}) => key.extend(data));
            additions.forEach(({group, channel, values}) => {
                const [x, y, z] = values;
                animation.getBoneAnimator(group).createKeyframe({x, y, z, uniform: false}, 0, channel, false, false);
            });
            Undo.finishEdit(mirror ? 'Mirror first-person animation' : 'Remap first-person animation');
        } catch (error) {
            Undo.cancelEdit();
            refresh();
            return tell('Animation unchanged: ' + error.message);
        }
        if (!mirror) { state.bindingOverride = state.remapTarget; changeBinding(); }
        else refresh();
        tell((mirror ? (holdingPose ? 'Mirrored animation holding pose' : 'Mirrored animation motion') : 'Remapped animation to ' + state.remapTarget) +
            ' using existing keyframes.' + (additions.length ? ' Added ' + additions.length + ' constant keys for previously unkeyed root channels.' : ''));
    }

    Plugin.register(ID, {
        title: 'Bedrock First Person Preview', author: 'Blockbench FP contributors',
        description: 'Preview Bedrock attachables with a fixed first-person projection and automatic vanilla idle-player scale and bone frames.',
        icon: ICON, version: '0.5.4', min_version: '4.12.0', variant: 'both',
        tags: ['Minecraft: Bedrock Edition', 'Animation'],
        onload() {
            style = Blockbench.addCSS(`
                #panel_first_person_workbench .fpw_body { display: block; box-sizing: border-box; min-width: 0; min-height: 0; padding: 10px; overflow-y: auto; overflow-wrap: anywhere; }
                #panel_first_person_workbench .fpw_primary { width: 100%; background: var(--color-accent); color: var(--color-accent_text); }
                #panel_first_person_workbench .fpw_hint { font-size: 11px; color: var(--color-subtle_text); line-height: 1.5; margin: 8px 0; }
                #panel_first_person_workbench .fpw_label { display: block; margin-top: 14px; font-weight: 600; }
                #panel_first_person_workbench button { display: block; box-sizing: border-box; width: 100%; height: auto; min-height: 28px; padding: 4px 8px; white-space: normal; line-height: 1.5; }
                #panel_first_person_workbench select { box-sizing: border-box; width: 100%; min-width: 0; margin: 8px 0; }
                #panel_first_person_workbench .fpw_remap { display: flex; align-items: center; gap: 6px; }
                #panel_first_person_workbench .fpw_remap > * { flex: 1; min-width: 0; }
            `);
            panel = new Panel(ID, {
                name: 'Bedrock First Person Preview', icon: ICON, condition: () => Format.id === 'bedrock' && Modes.animate,
                default_position: {slot: 'right_bar', height: 400}, resizable: true, growable: true,
                component: {
                    data() { return state; },
                    methods: {
                        toggle() { session ? stop() : start(); }, refresh, changeBinding, centerBone,
                        mirrorAnimation() { transformAnimation(true); }, remapAnimation() { transformAnimation(false); }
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
                        <p class="fpw_hint">Writes position and rotation keys at the playhead. Centers the bone pivot at its current depth and makes it upright.</p>
                        <button :disabled="!active" @click="mirrorAnimation">Mirror current animation</button>
                        <p class="fpw_hint">Mirrors the current animation horizontally on the screen based on the selected binding.</p>
                        <div class="fpw_remap">
                            <select id="fpw_remap" v-model="remapTarget" aria-label="Destination binding">
                                <option v-for="bone in ownerBones" :key="bone" :value="bone">{{ bone }}</option>
                            </select>
                            <button :disabled="!active" @click="remapAnimation">Remap animation</button>
                        </div>
                        <p class="fpw_hint">Remaps the current animation to the selected binding based on the binding you already have previewed.</p>
                        <p v-if="notice" class="fpw_hint" role="status">{{ notice }}</p>
                    </div>`
                }
            });
            action = new Action(ID + '_toggle', {name: 'Toggle Bedrock First Person Preview', icon: ICON,
                condition: () => Format.id === 'bedrock', click() { session ? stop() : start(); }});
            MenuBar.addAction(action, 'view');
            listen('display_animation_frame', applyOwnerFrames);
            listen('render_frame', () => {
                if (!session || !state.active) return;
                if (Project !== session.project || !Modes.animate || Project.bedrock_animation_mode !== 'attachable_first') { stop(); return; }
                setCamera();
            });
            listen('select_project', () => { stop(); state.bindingOverride = ''; }); listen('unselect_project', stop);
            listen('select_mode', () => { if (session && !Modes.animate) stop(); });
        },
        onunload() {
            stop(); listeners.splice(0).forEach(([event, callback]) => Blockbench.removeListener(event, callback));
            action?.delete(); panel?.delete(); style?.delete();
        }
    });
})();
