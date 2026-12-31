import { BOND_TYPES } from '../physics/PhysicsWorld.js';
import { MATERIALS } from '../render/Materials.js';

/**
 * LUMENFALL rule system — mechanics derived from the Tether figures:
 *
 *  Fig 13 (Minimum Viable Set): six load-bearing invariants, two teams
 *    STATES     space · time · energy
 *    STRUCTURES spectrum · gradient · network
 *    Remove any one and a structure cannot be certified.
 *  Fig 12 (The Bond): same atoms + different bond = different thing;
 *    two currencies (BITS = description, ACTIONS = testing) never summed.
 *  Fig 2 (The Ground): three unpersuadable anchors settle the verdict.
 *  Fig 6 (Closure & Import): recombination cannot add a new atom;
 *    special atoms must be IMPORTED across a seam.
 *  Fig 1 (Agent Loop): residual measured per slot, never aggregated.
 *  Fig 7 (Room Chain): repeating one instrument on one slot goes stale (ρ→1).
 */

export const SIX = [
  { key: 'space',    label: 'SPACE',    team: 'state' },
  { key: 'time',     label: 'TIME',     team: 'state' },
  { key: 'energy',   label: 'ENERGY',   team: 'state' },
  { key: 'spectrum', label: 'SPECTRUM', team: 'structure' },
  { key: 'gradient', label: 'GRADIENT', team: 'structure' },
  { key: 'network',  label: 'NETWORK',  team: 'structure' },
];

export const INSTRUMENTS = [
  { id: 'lumen',  num: '1', glyph: '◉', name: 'LUMEN',   sub: 'local time',  desc: 'Hold LMB: time moves only where the beam lands.' },
  { id: 'grab',   num: '2', glyph: '✥', name: 'IMPORT',  sub: 'grab / place',desc: 'Grab a cluster or import atom; click to place it.' },
  { id: 'bond',   num: '3', glyph: '⛓', name: 'BOND',    sub: 'isomerism',   desc: 'Bond two clusters; same voxels, different bond, different thing.' },
  { id: 'pulse',  num: '4', glyph: '✦', name: 'PULSE',   sub: 'energy',      desc: 'Spend an ACTION to apply impulse to lit bodies.' },
  { id: 'scan',   num: '5', glyph: '▦', name: 'SCAN',    sub: 'per-slot R',  desc: 'Six readings: reveals per-slot residuals & first broken link.' },
  { id: 'phase',  num: '6', glyph: '◐', name: 'PHASE',   sub: 'invert / hold',desc: 'Invert the beam (time in shadow) or freeze the whole room.' },
];

export const RULE_CITATIONS = {
  ground:   'Fig 2 · fixed outside measurement',
  bond:     'Fig 12 · same atoms, different bond, different thing',
  six:      'Fig 13 · six load-bearing terms, cross-team only',
  import:   'Fig 6 · import is the only wall-mover',
  residual: 'Fig 1 · per-slot residual, never aggregated',
  stale:    'Fig 7 · stale chain ρ≈1 = motion without progress',
  currency: 'Fig 12 · BITS price description, ACTIONS price testing',
  readings: 'Fig 14 · each reading complete for one question, blind to others',
  chain:    'Fig 3 · find the first missing link',
};

export class Rules {
  constructor(level) {
    this.level = level;
    this.bits = level.bits;
    this.actions = level.actions;
    this.bitsSpent = 0;
    this.actionsSpent = 0;
    this.anchorsLive = [false, false, false];
    this.groundClosed = false;
    this.courierDelivered = false;
    this.stalePairs = new Map();
    this.importedAtoms = new Set();
    this.firstBrokenLink = null;
    this.slots = [];
  }

  spend(kind, amount) {
    if (kind === 'bits') {
      if (this.bits < amount) return false;
      this.bits -= amount; this.bitsSpent += amount; return true;
    }
    if (this.actions < amount) return false;
    this.actions -= amount; this.actionsSpent += amount; return true;
  }

  refund(kind, amount) {
    if (kind === 'bits') { this.bits += amount; this.bitsSpent = Math.max(0, this.bitsSpent - amount); }
    else { this.actions += amount; this.actionsSpent = Math.max(0, this.actionsSpent - amount); }
  }

  /** Fig 7: repeated use of one instrument on one slot erodes progress. */
  touchSlot(cluster, instrument) {
    if (!cluster) return 1;
    if (cluster.lastInstrument === instrument) cluster.stale = Math.min(4, cluster.stale + 1);
    else { cluster.stale = 0; cluster.lastInstrument = instrument; }
    return 1 / (1 + cluster.stale * 0.32);
  }

  /** Contact/bond graph — a cluster is grounded if it reaches an anchor or static terrain. */
  buildNetwork(clusters, anchors, terrain) {
    const nodes = clusters.filter(c => !c.removed && c.kind !== 'anchor');
    const adj = new Map(nodes.map(c => [c.id, []]));
    const root = new Map();

    for (const a of nodes) {
      if (a.static) root.set(a.id, a.id);
      else {
        for (const t of terrain) {
          if (this._touching(a, { state: { pos: t.pos }, radius: t.radius })) { root.set(a.id, a.id); break; }
        }
      }
    }
    for (const a of anchors) {
      for (const c of nodes) {
        if (this._touching(c, { state: { pos: a.pos }, radius: a.radius })) {
          root.set(c.id, 'GROUND');
        }
      }
    }
    // bonds + proximity contacts
    for (const b of this.bondsRef || []) {
      if (adj.has(b.a.id) && adj.has(b.b.id)) {
        adj.get(b.a.id).push(b.b.id); adj.get(b.b.id).push(b.a.id);
      }
    }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      if (this._touching(nodes[i], nodes[j])) {
        adj.get(nodes[i].id).push(nodes[j].id);
        adj.get(nodes[j].id).push(nodes[i].id);
      }
    }
    // propagate ground labels
    for (let pass = 0; pass < nodes.length + 2; pass++) {
      let changed = false;
      for (const n of nodes) {
        if (root.get(n.id) === 'GROUND') continue;
        for (const nid of adj.get(n.id)) {
          if (root.get(nid) === 'GROUND') { root.set(n.id, 'GROUND'); changed = true; break; }
        }
      }
      if (!changed) break;
    }
    return { nodes, adj, root };
  }

  _touching(a, b) {
    if (!a.state || !b.state) return false;
    const d = Math.hypot(a.state.pos.x - b.state.pos.x, a.state.pos.y - b.state.pos.y, a.state.pos.z - b.state.pos.z);
    return d <= a.radius + b.radius + 0.14;
  }

  /** Evaluate every slot separately (Fig 1) and settle the three ground anchors (Fig 2). */
  evaluate(clusters, anchors, terrain, courier, bonds, goal) {
    this.bondsRef = bonds;
    const { nodes, adj, root } = this.buildNetwork(clusters, anchors, terrain);
    const slots = [];

    for (const c of nodes) {
      if (c.kind === 'decor') continue;
      const grounded = root.get(c.id) === 'GROUND';
      const speed = c.state ? Math.hypot(c.state.vel.x, c.state.vel.y, c.state.vel.z) : 0;
      const bars = {
        space:    grounded ? 0 : 0.85,
        time:     (c.lit < 0.05 && speed > 0.2) ? 0.9 : Math.min(0.8, c.stale * 0.25),
        energy:   Math.min(1, speed / 6),
        spectrum: Math.min(1, c.stress / Math.max(10, c.strength * 0.6)),
        gradient: c.kind === 'courier' ? Math.min(1, Math.max(0, (c.state.pos.y - goal.y) / 4)) : 0,
        network:  grounded ? (c.bonds.length ? 0.1 : 0.45) : 1,
      };
      const codes = [];
      if (bars.space > 0.5) codes.push('R_space: no ground contact');
      if (bars.time > 0.5) codes.push(c.stale > 1 ? 'R_time: stale tool ρ→1' : 'R_time: unlit drift');
      if (bars.energy > 0.7) codes.push('R_energy: budget overflow');
      if (bars.spectrum > 0.6) codes.push('R_spectrum: strength exceeded');
      if (bars.network > 0.5) codes.push('R_network: outside ground graph');
      slots.push({ id: c.id, label: c.kind === 'courier' ? 'COURIER' : c.atom || c.materialKey.toUpperCase(), bars, codes, grounded });
    }

    // Three Ground Anchors (Fig 2): static terrain never certifies an anchor.
    // Only a dynamic, ground-connected cluster (player-bonded / imported / courier)
    // can settle an anchor — agreement between decoys is not evidence.
    this.anchorsLive = anchors.map(a => {
      for (const c of nodes) {
        // Fig 12: the bond carries information the operands do not — a bare
        // touching block is not a triangulated claim; a bond (or the courier) is.
        const bonded = (c.bonds && c.bonds.length > 0) || c.kind === 'courier';
        if (!c.static && bonded && root.get(c.id) === 'GROUND' && this._touching(c, { state: { pos: a.pos }, radius: a.radius })) return true;
      }
      return false;
    });
    this.groundClosed = this.anchorsLive.every(Boolean);

    // Fig 3: name the first missing link in the dependency chain
    const ungrounded = slots.filter(s => !s.grounded);
    const courierSlot = slots.find(s => s.label === 'COURIER');
    if (ungrounded.length) this.firstBrokenLink = `${ungrounded[0].id} · link 1/5 PERCEPTION → no real ground contact`;
    else if (!this.groundClosed) this.firstBrokenLink = `link 2/5 VOCABULARY → ${this.anchorsLive.filter(x => !x).length} anchor(s) unbound`;
    else if (courierSlot && courierSlot.bars.gradient > 0.45) this.firstBrokenLink = 'link 4/5 PLANNING → courier needs a spendable gradient';
    else this.firstBrokenLink = 'link 5/5 LEARN AND CARRY → ground settled';

    this.slots = slots;
    return slots;
  }

  get status() {
    return {
      bits: this.bits, actions: this.actions,
      bitsSpent: this.bitsSpent, actionsSpent: this.actionsSpent,
      anchorsLive: this.anchorsLive, groundClosed: this.groundClosed,
      courierDelivered: this.courierDelivered,
      firstBrokenLink: this.firstBrokenLink,
      slots: this.slots,
    };
  }
}

export function bondLabel(type) {
  return BOND_TYPES[type] ? `${type} ${BOND_TYPES[type].name}` : 'NONE';
}
