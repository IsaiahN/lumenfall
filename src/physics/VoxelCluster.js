import { MATERIALS } from '../render/Materials.js';

export const CELL = 0.5; // world metres per voxel

export function cellKey(x, y, z) { return `${x},${y},${z}`; }

export function boxCells(w, h, d, mat = 'limestone', ox = 0, oy = 0, oz = 0, pattern = null) {
  const cells = [];
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++)
      for (let z = 0; z < d; z++) {
        const m = pattern ? pattern(x, y, z, mat) : mat;
        if (m) cells.push({ x: ox + x, y: oy + y, z: oz + z, m });
      }
  return cells;
}

/**
 * Greedy 3D meshing of a voxel lattice into the minimum set of axis-aligned boxes.
 * The same box list feeds Box3D compound collision shapes AND the Three.js renderer.
 */
export function greedyBoxes(cells) {
  const map = new Map();
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const c of cells) {
    map.set(cellKey(c.x, c.y, c.z), c.m);
    minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
    minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y);
    minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
  }
  const sx = maxX - minX + 1, sy = maxY - minY + 1, sz = maxZ - minZ + 1;
  const grid = new Array(sx * sy * sz).fill(null);
  const idx = (x, y, z) => (x * sy + y) * sz + z;
  for (const c of cells) grid[idx(c.x - minX, c.y - minY, c.z - minZ)] = c.m;

  const boxes = [];
  const used = new Uint8Array(grid.length);

  for (let x = 0; x < sx; x++)
    for (let y = 0; y < sy; y++)
      for (let z = 0; z < sz; z++) {
        const i = idx(x, y, z);
        const mat = grid[i];
        if (!mat || used[i]) continue;
        // grow X
        let w = 1;
        while (x + w < sx && grid[idx(x + w, y, z)] === mat && !used[idx(x + w, y, z)]) w++;
        // grow Y
        let h = 1;
        outerY: while (y + h < sy) {
          for (let dx = 0; dx < w; dx++) {
            const j = idx(x + dx, y + h, z);
            if (grid[j] !== mat || used[j]) break outerY;
          }
          h++;
        }
        // grow Z
        let d = 1;
        outerZ: while (z + d < sz) {
          for (let dx = 0; dx < w; dx++)
            for (let dy = 0; dy < h; dy++) {
              const j = idx(x + dx, y + dy, z + d);
              if (grid[j] !== mat || used[j]) break outerZ;
            }
          d++;
        }
        for (let dx = 0; dx < w; dx++)
          for (let dy = 0; dy < h; dy++)
            for (let dz = 0; dz < d; dz++) used[idx(x + dx, y + dy, z + dz)] = 1;

        boxes.push({
          // centre in grid coords, relative to grid min
          cx: minX + x + (w - 1) / 2,
          cy: minY + y + (h - 1) / 2,
          cz: minZ + z + (d - 1) / 2,
          hx: w * CELL / 2,
          hy: h * CELL / 2,
          hz: d * CELL / 2,
          w, h, d,
          m: mat,
        });
      }
  return boxes;
}

export class VoxelCluster {
  constructor(id, cells, opts = {}) {
    this.id = id;
    this.cells = cells.slice();
    this.static = !!opts.static;
    this.kind = opts.kind || 'voxel'; // 'voxel' | 'courier' | 'anchor' | 'import' | 'decor'
    this.materialKey = opts.material || 'limestone';
    this.friction = opts.friction;
    this.atom = opts.atom || null; // special imported primitive (Fig 6)
    this.bonds = []; // { to, type }
    this.stress = 0;
    this.timeScale = 0; // local time λ from beam exposure
    this.lit = 0;
    this.stale = 0; // ρ, staleness from repeating same instrument on same slot (Fig 7)
    this.lastInstrument = null;
    this.body = null; // Box3D / fallback body handle
    this.spawnPos = opts.position ? opts.position.slice() : null;
    this.spawnRot = opts.rotation
      ? (Array.isArray(opts.rotation) ? opts.rotation.slice() : [opts.rotation.x, opts.rotation.y, opts.rotation.z, opts.rotation.w])
      : null;
    this.removed = false;
    this.fractures = 0;
    this.rebuild();
  }

  rebuild() {
    if (!this.cells.length) return;
    let sx = 0, sy = 0, sz = 0, mass = 0, weakest = Infinity;
    for (const c of this.cells) {
      sx += c.x; sy += c.y; sz += c.z;
      const md = MATERIALS[c.m] || MATERIALS.limestone;
      mass += md.density;
      weakest = Math.min(weakest, md.strength);
    }
    const n = this.cells.length;
    this.centroid = { x: sx / n, y: sy / n, z: sz / n };
    this.mass = mass * CELL * CELL * CELL;
    this.strength = weakest;
    this.boxes = greedyBoxes(this.cells);
    // bounding radius in world units
    let maxR = 0;
    for (const b of this.boxes) {
      const dx = b.cx - this.centroid.x, dy = b.cy - this.centroid.y, dz = b.cz - this.centroid.z;
      maxR = Math.max(maxR, Math.hypot(dx + b.w / 2, dy + b.h / 2, dz + b.d / 2));
    }
    this.radius = maxR * CELL;
  }

  /** World-space centre of the cluster's voxel lattice (before physics transform). */
  latticeCenter() {
    return { x: this.centroid.x * CELL, y: this.centroid.y * CELL, z: this.centroid.z * CELL };
  }

  /** Connected components (6-neighbour) — used when a bond fails or impact fractures a cluster. */
  components() {
    const map = new Map();
    for (const c of this.cells) map.set(cellKey(c.x, c.y, c.z), c);
    const seen = new Set();
    const groups = [];
    for (const key of map.keys()) {
      if (seen.has(key)) continue;
      const group = [];
      const queue = [key];
      seen.add(key);
      while (queue.length) {
        const k = queue.pop();
        const c = map.get(k);
        group.push(c);
        for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
          const nk = cellKey(c.x + dx, c.y + dy, c.z + dz);
          if (map.has(nk) && !seen.has(nk)) { seen.add(nk); queue.push(nk); }
        }
      }
      groups.push(group);
    }
    return groups;
  }
}

let nextId = 1;
export function allocId(prefix = 'c') { return `${prefix}${nextId++}`; }
