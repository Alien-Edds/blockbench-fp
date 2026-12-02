const {test} = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const file = require('../attack_cancel/cancel_first_person_attack.animation.json');
const geometry = require('../attack_cancel/attack_cancel_helpers.geo.json')['minecraft:geometry'][0];
const animation = file.animations['animation.attachable.cancel_first_person_attack'];
const sin = n => Math.sin(n*Math.PI/180);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
function evaluate(expression, attack, firstPerson=1, slot='main_hand') {
    if (typeof expression === 'number') return expression;
    return Function('math','variable','context',`return (${expression});`)(
        {sin,clamp}, {attack_time:attack}, {is_first_person:firstPerson,item_slot:slot});
}
function matrix(position=[0,0,0], rotation=[0,0,0]) {
    // Cinnabar's X-mirrored rig frame and authored Z/Y/X Euler order.
    return new THREE.Matrix4().compose(new THREE.Vector3(-position[0],position[1],position[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-rotation[0]*Math.PI/180,-rotation[1]*Math.PI/180,rotation[2]*Math.PI/180,'ZYX')),
        new THREE.Vector3(1,1,1));
}
function owner(attack) {
    const factor=sin((1-attack)*180);
    const wave=sin(factor*(1-attack)**2*280);
    const xsin=sin(factor*attack*112);
    const offset=[clamp(-15.5*xsin,-7,999)*xsin,
        sin(factor*(1-attack)**2*200)*7.5-factor*attack*15,
        sin(factor*attack*120)*1.75];
    if (attack===0) offset.fill(0);
    return matrix([13.5,12,12]).multiply(matrix(offset))
        .multiply(matrix([0,0,0],[95+wave*-60,-45+wave*40,115+wave*20]))
        .multiply(matrix([-1,-7,0]));
}
function cancellation(attack, firstPerson=1, slot='main_hand') {
    const result=new THREE.Matrix4();
    if (!evaluate(animation.blend_weight,attack,firstPerson,slot)) return result;
    for (const bone of Object.values(animation.bones)) {
        const position=(bone.position||[0,0,0]).map(v=>evaluate(v,attack,firstPerson,slot));
        const rotation=(bone.rotation||[0,0,0]).map(v=>evaluate(v,attack,firstPerson,slot));
        result.multiply(matrix(position,rotation));
    }
    return result;
}
function assertMatrix(actual,expected) {
    actual.elements.forEach((v,i)=>assert.ok(Math.abs(v-expected.elements[i])<1e-9,`matrix[${i}]: ${v} != ${expected.elements[i]}`));
}
test('cancels all sampled desktop arm attack translations and rotations, not only Euler channel signs',()=>{
    const idle=owner(0);
    for (let i=0;i<=1000;i++) {
        const attack=i/1000;
        assertMatrix(owner(attack).multiply(cancellation(attack)),idle);
    }
});
test('third person, offhand, and rest retain an identity helper transform',()=>{
    for (const attack of [0,0.1,0.5,1]) {
        assertMatrix(cancellation(attack,0),new THREE.Matrix4());
        assertMatrix(cancellation(attack,1,'off_hand'),new THREE.Matrix4());
    }
    assertMatrix(cancellation(0),new THREE.Matrix4());
});
test('an existing item animation after the helpers is preserved',()=>{
    const ownAnimation=matrix([3,5,-2],[15,-32,67]).multiply(new THREE.Matrix4().makeScale(0.5,2,1.5));
    const idle=owner(0).multiply(ownAnimation);
    for (const attack of [0.001,0.07,0.3,0.7,0.99]) {
        assertMatrix(owner(attack).multiply(cancellation(attack)).multiply(ownAnimation),idle);
    }
});
test('helper geometry has exactly the animation bone hierarchy and only its root is bound',()=>{
    const names=Object.keys(animation.bones);
    assert.deepEqual(geometry.bones.map(b=>b.name),[...names,'fp_content']);
    assert.equal(geometry.bones.filter(b=>b.binding).length,1);
    geometry.bones.forEach((bone,i)=>{
        assert.deepEqual(bone.pivot,[0,24,0]);
        if (i) assert.equal(bone.parent,geometry.bones[i-1].name);
    });
});
