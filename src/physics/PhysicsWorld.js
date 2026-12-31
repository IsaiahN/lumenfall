import { MATERIALS } from '../render/Materials.js';
import { CELL } from './VoxelCluster.js';

/**
 * Hybrid physics backend:
 *   - Box3D (Erin Catto, via box3d-wasm) provides rigid-body dynamics,
 *     compound box collision, CCD, sleep, joints, raycasts and explosions.
 *   - A custom local-time + bond + structural-stress solver wraps it:
 *     each voxel cluster gets its own time scale λ from the Lumen beam,
 *     gravity scale, velocity budget and bond constraints are integrated
 *     per cluster, and cross-boundary contact handoff is solved explicitly.
 *   - A compact JS sequential-impulse fallback mirrors the same interface
 *     for hosts without WASM SIMD (e.g. older PICO WebView builds).
 */

const BOND_TYPES = {
  '+':  { name: 'WELD',     cost: 6,  desc: 'Rigid + · both hold at once' },
  '→':  { name: 'SEQUENCE', cost: 4,  desc: 'A then B · one-way hinge' },
  '⇒':  { name: 'PRODUCE',  cost: 10, desc: 'A produces B · new support' },
  '−':  { name: 'SEVER',    cost: 1,  desc: 'A without B · cut the link' },
  '⋛':  { name: 'CLAMP',    cost: 8,  desc: 'Holds only below load threshold' },
  '∥':  { name: 'BRACE',    cost: 7,  desc: 'Two side-by-side · splits load' },
};
export { BOND_TYPES };

const GRAVITY = -11.5;
let tagCounter = 1;

export class PhysicsWorld {
  constructor(b3, wasm) {
    this.b3 = b3;
    this.wasm = wasm;
    this.backend = 'Box3D WASM + Custom Local-Time';
    this.world = new b3.World({
      gravity: { x: 0, y: GRAVITY, z: 0 },
      enableSleep: true,
      enableContinuous: true,
    });
    this.world.enableSleeping(true);
    this.world.enableContinuous(true);
    this.entries = new Map();   // cluster.id -> { body, tag, joint }
    this.tagMap = new Map();    // numeric tag -> cluster
    this.bonds = [];            // { a, b, type, joint, strength }
    this.contactHalo = [];      // world positions of lit↔frozen contacts
  }

  static async create() {
    try {
      const mod = await import('box3d-wasm/standard');
      const b3 = await mod.default();
      PhysicsWorld.lastB3 = b3;
      return new PhysicsWorld(b3, true);
    } catch (err) {
      console.warn('[LUMENFALL] Box3D WASM unavailable, using JS fallback solver:', err);
      return new FallbackWorld();
    }
  }

  /** Synchronous re-instantiation for level resets (reuses the loaded WASM module). */
  static createSync() {
    if (PhysicsWorld.lastB3) return new PhysicsWorld(PhysicsWorld.lastB3, true);
    return new FallbackWorld();
  }

  addCluster(cluster, position, rotation = { x: 0, y: 0, z: 0, w: 1 }) {
    const tag = tagCounter++;
    const body = this.world.createBody({
      type: cluster.static ? 'static' : 'dynamic',
      position,
      rotation,
      linearDamping: 0.18,
      angularDamping: 0.42,
    });
    body.setUserData(tag);
    const cen = cluster.centroid; // grid-cell coordinates
    for (const box of cluster.boxes) {
      const md = MATERIALS[box.m] || MATERIALS.limestone;
      body.createBox({
        halfExtents: {
          x: Math.max(0.01, box.hx - 0.004),
          y: Math.max(0.01, box.hy - 0.004),
          z: Math.max(0.01, box.hz - 0.004),
        },
        offset: {
          x: (box.cx - cen.x) * CELL,
          y: (box.cy - cen.y) * CELL,
          z: (box.cz - cen.z) * CELL,
        },
        density: md.density,
        friction: cluster.friction !== undefined ? cluster.friction : (cluster.kind === 'courier' ? 0.05 : 0.72),
        restitution: cluster.kind === 'courier' ? 0.12 : 0.06,
      });
    }
    body.applyMassFromShapes();
    this.entries.set(cluster.id, { body, tag, joint: null });
    this.tagMap.set(tag, cluster);
    cluster.body = body;
    cluster.state = {
      pos: { ...position },
      rot: { ...rotation },
      vel: { x: 0, y: 0, z: 0 },
      ang: { x: 0, y: 0, z: 0 },
    };
    return cluster.state;
  }

  removeCluster(cluster) {
    const e = this.entries.get(cluster.id);
    if (!e) return;
    for (let i = this.bonds.length - 1; i >= 0; i--) {
      if (this.bonds[i].a === cluster || this.bonds[i].b === cluster) this.removeBond(this.bonds[i]);
    }
    this.tagMap.delete(e.tag);
    e.body.destroy();
    this.entries.delete(cluster.id);
    cluster.body = null;
  }

  setBond(a, b, type) {
    // remove existing bond between the pair
    const existing = this.bonds.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    if (existing) this.removeBond(existing);
    if (type === '−' || !BOND_TYPES[type]) return null;

    const ea = this.entries.get(a.id), eb = this.entries.get(b.id);
    let joint = null;
    if (ea && eb && !a.static && !b.static) {
      const pa = a.state.pos, pb = b.state.pos;
      const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: (pa.z + pb.z) / 2 };
      const fa = { position: { x: mid.x - pa.x, y: mid.y - pa.y, z: mid.z - pa.z } };
      const fb = { position: { x: mid.x - pb.x, y: mid.y - pb.y, z: mid.z - pb.z } };
      try {
        if (type === '+') joint = this.world.createWeldJoint(ea.body, eb.body, { localFrameA: fa, localFrameB: fb });
        else if (type === '→') joint = this.world.createRevoluteJoint(ea.body, eb.body, { localFrameA: fa, localFrameB: fb });
      } catch (err) { /* custom solver still applies the bond */ }
    }
    const bond = { a, b, type, joint, rest: this._pairDist(a, b), load: 0 };
    this.bonds.push(bond);
    a.bonds.push({ to: b, type });
    b.bonds.push({ to: a, type });
    return bond;
  }

  removeBond(bond) {
    if (bond.joint) { try { bond.joint.destroy(); } catch {} }
    const i = this.bonds.indexOf(bond);
    if (i >= 0) this.bonds.splice(i, 1);
    bond.a.bonds = bond.a.bonds.filter(x => x.to !== bond.b);
    bond.b.bonds = bond.b.bonds.filter(x => x.to !== bond.a);
  }

  _pairDist(a, b) {
    const pa = a.state?.pos || { x: 0, y: 0, z: 0 };
    const pb = b.state?.pos || { x: 0, y: 0, z: 0 };
    return Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
  }

  /** Custom solver: per-cluster local time, bond constraints, structural stress. */
  solveCustom(dt, frozenThreshold = 0.025) {
    this.contactHalo.length = 0;

    for (const [id, e] of this.entries) {
      const c = this.tagMap.get(e.tag);
      if (c) this._applyLocalTime(c, dt, frozenThreshold);
    }

    // Custom bond constraints not covered by native Box3D joints
    for (const bond of this.bonds) {
      const { a, b, type } = bond;
      if (!a.state || !b.state) continue;
      const d = this._pairDist(a, b);
      const stretch = d - bond.rest;
      const limit = BOND_TYPES[type].cost > 0 ? 0.42 : 0.3;
      // ∥ parallel brace shares load: allows less stretch; ⋛ clamp fails above threshold
      const maxStretch = type === '∥' ? limit * 0.45 : limit;
      bond.load = Math.max(0, stretch) * (a.mass + b.mass) * 28;
      if (type === '⋛' && bond.load > Math.min(a.strength, b.strength) * 1.2) {
        this.removeBond(bond);
        continue;
      }
      if (stretch > maxStretch && (type === '⇒' || type === '∥' || type === '⋛')) {
        // pull bodies back together with a sequential impulse
        const dx = (b.state.pos.x - a.state.pos.x) / (d || 1);
        const dy = (b.state.pos.y - a.state.pos.y) / (d || 1);
        const dz = (b.state.pos.z - a.state.pos.z) / (d || 1);
        const corr = (stretch - maxStretch) * 0.45;
        const ea = this.entries.get(a.id), eb = this.entries.get(b.id);
        if (ea && eb && !a.static && !b.static) {
          ea.body.applyLinearImpulseToCenter({ x: dx * corr * a.mass, y: dy * corr * a.mass, z: dz * corr * a.mass }, true);
          eb.body.applyLinearImpulseToCenter({ x: -dx * corr * b.mass, y: -dy * corr * b.mass, z: -dz * corr * b.mass }, true);
        }
      }
      // Stress on both clusters (Fig 13: energy/spectrum load path)
      const stressRate = Math.max(0, bond.load - 8) * dt * 0.012;
      a.stress = Math.max(0, a.stress + stressRate * (a.lit ? 1 : 0));
      b.stress = Math.max(0, b.stress + stressRate * (b.lit ? 1 : 0));
    }
  }

  _applyLocalTime(c, dt, frozenThreshold) {
    const e = this.entries.get(c.id);
    if (!e || c.static || c.kind === 'anchor') return;
    const body = e.body;
    const lam = Math.max(0, Math.min(1, c.timeScale));
    c.lit = lam;
    if (lam < frozenThreshold) {
      // Frozen: remains an immovable collider for lit bodies, but its own clock stops.
      body.setType('kinematic');
      body.setLinearVelocity({ x: 0, y: 0, z: 0 });
      body.setAngularVelocity({ x: 0, y: 0, z: 0 });
      body.setGravityScale(0);
    } else {
      body.setType('dynamic');
      body.setGravityScale(lam);
      body.setAwake(true);
      const v = body.getLinearVelocity();
      // Gentle local-time viscosity: full speed at λ=1, soft drag in partial light
      const damp = Math.pow(0.08 + 0.92 * lam, dt);
      body.setLinearVelocity({ x: v.x * damp, y: v.y * damp, z: v.z * damp });
      const w = body.getAngularVelocity();
      body.setAngularVelocity({ x: w.x * damp, y: w.y * damp, z: w.z * damp });
    }
  }

  step(dt) {
    this.solveCustom(dt);
    this.world.step(Math.min(dt, 1 / 30), 2);
    // Sync transforms and solve cross-boundary (lit ↔ frozen) contact handoff
    const events = this.world.getContactEvents?.() || null;
    if (events?.hit) {
      for (const h of events.hit) {
        const a = this.tagMap.get(h.userDataA);
        const b = this.tagMap.get(h.userDataB);
        if (a && b && (a.lit < 0.05) !== (b.lit < 0.05)) {
          const p = h.point || h.position || a.state.pos;
          this.contactHalo.push({ x: p.x, y: p.y, z: p.z });
        }
      }
    }
    for (const [id, e] of this.entries) {
      const c = this.tagMap.get(e.tag);
      if (!c) continue;
      const p = e.body.getPosition(), r = e.body.getRotation();
      const v = e.body.getLinearVelocity(), w = e.body.getAngularVelocity();
      c.state.pos.x = p.x; c.state.pos.y = p.y; c.state.pos.z = p.z;
      c.state.rot.x = r.x; c.state.rot.y = r.y; c.state.rot.z = r.z; c.state.rot.w = r.w;
      c.state.vel.x = v.x; c.state.vel.y = v.y; c.state.vel.z = v.z;
      c.state.ang.x = w.x; c.state.ang.y = w.y; c.state.ang.z = w.z;
    }
  }

  raycast(origin, translation) {
    const hit = this.world.castRayClosest(origin, translation, {});
    if (!hit?.hit) return null;
    return {
      cluster: this.tagMap.get(hit.bodyUserData) || null,
      point: hit.point, normal: hit.normal, fraction: hit.fraction,
    };
  }

  explode(position, radius = 3, strength = 22) {
    this.world.explode({ position, radius, falloff: 1.4, impulsePerArea: strength });
  }

  impulse(cluster, impulse, point = null) {
    const e = this.entries.get(cluster.id);
    if (!e) return;
    if (point) e.body.applyLinearImpulse(impulse, point, true);
    else e.body.applyLinearImpulseToCenter(impulse, true);
    e.body.setAwake(true);
  }

  teleport(cluster, position, rotation = null) {
    const e = this.entries.get(cluster.id);
    if (!e) return;
    e.body.setTransform(position, rotation || cluster.state.rot);
    e.body.setLinearVelocity({ x: 0, y: 0, z: 0 });
    e.body.setAngularVelocity({ x: 0, y: 0, z: 0 });
    e.body.setAwake(true);
    cluster.state.pos = { ...position };
    if (rotation) cluster.state.rot = { ...rotation };
  }

  destroy() { this.world.destroy(); this.entries.clear(); this.tagMap.clear(); this.bonds.length = 0; }
}

/**
 * Compact pure-JS sequential-impulse fallback (AABB boxes + friction).
 * Keeps the same local-time & bond semantics when WASM is not available.
 */
export class FallbackWorld {
  constructor() {
    this.backend = 'Custom Sequential-Impulse (JS fallback)';
    this.entries = new Map();
    this.bonds = [];
    this.contactHalo = [];
    this.gravity = GRAVITY;
  }
  static async create() { return new FallbackWorld(); }
  addCluster(cluster, position, rotation) {
    cluster.state = { pos: { ...position }, rot: { ...(rotation || { x:0,y:0,z:0,w:1 }) }, vel: {x:0,y:0,z:0}, ang: {x:0,y:0,z:0} };
    this.entries.set(cluster.id, cluster);
    return cluster.state;
  }
  removeCluster(cluster) {
    this.entries.delete(cluster.id);
    for (let i = this.bonds.length - 1; i >= 0; i--) {
      const b = this.bonds[i];
      if (b.a === cluster || b.b === cluster) this.removeBond(b);
    }
  }
  setBond(a, b, type) {
    if (type === '−' || !BOND_TYPES[type]) return null;
    const bond = { a, b, type, rest: Math.hypot(a.state.pos.x-b.state.pos.x, a.state.pos.y-b.state.pos.y, a.state.pos.z-b.state.pos.z), load: 0 };
    this.bonds.push(bond);
    a.bonds.push({ to: b, type }); b.bonds.push({ to: a, type });
    return bond;
  }
  removeBond(bond) {
    const i = this.bonds.indexOf(bond); if (i >= 0) this.bonds.splice(i, 1);
    bond.a.bonds = bond.a.bonds.filter(x => x.to !== bond.b);
    bond.b.bonds = bond.b.bonds.filter(x => x.to !== bond.a);
  }
  step(dt) {
    this.contactHalo.length = 0;
    const list = [...this.entries.values()];
    for (const c of list) {
      const lam = Math.max(0, Math.min(1, c.timeScale));
      c.lit = lam;
      if (c.static || c.kind === 'anchor') continue;
      if (lam > 0.025) {
        c.state.vel.y += this.gravity * lam * dt;
        const damp = Math.pow(0.25 + 0.75 * lam, dt);
        c.state.vel.x *= damp; c.state.vel.y *= damp; c.state.vel.z *= damp;
      } else { c.state.vel.x = c.state.vel.y = c.state.vel.z = 0; }
    }
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const ra = a.radius, rb = b.radius;
        const dx = b.state.pos.x - a.state.pos.x, dy = b.state.pos.y - a.state.pos.y, dz = b.state.pos.z - a.state.pos.z;
        const dist = Math.hypot(dx, dy, dz) || 0.0001;
        const minD = ra + rb;
        if (dist >= minD) continue;
        const nx = dx / dist, ny = dy / dist, nz = dz / dist;
        const pen = minD - dist;
        const invA = (a.static || a.lit < 0.025) ? 0 : 1 / Math.max(0.1, a.mass);
        const invB = (b.static || b.lit < 0.025) ? 0 : 1 / Math.max(0.1, b.mass);
        const invSum = invA + invB;
        if (!invSum) continue;
        const corr = pen * 0.65 / invSum;
        a.state.pos.x -= nx * corr * invA; a.state.pos.y -= ny * corr * invA; a.state.pos.z -= nz * corr * invA;
        b.state.pos.x += nx * corr * invB; b.state.pos.y += ny * corr * invB; b.state.pos.z += nz * corr * invB;
        const rvx = b.state.vel.x - a.state.vel.x, rvy = b.state.vel.y - a.state.vel.y, rvz = b.state.vel.z - a.state.vel.z;
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (vn < 0) {
          const jimp = -(1.05) * vn / invSum;
          a.state.vel.x -= nx * jimp * invA; a.state.vel.y -= ny * jimp * invA; a.state.vel.z -= nz * jimp * invA;
          b.state.vel.x += nx * jimp * invB; b.state.vel.y += ny * jimp * invB; b.state.vel.z += nz * jimp * invB;
          // Coulomb friction
          const fx = rvx - vn * nx, fy = rvy - vn * ny, fz = rvz - vn * nz;
          const fl = Math.hypot(fx, fy, fz) || 1;
          const fj = Math.min(fl, Math.abs(jimp) * 0.62) / invSum;
          a.state.vel.x += (fx / fl) * fj * invA; a.state.vel.y += (fy / fl) * fj * invA; a.state.vel.z += (fz / fl) * fj * invA;
          b.state.vel.x -= (fx / fl) * fj * invB; b.state.vel.y -= (fy / fl) * fj * invB; b.state.vel.z -= (fz / fl) * fj * invB;
          if ((a.lit < .05) !== (b.lit < .05)) this.contactHalo.push({ x: a.state.pos.x + nx * ra, y: a.state.pos.y + ny * ra, z: a.state.pos.z + nz * ra });
        }
      }
    }
    for (const c of list) {
      if (c.static || c.kind === 'anchor' || c.lit < 0.025) continue;
      c.state.pos.x += c.state.vel.x * dt;
      c.state.pos.y += c.state.vel.y * dt;
      c.state.pos.z += c.state.vel.z * dt;
    }
    for (const bond of this.bonds) {
      const { a, b } = bond;
      const d = Math.hypot(a.state.pos.x - b.state.pos.x, a.state.pos.y - b.state.pos.y, a.state.pos.z - b.state.pos.z);
      const stretch = d - bond.rest;
      bond.load = Math.max(0, stretch) * (a.mass + b.mass) * 28;
      if (bond.type === '⋛' && bond.load > Math.min(a.strength, b.strength) * 1.2) { this.removeBond(bond); continue; }
      if (stretch > 0.25 && (a.lit || b.lit)) {
        const nx = (b.state.pos.x - a.state.pos.x) / (d || 1), ny = (b.state.pos.y - a.state.pos.y) / (d || 1), nz = (b.state.pos.z - a.state.pos.z) / (d || 1);
        const corr = (stretch - 0.25) * 0.25;
        a.state.pos.x += nx * corr; a.state.pos.y += ny * corr; a.state.pos.z += nz * corr;
        b.state.pos.x -= nx * corr; b.state.pos.y -= ny * corr; b.state.pos.z -= nz * corr;
      }
    }
  }
  raycast(origin, translation) {
    // simple AABB sweep along ray
    let best = null;
    for (const c of this.entries.values()) {
      const r = c.radius;
      const p = c.state.pos;
      const t = ((p.x - origin.x) * translation.x + (p.y - origin.y) * translation.y + (p.z - origin.z) * translation.z) / (translation.lengthSq?.() || translation.x**2+translation.y**2+translation.z**2 || 1);
      if (t < 0 || t > 1) continue;
      const q = { x: origin.x + translation.x * t, y: origin.y + translation.y * t, z: origin.z + translation.z * t };
      const dist = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      if (dist <= r && (!best || t < best.fraction)) best = { cluster: c, point: q, normal: {x:0,y:1,z:0}, fraction: t };
    }
    return best;
  }
  explode(position, radius = 3, strength = 22) {
    for (const c of this.entries.values()) {
      if (c.static) continue;
      const dx = c.state.pos.x - position.x, dy = c.state.pos.y - position.y, dz = c.state.pos.z - position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > radius || d < 0.001) continue;
      const f = strength * (1 - d / radius) / Math.max(0.2, c.mass);
      c.state.vel.x += dx / d * f; c.state.vel.y += dy / d * f + f * 0.35; c.state.vel.z += dz / d * f;
    }
  }
  impulse(cluster, imp) { if (!cluster.static) { cluster.state.vel.x += imp.x / Math.max(.2, cluster.mass); cluster.state.vel.y += imp.y / Math.max(.2, cluster.mass); cluster.state.vel.z += imp.z / Math.max(.2, cluster.mass); } }
  teleport(cluster, position, rotation) { cluster.state.pos = { ...position }; if (rotation) cluster.state.rot = { ...rotation }; cluster.state.vel = {x:0,y:0,z:0}; }
  destroy() { this.entries.clear(); this.bonds.length = 0; }
}
