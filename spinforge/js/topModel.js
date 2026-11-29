// Prozedurale 3D-Modelle der Kreisel: Spitze, Gewichtsscheibe, Angriffsring, Kern.
import * as THREE from 'three';
import { getPart } from './parts.js';

const TAU = Math.PI * 2;
const geoCache = new Map();
const texCache = new Map();

// Höhen der Bauteile (Ursprung = Kontaktpunkt der Spitze)
export const LAYOUT = { tip: [0, 0.17], disk: [0.2, 0.3], ring: [0.3, 0.44], core: [0.44, 0.6] };

function frac(x) { return x - Math.floor(x); }

// Umriss-Funktionen der Angriffsringe: r(θ) mit θ in Drehrichtung
const RING_PROFILES = {
  crescent: (u) => 0.47 + 0.15 * (u < 0.78 ? Math.pow(u / 0.78, 1.8) : Math.max(0, 1 - (u - 0.78) / 0.09)),
  blade: (u) => 0.45 + 0.19 * (u < 0.5 ? Math.pow(u / 0.5, 0.8) : Math.max(0, 1 - (u - 0.5) / 0.06)),
  bumps: (u) => 0.545 + 0.055 * Math.pow(Math.max(0, Math.cos(TAU * (u - 0.5))), 5),
  smooth: (u) => 0.6 - 0.008 * Math.pow(Math.cos(TAU * u * 3), 2),
  gear: (u) => 0.53 + 0.09 * smoothStep(0.18, 0.26, u) * (1 - smoothStep(0.62, 0.7, u)),
  wings: (u) => 0.42 + 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 1.6),
  star: (u) => 0.45 + 0.18 * (1 - Math.abs(2 * u - 1)),
  hook: (u) => 0.46 + 0.18 * (u < 0.55 ? Math.pow(u / 0.55, 2.4) : u < 0.66 ? 1 : Math.max(0, 1 - (u - 0.66) / 0.07)),
};
export function ringOutline(shape, n, sign = 1, steps = 120) {
  const f = RING_PROFILES[shape] || RING_PROFILES.smooth;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const th = (i / steps) * TAU;
    const u = frac((sign > 0 ? th : TAU - th) * n / TAU);
    pts.push([Math.cos(th) * f(u), Math.sin(th) * f(u)]);
  }
  return pts;
}
function smoothStep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function ringShape(shape, n, sign, scale = 1, hole = 0.2) {
  const f = RING_PROFILES[shape] || RING_PROFILES.smooth;
  const N = 260;
  const s = new THREE.Shape();
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * TAU;
    const u = frac((sign > 0 ? th : TAU - th) * n / TAU);
    const r = f(u) * scale;
    const x = Math.cos(th) * r, y = Math.sin(th) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, TAU, true);
  s.holes.push(h);
  return s;
}

function ringGeometry(ring, sign) {
  const key = `ring:${ring.id}:${sign}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const [y0, y1] = LAYOUT.ring;
  const g = new THREE.ExtrudeGeometry(ringShape(ring.shape, ring.n, sign), {
    depth: (y1 - y0) - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + 0.015, 0);
  g.computeVertexNormals();
  const inlay = new THREE.ExtrudeGeometry(ringShape(ring.shape, ring.n, sign, 0.8, 0.24), { depth: 0.018, bevelEnabled: false, curveSegments: 8 });
  inlay.rotateX(-Math.PI / 2);
  inlay.translate(0, y1 + 0.004, 0);
  const out = { main: g, inlay };
  geoCache.set(key, out);
  return out;
}

function diskGeometry(disk) {
  const key = `disk:${disk.id}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const [y0, y1] = LAYOUT.disk;
  let shape = new THREE.Shape();
  let R = 0.5, holes = 6, holeR = 0.05, holeD = 0.33, thick = y1 - y0;
  if (disk.shape === 'octa' || disk.shape === 'titan') {
    const k = disk.shape === 'octa' ? 8 : 10;
    R = disk.shape === 'octa' ? 0.53 : 0.55;
    for (let i = 0; i <= k; i++) {
      const a = i / k * TAU + Math.PI / k;
      const rr = disk.shape === 'titan' && i % 2 ? R * 0.93 : R;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    if (disk.shape === 'titan') thick += 0.025;
  } else if (disk.shape === 'light') {
    R = 0.47;
    shape.absarc(0, 0, R, 0, TAU, false);
    holes = 5; holeR = 0.09; holeD = 0.29;
    thick -= 0.02;
  } else {
    R = disk.shape === 'wide' ? 0.56 : disk.shape === 'heavy' ? 0.51 : 0.5;
    shape.absarc(0, 0, R, 0, TAU, false);
    if (disk.shape === 'heavy') { thick += 0.03; holes = 0; }
    if (disk.shape === 'wide') { holes = 8; holeR = 0.04; holeD = 0.3; }
  }
  for (let i = 0; i < holes; i++) {
    const a = i / holes * TAU;
    const p = new THREE.Path();
    p.absarc(Math.cos(a) * holeD, Math.sin(a) * holeD, holeR, 0, TAU, true);
    shape.holes.push(p);
  }
  const center = new THREE.Path(); center.absarc(0, 0, 0.12, 0, TAU, true); shape.holes.push(center);
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + 0.01 - (thick - (y1 - y0)), 0);
  let rim = null;
  if (disk.shape === 'wide' || disk.shape === 'titan') {
    rim = new THREE.TorusGeometry(R - 0.015, 0.03, 8, 64);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, y0 + 0.02, 0);
  }
  const out = { main: g, rim, R };
  geoCache.set(key, out);
  return out;
}

function tipGeometry(tip) {
  const key = `tip:${tip.id}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const P = (x, y) => new THREE.Vector2(x, y);
  let pts;
  switch (tip.shape) {
    case 'flat': pts = [P(0, 0), P(0.085, 0), P(0.095, 0.015), P(0.085, 0.07), P(0.1, 0.1), P(0.2, 0.17)]; break;
    case 'rubber': pts = [P(0, 0), P(0.11, 0), P(0.12, 0.02), P(0.105, 0.075), P(0.11, 0.1), P(0.2, 0.17)]; break;
    case 'sharp': pts = [P(0, 0), P(0.012, 0.008), P(0.05, 0.08), P(0.09, 0.11), P(0.2, 0.17)]; break;
    case 'bearing': pts = [P(0, 0), P(0.015, 0.01), P(0.045, 0.06), P(0.06, 0.1), P(0.2, 0.17)]; break;
    case 'ball': {
      pts = [];
      for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(P(Math.cos(a) * 0.085, 0.085 + Math.sin(a) * 0.085)); }
      pts.push(P(0.1, 0.11), P(0.2, 0.17));
      break;
    }
    default: pts = [P(0, 0), P(0.05, 0), P(0.075, 0.03), P(0.085, 0.09), P(0.2, 0.17)];
  }
  pts.push(P(0.2, 0.2), P(0, 0.2));
  const g = new THREE.LatheGeometry(pts, 40);
  const housing = new THREE.CylinderGeometry(0.24, 0.21, 0.06, 40);
  housing.translate(0, 0.17, 0);
  let extra = null;
  if (tip.shape === 'bearing') { extra = new THREE.TorusGeometry(0.075, 0.018, 8, 24); extra.rotateX(Math.PI / 2); extra.translate(0, 0.085, 0); }
  const out = { main: g, housing, extra };
  geoCache.set(key, out);
  return out;
}

function coreGeometry() {
  if (geoCache.has('core')) return geoCache.get('core');
  const [y0] = LAYOUT.core;
  const P = (x, y) => new THREE.Vector2(x, y);
  const dome = new THREE.LatheGeometry([P(0.001, y0), P(0.25, y0), P(0.27, y0 + 0.03), P(0.25, y0 + 0.08), P(0.2, y0 + 0.12), P(0.16, y0 + 0.14), P(0.001, y0 + 0.145)], 48);
  const emblem = new THREE.CircleGeometry(0.155, 40);
  emblem.rotateX(-Math.PI / 2);
  emblem.translate(0, y0 + 0.148, 0);
  const out = { dome, emblem };
  geoCache.set('core', out);
  return out;
}

// --- Texturen ---------------------------------------------------------------
function canvasTex(key, size, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

export function drawGlyph(ctx, glyph, s, color) {
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.scale(s / 256, s / 256);
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 16; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = 18;
  ctx.beginPath();
  if (glyph === 'bolt') {
    ctx.moveTo(-14, -82); ctx.lineTo(-50, 10); ctx.lineTo(0, 10); ctx.lineTo(-18, 84); ctx.lineTo(52, -16); ctx.lineTo(4, -16); ctx.lineTo(26, -82); ctx.closePath(); ctx.fill();
  } else if (glyph === 'shield') {
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; const x = Math.cos(a) * 74, y = Math.sin(a) * 74; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; const x = Math.cos(a) * 36, y = Math.sin(a) * 36; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'swirl') {
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const t = i / 40; const a = t * 4.2 + k * TAU / 3; const r = 12 + t * 70; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
  } else if (glyph === 'thunder') {
    ctx.arc(0, 0, 76, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -60); ctx.lineTo(-30, 4); ctx.lineTo(6, 4); ctx.lineTo(-12, 62); ctx.lineTo(34, -12); ctx.lineTo(0, -12); ctx.lineTo(18, -60); ctx.closePath(); ctx.fill();
  } else if (glyph === 'eye') {
    ctx.moveTo(-84, 0); ctx.quadraticCurveTo(0, -78, 84, 0); ctx.quadraticCurveTo(0, 78, -84, 0); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function emblemTex(glyph, color) {
  return canvasTex(`emb:${glyph}:${color}`, 256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#20263a'); g.addColorStop(0.85, '#0b0e18'); g.addColorStop(1, '#05060a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, TAU); ctx.fill();
    ctx.strokeStyle = color; ctx.globalAlpha = 0.5; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2 - 8, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    drawGlyph(ctx, glyph, s, color);
  });
}

function blurTex(color, accent) {
  return canvasTex(`blur:${color}:${accent}`, 256, (ctx, s) => {
    const c = s / 2;
    ctx.clearRect(0, 0, s, s);
    const rg = ctx.createRadialGradient(c, c, s * 0.12, c, c, s / 2);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.45, hexA(accent, 0.25));
    rg.addColorStop(0.7, hexA(color, 0.55));
    rg.addColorStop(0.93, hexA(color, 0.7));
    rg.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, s, s);
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const r = s * (0.3 + Math.random() * 0.19);
      const a = Math.random() * TAU, l = 0.6 + Math.random() * 1.4;
      ctx.strokeStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.22})`;
      ctx.lineWidth = 1 + Math.random() * 2.5;
      ctx.beginPath(); ctx.arc(c, c, r, a, a + l); ctx.stroke();
    }
  });
}

export function radialTex() {
  return canvasTex('radial', 128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
}

export function hexA(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

function finishMaterial(color, finish, glow, opts = {}) {
  const p = { color: new THREE.Color(color), envMapIntensity: 1 };
  if (finish === 'matte') Object.assign(p, { metalness: 0.05, roughness: 0.72 });
  else if (finish === 'chrome') Object.assign(p, { metalness: 1, roughness: 0.12, envMapIntensity: 1.4 });
  else if (finish === 'neon') Object.assign(p, { metalness: 0.25, roughness: 0.35, emissive: new THREE.Color(glow), emissiveIntensity: opts.neon ?? 0.55 });
  else Object.assign(p, { metalness: 0.7, roughness: 0.3 });
  return new THREE.MeshStandardMaterial(p);
}

// --- Kreisel ----------------------------------------------------------------
export class TopView {
  constructor(cfg, { shadows = true, effects = true } = {}) {
    this.root = new THREE.Group();     // Position in der Welt
    this.tiltG = new THREE.Group();    // Kippen / Wackeln
    this.spinG = new THREE.Group();    // Drehung
    this.root.add(this.tiltG);
    this.tiltG.add(this.spinG);
    this.parts = {};
    this.shadows = shadows;
    this.effects = effects;
    this.visAngle = 0;
    this.tmpV = new THREE.Vector3();
    this.tmpQ = new THREE.Quaternion();
    this.downDir = new THREE.Vector3(1, 0, 0);
    this.downAmt = 0;
    this.tumble = new THREE.Vector3();
    if (effects) this.buildEffects();
    this.setConfig(cfg);
  }

  buildEffects() {
    const rt = radialTex();
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: rt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5,
    }));
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.y = 0.02;
    this.glow.scale.setScalar(2.4);
    this.glow.renderOrder = 2;
    this.root.add(this.glow);

    this.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: rt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.aura.position.y = 0.4;
    this.aura.scale.setScalar(2.2);
    this.root.add(this.aura);

    const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), new THREE.MeshBasicMaterial({
      wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    shield.position.y = 0.35;
    this.shield = shield;
    this.root.add(shield);

    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 48), new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, toneMapped: false, color: 0xffffff,
    }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.renderOrder = 2;
    this.glow.add(this.marker);
    this.marker.rotation.x = 0;
    this.marker.position.z = 0.001;

    this.cyclone = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.85 + i * 0.25, 0.02, 6, 48, Math.PI * 1.3), new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.15 + i * 0.18;
      this.cyclone.add(t);
    }
    this.root.add(this.cyclone);
  }

  setConfig(cfg) {
    this.cfg = { ...cfg };
    for (const k of Object.keys(this.parts)) { this.spinG.remove(this.parts[k]); disposeGroup(this.parts[k]); }
    this.parts = {};
    const sign = cfg.dir === 'L' ? -1 : 1;
    this.sign = sign;
    const ring = getPart('ring', cfg.ring), disk = getPart('disk', cfg.disk), tip = getPart('tip', cfg.tip), core = getPart('core', cfg.core);
    this.ringRadius = ring.radius;

    const steel = new THREE.MeshStandardMaterial({ color: disk.shape === 'titan' || disk.shape === 'heavy' ? 0x6e7688 : 0xb9c0cc, metalness: 1, roughness: 0.28 });
    const plastic = finishMaterial(cfg.accent, cfg.finish === 'chrome' ? 'metal' : cfg.finish, cfg.glow, { neon: 0.25 });

    // Spitze
    const tg = tipGeometry(tip);
    const tipG = new THREE.Group();
    const tipMat = tip.shape === 'rubber' ? new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.9, metalness: 0 })
      : new THREE.MeshStandardMaterial({ color: 0xdfe4ec, metalness: 0.9, roughness: 0.25 });
    tipG.add(new THREE.Mesh(tg.main, tipMat));
    tipG.add(new THREE.Mesh(tg.housing, plastic));
    if (tg.extra) tipG.add(new THREE.Mesh(tg.extra, steel));
    this.parts.tip = tipG;

    // Scheibe
    const dg = diskGeometry(disk);
    const diskG = new THREE.Group();
    diskG.add(new THREE.Mesh(dg.main, steel));
    if (dg.rim) diskG.add(new THREE.Mesh(dg.rim, steel));
    this.parts.disk = diskG;

    // Ring
    const rg = ringGeometry(ring, sign);
    const ringG = new THREE.Group();
    const ringMat = finishMaterial(cfg.color, cfg.finish, cfg.glow);
    ringG.add(new THREE.Mesh(rg.main, ringMat));
    const inlayMat = finishMaterial(cfg.accent, cfg.finish === 'neon' ? 'metal' : cfg.finish, cfg.glow);
    ringG.add(new THREE.Mesh(rg.inlay, inlayMat));
    this.parts.ring = ringG;

    // Kern
    const cg = coreGeometry();
    const coreG = new THREE.Group();
    const domeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.accent).multiplyScalar(0.5), metalness: 0.85, roughness: 0.3 });
    coreG.add(new THREE.Mesh(cg.dome, domeMat));
    const emb = new THREE.Mesh(cg.emblem, new THREE.MeshBasicMaterial({ map: emblemTex(core.glyph, cfg.glow), toneMapped: false }));
    coreG.add(emb);
    this.parts.core = coreG;

    for (const k of ['tip', 'disk', 'ring', 'core']) {
      this.parts[k].traverse(o => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = false; } });
      this.parts[k].userData.baseY = 0;
      this.spinG.add(this.parts[k]);
    }

    // Bewegungsunschärfe-Scheibe
    if (this.blur) { this.spinG.remove(this.blur); this.blur.material.dispose(); }
    this.blur = new THREE.Mesh(new THREE.CircleGeometry(ring.radius * 1.05, 48), new THREE.MeshBasicMaterial({
      map: blurTex(cfg.color, cfg.accent), transparent: true, depthWrite: false, opacity: 0,
    }));
    this.blur.rotation.x = -Math.PI / 2;
    this.blur.position.y = LAYOUT.ring[1] + 0.025;
    this.blur.renderOrder = 3;
    this.spinG.add(this.blur);

    if (this.effects) {
      const gc = new THREE.Color(cfg.glow);
      this.glow.material.color.copy(gc);
      this.aura.material.color.copy(gc);
      this.shield.material.color.copy(gc);
      this.cyclone.children.forEach(c => c.material.color.copy(gc));
    }
  }

  // Abstand der Teile für die Explosionsansicht in der Werkstatt
  setExplode(amount, focus) {
    const offs = { tip: -0.36, disk: -0.1, ring: 0.14, core: 0.4 };
    for (const k of Object.keys(this.parts)) {
      const target = offs[k] * amount + (focus === k ? 0.08 * amount : 0);
      const p = this.parts[k];
      p.position.y += (target - p.position.y) * 0.18;
      const sc = focus && focus !== k && amount > 0.5 ? 0.92 : 1;
      p.scale.setScalar(p.scale.x + (sc - p.scale.x) * 0.15);
    }
  }

  // Synchronisiert die Ansicht mit dem Simulationszustand
  sync(t, dt, bowlY, time) {
    const sf = t.sf;
    this.root.position.set(t.x, t.state === 'air' || t.state === 'out' ? t.y : bowlY(Math.hypot(t.x, t.z)), t.z);
    this.root.visible = t.state !== 'ready' || this.showReady;
    // Drehung (sichtbar gedrosselt, Unschärfe übernimmt den Rest)
    const omega = (t.state === 'down' ? 0 : sf) * 26 + (t.state === 'air' ? 20 : 0);
    const visOmega = Math.min(omega, 15.5);
    this.visAngle -= this.sign * visOmega * dt;
    this.spinG.rotation.y = this.visAngle;
    this.blur.material.opacity = Math.max(0, Math.min(0.85, (sf - 0.12) * 1.3)) * (t.state === 'spin' || t.state === 'air' ? 1 : 0);
    this.blur.rotation.z = -this.sign * time * 37;

    // Kippen: Grundwackeln + Treffer-Feder + Neigung zur Schalenmitte
    let tx = 0, tz = 0;
    if (t.state === 'spin' || t.state === 'air') {
      const w = t.tilt ? t.tilt() : 0.04;
      tx = Math.cos(t.precess) * w + t.tkx * 0.35;
      tz = Math.sin(t.precess) * w + t.tkz * 0.35;
      const r = Math.hypot(t.x, t.z);
      tx += -t.x / (r || 1) * Math.min(0.12, r * 0.02);
      tz += -t.z / (r || 1) * Math.min(0.12, r * 0.02);
      this.downAmt = 0;
    } else if (t.state === 'down') {
      if (this.downAmt === 0) {
        const vl = Math.hypot(t.vx, t.vz);
        const a = vl > 0.1 ? Math.atan2(t.vz, t.vx) : t.precess;
        this.downDir.set(Math.cos(a), 0, Math.sin(a));
      }
      this.downAmt = Math.min(1, this.downAmt + dt * 2.2);
      const e = 1 - Math.pow(1 - this.downAmt, 3);
      const bounce = Math.sin(this.downAmt * Math.PI * 3) * (1 - this.downAmt) * 0.15;
      tx = this.downDir.x * (1.22 * e - bounce);
      tz = this.downDir.z * (1.22 * e - bounce);
    } else if (t.state === 'out') {
      this.tumble.x += dt * 7; this.tumble.z += dt * 4;
      tx = Math.sin(this.tumble.x) * 1.2; tz = Math.cos(this.tumble.z) * 1.2;
    }
    const mag = Math.hypot(tx, tz);
    if (mag > 1e-5) {
      this.tmpV.set(tz / mag, 0, -tx / mag);
      this.tiltG.quaternion.setFromAxisAngle(this.tmpV, mag);
    } else this.tiltG.quaternion.identity();

    if (this.effects) {
      const alive = t.state === 'spin';
      this.glow.material.opacity = alive ? 0.25 + sf * 0.4 + (t.dashT > 0 ? 0.4 : 0) : t.state === 'air' ? 0.15 : 0;
      this.glow.visible = t.state !== 'out';
      const sp = t.special;
      const pulse = 0.5 + 0.5 * Math.sin(time * 18);
      const auraTarget = sp ? 0.7 + pulse * 0.3 : (t.gauge >= 100 && alive ? 0.22 + pulse * 0.18 : 0);
      this.aura.material.opacity += (auraTarget - this.aura.material.opacity) * Math.min(1, dt * 10);
      this.aura.scale.setScalar(2 + (sp ? pulse * 0.6 : 0));
      const sh = sp === 'fortress' ? 0.55 + pulse * 0.2 : 0;
      this.shield.material.opacity += (sh - this.shield.material.opacity) * Math.min(1, dt * 8);
      this.shield.visible = this.shield.material.opacity > 0.01;
      this.shield.rotation.y += dt * 1.5; this.shield.rotation.x += dt * 0.7;
      const cy = sp === 'cyclone' ? 0.75 : 0;
      this.cyclone.children.forEach((c, i) => {
        c.material.opacity += (cy - c.material.opacity) * Math.min(1, dt * 8);
        c.rotation.z += dt * (9 - i * 2) * this.sign * -1;
      });
      this.cyclone.visible = this.cyclone.children[0].material.opacity > 0.01;
    }
  }

  dispose() {
    for (const k of Object.keys(this.parts)) disposeGroup(this.parts[k]);
    this.root.traverse(o => { if (o.material && !o.material.map?.isCanvasTexture) o.material.dispose?.(); });
  }
}

function disposeGroup(g) {
  g.traverse(o => { if (o.isMesh && o.material) { o.material.dispose(); } });
}
