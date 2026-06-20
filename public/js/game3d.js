// Forageria 3D — Three.js open-world engine.
// Terrain baked from Higgsfield tiles; trees/rocks/ore/bushes are billboards of the
// Higgsfield sprites; hero + remote players are smooth low-poly avatars with a walk
// cycle. Free-orbit camera, chop/mine animations, particles, and WebSocket multiplayer.
import * as THREE from '../vendor/three.module.js';
import { Assets } from './assets.js';
import { World, TILE, W, H, BIOME } from './world.js';
import { Player } from './player.js';
import { Inventory } from './inventory.js';
import { Input } from './input.js';
import { Slime, KingSlime, rollDrops } from './entities.js';
import { ITEMS } from './items.js';
import { makeNameTag, PALETTES } from './avatar.js';
import { makeActor, loadCharacter, TARGET_HEIGHT } from './charloader.js';
import { Multiplayer } from './net3d.js';
import { Net } from './net.js';

const S = 1 / TILE;
const RESPAWN_MS = 35000;
const DAY_LEN = 120;
const SHARED_SEED = 7777; // everyone shares the same world so multiplayer lines up

const BILLBOARD = {
  tree:   { w: 3.6, h: 4.4 }, rock: { w: 2.6, h: 2.4 },
  copper: { w: 2.6, h: 2.4 }, iron: { w: 2.8, h: 2.6 }, bush: { w: 2.2, h: 1.8 },
};

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.input = new Input(canvas);
    this.drops = [];
    this.slimes = [];
    this.particles = [];
    this.falling = [];
    this.others = new Map();      // remote players
    this.time = 0;
    this.lastSpawn = 0;
    this.running = false;
    this._texCache = new Map();
    this.camAngle = 0;
    this.camPitch = 0.72;
    this.camDist = 17;
    this.fishing = null;
    this.weather = 'clear';
    this.weatherT = 0;
    this.rainPoints = null;
    this.kingSlime = null;
    this.kingTimer = 300;
    this.farmMeshes = new Map();
  }

  _tex(img, { sprite = false } = {}) {
    if (this._texCache.has(img)) return this._texCache.get(img);
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    if (sprite) t.flipY = true;
    t.needsUpdate = true;
    this._texCache.set(img, t);
    return t;
  }

  async init(saveState) {
    await Assets.build();
    this.seed = SHARED_SEED;
    this.world = new World(SHARED_SEED);
    this.inv = new Inventory();
    this.playerName = Net.username || ('Guest-' + Math.floor(100 + Math.random() * 900));

    // Deterministic spiral search so all multiplayer clients share the same spawn tile.
    let sx = (W / 2) | 0, sy = (H / 2) | 0;
    const openGrass = (tx, ty) => tx >= 0 && ty >= 0 && tx < W && ty < H
      && this.world.tiles[ty * W + tx] === BIOME.GRASS
      && !this.world.resources.has(`${tx}_${ty}`);
    outer: for (let rad = 0; rad <= 40; rad++) {
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dy = -rad; dy <= rad; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) === rad && openGrass((W / 2 | 0) + dx, (H / 2 | 0) + dy)) {
            sx = (W / 2 | 0) + dx; sy = (H / 2 | 0) + dy; break outer;
          }
        }
      }
    }
    this.player = new Player(sx * TILE, sy * TILE);

    if (saveState) {
      this.player.load(saveState.player);
      this.inv.load(saveState.inventory);
      this.time = saveState.time || 0;
      this.world.loadResources(saveState.resources, Date.now());
    }

    this._initThree();
    this._buildGround();
    this._buildResources();
    this.charGltf = null;
    this._buildPlayer();            // procedural avatar shows instantly (no wait for the GLB)
    this._initMultiplayer();
    this._initRain();
    this.ui.refresh(this);
    // stream the realistic 8.6MB character in the background, then swap it in
    loadCharacter('/assets/models/character.glb').then((g) => { if (g) this._swapHeroToGLB(g); }).catch(() => {});
  }

  _swapHeroToGLB(gltf) {
    this.charGltf = gltf;
    if (this.playerModel) this.scene.remove(this.playerModel);
    this.actor = makeActor(gltf, PALETTES.hero);
    this.parts = this.actor.parts;
    this.playerModel = this.actor.group;
    this.nametag = makeNameTag(this.playerName);
    const baseY = this.actor.isGLB ? TARGET_HEIGHT + 0.62 : 2.4;
    this.nametag.position.y = baseY;
    this.nametag.userData.baseY = baseY;
    this.playerModel.add(this.nametag);
    this.scene.add(this.playerModel);
    this._equipShown = '__none__';
    this._syncEquip();
    this._syncPlayer();
  }

  _initThree() {
    // Mobile GPUs choke on big shadow maps / high pixel ratios — scale the load down.
    this.isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.isMobile, powerPreference: 'high-performance' });
    } catch (e) {
      const m = document.createElement('div');
      m.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;color:#fff;background:#163a24;font:600 16px sans-serif;text-align:center;padding:24px;z-index:200';
      m.textContent = 'Your browser/device could not start WebGL. Try Chrome or a device with WebGL support.';
      document.body.appendChild(m);
      throw e;
    }
    renderer.setPixelRatio(Math.min(this.isMobile ? 1.3 : 2, devicePixelRatio || 1));
    renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    renderer.shadowMap.enabled = !this.isMobile;       // shadows off on mobile
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fdcff);
    this.scene.fog = new THREE.Fog(0x9fdcff, this.isMobile ? 22 : 32, this.isMobile ? 66 : 110);
    this.camera = new THREE.PerspectiveCamera(55, this._aspect(), 0.1, this.isMobile ? 200 : 600);

    this.sun = new THREE.DirectionalLight(0xfff2d6, 1.5);
    this.sun.position.set(30, 60, 20);
    this.sun.castShadow = !this.isMobile;
    this.sun.shadow.mapSize.set(1024, 1024);
    const d = 60;
    Object.assign(this.sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 200 });
    this.scene.add(this.sun, this.sun.target);
    this.ambient = new THREE.HemisphereLight(0xcfeaff, 0x4a7a3a, 0.7);
    this.scene.add(this.ambient);
    this.torch = new THREE.PointLight(0xffce7a, 0, 22, 2);
    this.scene.add(this.torch);

    // shared geometry/material for particles
    this._chipGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);

    // free-orbit camera (right-drag) + wheel zoom
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousedown', (e) => { if (e.button === 2) this._drag = { x: e.clientX, y: e.clientY }; });
    addEventListener('mousemove', (e) => {
      if (this._drag) { this.orbit((e.clientX - this._drag.x) * 0.005, (e.clientY - this._drag.y) * 0.005); this._drag = { x: e.clientX, y: e.clientY }; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this._drag = null; });
    this.canvas.addEventListener('wheel', (e) => { this.zoom(e.deltaY * 0.012); e.preventDefault(); }, { passive: false });

    addEventListener('resize', () => this._resize());
  }

  orbit(dx, dy) {
    this.camAngle += dx;
    this.camPitch = Math.max(0.18, Math.min(1.35, this.camPitch - dy));
  }
  zoom(dz) { this.camDist = Math.max(6, Math.min(42, this.camDist + dz)); }

  _aspect() { return this.canvas.clientWidth / this.canvas.clientHeight; }
  _resize() {
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = this._aspect();
    this.camera.updateProjectionMatrix();
  }

  _buildGround() {
    const PX = this.isMobile ? 7 : 12;   // smaller baked ground texture on mobile
    const cv = document.createElement('canvas');
    cv.width = W * PX; cv.height = H * PX;
    const ctx = cv.getContext('2d');
    const names = ['water', 'sand', 'grass', 'forest'];
    for (let ty = 0; ty < H; ty++)
      for (let tx = 0; tx < W; tx++)
        ctx.drawImage(Assets.tile(names[this.world.tiles[ty * W + tx]]), tx * PX, ty * PX, PX, PX);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, W, 0, 0, W, 0, H, 0, 0, H], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex }));
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  _billboard(img, w, h, anchorBottom = true) {
    const mat = new THREE.SpriteMaterial({ map: this._tex(img, { sprite: true }), alphaTest: 0.4 });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(w, h, 1);
    if (anchorBottom) sp.center.set(0.5, 0);
    sp.userData.baseScale = [w, h];
    return sp;
  }

  _buildResources() {
    this.resGroup = new THREE.Group();
    this.resMeshes = new Map();
    for (const r of this.world.resources.values()) {
      const b = BILLBOARD[r.type] || BILLBOARD.rock;
      const sp = this._billboard(Assets.sprite(r.sprite), b.w, b.h);
      sp.position.set(r.x * S, 0, r.y * S);
      sp.visible = !r.depleted;
      this.resGroup.add(sp); this.resMeshes.set(r.id, sp);
    }
    this.scene.add(this.resGroup);
  }

  _buildPlayer() {
    this.actor = makeActor(this.charGltf, PALETTES.hero);
    this.parts = this.actor.parts;     // present only for the procedural fallback
    this.playerModel = this.actor.group;
    this.nametag = makeNameTag(this.playerName);
    const tagBaseY = this.actor.isGLB ? TARGET_HEIGHT + 0.62 : 2.4;
    this.nametag.position.y = tagBaseY;
    this.nametag.userData.baseY = tagBaseY;
    this.playerModel.add(this.nametag);
    this.scene.add(this.playerModel);
    this._equipShown = '__none__';
    this._syncPlayer();
  }

  // ---- tool meshes held in hand ----
  _toolMesh(type) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a44, roughness: .9 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xc7d0d8, roughness: .4, metalness: .5 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8), wood);
    g.add(handle);
    if (type === 'axe') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.32), metal);
      blade.position.set(0.12, 0.3, 0); g.add(blade);
    } else if (type === 'pickaxe') {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.1), metal);
      head.position.y = 0.32; head.rotation.z = 0.15; g.add(head);
    } else if (type === 'sword') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.14), metal);
      blade.position.y = 0.35; g.add(blade);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), wood); g.add(guard);
    } else return null;
    g.rotation.x = Math.PI * 0.5; // point forward from the hand
    return g;
  }
  _syncEquip() {
    const eq = this.inv.equipped;
    const kind = eq && ITEMS[eq] ? (ITEMS[eq].tool || (ITEMS[eq].weapon ? 'sword' : null)) : null;
    if (kind === this._equipShown) return;
    this._equipShown = kind;
    if (this.actor && this.actor.setTool) { this.actor.setTool(kind); return; } // GLB hero holds the tool
    if (!this.parts || !this.parts.tool) return;
    const slot = this.parts.tool;
    while (slot.children.length) slot.remove(slot.children[0]);
    const m = kind ? this._toolMesh(kind) : null;
    if (m) slot.add(m);
  }

  _syncPlayer() { this.playerModel.position.set(this.player.x * S, 0, this.player.y * S); }

  _initMultiplayer() {
    this.mp = new Multiplayer({
      name: this.playerName,
      onJoin: (m) => this._addOther(m.id, m.name, m.x, m.y),
      onState: (m) => this._updateOther(m),
      onLeave: (m) => this._removeOther(m.id),
    });
  }
  _addOther(id, name, x, y) {
    if (this.others.has(id)) return;
    const actor = makeActor(this.charGltf, PALETTES.remote, { remote: true });
    const tag = makeNameTag(name || 'Wanderer');
    const remBaseY = actor.isGLB ? TARGET_HEIGHT + 0.62 : 2.4;
    tag.position.y = remBaseY;
    tag.userData.baseY = remBaseY;
    actor.group.add(tag);
    const cx = (W / 2) * TILE, cy = (H / 2) * TILE;
    actor.group.position.set((x || cx) * S, 0, (y || cy) * S);
    this.scene.add(actor.group);
    this.others.set(id, { actor, group: actor.group, tag, moving: false, tx: x || this.player.x, ty: y || this.player.y, angle: 0 });
  }
  _updateOther(m) {
    if (!this.others.has(m.id)) this._addOther(m.id, m.name, m.x, m.y);
    const o = this.others.get(m.id);
    o.tx = m.x; o.ty = m.y; o.angle = m.angle; o.moving = !!m.moving;
  }
  _removeOther(id) {
    const o = this.others.get(id);
    if (o) { this.scene.remove(o.group); this.others.delete(id); }
  }

  start() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this._frame(t)); }
  stop() { this.running = false; }

  _frame(t) {
    if (!this.running) return;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
    requestAnimationFrame((tt) => this._frame(tt));
  }

  dayPhase() { return (this.time % DAY_LEN) / DAY_LEN; }
  isNight() { const t = this.dayPhase(); return t > 0.55 && t < 0.92; }

  update(dt) {
    if (this.ui.modalOpen) { this._renderClock(); this._updateParticles(dt); this._billboardFaceY(); return; }
    const p = this.player;
    this.time += dt;

    if (this.input.down('KeyQ')) this.camAngle -= dt * 1.6;
    if (this.input.down('KeyE')) this.camAngle += dt * 1.6;

    // movement relative to the camera basis (correct left/right/forward)
    const ax = this.input.axis();
    p.moving = ax.len > 0.05;
    this.camera.updateMatrixWorld();
    const fwd = (this._f ||= new THREE.Vector3());
    this.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = (this._r ||= new THREE.Vector3());
    right.setFromMatrixColumn(this.camera.matrixWorld, 0); right.y = 0; right.normalize();
    const move = (this._m ||= new THREE.Vector3());
    move.set(0, 0, 0).addScaledVector(fwd, -ax.y).addScaledVector(right, ax.x);
    if (move.lengthSq() > 0) move.normalize();
    if (p.moving) {
      const sp = p.effectiveSpeed() * ax.len * dt;
      const nx = p.x + move.x * sp, ny = p.y + move.z * sp;
      if (!this._blocked(nx, p.y)) p.x = nx;
      if (!this._blocked(p.x, ny)) p.y = ny;
      p.x = Math.max(TILE, Math.min((W - 1) * TILE, p.x));
      p.y = Math.max(TILE, Math.min((H - 1) * TILE, p.y));
      this.playerModel.rotation.y = Math.atan2(move.x, move.z);
    }

    this.actor.update(dt, p.moving, p.swing);
    if (!this.actor.isGLB) {
      this.walkT = (this.walkT || 0) + dt * (p.moving ? 9 : 0);
      this.playerModel.position.y = p.moving ? Math.abs(Math.sin(this.walkT)) * 0.08 : Math.sin(performance.now() / 600) * 0.02;
    }
    this._syncEquip();

    p.swing = Math.max(0, p.swing - dt * 5);
    p.hurt = Math.max(0, p.hurt - dt);
    p.energy = Math.min(p.maxEnergy, p.energy + dt * 4);
    p.hunger = Math.max(0, p.hunger - dt * 1.2);
    if (p.hunger <= 0) p.damage(dt);

    if (this.input.justPressed('Space') || this.input.mouse.clicked || this.input.consumeTouchAction()) this._action();
    if (this.input.justPressed('KeyC')) this.ui.toggle('craft', this);
    if (this.input.justPressed('KeyI') || this.input.justPressed('Tab')) this.ui.toggle('inv', this);
    if (this.input.justPressed('Digit1')) this.ui.eatBread(this);

    this.world.update(dt, Date.now());
    this._updateWeather(dt);
    this._updateKingSlimeTimer(dt);
    this._updateFarms(dt);
    if (this.fishing) this._updateFishing(dt);
    for (const [id, sp] of this.resMeshes) {
      const r = this.world.resources.get(id);
      if (!r.depleted && !sp.visible) { sp.visible = true; sp.material.rotation = 0; sp.scale.set(...sp.userData.baseScale); }
      else if (r.depleted && sp.visible && !sp.userData.falling) sp.visible = false;
    }

    this._updateSlimes(dt);
    this._updateDrops(dt);
    this._updateParticles(dt);
    this._updateFalling(dt);
    this._updateOthers(dt);
    this._spawnSlimes();

    if (p.hp <= 0) return this._die();

    this._syncPlayer();
    this._updateCamera(dt);
    this._billboardFaceY();
    this._renderClock();
    this.ui.refreshLight(this);

    if (this.mp) this.mp.pushState(p.x, p.y, this.playerModel.rotation.y, p.moving, p.level);
  }

  _updateOthers(dt) {
    for (const o of this.others.values()) {
      o.group.position.x += (o.tx * S - o.group.position.x) * Math.min(1, dt * 10);
      o.group.position.z += (o.ty * S - o.group.position.z) * Math.min(1, dt * 10);
      // shortest-arc rotate
      let da = o.angle - o.group.rotation.y;
      while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      o.group.rotation.y += da * Math.min(1, dt * 10);
      o.actor.update(dt, o.moving, 0);
    }
  }

  // Dynamic nametag float — reads actual head bone position each frame so it
  // works regardless of whether the GLB scale normalisation succeeded.
  _billboardFaceY() {
    const bob = Math.sin(performance.now() / 900) * 0.08;
    if (this.nametag && this.actor) {
      const hy = this.actor.getHeadY ? this.actor.getHeadY() : 2.2;
      this.nametag.position.y = hy + 0.28 + bob;
    }
    for (const o of this.others.values()) {
      if (o.tag && o.actor) {
        const hy = o.actor.getHeadY ? o.actor.getHeadY() : 2.2;
        o.tag.position.y = hy + 0.28 + bob;
      }
    }
  }

  _updateCamera(dt) {
    const px = this.player.x * S, pz = this.player.y * S;
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const hgt = Math.sin(this.camPitch) * this.camDist;
    const cx = px - Math.sin(this.camAngle) * horiz;
    const cz = pz - Math.cos(this.camAngle) * horiz;
    const target = (this._ct ||= new THREE.Vector3());
    target.set(cx, hgt, cz);
    this.camera.position.lerp(target, Math.min(1, dt * 6));
    this.camera.lookAt(px, 1.3, pz);
    this.sun.position.set(px + 30, 60, pz + 20);
    this.sun.target.position.set(px, 0, pz);
    this.torch.position.set(px, 2.2, pz);
  }

  _renderClock() {
    const t = this.dayPhase();
    let dark = 0;
    if (t > 0.5) dark = Math.min(1, (t - 0.5) / 0.25);
    if (t > 0.75) dark = Math.max(0, 1 - (t - 0.75) / 0.25);
    const sky = new THREE.Color(0x9fdcff).lerp(new THREE.Color(0x0a1430), dark * 0.92);
    this.scene.background = sky; this.scene.fog.color = sky;
    this.sun.intensity = 1.6 * (1 - dark * 0.85);
    this.sun.color.setHex(dark > 0.4 ? 0x9fb4ff : 0xfff2d6);
    this.ambient.intensity = 0.7 * (1 - dark * 0.6);
    this.torch.intensity = dark * 2.4;
  }

  _blocked(x, y) {
    if (this.world.isWater(x, y)) return true;
    for (const r of this.world.resources.values()) {
      if (r.depleted || !r.solid) continue;
      if (Math.abs(x - r.x) < r.w * 0.3 && Math.abs(y - r.y) < r.h * 0.25) return true;
    }
    return false;
  }

  _nearestResource(range) {
    const p = this.player; let best = null, bd = range * range;
    for (const r of this.world.resources.values()) {
      if (r.depleted) continue;
      const d = (r.x - p.x) ** 2 + (r.y - p.y) ** 2;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  _nearestSlime(range) {
    const p = this.player; let best = null, bd = range * range;
    for (const s of this.slimes) { const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  _action() {
    const p = this.player; p.swing = 1;

    // cancel in-progress fishing
    if (this.fishing) { this._cancelFishing(); return; }

    // attack slimes (king slime has isKing=true)
    const s = this._nearestSlime(95);
    if (s) {
      const dmg = this.inv.weaponPower() + 1 + (p.skills?.warrior || 0);
      s.damage(dmg);
      this._chips(s.x, s.y, 1.2, s.isKing ? 0xffd700 : 0x9be36a, 6);
      if (s.dead) { s.isKing ? this._onKingSlimeDeath(s) : this._onSlimeDeath(s); }
      return;
    }

    // harvest grown farm
    const farmKey = this._nearGrownFarm(80);
    if (farmKey) { this._harvestFarm(farmKey); return; }

    // plant farm if seeds equipped
    if (this.inv.equipped === 'seeds' && this.inv.count('seeds') > 0) {
      const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
      const key = `f_${tx}_${ty}`;
      if (!this.world.farms.has(key) && !this.world.resources.has(`${tx}_${ty}`)) {
        this._plantFarm(tx, ty); return;
      }
    }

    // fish if near water (and not planting)
    if (this.world.nearWater(p.x, p.y) && this.inv.equipped !== 'seeds') {
      this._startFishing(); return;
    }

    // gather / mine resource
    const r = this._nearestResource(105);
    if (r) {
      const power = r.tool ? this.inv.toolPower(r.tool) : 1;
      r.hp -= power; r.shake = 1;
      const sp = this.resMeshes.get(r.id);
      if (r.type === 'tree') { if (sp) sp.material.rotation = (Math.random() - 0.5) * 0.12; this._chips(r.x, r.y, 2.6, 0x3f9d52, 4); this._chips(r.x, r.y, 1.4, 0x9a6a44, 3); }
      else { this._chips(r.x, r.y, 1.4, 0xb0b8c0, 6); }
      if (r.hp <= 0) this._harvest(r);
    }
  }

  _harvest(r) {
    r.depleted = true; r.respawnAt = Date.now() + RESPAWN_MS;
    const sp = this.resMeshes.get(r.id);
    if (r.type === 'tree' && sp) { sp.userData.falling = true; this.falling.push({ sp, t: 0, dir: Math.random() < 0.5 ? 1 : -1 }); }
    else if (sp) { sp.visible = false; this._chips(r.x, r.y, 2.2, 0xb0b8c0, 12); }
    const drops = rollDrops(r.type);
    const bonus = this.player.skills?.forager || 0;
    for (let i = 0; i < bonus && drops.length; i++) drops.push(drops[Math.floor(Math.random() * drops.length)]);
    for (const item of drops) this._spawnDrop(r.x, r.y, item);
    this.player.xpFor(r.maxHp);
    this.ui.refresh(this);
  }

  _updateFalling(dt) {
    const keep = [];
    for (const f of this.falling) {
      f.t += dt * 2.2;
      f.sp.material.rotation = f.dir * Math.min(1.4, f.t * 1.4);
      const k = Math.max(0, 1 - f.t);
      f.sp.scale.set(f.sp.userData.baseScale[0] * (0.6 + 0.4 * k), f.sp.userData.baseScale[1] * k, 1);
      if (f.t >= 1) { f.sp.visible = false; f.sp.userData.falling = false; } else keep.push(f);
    }
    this.falling = keep;
  }

  _onSlimeDeath(s) {
    this.slimes = this.slimes.filter((x) => x !== s);
    if (s.mesh) this.scene.remove(s.mesh);
    this._chips(s.x, s.y, 1.4, 0x67d089, 10);
    for (const item of rollDrops('slime')) this._spawnDrop(s.x, s.y, item);
    this.player.xpFor(8 * s.tier);
    this.ui.refresh(this);
  }

  _spawnDrop(px, py, item) {
    const sp = this._billboard(Assets.sprite(ITEMS[item].icon), 0.9, 0.9, false);
    sp.position.set(px * S + (Math.random() - 0.5) * 0.4, 0.6, py * S + (Math.random() - 0.5) * 0.4);
    this.scene.add(sp);
    this.drops.push({ item, sp, x: px, y: py, born: performance.now() });
  }
  _updateDrops(dt) {
    const p = this.player; const keep = [];
    for (const d of this.drops) {
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < 130) { d.x += (p.x - d.x) * Math.min(1, dt * 6); d.y += (p.y - d.y) * Math.min(1, dt * 6); }
      d.sp.position.set(d.x * S, 0.6 + Math.sin(performance.now() / 250 + d.born) * 0.12, d.y * S);
      if (dist < 28) { this.inv.add(d.item, 1); this.ui.refresh(this); this.ui.toast('+1 ' + ITEMS[d.item].name); this.scene.remove(d.sp); }
      else keep.push(d);
    }
    this.drops = keep;
  }

  _chips(px, py, hVel, color, n) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this._chipGeo, m);
      mesh.position.set(px * S, 1.0, py * S);
      this.scene.add(mesh);
      const a = Math.random() * 7;
      this.particles.push({ mesh, vx: Math.cos(a) * 2, vy: hVel + Math.random() * 1.5, vz: Math.sin(a) * 2, life: 0.7, rot: (Math.random() - 0.5) * 12 });
    }
  }
  _updateParticles(dt) {
    const keep = [];
    for (const pt of this.particles) {
      pt.vy -= 9 * dt;
      pt.mesh.position.x += pt.vx * dt; pt.mesh.position.y += pt.vy * dt; pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.rot * dt; pt.mesh.rotation.y += pt.rot * dt;
      pt.life -= dt;
      if (pt.life <= 0 || pt.mesh.position.y < 0) this.scene.remove(pt.mesh); else keep.push(pt);
    }
    this.particles = keep;
  }

  _updateSlimes(dt) {
    for (const s of this.slimes) {
      const dmg = s.update(dt, this.player);
      if (dmg > 0) this.player.damage(dmg);
      if (this.world.isWater(s.x, s.y)) { s.x -= s.vx * dt * 2; s.y -= s.vy * dt * 2; }
      const hop = Math.abs(Math.sin(performance.now() / 160 + s.id)) * 0.5;
      const yBase = s.isKing ? 2.1 : 0.4;
      s.mesh.position.set(s.x * S, yBase + hop, s.y * S);
      s.mesh.scale.y = 0.8 + (1 - hop) * 0.2;
      s.mesh.material.emissive.setHex(s.hurt > 0 ? 0x661111 : 0x000000);
    }
  }
  _spawnSlimes() {
    const stormy = this.weather === 'storm';
    const cap = this.isNight() ? (stormy ? 20 : 14) : (stormy ? 12 : 6);
    if (this.slimes.length >= cap || this.time - this.lastSpawn < (this.isNight() ? 1.5 : 4)) return;
    this.lastSpawn = this.time;
    const p = this.player, a = Math.random() * 7, d = 420 + Math.random() * 160;
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (x < TILE || y < TILE || x > W * TILE || y > H * TILE || this.world.isWater(x, y)) return;
    const tier = this.isNight() ? 1 + (Math.random() < 0.4 ? 1 : 0) : 1;
    const s = new Slime(x, y, tier);
    const sz = 0.7 + tier * 0.18;
    s.mesh = new THREE.Mesh(new THREE.SphereGeometry(sz, 18, 14), new THREE.MeshLambertMaterial({ color: tier > 1 ? 0x46c46a : 0x67d089 }));
    s.mesh.castShadow = true; s.mesh.scale.y = 0.85;
    this.scene.add(s.mesh); this.slimes.push(s);
  }

  _die() { this.running = false; this.ui.gameOver(this); }

  // ---- Rain system ----
  _initRain() {
    const N = 800;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.rainPoints = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xaaaacc, size: 0.07, transparent: true, opacity: 0.55 }));
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  _updateWeather(dt) {
    this.weatherT += dt;
    const phase = this.weatherT % 300; // 5-min cycle
    const prev = this.weather;
    if (phase < 120) this.weather = 'clear';
    else if (phase < 240) this.weather = 'rain';
    else this.weather = 'storm';
    const raining = this.weather !== 'clear';
    if (this.rainPoints) this.rainPoints.visible = raining;
    if (raining && this.rainPoints) {
      const px = this.player.x * S, pz = this.player.y * S;
      const attr = this.rainPoints.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        attr.setY(i, attr.getY(i) - dt * 18);
        if (attr.getY(i) < 0) {
          attr.setX(i, px + (Math.random() - 0.5) * 40);
          attr.setY(i, 18 + Math.random() * 5);
          attr.setZ(i, pz + (Math.random() - 0.5) * 40);
        }
      }
      attr.needsUpdate = true;
    }
    if (prev !== this.weather) this.ui.updateWeather(this.weather);
  }

  // ---- King Slime Boss ----
  _updateKingSlimeTimer(dt) {
    if (this.kingSlime && !this.kingSlime.dead) return;
    this.kingTimer -= dt;
    const firstTrigger = this.player.level >= 5 && !this.kingSlime;
    if (this.kingTimer <= 0 || firstTrigger) { this._spawnKingSlime(); this.kingTimer = 300; }
  }

  _spawnKingSlime() {
    if (this.kingSlime && !this.kingSlime.dead) return;
    const p = this.player;
    const a = Math.random() * Math.PI * 2;
    const x = p.x + Math.cos(a) * 600, y = p.y + Math.sin(a) * 600;
    if (x < TILE || y < TILE || x > W * TILE || y > H * TILE || this.world.isWater(x, y)) return;
    const ks = new KingSlime(x, y);
    ks.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 20, 16),
      new THREE.MeshLambertMaterial({ color: 0xffd700, emissive: new THREE.Color(0x221100) })
    );
    ks.mesh.castShadow = true; ks.mesh.scale.y = 0.85;
    this.scene.add(ks.mesh);
    this.slimes.push(ks);
    this.kingSlime = ks;
    this.ui.bossAlert('⚠️ King Slime appeared!');
  }

  _onKingSlimeDeath(s) {
    this.slimes = this.slimes.filter((x) => x !== s);
    if (s.mesh) this.scene.remove(s.mesh);
    this._chips(s.x, s.y, 2.6, 0xffd700, 20);
    for (const item of rollDrops('king_slime')) this._spawnDrop(s.x, s.y, item);
    this.player.xpFor(80);
    this.kingSlime = null;
    this.kingTimer = 300;
    this.ui.bossAlert('👑 King Slime defeated!');
    this.ui.toast('King Slime defeated! +80 XP 👑');
    this.ui.refresh(this);
  }

  // ---- Fishing ----
  _startFishing() {
    this.fishing = { t: 0, duration: 3 };
    this.ui.showFishing();
  }
  _updateFishing(dt) {
    this.fishing.t += dt;
    this.ui.updateFishing(this.fishing.t / this.fishing.duration);
    if (this.fishing.t >= this.fishing.duration) this._catchFish();
  }
  _cancelFishing() { this.fishing = null; this.ui.hideFishing(); }
  _catchFish() {
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this._spawnDrop(this.player.x, this.player.y, 'fish');
    this.fishing = null;
    this.ui.hideFishing();
    this.player.xpFor(12);
    this.ui.toast(`Caught ${n} fish! 🎣`);
    this.ui.refresh(this);
  }

  // ---- Farming ----
  _nearGrownFarm(range) {
    const p = this.player; const now = Date.now();
    for (const [key, farm] of this.world.farms) {
      const fx = (farm.tx + 0.5) * TILE, fy = (farm.ty + 0.5) * TILE;
      if (Math.hypot(fx - p.x, fy - p.y) < range && this.world.isFarmGrown(key, now)) return key;
    }
    return null;
  }

  _plantFarm(tx, ty) {
    const key = this.world.plantFarm(tx, ty);
    const sp = this._billboard(Assets.sprite('bush'), 0.9, 0.7);
    sp.position.set((tx + 0.5) * TILE * S, 0, (ty + 0.5) * TILE * S);
    sp.material.transparent = true; sp.material.opacity = 0.5;
    this.scene.add(sp);
    this.farmMeshes.set(key, sp);
    this.inv.remove('seeds', 1);
    this.ui.toast('Seeds planted! 🌱 Ready in 45s');
    this.ui.refresh(this);
  }

  _updateFarms(dt) {
    const now = Date.now();
    for (const [key, farm] of this.world.farms) {
      const sp = this.farmMeshes.get(key);
      if (!sp) continue;
      if (this.world.isFarmGrown(key, now)) {
        sp.material.opacity = 1;
        sp.scale.set(1.5, 1.5, 1.5);
      } else {
        const prog = Math.min(1, (now - farm.plantedAt) / 45000);
        sp.material.opacity = 0.45 + prog * 0.55;
      }
    }
  }

  _harvestFarm(key) {
    const farm = this.world.farms.get(key);
    if (!farm) return;
    const drops = rollDrops('farm');
    const bonus = this.player.skills?.forager || 0;
    for (let i = 0; i < bonus; i++) drops.push('berry');
    for (const item of drops) this._spawnDrop((farm.tx + 0.5) * TILE, (farm.ty + 0.5) * TILE, item);
    this.world.harvestFarm(key);
    const sp = this.farmMeshes.get(key);
    if (sp) { this.scene.remove(sp); this.farmMeshes.delete(key); }
    this.player.xpFor(15);
    this.ui.toast('Harvested! 🫐 +XP');
    this.ui.refresh(this);
  }

  serialize() {
    return {
      seed: this.seed, time: this.time,
      player: this.player.save(), inventory: this.inv.save(),
      resources: this.world.saveResources(),
      score: this.player.score, level: this.player.level,
    };
  }
}
