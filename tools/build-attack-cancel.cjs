// Generates a per-attachable inverse of the ordinary desktop first-person arm attack.
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(__dirname, '../attack_cancel');
const a = 'math.clamp(variable.attack_time, 0.0, 1.0)';
const f = `math.sin((1.0 - ${a}) * 180.0)`;
const swing = `math.sin(${f} * (1.0 - ${a}) * (1.0 - ${a}) * 280.0)`;
const dx = `${swing} * -60.0`;
const dy = `${swing} * 40.0`;
const dz = `${swing} * 20.0`;
const sx = `math.sin(${f} * ${a} * 112.0)`;
const px = `math.clamp(-15.5 * ${sx}, -7.0, 999.0) * ${sx}`;
const py = `math.sin(${f} * (1.0 - ${a}) * (1.0 - ${a}) * 200.0) * 7.5 - ${f} * ${a} * 15.0`;
const pz = `math.sin(${f} * ${a} * 120.0) * 1.75`;
const channels = {
    fp_cancel_ungrip: {position: [1, 7, 0]},
    fp_cancel_inverse_x: {rotation: [`-(95.0 + (${dx}))`, 0, 0]},
    fp_cancel_inverse_y: {rotation: [0, `-(-45.0 + (${dy}))`, 0]},
    fp_cancel_inverse_z: {rotation: [0, 0, `-(115.0 + (${dz}))`]},
    fp_cancel_untranslate: {position: [`-(${px})`, `-(${py})`, `-(${pz})`]},
    fp_cancel_restore_z: {rotation: [0, 0, 115]},
    fp_cancel_restore_y: {rotation: [0, -45, 0]},
    fp_cancel_restore_x: {rotation: [95, 0, 0]},
    fp_cancel_regrip: {position: [-1, -7, 0]}
};
const animation = {
    format_version: '1.10.0', animations: {
        'animation.attachable.cancel_first_person_attack': {
            loop: true, animation_length: 1,
            blend_weight: "context.is_first_person && context.item_slot == 'main_hand' && variable.attack_time > 0.0 ? 1.0 : 0.0",
            bones: channels
        }
    }
};
const bones = Object.keys(channels).map((name, index, names) => ({
    name, ...(index ? {parent: names[index-1]} : {binding: 'q.item_slot_to_bone_name(c.item_slot)'}),
    pivot: [0,24,0]
}));
bones.push({name: 'fp_content', parent: 'fp_cancel_regrip', pivot: [0,24,0]});
const geometry = {format_version:'1.16.0', 'minecraft:geometry': [{
    description: {identifier:'geometry.attachable.attack_cancel_helpers', texture_width:16,texture_height:16}, bones
}]};
fs.mkdirSync(output, {recursive: true});
for (const [name, data] of [['cancel_first_person_attack.animation.json',animation],['attack_cancel_helpers.geo.json',geometry]]) {
    fs.writeFileSync(path.join(output,name),JSON.stringify(data,null,2)+'\n');
}
