import * as THREE from 'three';
import { buildMaterials, MATERIALS } from './Materials.js';
import { CELL } from '../physics/VoxelCluster.js';

const FROZEN_TINT = new THREE.Color(0xa9c0db);
const LIT_TINT = new THREE.Color(0xfff4e2);
const HOT_TINT = new THREE.Color(0xff6b52);
const SCAN_TINT = new THREE.Color(0x62d9ff);

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function setInst(inst, i, x, y, z, sx, sy, sz, ry = 0, color = null) {
  const d = setInst._d || (setInst._d = new THREE.Object3D());
  d.position.set(x, y, z);
  d.rotation.set(0, ry, 0);
  d.scale.set(sx, sy, sz);
  d.updateMatrix();
  inst.setMatrixAt(i, d.matrix);
  if (color) inst.setColorAt(i, color);
}

/** Three.js presentation layer for LUMENFALL. */
export class SceneView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x56c6ec);
    this.scene.fog = new THREE.FogExp2(0xa4dff0, 0.0062);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 160);
    this.camera.position.set(10.5, 8.5, 13.5);
    this.camera.lookAt(0, 1.5, 0);

    this.materials = buildMaterials();
    this.matKeys = Object.keys(MATERIALS);
    this.instances = new Map();   // cluster.id -> [{ mesh, index, localPos }]
    this.meshes = {};
    this.capacity = {};
    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this._buildEnvironment();
    this._buildLumen();
    this._buildDust();
    this._buildHelpers();

    window.addEventListener('resize', () => this.resize());
  }

  /**
   * Bright stylized outdoor island: painted cyan sky, spring grass, rounded
   * cream-rock mesas with green caps, chunky low-poly trees, and turquoise
   * lakes. Everything is procedural so the offline APK needs no image files.
   * The central 24m radius stays clear for the puzzle terrace.
   */
  _buildEnvironment() {
    this._buildSky();
    this._buildGround();
    this._buildIslandScenery();

    const sun = new THREE.DirectionalLight(0xfff0cc, 2.5);
    sun.position.set(18, 24, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.sun = sun;

    this.scene.add(new THREE.HemisphereLight(0x9ee3ff, 0x62a83d, 1.1));
    this.scene.add(new THREE.AmbientLight(0xb6dff2, 0.22));
  }

  _buildSky() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const rnd = seeded(77);
    const grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#0b76cc');
    grd.addColorStop(.34, '#1ea8e6');
    grd.addColorStop(.58, '#4ed0f2');
    grd.addColorStop(.74, '#9be6f5');
    grd.addColorStop(1, '#a7e3ba');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);

    // Warm sun bloom aligned with the directional light
    const sx = 640, sy = 168;
    const glow = g.createRadialGradient(sx, sy, 4, sx, sy, 165);
    glow.addColorStop(0, 'rgba(255,252,224,0.95)');
    glow.addColorStop(.16, 'rgba(255,238,178,0.45)');
    glow.addColorStop(1, 'rgba(255,238,178,0)');
    g.fillStyle = glow; g.fillRect(sx - 170, sy - 170, 340, 340);
    g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(sx, sy, 15, 0, Math.PI * 2); g.fill();

    // Sweeping hand-painted cloud streaks (the bright Fortnite sky signature)
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1024, y = 52 + rnd() * 215;
      const len = 110 + rnd() * 260, bend = (rnd() - .5) * 70;
      const thick = 6 + rnd() * 16;
      g.beginPath();
      g.moveTo(x - len / 2, y);
      g.quadraticCurveTo(x, y + bend, x + len / 2, y - bend * .35);
      g.strokeStyle = 'rgba(118,196,232,0.35)';
      g.lineWidth = thick + 5;
      g.stroke();
      g.beginPath();
      g.moveTo(x - len / 2, y - 3);
      g.quadraticCurveTo(x, y + bend - 3, x + len / 2, y - bend * .35 - 3);
      g.strokeStyle = `rgba(255,255,255,${0.62 + rnd() * .36})`;
      g.lineWidth = thick;
      g.stroke();
    }
    // A few puffy cumulus clusters along the horizon band
    for (let i = 0; i < 9; i++) {
      const cx = rnd() * 1024, cy = 225 + rnd() * 60, w = 28 + rnd() * 46;
      for (let j = 0; j < 4; j++) {
        g.fillStyle = j % 2 ? '#e6f6fb' : '#ffffff';
        g.beginPath();
        g.ellipse(cx + (j - 1.5) * w * .6, cy + (j === 1 || j === 2 ? -6 : 3), w * .62, w * .36, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(105, 40, 20),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.scene.add(sky);
  }

  _buildGround() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    const rnd = seeded(131);
    g.fillStyle = '#5db43c'; g.fillRect(0, 0, 512, 512);
    // Broad organic patches instead of regular mowing stripes
    for (let i = 0; i < 46; i++) {
      const x = rnd() * 512, y = rnd() * 512, rad = 26 + rnd() * 75;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      const warm = rnd() > .45;
      grd.addColorStop(0, warm ? 'rgba(142,220,84,0.24)' : 'rgba(42,124,38,0.20)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Stylized grass brush strokes and flower specks
    for (let i = 0; i < 3600; i++) {
      const x = rnd() * 512, y = rnd() * 512;
      const t = rnd();
      g.fillStyle = t < .4 ? 'rgba(142,220,82,0.35)' : t < .8 ? 'rgba(42,124,36,0.25)' : 'rgba(240,228,130,0.4)';
      g.fillRect(x, y, 2 + rnd() * 6, 1 + rnd() * 2);
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = ['#ffe469', '#fff5d6', '#ff8e72', '#8ed8ff'][Math.floor(rnd() * 4)];
      g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 1.2 + rnd() * 1.4, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(20, 20);
    tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.96, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.65;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(60, 60, 0x2d6c2a, 0x2d6c2a);
    grid.position.y = -0.635;
    grid.material.opacity = 0.05;
    grid.material.transparent = true;
    this.scene.add(grid);

    // Brass survey ring around the play terrace
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(12.4, 12.56, 72),
      new THREE.MeshBasicMaterial({ color: 0xf2d9a0, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.62;
    this.scene.add(ring);
    const ticks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.02, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xf2d9a0, transparent: true, opacity: .5 }),
      36
    );
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * Math.PI * 2;
      setInst(ticks, i, Math.sin(a) * 12.8, -0.62, Math.cos(a) * 12.8, 1, 1, i % 3 === 0 ? 1.6 : 1, a);
    }
    ticks.instanceMatrix.needsUpdate = true;
    this.scene.add(ticks);
  }

  _buildIslandScenery() {
    const rnd = seeded(2027);
    const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: .92, metalness: 0, flatShading: true });
    const ringPos = (min, max) => {
      const a = rnd() * Math.PI * 2, r = min + rnd() * (max - min);
      return [Math.cos(a) * r, Math.sin(a) * r, a];
    };

    // Rounded cream-rock mesas capped with bright grass (Fortnite "IKEA hills")
    const HILLS = 12;
    // Rounded, tapered rock profile with a grassy plateau on top
    const rockProfile = [
      [1.45, -0.5], [1.34, -0.28], [1.16, -0.02], [1.0, 0.28], [0.93, 0.48], [0.9, 0.5],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const rock = new THREE.InstancedMesh(new THREE.LatheGeometry(rockProfile, 9), flat(0xdfd8c6), HILLS + 3);
    const cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.0, 0.94, 1, 9), flat(0x59b73a), HILLS + 3);
    for (let i = 0; i < HILLS; i++) {
      const [x, z, a] = ringPos(34, 72);
      const h = 5 + rnd() * 7, r = 3.0 + rnd() * 4.2;
      setInst(rock, i, x, -0.65 + h / 2 - .6, z, r, h, r * (.85 + rnd() * .3), a);
      setInst(cap, i, x, -0.65 + h - .35, z, r * 1.03, 1.4, r * .96, a);
    }
    // Three hero mesas framed behind the puzzle in the default view
    const hero = [[-36, -32, 8.5, 6.2], [-14, -44, 10.0, 7.0], [17, -40, 7.8, 5.6]];
    hero.forEach(([x, z, h, r], i) => {
      setInst(rock, HILLS + i, x, -0.65 + h / 2 - .6, z, r, h, r * .95, i * .7);
      setInst(cap, HILLS + i, x, -0.65 + h - .35, z, r * 1.03, 1.5, r * .96, i * .7);
    });
    rock.instanceMatrix.needsUpdate = true; cap.instanceMatrix.needsUpdate = true;
    this.scene.add(rock, cap);

    // Soft rolling green mounds between the mesas
    const MOUNDS = 14;
    const mounds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), flat(0x6ac444), MOUNDS);
    for (let i = 0; i < MOUNDS; i++) {
      const [x, z] = ringPos(26, 70);
      const r = 5 + rnd() * 8;
      setInst(mounds, i, x, -1.5, z, r, 1.7 + rnd() * 1.8, r * (.7 + rnd() * .5), rnd() * Math.PI);
    }
    mounds.instanceMatrix.needsUpdate = true;
    this.scene.add(mounds);

    // Turquoise lakes with sandy shore rings
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x28c6dc, roughness: .24, metalness: .05 });
    const shoreMat = flat(0xefe0ae);
    for (const [lx, lz, lr] of [[-30, -22, 8.5], [38, 16, 6.2]]) {
      const shore = new THREE.Mesh(new THREE.RingGeometry(lr, lr + 1.4, 32), shoreMat);
      shore.rotation.x = -Math.PI / 2; shore.position.set(lx, -0.61, lz);
      const lake = new THREE.Mesh(new THREE.CircleGeometry(lr, 32), waterMat);
      lake.rotation.x = -Math.PI / 2; lake.position.set(lx, -0.6, lz);
      this.scene.add(shore, lake);
    }

    // Chunky stylized pines and rounded broadleaf trees, all instanced
    const PINES = 34, BROAD = 24;
    const trunkMat = flat(0x8a623e);
    const pineTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .26, 1, 6), trunkMat, PINES);
    const pineTiers = [0x1d7b3a, 0x269644, 0x36b04e].map(col =>
      new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), flat(col), PINES));
    for (let i = 0; i < PINES; i++) {
      const [x, z] = ringPos(23, 66);
      const s = 1.5 + rnd() * 1.5, ry = rnd() * Math.PI * 2;
      setInst(pineTrunk, i, x, -0.65 + .8 * s, z, s, 1.6 * s, s, ry);
      const tiers = [[1.55, 1.3, 1.9], [2.35, 1.02, 1.7], [3.05, .7, 1.4]];
      tiers.forEach(([ty, tr, th], k) => setInst(pineTiers[k], i, x, -0.65 + ty * s, z, tr * s, th * s, tr * s, ry));
    }
    pineTrunk.instanceMatrix.needsUpdate = true;
    pineTiers.forEach(t => { t.instanceMatrix.needsUpdate = true; this.scene.add(t); });
    this.scene.add(pineTrunk);

    const broadTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.18, .3, 1, 6), trunkMat, BROAD);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), flat(0xffffff), BROAD * 3);
    const crownCols = [0x55b53a, 0x6dc644, 0x88d64e].map(c => new THREE.Color(c));
    let ci = 0;
    for (let i = 0; i < BROAD; i++) {
      const [x, z] = ringPos(24, 62);
      const s = 1.4 + rnd() * 1.3, ry = rnd() * Math.PI * 2;
      setInst(broadTrunk, i, x, -0.65 + .9 * s, z, s, 1.8 * s, s, ry);
      for (let k = 0; k < 3; k++) {
        const ox = (rnd() - .5) * 1.1 * s, oz = (rnd() - .5) * 1.1 * s;
        setInst(crowns, ci, x + ox, -0.65 + (2.1 + k * .32) * s, z + oz,
          (1.05 + rnd() * .4) * s, (.85 + rnd() * .3) * s, (1.05 + rnd() * .4) * s,
          ry, crownCols[(i + k) % 3]);
        ci++;
      }
    }
    broadTrunk.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    this.scene.add(broadTrunk, crowns);

    // Wildflower dots across the outer lawn
    const FLOWERS = 160;
    const flowers = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.14, 0), flat(0xffffff), FLOWERS);
    const fCols = [0xffe15e, 0xff866c, 0xfff6dc, 0x82cfff].map(c => new THREE.Color(c));
    for (let i = 0; i < FLOWERS; i++) {
      const [x, z] = ringPos(15, 48);
      setInst(flowers, i, x, -0.56, z, 1, .6, 1, rnd() * Math.PI, fCols[Math.floor(rnd() * fCols.length)]);
    }
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    this.scene.add(flowers);

    // A handful of drifting low-poly cloud puffs high above the horizon
    this.cloudGroup = new THREE.Group();
    const puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const puffGeom = new THREE.SphereGeometry(1, 9, 6);
    for (let i = 0; i < 7; i++) {
      const [x, z] = ringPos(48, 78);
      const cluster = new THREE.Group();
      cluster.position.set(x, 24 + rnd() * 10, z);
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Mesh(puffGeom, puffMat);
        p.position.set((k - 1) * 3.4, (k === 1 ? 1 : 0), (rnd() - .5) * 2);
        p.scale.set(3.4 + rnd() * 1.6, 1.2 + rnd() * .7, 2.2 + rnd() * 1);
        cluster.add(p);
      }
      this.cloudGroup.add(cluster);
    }
    this.scene.add(this.cloudGroup);
  }

  _buildLumen() {
    this.beamGroup = new THREE.Group();
    this.scene.add(this.beamGroup);

    // Volumetric-looking cone: soft radial + longitudinal falloff, additive
    const coneMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(0xffc070) }, opacity: { value: 0.2 } },
      vertexShader: `varying vec2 vUv; varying float vY; void main(){ vUv=uv; vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 color; uniform float opacity; varying vec2 vUv; varying float vY;
        void main(){ float along = clamp(vUv.y,0.0,1.0); float a = opacity * pow(along,1.4) * (0.5+0.5*sin(vUv.x*3.14159)); gl_FragColor=vec4(color, a); }`,
    });
    this.beamCone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28, 1, true), coneMat);
    this.beamGroup.add(this.beamCone);

    this.spot = new THREE.SpotLight(0xffbd6b, 0, 28, 0.34, 0.55, 1.1);
    this.spot.castShadow = false;
    this.scene.add(this.spot);
    this.spot.target = new THREE.Object3D();
    this.scene.add(this.spot.target);

    // Impact ring where beam hits
    this.hitRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 32),
      new THREE.MeshBasicMaterial({ color: 0xffc270, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    this.scene.add(this.hitRing);
    this.beamOrigin = new THREE.Vector3();
    this.beamDir = new THREE.Vector3(0, 0, -1);
    this.beamAngle = 0.26;
    this.beamOn = false;
    this.beamRange = 22;
  }

  _buildDust() {
    const N = 260;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustSeed = seed;
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffe19a, size: 0.055, transparent: true, opacity: 0.28,
      depthWrite: false, sizeAttenuation: true,
    }));
    this.scene.add(this.dust);
  }

  _buildHelpers() {
    this.anchorGroup = new THREE.Group();
    this.scene.add(this.anchorGroup);
    this.bondGroup = new THREE.Group();
    this.scene.add(this.bondGroup);
    this.haloGroup = new THREE.Group();
    this.scene.add(this.haloGroup);

    this.ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffb454, wireframe: true, transparent: true, opacity: 0.7 })
    );
    this.ghost.visible = false;
    this.scene.add(this.ghost);

    this.importMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.04, 8, 3),
      new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.85 })
    );
    this.importMarker.rotation.x = Math.PI / 2;
    this.importMarker.visible = false;
    this.scene.add(this.importMarker);

    this.triangleLine = null;
  }

  /** Set the beam in world space (origin, unit direction, half-angle). */
  setBeam(origin, dir, angle, on) {
    this.beamOrigin.copy(origin);
    this.beamDir.copy(dir).normalize();
    this.beamAngle = angle;
    this.beamOn = on;
    const len = this.beamRange;
    const radius = Math.tan(angle) * len;
    this.beamCone.visible = on;
    this.spot.intensity = on ? 34 : 0;
    if (on) {
      // cone geometry apex is +Y/2, base -Y/2; rotate so apex at origin pointing along dir
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), this.beamDir);
      this.beamGroup.position.copy(origin).addScaledVector(this.beamDir, len / 2);
      this.beamGroup.quaternion.copy(q);
      this.beamCone.scale.set(radius, len, radius);
      // local -Y maps to dir, so ConeGeometry's apex (+Y/2) lands at origin
      this.spot.position.copy(origin);
      this.spot.target.position.copy(origin).addScaledVector(this.beamDir, len);
      this.spot.angle = angle;
    }
    this.hitRing.visible = on;
  }

  /** λ ∈ [0,1]: how much local time a world point receives from the Lumen beam. */
  exposureAt(point, invert = false, globalFreeze = false) {
    if (globalFreeze) return 0;
    if (!this.beamOn) return invert ? 1 : 0;
    const v = new THREE.Vector3(point.x - this.beamOrigin.x, point.y - this.beamOrigin.y, point.z - this.beamOrigin.z);
    const along = v.dot(this.beamDir);
    if (along < 0 || along > this.beamRange + 2) return invert ? 0.9 : 0;
    const perp = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
    const radius = Math.tan(this.beamAngle) * along + 0.35;
    let e = Math.max(0, 1 - Math.pow(perp / radius, 1.6));
    e *= Math.max(0.15, 1 - along / (this.beamRange * 1.5));
    return invert ? Math.min(1, (1 - e) * 0.92) : Math.min(1, e * 1.35);
  }

  /** Rebuild all instanced voxel meshes for a level. */
  loadLevel(level, clusters) {
    this.levelGroup.clear();
    this.dynamicGroup.clear();
    this.anchorGroup.clear();
    this.bondGroup.clear();
    this.instances.clear();
    this.meshes = {};
    this.capacity = {};

    // Count boxes per material
    const counts = {};
    for (const c of clusters) {
      for (const b of c.boxes) counts[b.m] = (counts[b.m] || 0) + 1;
    }
    for (const [mat, count] of Object.entries(counts)) {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, CELL, CELL), this.materials[mat], count + 16);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.dynamicGroup.add(mesh);
      this.meshes[mat] = mesh;
      this.capacity[mat] = 0;
    }

    // Register every cluster's boxes as instances relative to the lattice centroid
    for (const c of clusters) {
      const list = [];
      for (const b of c.boxes) {
        const mat = b.m;
        const mesh = this.meshes[mat];
        const index = this.capacity[mat]++;
        list.push({
          mesh, index,
          localPos: new THREE.Vector3(
            (b.cx - c.centroid.x) * CELL,
            (b.cy - c.centroid.y) * CELL,
            (b.cz - c.centroid.z) * CELL
          ),
          scale: new THREE.Vector3(b.w, b.h, b.d),
        });
      }
      this.instances.set(c.id, list);
    }
    for (const [mat, mesh] of Object.entries(this.meshes)) mesh.count = this.capacity[mat];

    // Anchors: white Daedalus triangle gates with crimson core
    this.anchorMeshes = [];
    for (const a of level.anchors) {
      const g = new THREE.Group();
      g.position.set(a.pos.x, a.pos.y, a.pos.z);
      const tri = new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 0.95, 3),
        new THREE.MeshStandardMaterial({ color: 0xf6f0e4, emissive: 0xe3382f, emissiveIntensity: 0.25, roughness: 0.4 })
      );
      tri.rotation.y = Math.PI / 6;
      g.add(tri);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.72, 3),
        new THREE.MeshBasicMaterial({ color: 0xffb454, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.42;
      g.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.075, 3.4, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 1.7;
      g.add(beam);
      this.anchorGroup.add(g);
      this.anchorMeshes.push({ group: g, tri, ring, beam });
    }

    // Triangle edges between the three ground anchors
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = level.anchors[i].pos, b = level.anchors[(i + 1) % 3].pos;
      pts.push(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z));
    }
    const tg = new THREE.BufferGeometry().setFromPoints(pts);
    this.triangleLine = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xe3382f, transparent: true, opacity: 0.45 }));
    this.anchorGroup.add(this.triangleLine);

    if (level.importTarget) {
      this.importMarker.position.set(level.importTarget.x, level.importTarget.y, level.importTarget.z);
      this.importMarker.visible = true;
    } else this.importMarker.visible = false;

    this.level = level;
  }

  _matKeyOf(mesh) {
    for (const [k, m] of Object.entries(this.materials)) if (m === mesh.material) return k;
    return 'limestone';
  }

  /** Sync transforms + per-voxel local-time tint from physics state. */
  syncClusters(clusters, opts = {}) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const scan = !!opts.scan;
    const residualMap = opts.residualMap || new Map();

    for (const c of clusters) {
      if (c.removed) continue;
      const list = this.instances.get(c.id);
      if (!list) continue;
      const st = c.state;
      const pos = new THREE.Vector3(st.pos.x, st.pos.y, st.pos.z);
      const quat = new THREE.Quaternion(st.rot.x, st.rot.y, st.rot.z, st.rot.w);
      const lam = Math.max(0, Math.min(1, c.lit || 0));
      const res = residualMap.get(c.id);

      for (const item of list) {
        const p = item.localPos.clone().applyQuaternion(quat).add(pos);
        dummy.position.copy(p);
        dummy.quaternion.copy(quat);
        dummy.scale.copy(item.scale);
        dummy.updateMatrix();
        item.mesh.setMatrixAt(item.index, dummy.matrix);

        col.copy(FROZEN_TINT).lerp(LIT_TINT, 0.12 + lam * 0.88);
        if (c.stress > c.strength * 0.35) col.lerp(HOT_TINT, Math.min(0.85, c.stress / c.strength));
        if (scan && res) {
          const worst = Math.max(...Object.values(res.bars));
          if (worst > 0.45) col.lerp(SCAN_TINT, 0.4);
          if (!res.grounded) col.lerp(HOT_TINT, 0.5);
        }
        if (c.kind === 'import' && c.lit > 0.01) col.lerp(new THREE.Color(0xffd07a), 0.25);
        item.mesh.setColorAt(item.index, col);
      }
    }
    for (const mesh of Object.values(this.meshes)) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  syncAnchors(liveFlags, time) {
    if (!this.anchorMeshes) return;
    this.anchorMeshes.forEach((a, i) => {
      const live = !!liveFlags[i];
      a.tri.material.emissive.setHex(live ? 0xffb454 : 0xe3382f);
      a.tri.material.emissiveIntensity = live ? 1.2 : 0.3;
      a.tri.position.y = Math.sin(time * 2 + i) * 0.06;
      a.ring.rotation.z = time * 0.5;
      a.beam.material.opacity = live ? 0.18 : 0.05;
    });
    if (this.triangleLine) {
      this.triangleLine.material.color.setHex(liveFlags.every(Boolean) ? 0xffb454 : 0xe3382f);
      this.triangleLine.material.opacity = liveFlags.every(Boolean) ? 0.95 : 0.4;
    }
    if (this.importMarker.visible) {
      this.importMarker.rotation.z = time * 0.8;
      this.importMarker.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    }
  }

  syncBonds(bonds) {
    this.bondGroup.clear();
    const colors = { '+': 0xffb454, '→': 0x62d9ff, '⇒': 0x7ef2a9, '−': 0xe3382f, '⋛': 0xff7043, '∥': 0xd29bff };
    for (const b of bonds) {
      const pa = b.a.state.pos, pb = b.b.state.pos;
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pa.x, pa.y, pa.z), new THREE.Vector3(pb.x, pb.y, pb.z),
      ]);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: colors[b.type] || 0xffffff, transparent: true, opacity: 0.95 }));
      this.bondGroup.add(line);
      const mid = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14),
        new THREE.MeshBasicMaterial({ color: colors[b.type] || 0xffffff })
      );
      mid.position.set((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, (pa.z + pb.z) / 2);
      this.bondGroup.add(mid);
    }
  }

  syncHalos(halos) {
    this.haloGroup.clear();
    for (const h of halos.slice(0, 24)) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd49b, transparent: true, opacity: 0.85 })
      );
      m.position.set(h.x, h.y, h.z);
      this.haloGroup.add(m);
    }
  }

  updateBeamHit(point) {
    if (!point || !this.beamOn) { this.hitRing.visible = false; return; }
    this.hitRing.visible = true;
    this.hitRing.position.set(point.x, point.y, point.z);
    this.hitRing.lookAt(this.camera.position);
  }

  animateDust(dt, invert = false) {
    const p = this.dust.geometry.attributes.position.array;
    for (let i = 0; i < this.dustSeed.length; i++) {
      const v = new THREE.Vector3(p[i*3], p[i*3+1], p[i*3+2]);
      const e = this.exposureAt(v, invert);
      p[i*3+1] += (0.22 + e * 0.9) * dt;
      if (p[i*3+1] > 9) p[i*3+1] = 0.1;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
    this.dust.material.opacity = 0.14 + (this.beamOn ? 0.36 : 0);
    if (this.cloudGroup) this.cloudGroup.rotation.y += dt * 0.0025;
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
