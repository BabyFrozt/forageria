// Loads the realistic rigged+animated character GLB (Higgsfield → Meshy image-to-3D)
// and produces "actor" instances for the local hero and remote players. Falls back
// to the procedural avatar when the GLB is absent.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as skeletonClone } from '../vendor/SkeletonUtils.js';
import { buildAvatar, animateAvatar } from './avatar.js';

export const TARGET_HEIGHT = 0.8; // world units, head-to-toe (small vs. the ~4.4u trees)

export async function loadCharacter(url) {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    // normalise: scale so the model is TARGET_HEIGHT tall and feet sit at y=0
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3(); box.getSize(size);
    const s = size.y > 0 ? TARGET_HEIGHT / size.y : 1;
    gltf.userData.scale = s;
    gltf.userData.minY = box.min.y * s;
    return gltf;
  } catch (e) {
    console.warn('character GLB not loaded, using procedural avatar:', e.message);
    return null;
  }
}

// A small 3D tool mesh modeled along +Y (handle base at y=0), sized for a ~1u hero.
function buildToolMesh(kind) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc2cad2, roughness: 0.35, metalness: 0.55 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), wood);
  handle.position.y = 0.21; g.add(handle);
  if (kind === 'pickaxe') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.05), metal);
    bar.position.y = 0.4; bar.rotation.z = 0.18; g.add(bar);
    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 6), metal);
      tip.position.set(sx * 0.16, 0.37, 0); tip.rotation.z = sx * Math.PI / 2.4; g.add(tip);
    }
  } else if (kind === 'axe') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.22), metal);
    blade.position.set(0.1, 0.38, 0); g.add(blade);
  } else if (kind === 'sword') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.5, 0.09), metal);
    blade.position.y = 0.5; g.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), wood);
    guard.position.y = 0.24; g.add(guard);
  } else return null;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// GLB-backed actor (realistic human). Tints clothing for remotes; holds a tool in hand.
function glbActor(gltf, { remote = false } = {}) {
  const root = new THREE.Group();
  const model = skeletonClone(gltf.scene);
  model.scale.setScalar(gltf.userData.scale);
  model.position.y = -gltf.userData.minY;       // feet on the ground
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (remote && o.material) { o.material = o.material.clone(); o.material.color && o.material.color.offsetHSL(0.5, 0, 0); } } });
  root.add(model);
  const baseY = model.position.y;

  const handBone = model.getObjectByName('RightHand');
  const foreBone = model.getObjectByName('RightForeArm');
  const armBone  = model.getObjectByName('RightArm');
  // Try common head bone names (Mixamo, Blender, Meshy auto-rig, BVH)
  const headBone = model.getObjectByName('Head')
    || model.getObjectByName('head')
    || model.getObjectByName('mixamorigHead')
    || model.getObjectByName('Bip01_Head')
    || model.getObjectByName('Neck');
  const _hwp = new THREE.Vector3();
  const armRestX = armBone ? armBone.rotation.x : 0;   // bind-pose rotations (absolute base)
  const foreRestX = foreBone ? foreBone.rotation.x : 0;
  let chopActive = false;
  const toolHolder = new THREE.Group(); toolHolder.visible = false; root.add(toolHolder);
  const UP = new THREE.Vector3(0, 1, 0);
  const wHand = new THREE.Vector3(), wFore = new THREE.Vector3(), lHand = new THREE.Vector3(), lFore = new THREE.Vector3(), dir = new THREE.Vector3();

  function placeTool() {
    if (!handBone || !toolHolder.visible) return;
    root.updateMatrixWorld(true);
    handBone.getWorldPosition(wHand);
    (foreBone || handBone).getWorldPosition(wFore);
    root.worldToLocal(lHand.copy(wHand));
    root.worldToLocal(lFore.copy(wFore));
    dir.copy(lHand).sub(lFore); if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0); dir.normalize();
    toolHolder.position.copy(lHand);
    toolHolder.quaternion.setFromUnitVectors(UP, dir); // handle extends along the forearm
  }

  const mixer = new THREE.AnimationMixer(model);
  const clip = gltf.animations && gltf.animations[0];
  const walk = clip ? mixer.clipAction(clip) : null;
  if (walk) { walk.play(); walk.paused = true; }

  return {
    group: root,
    isGLB: true,
    // Returns Y of head top in root's local space — works even if scale normalisation failed.
    getHeadY() {
      if (headBone) {
        root.updateMatrixWorld(true);
        headBone.getWorldPosition(_hwp);
        root.worldToLocal(_hwp);
        return _hwp.y + 0.18; // a bit above the head bone centre
      }
      return TARGET_HEIGHT + 0.3;
    },
    setTool(kind) {
      while (toolHolder.children.length) toolHolder.remove(toolHolder.children[0]);
      const m = kind ? buildToolMesh(kind) : null;
      if (m) { toolHolder.add(m); toolHolder.visible = true; } else toolHolder.visible = false;
    },
    update(dt, moving, swing) {
      if (walk) { walk.paused = !moving; walk.timeScale = 1.15; }
      mixer.update(dt);
      // frame-driven swing: the right arm windups overhead then strikes down each swing.
      // Absolute (rest + offset) so it never accumulates when the walk clip is paused.
      if (swing > 0) {
        const phase = 1 - swing;                 // 0 -> 1 across the swing
        if (armBone) armBone.rotation.x = armRestX - 1.5 + phase * 2.1;   // raised -> struck
        if (foreBone) foreBone.rotation.x = foreRestX - 0.3 + phase * 0.9; // elbow snaps through
        chopActive = true;
      } else if (chopActive && !moving) {
        // chop finished while standing still: settle the arm back to rest
        if (armBone) armBone.rotation.x = armRestX;
        if (foreBone) foreBone.rotation.x = foreRestX;
        chopActive = false;
      }
      // a light body lean to sell the chop
      const chop = swing > 0 ? Math.sin((1 - swing) * Math.PI) : 0;
      model.rotation.x = chop * 0.3;
      model.position.y = baseY - chop * 0.06;
      placeTool();
    },
  };
}

// Procedural fallback actor.
function proceduralActor(palette) {
  const av = buildAvatar(palette);
  let walkT = 0;
  return {
    group: av.group,
    parts: av.parts,
    isGLB: false,
    // Hair top ≈ (1.78 + 0.33) * 1.05 ≈ 2.22
    getHeadY() { return 2.22; },
    update(dt, moving, swing) {
      walkT += dt * (moving ? 9 : 0);
      animateAvatar(av.parts, walkT, moving, swing);
    },
  };
}

export function makeActor(gltf, palette, opts = {}) {
  return gltf ? glbActor(gltf, opts) : proceduralActor(palette);
}
