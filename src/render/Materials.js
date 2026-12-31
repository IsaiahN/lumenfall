import * as THREE from 'three';

/**
 * Procedural architectural materials inspired by the reference videos:
 *  - warm limestone / stucco + terracotta brick + cobalt ceramic tile (Solstice Metropolis, @ty_kra_lab, @nieltenghu)
 *  - charcoal slate + crimson lacquer (Daedalus)
 *  - brushed brass fixtures + solar blue glass
 * No external image assets: everything is generated into canvases at boot so the
 * game works offline inside a PICO WebView APK.
 */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function grain(ctx, size, amount, seed, alpha = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < amount; i++) {
    const x = r() * size, y = r() * size;
    const v = r() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * (0.3 + r() * 0.7)})`;
    const s = 1 + r() * 2.4;
    ctx.fillRect(x, y, s, s);
  }
}

function toTex(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

function limestoneTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#e4d7c0';
  g.fillRect(0, 0, size, size);
  const r = rng(11);
  // soft plaster mottling
  for (let i = 0; i < 90; i++) {
    const x = r() * size, y = r() * size, rad = 10 + r() * 42;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const warm = r() > 0.45;
    grd.addColorStop(0, warm ? 'rgba(196,170,138,0.11)' : 'rgba(255,248,232,0.13)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  grain(g, size, 2600, 12, 0.055);
  return toTex(c);
}

function terracottaTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#b9a891'; // mortar
  g.fillRect(0, 0, size, size);
  const rows = 8, cols = 4, bw = size / cols, bh = size / rows;
  const r = rng(23);
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + off + 2, y = row * bh + 2;
      const w = bw - 4, h = bh - 4;
      const tone = 0.86 + r() * 0.24;
      const rr = Math.round(196 * tone), gg = Math.round(108 * tone), bb = Math.round(77 * tone);
      g.fillStyle = `rgb(${rr},${gg},${bb})`;
      g.fillRect(x, y, w, h);
      // brick edge shading
      g.fillStyle = 'rgba(60,25,15,0.12)';
      g.fillRect(x, y + h - 3, w, 3);
      g.fillStyle = 'rgba(255,220,190,0.08)';
      g.fillRect(x, y, w, 2);
    }
  }
  grain(g, size, 1800, 24, 0.07);
  return toTex(c);
}

function cobaltTileTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#ded5c3'; // grout
  g.fillRect(0, 0, size, size);
  const n = 4, cell = size / n;
  const r = rng(37);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x * cell + 2, py = y * cell + 2, s = cell - 4;
      const shade = (x + y) % 2 === 0;
      g.fillStyle = shade ? '#efe9db' : '#2e5f9e';
      g.fillRect(px, py, s, s);
      // ceramic star/rosette motif
      g.save();
      g.translate(px + s / 2, py + s / 2);
      g.strokeStyle = shade ? 'rgba(46,95,158,0.72)' : 'rgba(239,233,219,0.75)';
      g.lineWidth = 1.6;
      for (let k = 0; k < 8; k++) {
        g.rotate(Math.PI / 4);
        g.beginPath();
        g.ellipse(0, -s * 0.25, s * 0.08, s * 0.22, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath(); g.arc(0, 0, s * 0.09, 0, Math.PI * 2);
      g.fillStyle = shade ? '#2e5f9e' : '#efe9db'; g.fill();
      g.restore();
      // glaze highlight
      const grd = g.createLinearGradient(px, py, px + s, py + s);
      grd.addColorStop(0, 'rgba(255,255,255,0.22)');
      grd.addColorStop(0.45, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(px, py, s, s);
    }
  }
  grain(g, size, 800, 38, 0.03);
  return toTex(c);
}

function slateTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#43505e';
  g.fillRect(0, 0, size, size);
  const r = rng(53);
  for (let i = 0; i < 140; i++) {
    const x = r() * size, y = r() * size, w = 10 + r() * 70, h = 4 + r() * 18;
    g.fillStyle = r() > 0.5 ? 'rgba(22,32,46,0.12)' : 'rgba(150,178,200,0.07)';
    g.fillRect(x, y, w, h);
  }
  grain(g, size, 2200, 54, 0.06);
  return toTex(c);
}

function brassTex() {
  const size = 256;
  const [c, g] = canvas(size);
  const grd = g.createLinearGradient(0, 0, size, size);
  grd.addColorStop(0, '#c99646'); grd.addColorStop(.4, '#e8c17a');
  grd.addColorStop(.7, '#a97a34'); grd.addColorStop(1, '#d8ab60');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const r = rng(71);
  for (let i = 0; i < 400; i++) {
    const y = r() * size;
    g.fillStyle = `rgba(255,240,200,${0.02 + r() * 0.05})`;
    g.fillRect(0, y, size, 1);
  }
  return toTex(c);
}

function woodTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#b58452';
  g.fillRect(0, 0, size, size);
  const r = rng(89);
  for (let i = 0; i < 80; i++) {
    const y = r() * size;
    g.strokeStyle = r() > .5 ? 'rgba(95,58,28,0.18)' : 'rgba(232,192,140,0.14)';
    g.lineWidth = 0.8 + r() * 2;
    g.beginPath(); g.moveTo(0, y);
    g.bezierCurveTo(size * .3, y + (r() - .5) * 8, size * .7, y + (r() - .5) * 8, size, y);
    g.stroke();
  }
  // vertical slats
  for (let x = 0; x < size; x += 32) {
    g.fillStyle = 'rgba(60,35,15,0.25)'; g.fillRect(x, 0, 2, size);
  }
  return toTex(c);
}

function glassTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#376793';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = 'rgba(190,225,255,0.45)';
  g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  const grd = g.createLinearGradient(0, 0, size, size);
  grd.addColorStop(0, 'rgba(210,235,255,0.35)');
  grd.addColorStop(.5, 'rgba(210,235,255,0.02)');
  grd.addColorStop(1, 'rgba(10,30,60,0.2)');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  return toTex(c);
}

function crimsonTex() {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#d6322a';
  g.fillRect(0, 0, size, size);
  grain(g, size, 1200, 101, 0.05);
  g.strokeStyle = 'rgba(255,180,84,0.35)';
  g.lineWidth = 2;
  g.strokeRect(10, 10, size - 20, size - 20);
  return toTex(c);
}

export const MATERIALS = {
  limestone:  { label: 'LIMESTONE', color: 0xe8dcc6, rough: 0.86, metal: 0.02, density: 1.0,  strength: 42, rank: 2 },
  terracotta: { label: 'TERRACOTTA',color: 0xc26b4d, rough: 0.82, metal: 0.00, density: 1.25, strength: 58, rank: 3 },
  cobalt:     { label: 'COBALT TILE',color: 0x3e72b4, rough: 0.35, metal: 0.08, density: 1.1,  strength: 36, rank: 2 },
  slate:      { label: 'SLATE',     color: 0x4a5a6b, rough: 0.90, metal: 0.04, density: 1.6,  strength: 80, rank: 4 },
  brass:      { label: 'BRASS',     color: 0xd9ad66, rough: 0.32, metal: 0.78, density: 2.1,  strength: 110,rank: 5 },
  wood:       { label: 'CEDAR',     color: 0xb78552, rough: 0.78, metal: 0.00, density: 0.65, strength: 26, rank: 1 },
  glass:      { label: 'GLASS',     color: 0x6ea8d8, rough: 0.14, metal: 0.10, density: 0.8,  strength: 18, rank: 1 },
  crimson:    { label: 'GROUND RED',color: 0xe3382f, rough: 0.42, metal: 0.12, density: 1.2,  strength: 95, rank: 5 },
};

const TEX_FN = {
  limestone: limestoneTex, terracotta: terracottaTex, cobalt: cobaltTileTex,
  slate: slateTex, brass: brassTex, wood: woodTex, glass: glassTex, crimson: crimsonTex,
};

export function buildMaterials() {
  const out = {};
  for (const [key, def] of Object.entries(MATERIALS)) {
    const map = TEX_FN[key]();
    out[key] = new THREE.MeshStandardMaterial({
      map,
      color: 0xffffff,
      roughness: def.rough,
      metalness: def.metal,
      envMapIntensity: 0.8,
    });
    // clone for "frozen" tinted state (cool shadow, desaturated)
    out[key + '_frozen'] = new THREE.MeshStandardMaterial({
      map,
      color: 0x7d93b2,
      roughness: Math.min(1, def.rough + 0.1),
      metalness: def.metal * 0.5,
      emissive: 0x101d33,
      emissiveIntensity: 0.22,
    });
    // clone for "hot" (stressed / selected) state
    out[key + '_hot'] = new THREE.MeshStandardMaterial({
      map,
      color: 0xffffff,
      roughness: def.rough,
      metalness: def.metal,
      emissive: 0xe3382f,
      emissiveIntensity: 0.28,
    });
  }
  return out;
}
