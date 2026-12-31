import * as THREE from 'three';
import { PhysicsWorld, BOND_TYPES } from '../physics/PhysicsWorld.js';
import { VoxelCluster, allocId } from '../physics/VoxelCluster.js';
import { SceneView } from '../render/SceneView.js';
import { Rules, INSTRUMENTS, RULE_CITATIONS } from './Rules.js';
import { LEVELS } from './Levels.js';
import { HUD } from './HUD.js';
import { Audio } from './Audio.js';
import { Music } from './Music.js';

const BOND_ORDER = Object.keys(BOND_TYPES);

export class Game {
  constructor(canvas) {
    this.view = new SceneView(canvas);
    this.audio = new Audio();
    this.music = new Music();
    this.physics = null;
    this.rules = null;
    this.level = null;
    this.levelIndex = 0;
    this.clusters = [];
    this.anchors = [];
    this.terrain = [];
    this.instrument = 'lumen';
    this.bondType = '+';
    this.held = null;
    this.bondFirst = null;
    this.grabHeight = 2.0;
    this.globalFreeze = false;
    this.invert = false;
    this.beamWidth = 0.34;
    this.started = false;
    this.solved = false;
    this.scanOn = false;
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerMoved = false;
    this.downAt = 0;
    this.downXY = [0, 0];
    this.orbit = { az: 0.68, pol: 0.95, dist: 18, target: new THREE.Vector3(0, 1.5, 0) };
    this.keys = new Set();
    this.history = [];
    this.raycaster = new THREE.Raycaster();
    this.hud = new HUD({
      start: (i) => this.start(i),
      reset: () => this.loadLevel(this.levelIndex),
      next: () => this.loadLevel((this.levelIndex + 1) % LEVELS.length),
      instrument: (id) => this.setInstrument(id),
      bond: (sym) => this.setBond(sym),
      music: () => this.music.toggleMute(),
    });
    this.music.onState = (state) => this.hud.setMusic(state);
    this.music._emit();
    this._bindInput();
    this._bindVR();
    this.clock = new THREE.Clock();
    this.fps = 60;
    this.lastStatus = null;
  }

  async init() {
    this.physics = await PhysicsWorld.create();
    this.hud.setLevel(LEVELS[0], 0, this.physics.backend);
    this.hud.setInstrument('lumen');
    this.hud.setBond('+');
    this.loadLevel(0, false);
    this.view.renderer.setAnimationLoop(() => this.tick());
  }

  start(index) {
    this.audio.ensure();
    this.music.unlock();
    this.started = true;
    this.hud.showOverlay(false);
    this.loadLevel(index);
  }

  loadLevel(index, announce = true) {
    this.levelIndex = index;
    this.level = LEVELS[index];
    this.solved = false;
    this.held = null;
    this.bondFirst = null;
    this.invert = false;
    this.globalFreeze = false;
    this.scanOn = false;
    if (this.physics) this.physics.destroy();
    this.physics = this._freshPhysics();
    this.rules = new Rules(this.level);
    this.clusters = [];
    this.history = [];
    this.anchors = this.level.anchors.map(a => ({ ...a }));
    this.terrain = [];

    const specs = [...this.level.terrain, ...this.level.clusters];
    for (const spec of specs) {
      const c = new VoxelCluster(spec.id, spec.cells, spec.opts);
      c.bonds = [];
      this.physics.addCluster(c, { ...spec.pos }, spec.opts.rotation);
      c.spawnPos = { ...spec.pos };
      this.clusters.push(c);
      if (spec.opts.static) this.terrain.push({ pos: { ...spec.pos }, radius: c.radius });
    }
    for (const [aId, bId, type] of (this.level.bonds || [])) {
      const a = this.clusters.find(c => c.id === aId);
      const b = this.clusters.find(c => c.id === bId);
      if (a && b) this.physics.setBond(a, b, type);
    }
    this.view.loadLevel(this.level, this.clusters);
    this.orbit.target.set(...this.level.camera.target);
    this.orbit.dist = Math.hypot(...this.level.camera.pos.map((v, i) => v - this.level.camera.target[i])) * 0.78;
    this.orbit.az = Math.atan2(this.level.camera.pos[0] - this.level.camera.target[0], this.level.camera.pos[2] - this.level.camera.target[2]);
    this.orbit.pol = Math.acos((this.level.camera.pos[1] - this.level.camera.target[1]) / this.orbit.dist);

    this.hud.setLevel(this.level, index, this.physics.backend);
    this.hud.setTools(this.level.tools);
    if (!this.level.tools?.includes(this.instrument)) this.instrument = this.level.tools?.[0] || 'lumen';
    this.hud.setInstrument(this.instrument);
    this.hud.showResult(false);
    if (announce) this.hud.toast(`${this.level.name} — ${this.level.hint}`, 4800);
  }

  _freshPhysics() {
    // PhysicsWorld.create() is async; reuse the constructor synchronously via cached module
    return PhysicsWorld.createSync(this._b3);
  }

  setInstrument(id) {
    if (this.level?.tools && !this.level.tools.includes(id)) {
      this.hud.toast(`${id.toUpperCase()} unlocks in a later survey`, 1500);
      return;
    }
    this.instrument = id;
    this.bondFirst = null;
    if (id === 'scan') this.scanOn = !this.scanOn;
    this.hud.setInstrument(id);
    const inst = INSTRUMENTS.find(i => i.id === id);
    if (inst && this.started) this.hud.toast(`${inst.name} · ${inst.desc}`, 2800);
    this.audio.click();
  }

  setBond(sym) {
    if (!BOND_TYPES[sym]) return;
    this.bondType = sym;
    this.hud.setBond(sym);
    if (this.instrument !== 'bond') this.setInstrument('bond');
    this.hud.toast(`${sym} ${BOND_TYPES[sym].name} · ${BOND_TYPES[sym].desc} · ${BOND_TYPES[sym].cost} BITS`, 2600);
    this.audio.click();
  }

  // ─────────────────────────────── input ───────────────────────────────
  _bindInput() {
    const canvas = this.view.canvas;
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      this.audio.ensure();
      if (!this.started) return;
      canvas.setPointerCapture(e.pointerId);
      this.downAt = performance.now();
      this.downXY = [e.clientX, e.clientY];
      if (e.button === 2) this.dragging = true;
      if (e.button === 0) {
        this.firing = true;
        this.pressXY = [e.clientX, e.clientY];
        this.pressMoved = false;
        this._updatePointer(e);
      }
    });
    canvas.addEventListener('pointermove', e => {
      this._updatePointer(e);
      if (this.firing && this.pressXY && Math.hypot(e.clientX - this.pressXY[0], e.clientY - this.pressXY[1]) > 12) this.pressMoved = true;
      if (this.dragging) {
        const dx = e.clientX - this.downXY[0], dy = e.clientY - this.downXY[1];
        this.downXY = [e.clientX, e.clientY];
        this.orbit.az -= dx * 0.006;
        this.orbit.pol = Math.max(0.2, Math.min(1.52, this.orbit.pol - dy * 0.006));
      }
    });
    canvas.addEventListener('pointerup', e => {
      if (e.button === 2) this.dragging = false;
      if (e.button === 0) {
        const quick = !this.pressMoved;
        this.firing = false;
        if (quick && this.started && !this.solved) this._activate(e);
      }
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.shiftKey) this.orbit.dist = Math.max(7, Math.min(34, this.orbit.dist + e.deltaY * 0.012));
      else this.beamWidth = Math.max(0.09, Math.min(0.55, this.beamWidth - e.deltaY * 0.00035));
    }, { passive: false });

    window.addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'KeyM') this.music.toggleMute();
      if (e.code === 'Tab') { e.preventDefault(); this.setInstrument('scan'); }
      if (e.code === 'Space') {
        e.preventDefault();
        this.globalFreeze = !this.globalFreeze;
        this.hud.toast(this.globalFreeze ? 'GLOBAL HOLD · all clocks stopped' : 'CLOCKS RESUMED · local time active', 1600);
      }
      if (e.code === 'KeyZ') this.undo();
      if (e.code === 'KeyR') this.loadLevel(this.levelIndex);
      if (e.code === 'KeyN') this.loadLevel((this.levelIndex + 1) % LEVELS.length);
      if (e.code === 'KeyB') this.setBond(BOND_ORDER[(BOND_ORDER.indexOf(this.bondType) + 1) % BOND_ORDER.length]);
      if (e.code === 'KeyF') this._pulse();
      if (e.code === 'KeyG') this._grabAction();
      if (e.code >= 'Digit1' && e.code <= 'Digit6') this.setInstrument(INSTRUMENTS[Number(e.code.slice(5)) - 1].id);
      if (e.code === 'KeyQ') this.grabHeight += 0.25;
      if (e.code === 'KeyE') this.grabHeight = Math.max(0.2, this.grabHeight - 0.25);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
  }

  _updatePointer(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    this.pointerMoved = true;
  }

  _pointerRay() {
    if (this.view.renderer.xr.isPresenting && this.xrControllers?.[0]) {
      // In VR, aim from the right controller (-Z forward), never the stale desktop mouse.
      const origin = new THREE.Vector3();
      this.xrControllers[0].getWorldPosition(origin);
      const dir = new THREE.Vector3();
      this.xrControllers[0].getWorldDirection(dir);
      return { origin, dir: dir.negate().normalize() };
    }
    this.raycaster.setFromCamera(this.pointerMoved ? this.pointer : new THREE.Vector2(0, 0), this.view.camera);
    return { origin: this.raycaster.ray.origin.clone(), dir: this.raycaster.ray.direction.clone() };
  }

  _pickCluster() {
    const ray = this._pointerRay();
    let best = null;
    for (const c of this.clusters) {
      if (c.removed || c.kind === 'anchor') continue;
      const p = new THREE.Vector3(c.state.pos.x, c.state.pos.y, c.state.pos.z);
      const dist = ray.dir.dot(p.clone().sub(ray.origin));
      if (dist < 0.2) continue;
      const closest = ray.origin.clone().addScaledVector(ray.dir, dist);
      const d = closest.distanceTo(p);
      if (d > c.radius + 0.35) continue;
      // Prefer the cluster whose centre is most centred under the cursor
      // (normalised by its own radius), then break ties by depth.
      const score = d / (c.radius + 0.15) + dist * 0.002;
      if (!best || score < best.score) best = { cluster: c, point: closest, dist, score };
    }
    return best;
  }

  _activate(e) {
    switch (this.instrument) {
      case 'grab': this._grabAction(); break;
      case 'bond': this._bondAction(); break;
      case 'pulse': this._pulse(); break;
      case 'scan': this._scanAction(); break;
      case 'phase':
        this.invert = !this.invert;
        this.hud.toast(this.invert ? 'PHASE INVERTED · time moves in shadow (Fig 14)' : 'PHASE NORMAL · time moves in light', 2200);
        this.audio.click();
        break;
      default: break;
    }
  }

  /** Cheap iteration: snapshot state before each mutating ACTION / BITS spend. */
  _snapshot() {
    const snap = {
      clusters: this.clusters.filter(c => !c.removed).map(c => ({
        id: c.id, pos: { ...c.state.pos }, rot: { ...c.state.rot },
        vel: { ...c.state.vel }, ang: { ...c.state.ang },
        stress: c.stress, stale: c.stale,
      })),
      bonds: this.physics.bonds.map(b => [b.a.id, b.b.id, b.type]),
      bits: this.rules.bits, actions: this.rules.actions,
      bitsSpent: this.rules.bitsSpent, actionsSpent: this.rules.actionsSpent,
      imported: [...this.rules.importedAtoms],
    };
    this.history.push(snap);
    if (this.history.length > 24) this.history.shift();
  }

  undo() {
    const snap = this.history.pop();
    if (!snap) { this.hud.toast('Nothing to undo', 1200); return; }
    const byId = new Map(this.clusters.map(c => [c.id, c]));
    for (const s of snap.clusters) {
      const c = byId.get(s.id);
      if (!c) continue;
      this.physics.teleport(c, s.pos, s.rot);
      c.state.vel = { ...s.vel }; c.state.ang = { ...s.ang };
      c.stress = s.stress; c.stale = s.stale;
    }
    for (const b of [...this.physics.bonds]) this.physics.removeBond(b);
    for (const [aId, bId, type] of snap.bonds) {
      const a = byId.get(aId), b = byId.get(bId);
      if (a && b) this.physics.setBond(a, b, type);
    }
    this.rules.bits = snap.bits; this.rules.actions = snap.actions;
    this.rules.bitsSpent = snap.bitsSpent; this.rules.actionsSpent = snap.actionsSpent;
    this.rules.importedAtoms = new Set(snap.imported);
    this.held = null; this.bondFirst = null;
    this.view.ghost.visible = false;
    this.hud.toast('UNDO · restored before last spend', 1600);
    this.audio.click();
  }

  /** Where a held cluster will land: snap to import target if aimed near it, else plane at grabHeight. */
  _placementPoint() {
    const target = this.held?.kind === 'import' ? this.level.importTarget : null;
    if (target) {
      const cam = this.view.camera;
      const v = new THREE.Vector3(target.x, target.y, target.z).project(cam);
      const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const px = (this.pointer.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-this.pointer.y * 0.5 + 0.5) * window.innerHeight;
      if (Math.hypot(sx - px, sy - py) < 140) return { x: target.x, y: target.y, z: target.z, snapped: true };
    }
    const ray = this._pointerRay();
    const dy = ray.dir.y;
    if (Math.abs(dy) < 0.02) return { x: ray.origin.x + ray.dir.x * 8, y: this.grabHeight, z: ray.origin.z + ray.dir.z * 8 };
    const t = (this.grabHeight - ray.origin.y) / dy;
    if (t <= 0) return { x: ray.origin.x + ray.dir.x * 8, y: this.grabHeight, z: ray.origin.z + ray.dir.z * 8 };
    return { x: ray.origin.x + ray.dir.x * t, y: this.grabHeight, z: ray.origin.z + ray.dir.z * t };
  }

  _grabAction() {
    if (this.held) {
      // place held cluster at current ghost position
      this._snapshot();
      const p = this._placementPoint();
      this.physics.teleport(this.held, { x: p.x, y: p.y, z: p.z });
      const isImport = this.held.kind === 'import';
      if (isImport && this.level.importTarget) {
        const t = this.level.importTarget;
        if (Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) < 1.6) {
          this.physics.teleport(this.held, { ...t });
          if (!this.rules.importedAtoms.has(this.held.atom)) {
            this.rules.importedAtoms.add(this.held.atom);
            this.rules.spend('bits', 10);
            this.hud.toast(`IMPORT ADMITTED · ${this.held.atom} expands atoms(Γ) — ${RULE_CITATIONS.import}`, 3600);
            this.audio.import();
          }
        }
      }
      if (this.rules.spend('actions', 1)) this.hud.toast(`${this.held.id} placed · 1 ACTION spent`, 1400);
      this.held = null;
      this.view.ghost.visible = false;
      this.audio.click();
      return;
    }
    const hit = this._pickCluster();
    if (!hit || hit.cluster.static || hit.cluster.kind === 'anchor') {
      this.hud.toast('IMPORT: point at a movable cluster or external atom', 1800);
      return;
    }
    this.held = hit.cluster;
    this.grabHeight = hit.cluster.state.pos.y;
    this.view.ghost.scale.set(hit.cluster.radius * 1.6, hit.cluster.radius * 1.6, hit.cluster.radius * 1.6);
    this.view.ghost.visible = true;
    this.rules.touchSlot(hit.cluster, 'grab');
    this.hud.toast(`Holding ${hit.cluster.id} · Q/E height · click to place`, 2000);
    this.audio.click();
  }

  _bondAction() {
    this._snapshot();
    const hit = this._pickCluster();
    if (!hit) return;
    const c = hit.cluster;
    if (this.bondType === '−') {
      let count = 0;
      for (const b of [...this.physics.bonds]) {
        if (b.a === c || b.b === c) { this.physics.removeBond(b); count++; }
      }
      if (count) { this.rules.spend('bits', 1); this.hud.toast(`SEVERED ${count} bond(s) · ${RULE_CITATIONS.bond}`, 2200); this.audio.fracture(); }
      else this.hud.toast('No bonds on that cluster', 1400);
      return;
    }
    if (!this.bondFirst) {
      this.bondFirst = c;
      this.rules.touchSlot(c, 'bond');
      this.hud.toast(`Bond source: ${c.id} · now click a second cluster (${this.bondType} ${BOND_TYPES[this.bondType].name})`, 2200);
      this.audio.click();
      return;
    }
    if (this.bondFirst === c) { this.bondFirst = null; return; }
    const a = this.bondFirst;
    const d = Math.hypot(a.state.pos.x - c.state.pos.x, a.state.pos.y - c.state.pos.y, a.state.pos.z - c.state.pos.z);
    if (d > 7.5) {
      this.hud.toast(`Seam too wide (${d.toFixed(1)}m) — move clusters closer with IMPORT`, 2200);
      this.bondFirst = null;
      return;
    }
    const def = BOND_TYPES[this.bondType];
    if (!this.rules.spend('bits', def.cost)) {
      this.hud.toast(`Not enough BITS for ${this.bondType} (${def.cost} required)`, 1800);
      this.bondFirst = null;
      return;
    }
    this.physics.setBond(a, c, this.bondType);
    this.rules.touchSlot(c, 'bond');
    this.bondFirst = null;
    this.hud.toast(`BONDED ${a.id} ${this.bondType} ${c.id} · ${def.desc} · ${RULE_CITATIONS.bond}`, 3200);
    this.audio.bond(this.bondType);
  }

  _pulse() {
    if (!this.started || this.solved) return;
    this._snapshot();
    if (!this.rules.spend('actions', 1)) { this.hud.toast('No ACTIONS left', 1400); return; }
    const ray = this._pointerRay();
    const hit = this._pickCluster();
    const point = hit ? hit.point : ray.origin.clone().addScaledVector(ray.dir, 9);
    const power = this.level.sandbox ? 22 : 9;
    const radius = this.level.sandbox ? 3.4 : 2.2;
    this.physics.explode({ x: point.x, y: point.y, z: point.z }, radius, power);
    // Custom solver: extra impulse + stress fracture on illuminated clusters
    for (const c of this.clusters) {
      if (c.static || c.removed) continue;
      const d = Math.hypot(c.state.pos.x - point.x, c.state.pos.y - point.y, c.state.pos.z - point.z);
      if (d < radius + 0.4 && c.lit > 0.05) {
        const f = (1 - d / (radius + 0.4)) * (this.level.sandbox ? 24 : 8) * c.lit;
        const nx = (c.state.pos.x - point.x) / (d || 1);
        const ny = (c.state.pos.y - point.y) / (d || 1) + 0.45;
        const nz = (c.state.pos.z - point.z) / (d || 1);
        this.physics.impulse(c, { x: nx * f, y: ny * f, z: nz * f });
        c.stress += f * 0.9;
      }
    }
    this.audio.pulse();
    this.hud.setBeam(true);
    setTimeout(() => this.hud.setBeam(false), 120);
    this._checkFractures();
  }

  _scanAction() {
    const hit = this._pickCluster();
    if (hit) {
      hit.cluster.stale = 0; // fresh ground check (Fig 7: refresh the channel)
      this.hud.toast(`READ ${hit.cluster.id} · channel refreshed · ${this.rules.firstBrokenLink}`, 3200);
    } else this.hud.toast(`SCAN · ${RULE_CITATIONS.readings} · ${this.rules.firstBrokenLink}`, 3200);
    this.audio.click();
  }

  _checkFractures() {
    let fractured = false;
    for (const c of [...this.clusters]) {
      if (c.static || c.removed || c.kind === 'courier') continue;
      if (c.stress < c.strength) continue;
      const parts = c.components();
      if (parts.length < 2) { c.stress *= 0.5; continue; }
      if (this.clusters.length + parts.length > 150) { c.stress *= 0.4; continue; }
      this.physics.removeCluster(c);
      c.removed = true;
      const vel = c.state.vel;
      for (let i = 0; i < parts.length; i++) {
        const nc = new VoxelCluster(allocId('frag'), parts[i], { material: c.materialKey, atom: c.atom, kind: 'voxel' });
        nc.stress = c.strength * 0.3;
        nc.lit = c.lit; nc.timeScale = c.timeScale;
        this.physics.addCluster(nc, {
          x: c.state.pos.x + (Math.random() - 0.5) * 0.12,
          y: c.state.pos.y + (Math.random() - 0.5) * 0.12,
          z: c.state.pos.z + (Math.random() - 0.5) * 0.12,
        });
        nc.state.vel = { ...vel };
        this.clusters.push(nc);
      }
      fractured = true;
    }
    if (fractured) {
      this.view.loadLevel(this.level, this.clusters);
      this.audio.fracture();
    }
  }

  // ─────────────────────────────── WebXR ───────────────────────────────
  _bindVR() {
    const btn = document.getElementById('vr-btn');
    const xr = this.view.renderer.xr;
    if (navigator.xr?.isSessionSupported) {
      navigator.xr.isSessionSupported('immersive-vr').then(ok => {
        if (!ok) btn.textContent = 'VR: DESKTOP ONLY';
      }).catch(() => { btn.textContent = 'VR: UNAVAILABLE'; });
    } else btn.textContent = 'VR: UNAVAILABLE';

    btn.addEventListener('click', async () => {
      if (!navigator.xr) return;
      try {
        if (xr.isPresenting) { await xr.getSession().end(); return; }
        const session = await navigator.xr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'bounded-floor', 'dom-overlay'],
          domOverlay: { root: document.body },
        });
        await xr.setSession(session);
        btn.textContent = 'EXIT VR';
        session.addEventListener('end', () => { btn.textContent = 'ENTER VR'; });
      } catch (err) { this.hud.toast('VR session unavailable on this device', 2200); }
    });

    // Controller 0 = right hand Lumen, Controller 1 = left hand grab / tools
    const c0 = xr.getController(0);
    const c1 = xr.getController(1);
    this.view.scene.add(c0, c1);
    const torch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xd9ad66, metalness: 0.8, roughness: 0.3 })
    );
    torch.rotation.x = Math.PI / 2;
    c0.add(torch);
    this.xrTrigger = false;
    c0.addEventListener('selectstart', () => { this.xrTrigger = true; this.audio.ensure(); this.music.unlock(); });
    c0.addEventListener('selectend', () => { this.xrTrigger = false; });
    c1.addEventListener('selectstart', () => this._xrGrabOrUse());
    c1.addEventListener('squeezestart', () => this._pulse());
    c1.addEventListener('thumbstickmoved', e => {
      if (Math.abs(e.y) > 0.7) {
        const i = INSTRUMENTS.findIndex(x => x.id === this.instrument);
        this.setInstrument(INSTRUMENTS[(i + (e.y < 0 ? 1 : INSTRUMENTS.length - 1)) % INSTRUMENTS.length].id);
      }
    });
    this.xrControllers = [c0, c1];
  }

  _xrGrabOrUse() {
    if (this.instrument === 'grab') this._grabAction();
    else if (this.instrument === 'bond') this._bondAction();
    else if (this.instrument === 'pulse') this._pulse();
    else this.setInstrument(INSTRUMENTS[(INSTRUMENTS.findIndex(x => x.id === this.instrument) + 1) % INSTRUMENTS.length].id);
  }

  // ─────────────────────────────── main loop ───────────────────────────────
  tick() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    this.fps = this.fps * 0.9 + (1 / Math.max(0.001, dt)) * 0.1;

    // Camera orbit (disabled during XR)
    if (!this.view.renderer.xr.isPresenting) {
      const target = this.orbit.target;
      if (this.keys.has('KeyW')) target.z -= dt * 5;
      if (this.keys.has('KeyS')) target.z += dt * 5;
      if (this.keys.has('KeyA')) target.x -= dt * 5;
      if (this.keys.has('KeyD')) target.x += dt * 5;
      this.view.camera.position.set(
        target.x + Math.sin(this.orbit.az) * Math.sin(this.orbit.pol) * this.orbit.dist,
        target.y + Math.cos(this.orbit.pol) * this.orbit.dist,
        target.z + Math.cos(this.orbit.az) * Math.sin(this.orbit.pol) * this.orbit.dist
      );
      this.view.camera.lookAt(target);
    }

    // Beam origin & direction (desktop = camera + handheld offset; XR = right controller)
    let origin, dir;
    if (this.view.renderer.xr.isPresenting && this.xrControllers[0]) {
      const c = this.xrControllers[0];
      c.getWorldPosition(origin = new THREE.Vector3());
      c.getWorldDirection(dir = new THREE.Vector3());
      dir.negate(); // controller -Z is forward; getWorldDirection returns +Z in Three.js
    } else {
      const ray = this._pointerRay();
      origin = ray.origin.clone().add(new THREE.Vector3(0.28, -0.22, 0));
      dir = ray.dir.clone();
    }
    // Lumen tool keeps the flashlight on while aiming (no held button needed);
    // other instruments shine while the mouse/trigger is held.
    // Quick clicks (bond/import/scan) must not wake the world; a sustained hold shines.
    const held = this.firing && this.pressMoved;
    const beamOn = !this.globalFreeze && (held || this.xrTrigger || this.instrument === 'lumen');
    this.view.setBeam(origin, dir, this.beamWidth, beamOn);
    this.audio.beam(beamOn);
    this.hud.setBeam(beamOn);

    // Custom local-time solver: compute λ per cluster from beam exposure
    const picked = this._pickCluster();
    if (beamOn) this.view.updateBeamHit(picked ? picked.point : null);
    else this.view.updateBeamHit(null);

    for (const c of this.clusters) {
      if (c.removed || c.static || c.kind === 'anchor') { c.lit = 0; c.timeScale = 0; continue; }
      if (this.held === c) { c.timeScale = 0; c.lit = 0; continue; }
      let e = 0;
      const samples = [{ x: c.state.pos.x, y: c.state.pos.y, z: c.state.pos.z }];
      for (const b of c.boxes.slice(0, 5)) {
        samples.push({
          x: c.state.pos.x + (b.cx - c.centroid.x) * 0.5,
          y: c.state.pos.y + (b.cy - c.centroid.y) * 0.5,
          z: c.state.pos.z + (b.cz - c.centroid.z) * 0.5,
        });
      }
      for (const s of samples) e = Math.max(e, this.view.exposureAt(s, this.invert, this.globalFreeze));
      if (picked?.cluster === c && beamOn) e = Math.max(e, 0.92);
      // Warm afterglow: recently lit matter keeps a fraction of its clock briefly,
      // so sweeping the beam feels continuous instead of stuttering at the edge.
      c.glow = this.globalFreeze ? 0 : Math.max(e, (c.glow || 0) - dt * 1.1);
      // Hysteresis prevents flicker at the beam edge
      c.timeScale = c.timeScale * 0.55 + Math.max(e, c.glow * 0.65) * 0.45;
      c.lit = c.timeScale;
    }

    if (this.started) {
      this.physics.step(dt);
      this._checkFractures();
    }

    // Ghost preview for grabbed cluster
    if (this.held) {
      const p = this._placementPoint();
      this.view.ghost.position.set(p.x, Math.max(0.3, p.y), p.z);
      this.view.ghost.visible = true;
    }

    this.rules.evaluate(this.clusters, this.anchors, this.terrain, null, this.physics.bonds, this.level.goal);
    const status = this.rules.status;
    this.lastStatus = status;
    this.view.syncClusters(this.clusters, {
      scan: this.scanOn || this.instrument === 'scan',
      residualMap: new Map(status.slots.map(s => [s.id, s])),
    });
    this.view.syncAnchors(status.anchorsLive, t);
    this.view.syncBonds(this.physics.bonds);
    this.view.syncHalos(this.physics.contactHalo);
    this.view.animateDust(dt, this.invert);

    if (this.started) this._checkWinFail();
    this.hud.update(status, { fps: Math.round(this.fps), dist: this.orbit.dist, beamWidth: Math.tan(this.beamWidth) * this.view.beamRange });
    this.view.render();
  }

  _checkWinFail() {
    if (this.solved || this.level.sandbox) return;
    const courier = this.clusters.find(c => c.kind === 'courier' && !c.removed);
    if (!courier) return;
    const g = this.level.goal;
    const d = Math.hypot(courier.state.pos.x - g.x, courier.state.pos.y - g.y, courier.state.pos.z - g.z);

    const needTriangle = this.level.requiresTriangle !== false;
    if (d < 1.35 && (!needTriangle || this.rules.groundClosed)) {
      this.solved = true;
      this.rules.courierDelivered = true;
      this.hud.saveBest(this.level.id, this.rules.bitsSpent, this.rules.actionsSpent);
      this.hud._buildLevelGrid();
      this.audio.settled();
      const next = LEVELS[this.levelIndex + 1];
      this.hud.showResult(true, {
        kicker: `SURVEY ${String(this.levelIndex + 1).padStart(2, '0')} · TRIANGULATION COMPLETE`,
        title: 'GROUND SETTLED',
        detail: `Three anchors bound · courier delivered.<br/>BITS spent ${this.rules.bitsSpent} (description) · ACTIONS spent ${this.rules.actionsSpent} (testing)<br/><span style="color:#9bc7f0">${RULE_CITATIONS.ground} · ${this.rules.firstBrokenLink}</span><br/><br/>${next ? `Next: ${next.name}` : 'All six surveys complete — enter Solstice Sandbox.'}`,
      });
    } else if (d < 1.35 && needTriangle && !this.rules.groundClosed) {
      if (!this._warnedTriangle) {
        this._warnedTriangle = true;
        this.hud.toast('Courier reached the anchor, but the triangle is not closed — bind all 3 Ground Anchors (Fig 2)', 4000);
      }
    } else this._warnedTriangle = false;

    if (courier.state.pos.y < -3.5) {
      this.audio.fail();
      this.hud.toast('COURIER LOST TO THE VOID · resetting survey (R)', 1800);
      setTimeout(() => { if (!this.solved) this.loadLevel(this.levelIndex, false); }, 1400);
    }
  }
}
