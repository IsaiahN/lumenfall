import * as THREE from 'three';
import { buildMaterials, MATERIALS } from './Materials.js';
import { CELL } from '../physics/VoxelCluster.js';

const FROZEN_TINT = new THREE.Color(0xa9c0db);
const LIT_TINT = new THREE.Color(0xfff4e2);
const HOT_TINT = new THREE.Color(0xff6b52);
const SCAN_TINT = new THREE.Color(0x62d9ff);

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
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b2940);
    this.scene.fog = new THREE.FogExp2(0x1b2940, 0.014);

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

  _buildEnvironment() {
    // Golden-hour sky dome gradient (Tykra / Solstice warm daylight)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(90, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { top: { value: new THREE.Color(0x1a3154) }, mid: { value: new THREE.Color(0x6c849b) }, low: { value: new THREE.Color(0xd9ab86) } },
        vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top,mid,low; varying vec3 vP; void main(){ float h=normalize(vP).y; vec3 c = h>0.0 ? mix(mid,top,pow(h,0.65)) : mix(mid,low,pow(-h,0.5)); gl_FragColor=vec4(c,1.0); }`,
      })
    );
    this.scene.add(sky);

    // Matte warm sand survey floor with procedural grain
    const fc = document.createElement('canvas'); fc.width = fc.height = 256;
    const fg = fc.getContext('2d');
    fg.fillStyle = '#c4ad95'; fg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4000; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      fg.fillStyle = Math.random() > .5 ? 'rgba(255,238,214,0.06)' : 'rgba(80,60,45,0.06)';
      fg.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(20, 20);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.97, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.65;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(60, 60, 0x8a7563, 0x8a7563);
    grid.position.y = -0.64;
    grid.material.opacity = 0.14;
    grid.material.transparent = true;
    this.scene.add(grid);

    const sun = new THREE.DirectionalLight(0xffd9ab, 3.2);
    sun.position.set(14, 16, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 55;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.sun = sun;

    const hemi = new THREE.HemisphereLight(0xb9d4f2, 0x8c6f57, 1.35);
    this.scene.add(hemi);
    const ambient = new THREE.AmbientLight(0x6a84a6, 0.42);
    this.scene.add(ambient);
  }

  _buildLumen() {
    this.beamGroup = new THREE.Group();
    this.scene.add(this.beamGroup);

    // Volumetric-looking cone: soft radial + longitudinal falloff, additive
    const coneMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(0xffb454) }, opacity: { value: 0.24 } },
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
      color: 0xffd49b, size: 0.07, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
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
    this.spot.intensity = on ? 42 : 0;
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
    this.dust.material.opacity = 0.22 + (this.beamOn ? 0.45 : 0);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
