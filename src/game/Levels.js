import { boxCells } from '../physics/VoxelCluster.js';

/**
 * Seven surveys: six escalating Tether-rule puzzles + a Solstice destruction sandbox.
 * Coordinates are in metres. A cluster's `pos` is the world position of its
 * voxel-lattice centroid (see VoxelCluster.latticeCenter).
 */

function solid(id, w, h, d, mat, pos, opts = {}) {
  return {
    id, cells: boxCells(w, h, d, mat), pos,
    opts: { static: true, kind: 'terrain', material: mat, ...opts },
  };
}
function dyn(id, w, h, d, mat, pos, opts = {}) {
  return {
    id, cells: boxCells(w, h, d, mat), pos,
    opts: { static: false, kind: 'voxel', material: mat, ...opts },
  };
}
function qz(angle) { return { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) }; }
function courierSpec(pos) {
  // 2x2x2 luminous brass/crimson courier cube
  const cells = boxCells(2, 2, 2, 'crimson', 0, 0, 0, (x, y, z) => (x === 1 && y === 1 ? 'brass' : 'crimson'));
  return { id: 'courier', cells, pos, opts: { static: false, kind: 'courier', material: 'crimson' } };
}
function importSpec(id, pos, atom = 'ANCHORSTONE') {
  return {
    id, cells: boxCells(2, 2, 2, 'brass'), pos,
    opts: { static: false, kind: 'import', material: 'brass', atom },
  };
}

export const LEVELS = [
  // ────────────────────────────────────────────────────────────── 01
  {
    id: 'first-light',
    name: 'FIRST LIGHT',
    short: 'Local time',
    objective: 'Sweep the Lumen beam over the frozen courier and guide it down the stepped arcade to the red Ground Anchor.',
    rule: 'Fig 14 · TIME reads sequence, discards branching. Only illuminated bodies advance.',
    hint: 'Hold LMB and drag the light along the path. Watch the courier wake only inside the cone.',
    bits: 0, actions: 3, requiresTriangle: false, tools: ['lumen'],
    anchors: [
      { name: 'A', pos: { x: 5.4, y: 0.91, z: 0 }, radius: 0.7 },
      { name: 'B', pos: { x: -5.4, y: 2.35, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0.0, y: 0.91, z: 2.6 }, radius: 0.7 },
    ],
    goal: { x: 5.4, y: 0.91, z: 0 },
    camera: { pos: [10.5, 8.5, 13.5], target: [0, 1.5, 0] },
    terrain: [
      solid('launch', 8, 3, 6, 'limestone', { x: -5.0, y: 1.0, z: 0 }),     // top y = 1.75, right edge -3.0
      solid('ramp', 15, 1, 5, 'terracotta', { x: 0.8, y: 0.833, z: 0 }, { rotation: qz(-0.18), friction: 0.01 }),
      solid('goal', 8, 2, 6, 'cobalt', { x: 5.4, y: -0.09, z: 0 }),         // top y = 0.41
      solid('side', 4, 2, 3, 'limestone', { x: 0, y: -0.09, z: 3 }),        // C pedestal
    ],
    clusters: [courierSpec({ x: -2.6, y: 2.35, z: 0 })],
    bonds: [],
  },

  // ────────────────────────────────────────────────────────────── 02
  {
    id: 'the-bond',
    name: 'THE BOND',
    short: 'Isomerism',
    objective: 'Join the three suspended beams across the chasm. Same voxels, different bond, different thing. Then light the courier across.',
    rule: 'Fig 12 · + WELD holds both, → SEQUENCE hinges, ⋛ CLAMP fails above load. BITS and ACTIONS stay separate.',
    hint: 'Press 3 (BOND), pick + WELD, click adjacent beams to join them. Then F (PULSE) behind the courier to send it across.',
    bits: 30, actions: 6, tools: ['lumen', 'bond', 'pulse', 'scan'],
    anchors: [
      { name: 'A', pos: { x: 4.2, y: 0.45, z: 0 }, radius: 0.7 },
      { name: 'B', pos: { x: -4.0, y: 1.25, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 1.05, z: 0 }, radius: 0.7 },
    ],
    goal: { x: 4.2, y: 0.45, z: 0 },
    camera: { pos: [11, 9, 14], target: [0, 1.2, 0] },
    terrain: [
      // ramp right end top surface ≈ 1.03 (exact rotated-box geometry)
      solid('launchRamp', 8, 3, 6, 'terracotta', { x: -6.0, y: 1.14, z: 0 }, { rotation: qz(-0.18), friction: 0.01 }),
      solid('east', 6, 3, 6, 'limestone', { x: 6.0, y: -0.52, z: 0 }),      // top ≈ 0.23
      // Static inclined foundation: the three beams rest directly on this -0.10 rad slope.
      solid('keystone', 18, 2, 4, 'slate', { x: 0, y: -0.37, z: 0 }, { rotation: qz(-0.10), friction: 0.01 }),
    ],
    clusters: [
      // Three low-friction beams seated flush on the inclined keystone
      dyn('beamL', 6, 1, 4, 'wood', { x: -2.55, y: 0.633, z: 0 }, { rotation: qz(-0.10), friction: 0.01 }),
      dyn('beamM', 6, 1, 4, 'wood', { x: 0.0, y: 0.378, z: 0 }, { rotation: qz(-0.10), friction: 0.01 }),
      dyn('beamR', 6, 1, 4, 'wood', { x: 2.8, y: 0.098, z: 0 }, { rotation: qz(-0.10), friction: 0.01 }),
      courierSpec({ x: -7.2, y: 2.45, z: 0 }),
    ],
    bonds: [],
    suggestedBonds: [['beamL', 'beamM', '+'], ['beamM', 'beamR', '+']],
  },

  // ────────────────────────────────────────────────────────────── 03
  {
    id: 'import',
    name: 'IMPORT',
    short: 'New atom',
    objective: 'The wood lattice cannot close the high triangle. Import the ANCHORSTONE from the external pedestal and carry it to the central arch.',
    rule: 'Fig 6 · Mixing old blocks makes no new block. Only IMPORT expands atoms(Γ) and moves reach.',
    hint: 'Press 2 (IMPORT), click the brass cube on the rear pedestal, then click the glowing arch marker. Bond (3) the imported stone to both planks; F (PULSE) nudges the courier across.',
    bits: 30, actions: 7,
    anchors: [
      { name: 'A', pos: { x: 4.2, y: 1.3, z: 1.0 }, radius: 1.0 },
      { name: 'B', pos: { x: -1.6, y: 2.2, z: 2.2 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 2.55, z: 2.2 }, radius: 0.8 },
    ],
    goal: { x: 4.2, y: 1.3, z: 1.0 },
    camera: { pos: [12, 10, 15], target: [0, 2.2, 0] },
    terrain: [
      solid('west', 8, 3, 6, 'limestone', { x: -5.5, y: 2.45, z: 0 }, { rotation: qz(-0.05), friction: 0.02 }),
      solid('westRamp', 6, 1, 5, 'limestone', { x: -4.2, y: 2.784, z: 0 }, { rotation: qz(-0.18), friction: 0.01 }),
      solid('launchRamp', 8, 2, 5, 'terracotta', { x: -2.8, y: 2.157, z: 0 }, { rotation: qz(-0.18), friction: 0.01 }),
      solid('east', 6, 3, 6, 'terracotta', { x: 6.0, y: -0.105, z: 0 }),    // top ≈ 0.645
      solid('ext', 4, 2, 3, 'slate', { x: 0, y: 0.5, z: -5.5 }),            // import pedestal
      // Static continuous -0.14 rad courier lane (local time) — clear of the lattice
      solid('bridgeBase', 20, 2, 6, 'slate', { x: 0.8, y: 0.85, z: 0 }, { rotation: qz(-0.14), friction: 0.01 }),
      // Parallel side ledge carrying the dynamic triangulation lattice
      solid('sideLedge', 14, 2, 4, 'slate', { x: 0.8, y: 0.85, z: 2.2 }, { rotation: qz(-0.14), friction: 0.01 }),
      solid('sideStopE', 2, 3, 4, 'brass', { x: 4.6, y: 1.2, z: 2.2 }),
      solid('sideStopW', 2, 3, 4, 'brass', { x: -3.0, y: 1.2, z: 2.2 }),
    ],
    clusters: [
      dyn('plank1', 7, 1, 3, 'wood', { x: -0.8, y: 1.819, z: 2.2 }, { rotation: qz(-0.14), friction: 0.01 }),
      dyn('plank2', 7, 1, 3, 'wood', { x: 2.6, y: 1.343, z: 2.2 }, { rotation: qz(-0.14), friction: 0.01 }),
      importSpec('anchorstone', { x: 0, y: 1.55, z: -5.5 }),
      courierSpec({ x: -5.2, y: 4.0, z: 0 }),
    ],
    bonds: [],
    tools: ['lumen', 'grab', 'bond', 'pulse', 'scan'],
    importTarget: { x: 0, y: 2.25, z: 2.2 },
  },

  // ────────────────────────────────────────────────────────────── 04
  {
    id: 'gradient',
    name: 'GRADIENT',
    short: 'Spendable difference',
    objective: 'A gradient is a difference you can spend. Illuminate the slate counterweight to tip the balance beam and lift the courier to the high terrace.',
    rule: 'Fig 13 · A gradient is not a distribution; it must be directed. Fig 12 · ACTIONS price testing.',
    hint: 'Shine the beam on the heavy slate counterweight first, then on the courier. F fires a PULSE for an extra push.',
    bits: 20, actions: 5,
    anchors: [
      { name: 'A', pos: { x: 6.2, y: 3.35, z: 0 }, radius: 0.7 },
      { name: 'B', pos: { x: -5.8, y: 1.85, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 1.15, z: 3.2 }, radius: 0.7 },
    ],
    goal: { x: 6.2, y: 3.35, z: 0 },
    camera: { pos: [12, 9, 15], target: [0, 2, 0] },
    terrain: [
      solid('west', 6, 3, 6, 'limestone', { x: -5.8, y: 1.0, z: 0 }),
      solid('high', 6, 5, 6, 'terracotta', { x: 6.2, y: 2.0, z: 0 }),
      solid('fulcrum', 2, 2, 3, 'slate', { x: 0, y: 0.25, z: 0 }),
      solid('c', 3, 1, 3, 'cobalt', { x: 0, y: 0.65, z: 3.2 }),
    ],
    clusters: [
      dyn('seesaw', 12, 1, 3, 'wood', { x: 0, y: 1.65, z: 0 }),
      dyn('counter', 3, 3, 3, 'slate', { x: -4.1, y: 2.6, z: 0 }),
      dyn('relay', 3, 1, 3, 'cobalt', { x: 0, y: 1.05, z: 3.2 }),
      courierSpec({ x: 4.0, y: 2.45, z: 0 }),
    ],
    bonds: [['seesaw', 'counter', '+']],
    tools: ['lumen', 'grab', 'bond', 'pulse', 'scan', 'phase'],
  },

  // ────────────────────────────────────────────────────────────── 05
  {
    id: 'the-ground',
    name: 'THE GROUND',
    short: 'Unpersuadable anchor',
    objective: 'Two tilted decks agree with each other and drift. Only the fixed red Ground Anchor settles the verdict. Bridge to it, do not chase the decoys.',
    rule: 'Fig 2 · Anchors settle disputes; agreement without an outside anchor is self-referential drift.',
    hint: 'The red triangle never moves. Build a rigid + path from the launch deck straight to it; ignore the twin blue decks.',
    bits: 32, actions: 4,
    anchors: [
      { name: 'A', pos: { x: 0, y: 3.55, z: -3.6 }, radius: 0.8 },
      { name: 'B', pos: { x: -5.8, y: 2.35, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 1.15, z: 3.2 }, radius: 0.7 },
    ],
    goal: { x: 0, y: 3.55, z: -3.6 },
    camera: { pos: [10, 10, 14], target: [0, 2.2, -0.5] },
    terrain: [
      solid('launch', 6, 3, 6, 'limestone', { x: -5.8, y: 1.0, z: 0 }),
      solid('groundTower', 4, 5, 4, 'crimson', { x: 0, y: 1.5, z: -3.6 }), // top 4.0
      solid('c', 3, 1, 3, 'cobalt', { x: 0, y: 0.65, z: 3.2 }),
      solid('decoyL', 4, 2, 4, 'glass', { x: 2.6, y: 0.5, z: 2.6 }),
      solid('decoyR', 4, 2, 4, 'glass', { x: -2.6, y: 0.5, z: 2.6 }),
    ],
    clusters: [
      dyn('deckL', 6, 1, 3, 'wood', { x: -2.6, y: 3.3, z: -2.8 }),
      dyn('deckR', 6, 1, 3, 'wood', { x: 0.6, y: 3.3, z: -2.8 }),
      dyn('relay', 3, 1, 3, 'cobalt', { x: 0, y: 1.05, z: 3.2 }),
      courierSpec({ x: -5.8, y: 2.55, z: 0 }),
    ],
    bonds: [],
    tools: ['lumen', 'grab', 'bond', 'pulse', 'scan', 'phase'],
    suggestedBonds: [['deckL', 'deckR', '+']],
  },

  // ────────────────────────────────────────────────────────────── 06
  {
    id: 'round-trip',
    name: 'ROUND TRIP',
    short: 'Two scales',
    objective: 'A head-start brace comes down from the coarser scale; tune the micro bonds, then import the final keystone. Switching readings beats repeating one tool.',
    rule: 'Fig 4 · Only methods cross up, only head starts come down. Fig 7 · Change the room on what the last got wrong.',
    hint: 'Use SCAN (5) to read residuals, BOND (3) with ∥ BRACE, then IMPORT (2) the keystone into the crown.',
    bits: 40, actions: 6,
    anchors: [
      { name: 'A', pos: { x: 6.0, y: 4.35, z: 0 }, radius: 0.8 },
      { name: 'B', pos: { x: -6.0, y: 2.35, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 4.75, z: 0 }, radius: 0.8 },
    ],
    goal: { x: 6.0, y: 4.35, z: 0 },
    camera: { pos: [13, 10, 16], target: [0, 2.8, 0] },
    terrain: [
      solid('west', 6, 3, 6, 'limestone', { x: -6.0, y: 1.0, z: 0 }),
      solid('east', 6, 6, 6, 'terracotta', { x: 6.0, y: 3.0, z: 0 }),
      solid('crown', 3, 2, 3, 'slate', { x: 0, y: 3.75, z: 0 }),
      solid('ext', 3, 2, 3, 'slate', { x: 0, y: 0.5, z: -5.5 }),
    ],
    clusters: [
      dyn('braceL', 7, 1, 3, 'wood', { x: -2.4, y: 2.9, z: 0 }),
      dyn('braceR', 7, 1, 3, 'wood', { x: 4.0, y: 4.0, z: 0 }),
      importSpec('keystone', { x: 0, y: 2.15, z: -5.5 }, 'KEYSTONE'),
      courierSpec({ x: -6.0, y: 2.55, z: 0 }),
    ],
    bonds: [],
    tools: ['lumen', 'grab', 'bond', 'pulse', 'scan', 'phase'],
    suggestedBonds: [['braceL', 'braceR', '∥']],
    importTarget: { x: 0, y: 3.4, z: 0 },
  },

  // ────────────────────────────────────────────────────────────── 07
  {
    id: 'solstice',
    name: 'SOLSTICE SANDBOX',
    short: 'Free demolition',
    objective: 'No objective. Demolish the miniature survey town with PULSE and local time. Residuals are read per slot, never averaged.',
    rule: 'Fig 9 · Verdict, lookup, narrowing. Fig 13 · Remove one of the six and the structure stops.',
    hint: 'Hold LMB to advance time in the beam, F to detonate, G to grab debris, R to rebuild.',
    bits: 999, actions: 999, sandbox: true,
    anchors: [
      { name: 'A', pos: { x: -4.5, y: 1.3, z: 0 }, radius: 0.7 },
      { name: 'B', pos: { x: 4.5, y: 1.3, z: 0 }, radius: 0.7 },
      { name: 'C', pos: { x: 0, y: 1.3, z: 4.5 }, radius: 0.7 },
    ],
    goal: { x: 0, y: -20, z: 0 },
    camera: { pos: [14, 12, 16], target: [0, 2, 0] },
    terrain: [
      solid('plaza', 20, 1, 20, 'limestone', { x: 0, y: -0.25, z: 0 }),
      solid('plinthA', 3, 1, 3, 'terracotta', { x: -4.5, y: 0.75, z: 0 }),
      solid('plinthB', 3, 1, 3, 'terracotta', { x: 4.5, y: 0.75, z: 0 }),
      solid('plinthC', 3, 1, 3, 'terracotta', { x: 0, y: 0.75, z: 4.5 }),
    ],
    clusters: (() => {
      const list = [];
      // Bell tower — terracotta + cobalt windows
      for (let level = 0; level < 7; level++) {
        const y = 1.2 + level * 1.0;
        list.push(dyn(`tower_${level}`, 4, 2, 4, level % 2 ? 'terracotta' : 'limestone', { x: 2.6, y, z: -1.5 }));
      }
      // Arcade columns + lintels
      for (let i = -2; i <= 2; i++) {
        list.push(dyn(`col_${i}`, 2, 5, 2, 'limestone', { x: i * 2.2, y: 3.0, z: 2.0 }));
      }
      for (let i = -1; i <= 1; i++) {
        list.push(dyn(`lintel_${i}`, 4, 1, 2, 'wood', { x: i * 2.2 + 1.1, y: 5.75, z: 2.0 }));
      }
      // Cobalt tiled wall
      for (let i = 0; i < 3; i++) list.push(dyn(`wall_${i}`, 6, 2, 1, 'cobalt', { x: -4.0, y: 1.5 + i * 2.0, z: -2.5 }));
      // Stacked crates
      for (let i = 0; i < 8; i++) list.push(dyn(`crate_${i}`, 2, 2, 2, i % 3 ? 'wood' : 'glass', { x: -3.0 + (i % 4) * 1.05, y: 1.1 + Math.floor(i / 4) * 1.05, z: 3.0 }));
      return list;
    })(),
    bonds: [],
  },
];
