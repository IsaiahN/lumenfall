import { INSTRUMENTS, SIX, RULE_CITATIONS } from './Rules.js';
import { BOND_TYPES } from '../physics/PhysicsWorld.js';
import { LEVELS } from './Levels.js';

export class HUD {
  constructor(handlers) {
    this.h = handlers;
    this.el = Object.fromEntries([
      'fps', 'lens-val', 'solver-val', 'level-tag', 'level-name', 'objective', 'rule-note',
      'bits', 'actions', 'tri-state', 'ground-state', 'instruments', 'bond-list', 'bond-strip',
      'residuals', 'res-list', 'toast', 'overlay', 'level-grid', 'result', 'result-kicker',
      'result-title', 'result-detail', 'beam-flash', 'music-btn', 'toast-text', 'reticle',
    ].map(id => [id, document.getElementById(id)]));
    this.toastTimer = null;
    this._buildDock();
    this._buildLevelGrid();
    document.getElementById('start-btn').addEventListener('click', () => this.h.start(this.selectedLevel));
    document.getElementById('sandbox-btn').addEventListener('click', () => this.h.start(LEVELS.length - 1));
    document.getElementById('retry-btn').addEventListener('click', () => this.h.reset());
    document.getElementById('next-btn').addEventListener('click', () => this.h.next());
    this.el['music-btn'].addEventListener('click', () => this.h.music());
  }

  _buildDock() {
    this.el.instruments.innerHTML = '';
    for (const inst of INSTRUMENTS) {
      const d = document.createElement('div');
      d.className = 'inst';
      d.dataset.id = inst.id;
      d.innerHTML = `<span class="num">${inst.num}</span><span class="glyph"><svg aria-hidden="true"><use href="#ico-${inst.id}"/></svg></span><span class="name">${inst.name}</span><span class="sub">${inst.sub}</span>`;
      d.title = inst.desc;
      d.addEventListener('click', () => this.h.instrument(inst.id));
      this.el.instruments.appendChild(d);
    }
    this.el['bond-list'].innerHTML = '';
    for (const [sym, def] of Object.entries(BOND_TYPES)) {
      const s = document.createElement('span');
      s.className = 'bond-chip';
      s.dataset.sym = sym;
      s.textContent = `${sym} ${def.name}`;
      s.title = `${def.desc} · ${def.cost} BITS`;
      s.addEventListener('click', () => this.h.bond(sym));
      this.el['bond-list'].appendChild(s);
    }
  }

  _loadBest() {
    try { return JSON.parse(localStorage.getItem('lumenfall_best') || '{}'); } catch { return {}; }
  }

  saveBest(levelId, bitsSpent, actionsSpent) {
    const best = this._loadBest();
    const prev = best[levelId] || {};
    // Two separate currencies, ranked on two axes — never summed (Fig 12).
    best[levelId] = {
      bits: prev.bits === undefined ? bitsSpent : Math.min(prev.bits, bitsSpent),
      actions: prev.actions === undefined ? actionsSpent : Math.min(prev.actions, actionsSpent),
    };
    try { localStorage.setItem('lumenfall_best', JSON.stringify(best)); } catch {}
  }

  _buildLevelGrid() {
    this.el['level-grid'].innerHTML = '';
    this.selectedLevel = 0;
    const best = this._loadBest();
    LEVELS.forEach((lvl, i) => {
      const d = document.createElement('div');
      d.className = 'lvl-card' + (i === 0 ? ' selected' : '');
      const rec = best[lvl.id];
      const pip = rec ? ' ◆' : '';
      const sub = rec ? `best ${rec.bits}b / ${rec.actions}a` : lvl.short;
      d.innerHTML = `<div class="n">${String(i + 1).padStart(2, '0')} / 07${pip}</div><div class="t">${lvl.name}</div><div class="d">${sub}</div>`;
      d.addEventListener('click', () => {
        this.selectedLevel = i;
        [...this.el['level-grid'].children].forEach((c, j) => c.classList.toggle('selected', j === i));
      });
      this.el['level-grid'].appendChild(d);
    });
  }

  showOverlay(show) { this.el.overlay.classList.toggle('show', show); }
  showResult(show, data = {}) {
    this.el.result.classList.toggle('show', show);
    if (show) {
      this.el['result-kicker'].textContent = data.kicker || 'TRIANGULATION COMPLETE';
      this.el['result-title'].textContent = data.title || 'GROUND SETTLED';
      this.el['result-detail'].innerHTML = data.detail || '';
    }
  }

  setLevel(level, index, backend) {
    this.el['level-tag'].textContent = `${String(index + 1).padStart(2, '0')} / 07`;
    this.el['level-name'].textContent = level.name;
    this.el.objective.textContent = level.objective;
    this.el['rule-note'].textContent = level.rule;
    this.el['solver-val'].textContent = backend.toUpperCase();
    this.showResult(false);
  }

  setTools(tools) {
    this.allowedTools = tools || INSTRUMENTS.map(i => i.id);
    [...this.el.instruments.children].forEach(c => c.classList.toggle('locked', !this.allowedTools.includes(c.dataset.id)));
  }

  setInstrument(id) {
    [...this.el.instruments.children].forEach(c => c.classList.toggle('active', c.dataset.id === id));
    this.el['bond-strip'].classList.toggle('show', id === 'bond');
    this.el.residuals.classList.toggle('show', id === 'scan');
  }

  setBond(sym) {
    [...this.el['bond-list'].children].forEach(c => c.classList.toggle('active', c.dataset.sym === sym));
  }

  setBeam(on) {
    this.el['beam-flash'].classList.toggle('on', on);
    this.el.reticle.classList.toggle('on', on);
  }

  setMusic(state) {
    this.el['music-btn'].textContent = state === 'on' ? 'MUSIC ON [M]'
      : state === 'off' ? 'MUSIC OFF [M]' : 'MUSIC N/A';
    this.el['music-btn'].classList.toggle('muted', state !== 'on');
    this.el['music-btn'].title = state === 'unavailable'
      ? 'Ambient playlist unavailable' : 'Toggle ambient music (M)';
  }

  toast(msg, ms = 3200) {
    this.el['toast-text'].textContent = msg;
    this.el.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), ms);
  }

  update(status, perf) {
    this.el.fps.textContent = `${perf.fps} fps`;
    this.el.reticle.style.setProperty('--ap', `${Math.round(Math.max(18, Math.min(42, 12 + perf.beamWidth * 3.2)))}px`);
    this.el['lens-val'].textContent = `24mm · f/4.0 · AF ${perf.dist.toFixed(1)}m · BEAM ${perf.beamWidth.toFixed(1)}m`;
    this.el.bits.textContent = status.bits;
    this.el.actions.textContent = status.actions;
    [...this.el['tri-state'].children].forEach((p, i) => p.classList.toggle('live', !!status.anchorsLive[i]));
    this.el['ground-state'].textContent = status.groundClosed ? 'GROUND: SETTLED · CORE OPEN' : `GROUND: ${status.anchorsLive.filter(Boolean).length}/3 BOUND`;
    this.el['ground-state'].classList.toggle('live', status.groundClosed);

    // Per-slot residuals (Fig 1) — never averaged
    const slots = status.slots.slice(0, 5);
    this.el['res-list'].innerHTML = slots.map(s => {
      const bars = SIX.map(k => {
        const v = s.bars[k.key] || 0;
        return `<i class="${v > 0.6 ? 'hot' : v > 0.28 ? 'warm' : ''}" title="${k.label}"></i>`;
      }).join('');
      return `<div class="res-item"><div class="res-name"><span>${s.id} · ${s.label}</span><span>${s.grounded ? 'G' : '⊥'}</span></div><div class="res-bars">${bars}</div>${s.codes[0] ? `<div class="res-code">${s.codes[0]}</div>` : ''}</div>`;
    }).join('') + (status.firstBrokenLink ? `<div class="res-code" style="margin-top:6px;color:#ffb454">${status.firstBrokenLink}</div>` : '');
  }
}
