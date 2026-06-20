// Smooth low-poly humanoid avatar (used for both the local hero and remote players).
// Rounded capsule limbs + eased walk cycle so it reads soft & lively, not blocky.
import * as THREE from '../vendor/three.module.js';

const mat = (c, opts = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...opts });

export const PALETTES = {
  hero:   { body: 0xff8a3d, skin: 0xffd9b0, hair: 0x6e4630, pack: 0x8a5a3a, accent: 0xffc857 },
  remote: { body: 0x55b9ff, skin: 0xffd9b0, hair: 0x33425a, pack: 0x3a6ea0, accent: 0x9be3ff },
};

export function buildAvatar(palette = PALETTES.hero) {
  const g = new THREE.Group();
  const p = palette;

  // legs — capsules on hip pivots
  const legGeo = new THREE.CapsuleGeometry(0.13, 0.42, 4, 10);
  const mkLeg = (x) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.62, 0);
    const m = new THREE.Mesh(legGeo, mat(p.hair)); m.position.y = -0.3; m.castShadow = true;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat(0x4a3526));
    foot.scale.set(1, 0.6, 1.3); foot.position.set(0, -0.56, 0.05); m.add(foot);
    pivot.add(m); g.add(pivot); return pivot;
  };
  const legL = mkLeg(-0.16), legR = mkLeg(0.16);

  // torso — soft capsule + scarf accent
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 6, 14), mat(p.body));
  torso.position.y = 1.05; torso.castShadow = true; g.add(torso);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), mat(p.accent));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.32; g.add(scarf);
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 4, 10), mat(p.pack));
  pack.position.set(0, 1.05, -0.32); pack.castShadow = true; g.add(pack);

  // arms — capsules on shoulder pivots
  const armGeo = new THREE.CapsuleGeometry(0.09, 0.36, 4, 10);
  const mkArm = (x) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 1.34, 0);
    const m = new THREE.Mesh(armGeo, mat(p.body)); m.position.y = -0.26; m.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(p.skin));
    hand.position.y = -0.48; m.add(hand);
    pivot.add(m); g.add(pivot); return pivot;
  };
  const armL = mkArm(-0.36), armR = mkArm(0.36);

  // head + hair + face
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16), mat(p.skin));
  head.position.y = 1.74; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(p.hair));
  hair.position.y = 1.78; g.add(hair);
  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
  for (const sx of [-0.11, 0.11]) {
    const e = new THREE.Mesh(eyeGeo, mat(0x2a2018)); e.position.set(sx, 1.76, 0.27); g.add(e);
  }
  const cheekGeo = new THREE.SphereGeometry(0.05, 8, 8);
  for (const sx of [-0.17, 0.17]) {
    const c = new THREE.Mesh(cheekGeo, mat(0xff9a8a)); c.position.set(sx, 1.69, 0.22); c.scale.z = 0.4; g.add(c);
  }

  // tool held in the right hand (swapped per equipped tool)
  const tool = new THREE.Group(); tool.position.set(0, -0.48, 0.04); armR.add(tool);

  g.scale.setScalar(1.05);
  const parts = { legL, legR, armL, armR, torso, head, tool, root: g };
  return { group: g, parts };
}

// Eased, springy walk cycle.
export function animateAvatar(parts, walkT, moving, swing = 0) {
  const amp = moving ? 0.7 : 0;
  const s = Math.sin(walkT);
  parts.legL.rotation.x = s * amp;
  parts.legR.rotation.x = -s * amp;
  parts.armL.rotation.x = -s * amp * 0.85;
  parts.armR.rotation.x = s * amp * 0.85;
  parts.torso.rotation.z = Math.sin(walkT) * 0.05 * (moving ? 1 : 0);
  parts.head.rotation.z = Math.sin(walkT + 0.3) * 0.04 * (moving ? 1 : 0);
  if (swing > 0) parts.armR.rotation.x = -1.7 * Math.sin((1 - swing) * Math.PI);
}

// Floating rounded nametag above the head.
export function makeNameTag(name) {
  const pad = 24, fontSize = 52;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = `700 ${fontSize}px Segoe UI, system-ui, sans-serif`;
  const w = Math.min(520, ctx.measureText(name).width + pad * 2);
  cv.width = w; cv.height = fontSize + pad;
  ctx.font = `700 ${fontSize}px Segoe UI, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // pill background
  const r = cv.height / 2;
  ctx.fillStyle = 'rgba(30,22,16,0.78)';
  ctx.beginPath();
  ctx.roundRect(0, 0, cv.width, cv.height, r); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillText(name, cv.width / 2, cv.height / 2 + 2);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(cv.width / cv.height * 0.6, 0.6, 1);
  sp.position.y = 2.4;
  sp.userData.baseY = 2.4;
  sp.renderOrder = 999;
  sp.userData.aspect = cv.width / cv.height;
  return sp;
}
