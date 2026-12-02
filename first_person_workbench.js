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
    const state = {
        active: false, opacity: 0.5, showReference: true, guides: true,
        referenceName: '', aspect: 16 / 9, notice: '', diagnostics: []
    };
    const listeners = [];
    let panel, style, action, session, overlay, referenceImage;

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
            const named = !group.bedrock_binding && session.owner.has(group.name.toLowerCase());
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
            createOverlay();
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
        overlay?.remove(); overlay = undefined;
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
        if (p.aspect_ratio !== state.aspect) { p.aspect_ratio = state.aspect; p.resize(); }
        // Facing +Z removes the equivalent 180-degree actor facing conversion in Cinnabar.
        p.camera.position.set(0, EYE_HEIGHT, 0);
        p.controls.target.set(0, EYE_HEIGHT, 16);
        p.camPers.fov = HAND_FOV;
        p.camPers.near = 0.01;
        p.camPers.zoom = 1;
        // The projection must follow the displayed canvas, not just the requested
        // letterbox ratio. Native presets/layout changes can leave camera.aspect stale,
        // and Blockbench permits a small difference from the requested aspect ratio.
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
        updateOverlay();
    }
    function createOverlay() {
        overlay?.remove();
        overlay = document.createElement('div'); overlay.className = 'fpw_overlay';
        const image = document.createElement('img'); image.className = 'fpw_reference'; image.alt = '';
        const guides = document.createElement('div'); guides.className = 'fpw_guides';
        guides.innerHTML = '<span class="fpw_crosshair">+</span><span class="fpw_safe"></span>';
        const label = document.createElement('div'); label.className = 'fpw_badge';
        label.textContent = 'FIRST PERSON · VANILLA IDLE OWNER';
        overlay.append(image, guides, label); session.preview.node.append(overlay); updateOverlay();
    }
    function updateOverlay() {
        if (!overlay) return;
        const img = overlay.querySelector('img');
        if (referenceImage && img.getAttribute('src') !== referenceImage) img.src = referenceImage;
        img.style.opacity = String(state.opacity);
        img.style.display = referenceImage && state.showReference ? '' : 'none';
        overlay.querySelector('.fpw_guides').style.display = state.guides ? '' : 'none';
    }
    function loadReference(event) {
        const file = event.target.files[0]; event.target.value = '';
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return tell('Choose a PNG, JPEG, or WebP screenshot.');
        if (file.size > 20 * 1024 * 1024) return tell('Choose a screenshot smaller than 20 MB.');
        const reader = new FileReader(); reader.onerror = () => tell('Could not read the screenshot.');
        reader.onload = () => {
            const img = new Image(); img.onerror = () => tell('Could not decode the screenshot.');
            img.onload = () => {
                const ratio = img.naturalWidth / img.naturalHeight;
                if (!Number.isFinite(ratio) || ratio < 0.25 || ratio > 8) return tell('Unsupported screenshot aspect ratio.');
                referenceImage = reader.result; state.referenceName = file.name;
                state.aspect = ratio; state.showReference = true; refresh();
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    }
    function inspect() {
        const notes = [];
        for (const g of roots()) {
            const owner = boundOwner(g);
            if (g.bedrock_binding && (!owner || !session?.owner.has(owner))) {
                notes.push(g.name + ': unsupported binding ' + g.bedrock_binding + '. This root is not previewed faithfully.');
            }
        }
        if (Group.all.some(g => g.bedrock_binding && !roots().includes(g))) notes.push('A descendant has a binding. Only root bindings are supported.');
        if (Group.all.some(g => !g.bedrock_binding && roots().includes(g) && !session?.owner.has(g.name.toLowerCase()))) {
            notes.push('Unmatched roots stay in the actor frame, as in the game. They are not automatically attached to a hand.');
        }
        notes.push('Owner: standard wide-arm player, fully equipped and idle. Swing, movement bob, use-item owner poses and custom player packs are not simulated.');
        notes.push('Attachable animations use Blockbench playback. Full game render controllers, materials and arbitrary binding expressions remain outside this preview.');
        state.diagnostics = notes;
    }
    Plugin.register(ID, {
        title: 'First Person Workbench', author: 'Blockbench FP contributors',
        description: 'Preview Bedrock attachables with a fixed first-person projection and automatic vanilla idle-player scale and bone frames.',
        icon: 'view_in_ar', version: '0.2.1', min_version: '4.12.0', variant: 'both',
        tags: ['Minecraft: Bedrock Edition', 'Animation'],
        onload() {
            style = Blockbench.addCSS(`
                #panel_first_person_workbench .fpw_body { padding: 10px; overflow-y: auto; }
                #panel_first_person_workbench .fpw_row { display: flex; gap: 6px; align-items: center; margin: 8px 0; }
                #panel_first_person_workbench .fpw_primary { width: 100%; background: var(--color-accent); color: var(--color-accent_text); }
                #panel_first_person_workbench .fpw_hint { font-size: 11px; color: var(--color-subtle_text); line-height: 1.5; margin: 8px 0; }
                #panel_first_person_workbench .fpw_label { display: block; margin-top: 14px; font-weight: 600; }
                #panel_first_person_workbench input[type=range] { flex: 1; min-width: 0; }
                #panel_first_person_workbench button { min-height: 28px; }
                .fpw_overlay { position: absolute; inset: 0; pointer-events: none; z-index: 2; overflow: hidden; }
                .fpw_overlay .fpw_reference { width: 100%; height: 100%; object-fit: contain; position: absolute; inset: 0; }
                .fpw_overlay .fpw_guides { position: absolute; inset: 0; border: 1px solid #ffffff60; }
                .fpw_overlay .fpw_crosshair { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); color: white; font: 22px monospace; text-shadow: 0 1px 2px black; }
                .fpw_overlay .fpw_safe { position: absolute; inset: 10%; border: 1px dashed #ffffff50; }
                .fpw_overlay .fpw_badge { position: absolute; left: 10px; bottom: 10px; color: #eee; background: #17191fbb; padding: 4px 7px; border-radius: 3px; font: 10px sans-serif; letter-spacing: .6px; }
            `);
            panel = new Panel(ID, {
                name: 'First Person Workbench', icon: 'view_in_ar', condition: () => Format.id === 'bedrock',
                default_position: {slot: 'right_bar', height: 400}, resizable: true, growable: true,
                component: {
                    data() { return state; },
                    methods: {
                        toggle() { session ? stop() : start(); }, refresh, updateOverlay, loadReference, inspect,
                        clearReference() { referenceImage = undefined; state.referenceName = ''; state.aspect = 16/9; refresh(); updateOverlay(); }
                    },
                    template: `<div class="fpw_body">
                        <button class="fpw_primary" @click="toggle">{{ active ? 'Stop first-person preview' : 'Start first-person preview' }}</button>
                        <p class="fpw_hint">Vanilla idle-player scale and bone placement are automatic. The attachable projection stays fixed when editor/world FOV changes.</p>
                        <label class="fpw_label">Compare with Bedrock</label>
                        <p class="fpw_hint">Load an uncropped screenshot of the same animation pose with the player idle. Its dimensions set the viewport shape.</p>
                        <input ref="screenshot" type="file" accept="image/png,image/jpeg,image/webp" style="display:none" @change="loadReference">
                        <div class="fpw_row"><button @click="$refs.screenshot.click()">Load screenshot</button><button v-if="referenceName" @click="clearReference">Clear</button></div>
                        <p v-if="referenceName" class="fpw_hint">{{ referenceName }}</p>
                        <div class="fpw_row"><label><input type="checkbox" v-model="showReference" @change="updateOverlay"> Overlay</label><input aria-label="Screenshot opacity" type="range" min="0" max="1" step="0.01" v-model.number="opacity" @input="updateOverlay"></div>
                        <label><input type="checkbox" v-model="guides" @change="updateOverlay"> Crosshair and safe frame</label>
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
            listen('select_project', stop); listen('unselect_project', stop);
            listen('select_mode', () => { if (session && !Modes.animate) stop(); });
        },
        onunload() {
            stop(); listeners.splice(0).forEach(([event, callback]) => Blockbench.removeListener(event, callback));
            action?.delete(); panel?.delete(); style?.delete(); referenceImage = undefined;
        }
    });
})();
