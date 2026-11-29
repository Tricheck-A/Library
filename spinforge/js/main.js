// Spinforge: Spielablauf, Rendering, Kamera, Steuerung, Werkstatt und Menüs.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RINGS, DISKS, TIPS, CORES, FINISHES, SWATCHES, CATALOG, STARTER_UNLOCKS, DEFAULT_TOPS, OPPONENTS, PERSONALITIES,
  getPart, computeStats, partKind,
} from './parts.js';
import { Sim, AIController, ARENA_R, bowlY, BOWL_A, SPIN_MAX } from './sim.js';
import { TopView, drawGlyph, ringOutline } from './topModel.js';
import { buildStadium } from './stadium.js';
import { Sparks, Shockwaves, Trail, lightning, FinalShader } from './fx.js';
import { Audio } from './audio.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

window.addEventListener('error', e => showError(e.message));
window.addEventListener('unhandledrejection', e => showError(String(e.reason)));
function showError(msg) {
  let el = $('#err');
  if (!el) { el = document.createElement('div'); el.id = 'err'; document.body.appendChild(el); }
  el.textContent = 'Fehler: ' + msg;
}

// ---------------------------------------------------------------------------
// Speicherstand
const SAVE_KEY = 'spinforge.v1';
function freshSave() {
  return { v: 1, slots: DEFAULT_TOPS.map(t => ({ ...t })), active: 0, unlocked: [...STARTER_UNLOCKS], progress: 0, wins: 0, losses: 0,
    settings: { quality: 'auto', sound: true, vib: true }, diff: 1 };
}
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.v === 1 && Array.isArray(s.slots)) return { ...freshSave(), ...s, settings: { ...freshSave().settings, ...s.settings } };
  } catch { /* kein Speicher verfügbar */ }
  return freshSave();
}
let save = loadSave();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* privat oder blockiert */ } }

const audio = new Audio();
audio.enabled = save.settings.sound;
function vib(ms) { if (save.settings.vib && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* nicht erlaubt */ } } }

// ---------------------------------------------------------------------------
// Renderer
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const coarse = matchMedia('(pointer: coarse)').matches;
let quality = resolveQuality(save.settings.quality);
function resolveQuality(q) { return q === 'auto' ? (coarse ? 'medium' : 'high') : q; }
function pixelRatio() {
  const d = window.devicePixelRatio || 1;
  return quality === 'high' ? Math.min(d, 2) : quality === 'medium' ? Math.min(d, 1.5) : Math.min(d, 1);
}

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

// Arena-Szene
const arena = new THREE.Scene();
arena.background = new THREE.Color(0x05070d);
arena.fog = new THREE.FogExp2(0x05070d, 0.03);
arena.environment = envTex;
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 120);
cam.position.set(0, 12, 14);
const stadium = buildStadium(arena, quality);
const sparks = new Sparks(arena, coarse ? 700 : 1000);
const waves = new Shockwaves(arena);
const trails = [new Trail(arena, '#ffb23e'), new Trail(arena, '#45c8ff')];

// Zielpfeil und Startvorrichtung
const aimArrow = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.12, 0); s.lineTo(0.12, 0); s.lineTo(0.12, 1.6); s.lineTo(0.34, 1.6); s.lineTo(0, 2.3); s.lineTo(-0.34, 1.6); s.lineTo(-0.12, 1.6); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb23e).multiplyScalar(2), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  m.renderOrder = 5;
  m.visible = false;
  arena.add(m);
  return m;
})();
function makeLauncher(color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a3350, metalness: 0.9, roughness: 0.3 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 8, 48), mat);
  ring.rotation.x = Math.PI / 2;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.018, 6, 48), glow);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.06;
  g.add(ring, ring2);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), mat);
    prong.position.set(Math.cos(a) * 0.74, -0.12, Math.sin(a) * 0.74);
    g.add(prong);
  }
  g.visible = false;
  arena.add(g);
  return g;
}
const launchers = [makeLauncher(0xffb23e), makeLauncher(0x45c8ff)];

// Werkstatt-Szene
const garageScene = new THREE.Scene();
garageScene.background = new THREE.Color(0x070912);
garageScene.environment = envTex;
garageScene.fog = new THREE.Fog(0x070912, 6, 16);
const gcam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 50);
const gSparks = new Sparks(garageScene, 300);
const gWaves = new Shockwaves(garageScene, 4);
(function buildGarage() {
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.28, 64), new THREE.MeshStandardMaterial({ color: 0x1b2236, metalness: 0.85, roughness: 0.3 }));
  ped.position.y = -0.14; ped.receiveShadow = true;
  garageScene.add(ped);
  const top = new THREE.Mesh(new THREE.CircleGeometry(1.12, 64), new THREE.MeshStandardMaterial({ color: 0x232c46, metalness: 0.7, roughness: 0.35 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.001; top.receiveShadow = true;
  garageScene.add(top);
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb23e).multiplyScalar(1.4), toneMapped: false });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.015, 6, 96), glowMat); r1.rotation.x = Math.PI / 2; r1.position.y = 0.0;
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.31, 0.01, 6, 96), glowMat); r2.rotation.x = Math.PI / 2; r2.position.y = -0.28;
  garageScene.add(r1, r2);
  const ticks = new THREE.Group();
  for (let i = 0; i < 48; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, i % 4 ? 0.06 : 0.12), glowMat);
    const a = i / 48 * TAU; t.position.set(Math.cos(a) * 1.0, 0.003, Math.sin(a) * 1.0); t.rotation.y = -a + Math.PI / 2;
    ticks.add(t);
  }
  garageScene.add(ticks);
  garageScene.userData.ticks = ticks;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(20, 48), new THREE.MeshStandardMaterial({ color: 0x0a0d18, metalness: 0.6, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.28; floor.receiveShadow = true;
  garageScene.add(floor);
  garageScene.add(new THREE.HemisphereLight(0xa0b8ff, 0x1a1020, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(2, 5, 3); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); const sc = key.shadow.camera; sc.left = -2; sc.right = 2; sc.top = 2; sc.bottom = -2; sc.near = 1; sc.far = 12;
  garageScene.add(key);
  const a = new THREE.PointLight(0xff8a3d, 12, 8, 2); a.position.set(-2.2, 1.2, 0.8);
  const b = new THREE.PointLight(0x45c8ff, 12, 8, 2); b.position.set(2.2, 1.4, -0.6);
  garageScene.add(a, b);
  // Hintergrund-Schmiedebogen
  const arcMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a2b), toneMapped: false, transparent: true, opacity: 0.22 });
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(3 + i * 0.7, 0.012, 4, 120, Math.PI), arcMat);
    arc.position.set(0, -0.3, -4 - i * 0.8);
    garageScene.add(arc);
  }
})();

// Post-Processing
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(arena, cam);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.82);
const finalPass = new ShaderPass(FinalShader);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(finalPass);
composer.addPass(new OutputPass());
const FU = finalPass.uniforms;

let VW = innerWidth, VH = innerHeight;
function resize() {
  VW = innerWidth; VH = innerHeight;
  const pr = pixelRatio();
  renderer.setPixelRatio(pr);
  renderer.setSize(VW, VH, false);
  composer.setPixelRatio(pr);
  composer.setSize(VW, VH);
  bloom.resolution.set(VW * pr * 0.5, VH * pr * 0.5);
  cam.aspect = gcam.aspect = VW / VH;
  setViewOffsets();
  sparks.setRes(VW, VH); gSparks.setRes(VW, VH);
}
function setViewOffsets() {
  // Szene leicht nach oben verschieben, damit die Steuerung unten Platz hat
  const portrait = VH > VW;
  cam.setViewOffset(VW, VH, 0, portrait ? VH * 0.06 : VH * 0.03, VW, VH);
  const wideGarage = !portrait && VW / VH > 1.3 && VH <= 620;
  gcam.setViewOffset(VW, VH, wideGarage ? VW * 0.24 : 0, portrait ? VH * 0.15 : wideGarage ? -VH * 0.1 : VH * 0.12, VW, VH);
  cam.updateProjectionMatrix(); gcam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Kamera
const camS = { pos: new THREE.Vector3(0, 12, 14), look: new THREE.Vector3(0, 0.6, 0), fov: 50, shake: 0, fovKick: 0, mode: 'title', modeT: 0, focus: null };
function shake(a) { camS.shake = Math.min(1.2, camS.shake + a); }

function battleCamTarget(b) {
  const A = b.sim.a, B = b.sim.b;
  const pts = [];
  for (const t of [A, B]) if (t.state !== 'out' || t.stateT < 0.6) pts.push(t);
  let cx = 0, cz = 0;
  for (const p of pts) { cx += p.x; cz += p.z; }
  if (pts.length) { cx /= pts.length; cz /= pts.length; }
  // Spieler leicht bevorzugen
  cx = lerp(cx, A.x, 0.15); cz = lerp(cz, A.z, 0.15);
  const cr = Math.hypot(cx, cz), lim = 2.4;
  if (cr > lim) { cx *= lim / cr; cz *= lim / cr; }
  const spread = pts.length === 2 ? Math.hypot(A.x - B.x, A.z - B.z) : 0;
  const portrait = VH > VW;
  const frame = Math.max(portrait ? 3.5 : 4.2, spread * 0.6 + 1.9);
  const pitch = portrait ? 1.0 : 0.86;
  const vfov = THREE.MathUtils.degToRad(camS.fov) / 2;
  const hfov = Math.atan(Math.tan(vfov) * cam.aspect);
  const dist = Math.max(frame / Math.tan(hfov), frame * 0.95 / Math.tan(vfov)) * 1.0;
  const look = new THREE.Vector3(cx, 0.5 + bowlY(Math.hypot(cx, cz)) * 0.6, cz);
  const pos = look.clone().add(new THREE.Vector3(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist));
  return { pos, look };
}

function updateCamera(dt, time) {
  camS.modeT += dt;
  let tp, tl, k = 3;
  const b = game.battle;
  if (camS.mode === 'title' || camS.mode === 'menu') {
    const a = time * 0.07 + 0.6;
    const portrait = VH > VW;
    const R = portrait ? 17 : 13.5, H = portrait ? 11 : 7.5;
    tp = new THREE.Vector3(Math.sin(a) * R, H, Math.cos(a) * R);
    tl = new THREE.Vector3(0, portrait ? -0.6 : 0.6, 0);
    k = 1.5;
  } else if (camS.mode === 'intro') {
    const t = clamp(camS.modeT / 2.6, 0, 1), e = 1 - Math.pow(1 - t, 3);
    const a = lerp(-1.6, 0, e);
    const target = battleCamTarget(b);
    const R = lerp(16, 0, e);
    tp = new THREE.Vector3(Math.sin(a) * 15, lerp(5, 0, e), Math.cos(a) * 15).lerp(target.pos, e);
    void R;
    tl = new THREE.Vector3(0, 1, 0).lerp(target.look, e);
    k = 6;
  } else if (camS.mode === 'launch') {
    const portrait = VH > VW;
    tp = new THREE.Vector3(0.0, portrait ? 8.6 : 6.8, portrait ? 11.2 : 9.8);
    tl = new THREE.Vector3(0, 1.1, 0.2);
    k = 2.5;
  } else if (camS.mode === 'finish' && camS.focus) {
    const f = camS.focus;
    const fy = f.state === 'out' ? Math.max(-1, f.y) : bowlY(Math.hypot(f.x, f.z));
    tl = new THREE.Vector3(f.x, fy + 0.3, f.z);
    tp = tl.clone().add(new THREE.Vector3(f.x * 0.25, 4.2, 5.6));
    k = 2.2;
  } else if (b) {
    const t = battleCamTarget(b); tp = t.pos; tl = t.look; k = 2.8;
  } else { tp = camS.pos; tl = camS.look; }
  camS.pos.x = damp(camS.pos.x, tp.x, k, dt); camS.pos.y = damp(camS.pos.y, tp.y, k, dt); camS.pos.z = damp(camS.pos.z, tp.z, k, dt);
  camS.look.x = damp(camS.look.x, tl.x, k * 1.3, dt); camS.look.y = damp(camS.look.y, tl.y, k * 1.3, dt); camS.look.z = damp(camS.look.z, tl.z, k * 1.3, dt);
  camS.shake *= Math.exp(-7 * dt);
  camS.fovKick *= Math.exp(-5 * dt);
  const s = camS.shake * 0.35;
  cam.position.set(
    camS.pos.x + (Math.sin(time * 71) + Math.sin(time * 37)) * s,
    camS.pos.y + Math.sin(time * 53) * s,
    camS.pos.z + Math.cos(time * 61) * s);
  cam.lookAt(camS.look);
  const fov = camS.fov + camS.fovKick;
  if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

function setCam(mode, focus) { camS.mode = mode; camS.modeT = 0; camS.focus = focus || null; }

// ---------------------------------------------------------------------------
// Bildschirm-Effekte
const fxS = { aberr: 0, zoom: 0, flash: 0, flashC: new THREE.Color(1, 1, 1), slow: 0 };
function punch(aberr = 0.01, zoom = 0, flash = 0, color = 0xffffff) {
  fxS.aberr = Math.max(fxS.aberr, aberr);
  fxS.zoom = Math.max(fxS.zoom, zoom);
  if (flash > fxS.flash) { fxS.flash = flash; fxS.flashC.set(color); }
}

const calloutEl = $('#callout');
function callout(text, cls = '', sub = '', keep = false) {
  calloutEl.innerHTML = '';
  const d = document.createElement('div');
  d.className = 'c ' + cls + (keep ? ' keep' : '');
  d.textContent = text;
  calloutEl.appendChild(d);
  if (sub) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = sub; calloutEl.appendChild(s); }
}
function clearCallout() { calloutEl.innerHTML = ''; }
const tmpV = new THREE.Vector3();
function floatText(x, y, z, text, color = '#fff', size = 18) {
  tmpV.set(x, y, z).project(cam);
  if (tmpV.z > 1) return;
  const el = document.createElement('div');
  el.className = 'float-txt';
  el.textContent = text;
  el.style.left = ((tmpV.x * 0.5 + 0.5) * VW) + 'px';
  el.style.top = ((-tmpV.y * 0.5 + 0.5) * VH) + 'px';
  el.style.color = color;
  el.style.fontSize = size + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// ---------------------------------------------------------------------------
// Kampf
const RPM = 9;
const BEST_OF = 2;
const ROUND_TIME = 90;

class Battle {
  constructor(opts) {
    this.opts = opts;
    this.attract = !!opts.attract;
    this.playerCfg = opts.playerCfg;
    this.oppCfg = opts.oppCfg;
    this.score = [0, 0];
    this.round = 0;
    this.rounds = [];
    this.totals = { hits: 0, maxHit: 0, specials: 0 };
    this.views = [new TopView(this.playerCfg, { shadows: quality !== 'low' }), new TopView(this.oppCfg, { shadows: quality !== 'low' })];
    for (const v of this.views) arena.add(v.root);
    if (!this.attract) {
      this.views[0].marker.material.color.set(0xffb23e).multiplyScalar(1.6); this.views[0].marker.material.opacity = 0.85;
      this.views[1].marker.material.color.set(0x45c8ff).multiplyScalar(1.6); this.views[1].marker.material.opacity = 0.6;
      this.views.forEach(v => v.marker.scale.setScalar(1 / 2.4));
    }
    trails[0].setColor(this.playerCfg.glow); trails[1].setColor(this.oppCfg.glow);
    this.hums = [];
    this.paused = false;
    this.slow = 1; this.slowT = 0; this.hitStop = 0;
    this.newRound();
  }

  newRound() {
    this.round++;
    this.sim = new Sim(this.playerCfg, this.oppCfg);
    this.sim.place();
    const sk = this.opts.skill ?? 0.5;
    this.ai = this.attract
      ? [new AIController(this.sim, this.sim.a, this.opts.persA || 'aggro', 0.7), new AIController(this.sim, this.sim.b, this.opts.persB || 'guard', 0.7)]
      : [null, new AIController(this.sim, this.sim.b, this.opts.personality || 'aggro', sk)];
    this.time = ROUND_TIME;
    this.finished = null;
    this.phase = 'launch'; this.phaseT = 0;
    this.launch = { sub: 'wait', aim: -Math.PI / 2 - 0.45, count: 0, goT: 0, grabbed: false, pullStart: 0, offset: 0, fired: false, aiFired: false, aiAt: 0 };
    trails.forEach(t => t.reset());
    this.views.forEach(v => {
      v.root.visible = true; v.showReady = true; v.downAmt = 0;
      v.tiltG.quaternion.identity(); v.tumble.set(0, 0, 0); v.blur.material.opacity = 0;
      if (v.glow) v.glow.visible = false;
    });
    launchers.forEach((l, i) => { l.visible = true; l.position.set(0, 3.0, i ? -3.2 : 3.2); l.rotation.y = i ? Math.PI : 0; l.userData.lift = 0; });
    if (this.attract) {
      this.launch.sub = 'auto';
      this.phaseT = 0;
    }
  }

  start() {
    if (this.attract) return;
    this.phase = 'intro'; this.phaseT = 0;
    setCam('intro');
    showVS(this);
    this.startHums();
  }

  startHums() {
    audio.stopHums();
    if (!audio.ctx) return;
    this.hums = [audio.createHum(1), audio.createHum(0.55)];
  }

  dispose() {
    for (const v of this.views) { arena.remove(v.root); v.dispose(); }
    launchers.forEach(l => l.visible = false);
    aimArrow.visible = false;
    trails.forEach(t => t.reset());
    audio.stopHums();
    sparks.clear();
  }

  // --- Start ---------------------------------------------------------------
  grab() {
    const L = this.launch;
    if (this.phase !== 'launch' || L.fired) return;
    L.grabbed = true;
    if (L.sub === 'wait') { L.sub = 'count'; L.count = 3; L.countT = 0; callout('3', 'big'); audio.countdown(false); setHint(''); }
  }
  pullProgress(frac) {
    const L = this.launch;
    if (!L.grabbed || L.fired) return;
    const now = performance.now() / 1000;
    if (frac > 0.08 && !L.pullStart) L.pullStart = now;
    if (frac >= 0.86) {
      const dur = now - (L.pullStart || now);
      let power = clamp(1.12 - dur * 1.45, 0.35, 1.0);
      let label = '', early = false;
      if (L.sub !== 'go') { early = true; power *= 0.55; label = 'Frühstart'; }
      else {
        const react = (L.pullStart || now) - L.goT;
        if (react < 0.38 && power > 0.88) { power = Math.min(1.06, power + 0.06); label = 'Perfekt'; }
        else label = power > 0.82 ? 'Stark' : power > 0.6 ? 'Gut' : 'Schwach';
      }
      this.firePlayer(power, label, early);
    }
  }
  release() { this.launch.grabbed = false; this.launch.pullStart = 0; }

  firePlayer(power, label, early) {
    const L = this.launch;
    if (L.fired) return;
    L.fired = true;
    this.sim.launch(this.sim.a, power, L.aim);
    launchers[0].userData.lift = 1;
    audio.rip(clamp(power, 0.4, 1));
    vib(power > 0.95 ? [30, 30, 50] : 35);
    showPower(power, label);
    shake(0.25 * power);
    if (early && !L.aiFired) { L.aiAt = Math.min(L.aiAt || 9e9, this.phaseT + 0.9); }
    $('#rip').classList.remove('armed');
  }
  fireAI() {
    const L = this.launch;
    if (L.aiFired) return;
    L.aiFired = true;
    const [lo, hi] = this.opts.power || [0.72, 0.92];
    this.sim.launch(this.sim.b, rand(lo, hi), Math.PI / 2 + rand(-0.6, 0.6));
    launchers[1].userData.lift = 1;
  }

  updateLaunch(dt) {
    const L = this.launch;
    this.phaseT += dt;
    if (L.sub === 'auto') {
      if (this.phaseT > 0.8 && !L.fired) { L.fired = true; this.sim.launch(this.sim.a, rand(0.75, 1), -Math.PI / 2 + rand(-0.7, 0.7)); launchers[0].userData.lift = 1; }
      if (this.phaseT > 0.95) this.fireAI();
    } else {
      if (L.sub === 'count') {
        L.countT += dt;
        if (L.countT >= 0.55) {
          L.countT = 0; L.count--;
          if (L.count > 0) { callout(String(L.count), 'big'); audio.countdown(false); }
          else {
            L.sub = 'go'; L.goT = performance.now() / 1000;
            callout('Launch!', 'big hot'); audio.countdown(true); vib(20);
            L.aiAt = this.phaseT + clamp(0.32 - (this.opts.skill ?? 0.5) * 0.25, 0.05, 0.3);
            if (!L.fired) $('#rip').classList.add('armed');
            if (L.pullStart) L.pullStart = L.goT;
          }
        }
      }
      if (L.sub === 'go' && !L.fired && performance.now() / 1000 - L.goT > 1.6) this.firePlayer(0.4, 'Zu spät', false);
      if (L.aiAt && this.phaseT >= L.aiAt) this.fireAI();
      aimArrow.visible = !L.fired;
      if (aimArrow.visible) {
        const p = this.sim.a;
        aimArrow.position.set(p.x, bowlY(Math.hypot(p.x, p.z)) + 0.03, p.z);
        aimArrow.rotation.y = -L.aim - Math.PI / 2;
        aimArrow.material.opacity = 0.55 + Math.sin(performance.now() / 150) * 0.25;
      }
    }
    // Startvorrichtungen anheben
    launchers.forEach((l, i) => {
      const t = i ? this.sim.b : this.sim.a;
      if (l.userData.lift > 0) { l.userData.lift += dt * 2; l.position.y = 3.0 + (l.userData.lift - 1) * 6; if (l.position.y > 9) l.visible = false; }
      if (t.state === 'ready') { const v = this.views[i]; v.root.position.set(t.x, 2.72 + Math.sin(performance.now() / 300 + i) * 0.04, t.z); v.root.visible = true; v.spinG.rotation.y += dt * 0.4; }
    });
    const A = this.sim.a, B = this.sim.b;
    if (A.state === 'spin' && B.state === 'spin') { this.phase = 'fight'; this.phaseT = 0; aimArrow.visible = false; if (!this.attract) { setCam('battle'); setLaunchUI(false); } }
  }

  // --- Kampf ---------------------------------------------------------------
  update(dt, realDt) {
    if (this.paused) return;
    if (this.hitStop > 0) { this.hitStop -= realDt; dt *= 0.06; }
    if (this.slowT > 0) { this.slowT -= realDt; if (this.slowT <= 0) this.slow = 1; }
    dt *= this.slow;
    fxS.slow = damp(fxS.slow, this.slow < 1 ? 1 : 0, 6, realDt);

    if (this.phase === 'intro') {
      this.phaseT += realDt;
      if (this.phaseT > 2.6) { this.phase = 'launch'; this.phaseT = 0; setCam('launch'); hideVS(); setLaunchUI(true); setHint('Griff halten · bei LAUNCH ziehen'); }
      this.idleLaunchers(dt);
    } else if (this.phase === 'launch') {
      this.updateLaunch(realDt);
    } else if (this.phase === 'fight' || this.phase === 'finish') {
      if (this.attract) { this.ai[0].update(dt); this.ai[1].update(dt); }
      else { applyPlayerInput(this.sim.a); this.ai[1].update(dt); }
      if (this.phase === 'fight') {
        this.time -= dt;
        if (this.time <= 0) this.judge();
      }
    }
    this.sim.step(dt);
    this.handleEvents();
    if (this.phase === 'launch' || this.phase === 'fight') this.checkFinish();
    if (this.phase === 'finish') {
      this.phaseT += realDt;
      if (!this.finished.decided && this.phaseT > 0.35) this.decide();
      if (this.phaseT > 2.4) this.endRound();
    }
    if (this.phase === 'roundEnd') {
      this.phaseT += realDt;
      if (this.phaseT > 1.6) this.nextOrOver();
    }

    // Ansichten synchronisieren
    const time = performance.now() / 1000;
    this.sim.tops.forEach((t, i) => {
      const v = this.views[i];
      if (t.state !== 'ready') v.sync(t, dt, bowlY, time);
      if (t.state === 'down') v.root.position.y += 0.12 * v.downAmt;
      // Bodenleuchten an die Schale anlegen
      if (v.glow) {
        const r = Math.hypot(t.x, t.z);
        const n = tmpV.set(-2 * BOWL_A * t.x, 1, -2 * BOWL_A * t.z).normalize();
        v.glow.quaternion.setFromUnitVectors(UP, n).multiply(FLAT);
        v.glow.position.y = 0.02 + (t.state === 'air' ? bowlY(r) - t.y : 0);
        v.glow.visible = t.state !== 'ready' && t.state !== 'out';
      }
      const sp = Math.hypot(t.vx, t.vz);
      if (t.state === 'spin' || t.state === 'down') {
        const strength = clamp((sp - 0.8) / 5, 0, 1) * (0.25 + t.sf * 0.75) + (t.dashT > 0 ? 0.8 : 0) + (t.special ? 0.6 : 0);
        trails[i].push(v.root.position.x, v.root.position.y + 0.36, v.root.position.z, Math.min(0.9, strength * 0.6), t.R * 0.42);
        trails[i].mat.uniforms.uBoost.value = t.dashT > 0 ? 0.8 : 0;
      } else if (t.state === 'out') trails[i].push(v.root.position.x, v.root.position.y + 0.36, v.root.position.z, 0.4, t.R * 0.35);
      // Funken bei hoher Geschwindigkeit am Boden
      if (t.state === 'spin' && sp > 4.5 && Math.random() < dt * sp * 2.5) {
        sparks.emit({ x: t.x, y: bowlY(Math.hypot(t.x, t.z)) + 0.02, z: t.z, vx: -t.vx * 0.3 + rand(-1, 1), vy: rand(0.5, 2), vz: -t.vz * 0.3 + rand(-1, 1), life: 0.3, color: this.sim.tops[i].cfg.glow, size: 1.2, grav: 10 });
      }
      // Wackel-Funken bei wenig Drehung
      if (t.state === 'spin' && t.sf < 0.2 && Math.random() < dt * 10) {
        sparks.emit({ x: t.x + rand(-0.3, 0.3), y: bowlY(Math.hypot(t.x, t.z)) + 0.05, z: t.z + rand(-0.3, 0.3), vx: rand(-1.5, 1.5), vy: rand(1, 2.5), vz: rand(-1.5, 1.5), life: 0.35, color: 0xffd27a, size: 1.1 });
      }
    });

    if (!this.attract) {
      updateHUD(this);
      if (this.hums.length) {
        this.sim.tops.forEach((t, i) => audio.setHum(this.hums[i], t.state === 'spin' || t.state === 'air' ? t.sf : 0, Math.max(0, 0.3 - t.sf), this.slow < 1 ? 0.5 : 1));
      }
    }
  }

  idleLaunchers(dt) {
    this.sim.tops.forEach((t, i) => {
      const v = this.views[i];
      v.root.position.set(t.x, 2.72 + Math.sin(performance.now() / 300 + i) * 0.04, t.z);
      v.spinG.rotation.y += dt * 0.4;
    });
  }

  handleEvents() {
    const sim = this.sim, ev = sim.events;
    const loud = !this.attract;
    for (const e of ev) {
      if (e.type === 'hit') {
        const p = e.power;
        const y = bowlY(Math.hypot(e.x, e.z)) + 0.38;
        const cols = e.sameDir ? [0xffffff, 0xffd27a, 0xff9a3d, 0xff6a2b] : [0xffffff, 0x9ae6ff, 0x45c8ff, 0xffd27a];
        sparks.burst(e.x, y, e.z, Math.min(70, 6 + p * 11) | 0, { speed: 3 + p * 1.5, up: 1.5 + p * 0.4, colors: cols, size: 1.3 + Math.min(1.5, p * 0.2), life: 0.38 + Math.min(0.3, p * 0.04) });
        if (p > 1.1) waves.ring(e.x, y - 0.2, e.z, e.sameDir ? 0xffc070 : 0x7fd8ff, Math.min(2.6, 1.1 + p * 0.25), 0.35);
        waves.flash(e.x, y, e.z, e.sameDir ? 0xffd090 : 0xbfeaff, 0.8 + Math.min(2, p * 0.35), 0.14);
        stadium.flash.position.set(e.x, y + 0.6, e.z);
        stadium.flash.intensity = Math.min(60, p * 12);
        stadium.flash.color.set(e.sameDir ? 0xffc070 : 0x9fdcff);
        if (loud || p > 2) shake(Math.min(0.7, p * 0.07));
        if (loud) {
          audio.clash(p, e.sameDir);
          vib(Math.min(70, 10 + p * 8) | 0);
          if (p > 3.2) { this.hitStop = Math.max(this.hitStop, e.special ? 0.13 : 0.07); punch(0.012 + p * 0.002, 0.06, e.special ? 0.14 : 0.06); camS.fovKick = -2.5; }
          if (e.special) { callout('Volltreffer', 'hot'); stadium.center.material.emissiveIntensity = 1.5; }
          const showDmg = (t, d) => { if (d > 22) floatText(t.x, bowlY(Math.hypot(t.x, t.z)) + 1.1, t.z, '-' + Math.round(d * RPM), t === sim.a ? '#ffb0a0' : '#bfe9ff', clamp(14 + d * 0.15, 14, 30)); };
          showDmg(sim.a, e.dmgA); showDmg(sim.b, e.dmgB);
        }
      } else if (e.type === 'wall') {
        const y = bowlY(ARENA_R) + 0.3;
        sparks.burst(e.x, y, e.z, Math.min(40, 4 + e.power * 4) | 0, { speed: 2 + e.power * 0.8, nx: -e.nz, nz: e.nx, spread: 1, colors: [0xffffff, 0xffc060], size: 1.1 });
        if (loud) { audio.grind(e.power); if (e.power > 4) shake(0.1); }
      } else if (e.type === 'edge') {
        const t = sim.tops[e.top];
        sparks.burst(e.x, bowlY(ARENA_R) + 0.1, e.z, 18, { speed: 3, colors: [0xff5a2b, 0xffe14d], size: 1.4 });
        if (loud) { floatText(t.x, bowlY(ARENA_R) + 1, t.z, 'Knapp!', '#ffe14d', 20); audio.grind(3); vib(25); }
      } else if (e.type === 'dash') {
        const t = sim.tops[e.top];
        const y = bowlY(Math.hypot(t.x, t.z));
        waves.ring(t.x, y + 0.05, t.z, t.cfg.glow, 1.4, 0.3);
        sparks.burst(t.x, y + 0.05, t.z, 12, { speed: 3, nx: -e.dx, nz: -e.dz, spread: 1.2, colors: [0xffffff, new THREE.Color(t.cfg.glow).getHex()], size: 1.2, up: 0.8 });
        if (loud) { audio.whoosh(e.top === 0 ? 1 : 0.5); if (e.top === 0) camS.fovKick = 2.5; }
      } else if (e.type === 'special') {
        const t = sim.tops[e.top];
        const y = bowlY(Math.hypot(t.x, t.z));
        waves.ring(t.x, y + 0.05, t.z, t.cfg.glow, 3.4, 0.6);
        waves.ring(t.x, y + 0.4, t.z, 0xffffff, 2.5, 0.4);
        waves.flash(t.x, y + 0.6, t.z, t.cfg.glow, 2.4, 0.3);
        sparks.burst(t.x, y + 0.3, t.z, 50, { speed: 6, up: 4, colors: [0xffffff, new THREE.Color(t.cfg.glow).getHex()], size: 1.8, life: 0.7 });
        if (loud) {
          const name = t.p.specialName;
          callout(name, e.top === 0 ? 'hot' : 'ice', e.top === 0 ? 'Spezialangriff' : t.cfg.name);
          audio.special(); punch(0.02, 0.2, 0.1, new THREE.Color(t.cfg.glow).getHex()); shake(0.4); vib([20, 40, 60]);
          this.hitStop = 0.12;
        }
      } else if (e.type === 'thunder') {
        const glow = new THREE.Color(sim.tops[e.top].cfg.glow).getHex();
        const y = bowlY(Math.hypot(e.x, e.z)) + 0.3;
        lightning(sparks, e.x, y, e.z, glow);
        lightning(sparks, e.x, y, e.z, 0xffffff);
        waves.ring(e.x, y - 0.25, e.z, glow, 3.6, 0.5);
        waves.flash(e.x, y, e.z, 0xffffff, 3.2, 0.25);
        sparks.burst(e.x, y, e.z, 60, { speed: 7, up: 5, colors: [0xffffff, glow], size: 1.6 });
        stadium.flash.position.set(e.x, 3, e.z); stadium.flash.intensity = 120; stadium.flash.color.set(0xd0e8ff);
        shake(0.9);
        if (loud) { audio.thunder(); punch(0.03, 0.12, 0.22, 0xd0e8ff); vib([60, 30, 80]); }
      } else if (e.type === 'phantom') {
        const t = sim.tops[e.top];
        const glow = new THREE.Color(t.cfg.glow).getHex();
        for (let i = 0; i <= 14; i++) {
          const k = i / 14, x = lerp(e.fx, e.tx, k), z = lerp(e.fz, e.tz, k);
          sparks.emit({ x, y: bowlY(Math.hypot(x, z)) + 0.35, z, vx: 0, vy: 0.5, vz: 0, life: 0.5 + k * 0.3, color: glow, size: 6, grav: -1, drag: 0, intensity: 1.2, bounce: false });
        }
        waves.flash(e.fx, bowlY(Math.hypot(e.fx, e.fz)) + 0.4, e.fz, glow, 3, 0.3);
        waves.flash(e.tx, bowlY(Math.hypot(e.tx, e.tz)) + 0.4, e.tz, glow, 3, 0.3);
      } else if (e.type === 'land') {
        const y = bowlY(Math.hypot(e.x, e.z));
        const t = sim.tops[e.top];
        waves.ring(e.x, y + 0.03, e.z, t.cfg.glow, 1.6 + e.power, 0.45);
        sparks.burst(e.x, y + 0.05, e.z, 26, { speed: 4 + e.power * 2, up: 1.5, colors: [0xffffff, new THREE.Color(t.cfg.glow).getHex()], size: 1.3 });
        if (loud) { shake(0.25); audio.clash(1.2, true); vib(25); }
      } else if (e.type === 'out') {
        sparks.burst(e.x, bowlY(ARENA_R), e.z, 40, { speed: 5, up: 3, colors: [0xff5a2b, 0xffe14d, 0xffffff], size: 1.6 });
        waves.flash(e.x, bowlY(ARENA_R) + 0.4, e.z, 0xff5a2b, 4, 0.3);
        if (loud) { audio.out(); vib([40, 40, 80]); }
      } else if (e.type === 'down') {
        const t = sim.tops[e.top];
        sparks.burst(t.x, bowlY(Math.hypot(t.x, t.z)) + 0.1, t.z, 24, { speed: 2.5, up: 2, colors: [0xffd27a, 0xffffff], size: 1.1 });
        if (loud) audio.clash(0.8, false);
      }
    }
    ev.length = 0;
  }

  checkFinish() {
    const A = this.sim.a, B = this.sim.b;
    const da = A.state === 'down' || A.state === 'out', db = B.state === 'down' || B.state === 'out';
    if (!da && !db) return;
    this.phase = 'finish'; this.phaseT = 0;
    this.finished = { decided: false };
    this.slow = 0.28; this.slowT = 1.3;
    const loser = da ? A : B;
    if (!this.attract) {
      setCam('finish', loser);
      $('#letterbox').classList.add('on');
      punch(0.025, 0.15, 0.3, loser.finish === 'out' ? 0xff5a2b : 0xffffff);
      audio.boom(1);
    }
  }

  judge() {
    const A = this.sim.a, B = this.sim.b;
    const loser = A.spin < B.spin ? A : B;
    loser.finish = 'time';
    loser.state = 'down'; loser.stateT = 0;
    this.sim.events.push({ type: 'down', top: loser.id });
    if (!this.attract) callout('Zeit!', '', 'Entscheidung nach Drehung');
  }

  decide() {
    const A = this.sim.a, B = this.sim.b;
    this.finished.decided = true;
    const da = A.state === 'down' || A.state === 'out', db = B.state === 'down' || B.state === 'out';
    let winner = da && db ? -1 : da ? 1 : 0;
    const loser = winner === 0 ? B : winner === 1 ? A : null;
    const kind = loser ? loser.finish : 'draw';
    this.finished.winner = winner; this.finished.kind = kind;
    if (winner >= 0) this.score[winner]++;
    this.rounds.push({ winner, kind });
    for (const k of ['hits', 'specials']) this.totals[k] += A.stats[k];
    this.totals.maxHit = Math.max(this.totals.maxHit, A.stats.maxHit);
    if (this.attract) return;
    const label = kind === 'out' ? 'Ring-Out' : kind === 'spin' ? 'Spin-Finish' : kind === 'time' ? 'Zeitsieg' : 'Unentschieden';
    const sub = winner === 0 ? `${this.playerCfg.name} gewinnt Runde ${this.round}` : winner === 1 ? `${this.oppCfg.name} gewinnt Runde ${this.round}` : 'Runde wird wiederholt';
    callout(label, winner === 0 ? 'hot' : winner === 1 ? 'ice' : '', sub, true);
    if (winner === 0) { vib([30, 50, 30, 50, 90]); audio.jingle(true); } else if (winner === 1) audio.jingle(false);
    updatePips(this);
  }

  endRound() {
    this.phase = 'roundEnd'; this.phaseT = 0;
    $('#letterbox').classList.remove('on');
    if (this.attract) this.phaseT = 1.2;
  }

  nextOrOver() {
    clearCallout();
    if (this.attract) {
      // neue Paarung im Hintergrund
      const pick = () => randomTopCfg();
      this.playerCfg = pick(); this.oppCfg = pick();
      this.views[0].setConfig(this.playerCfg); this.views[1].setConfig(this.oppCfg);
      trails[0].setColor(this.playerCfg.glow); trails[1].setColor(this.oppCfg.glow);
      this.opts.persA = ['aggro', 'guard', 'stamina', 'counter'][Math.random() * 4 | 0];
      this.opts.persB = ['aggro', 'guard', 'stamina', 'counter'][Math.random() * 4 | 0];
      this.newRound();
      return;
    }
    if (this.score[0] >= BEST_OF || this.score[1] >= BEST_OF) { this.phase = 'over'; finishMatch(this); return; }
    this.newRound();
    this.phase = 'launch'; this.phaseT = 0;
    setCam('launch');
    setLaunchUI(true); setHint('Griff halten · bei LAUNCH ziehen');
    callout(`Runde ${this.round}`, '', `${this.score[0]} : ${this.score[1]}`);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

// ---------------------------------------------------------------------------
// HUD
const H = {
  meBar: $('#h-me-bar'), opBar: $('#h-op-bar'), meGhost: $('#h-me-ghost'), opGhost: $('#h-op-ghost'),
  meRpm: $('#h-me-rpm'), opRpm: $('#h-op-rpm'), meGauge: $('#h-me-gauge'), opGauge: $('#h-op-gauge'),
  time: $('#h-time'), sp: $('#b-special'), spRing: $('#b-special-ring'), dash: $('#b-dash'), dashRing: $('#b-dash-ring'),
};
let hudCache = {};
function setText(el, key, v) { if (hudCache[key] !== v) { hudCache[key] = v; el.textContent = v; } }
function updateHUD(b) {
  const A = b.sim.a, B = b.sim.b;
  const fa = A.state === 'spin' || A.state === 'air' ? A.sf : 0, fb = B.state === 'spin' || B.state === 'air' ? B.sf : 0;
  H.meBar.style.transform = `scaleX(${fa})`; H.meGhost.style.transform = `scaleX(${fa})`;
  H.opBar.style.transform = `scaleX(${fb})`; H.opGhost.style.transform = `scaleX(${fb})`;
  setText(H.meRpm, 'mr', String(Math.round(fa * SPIN_MAX * RPM / 10) * 10));
  setText(H.opRpm, 'or', String(Math.round(fb * SPIN_MAX * RPM / 10) * 10));
  H.meGauge.firstChild.style.transform = `scaleX(${A.gauge / 100})`; H.meGauge.classList.toggle('full', A.gauge >= 100);
  H.opGauge.firstChild.style.transform = `scaleX(${B.gauge / 100})`; H.opGauge.classList.toggle('full', B.gauge >= 100);
  setText(H.time, 't', String(Math.max(0, Math.ceil(b.time))));
  H.spRing.style.strokeDashoffset = String(289 * (1 - A.gauge / 100));
  H.sp.classList.toggle('ready', A.gauge >= 100 && A.active && !A.special);
  H.dashRing.style.strokeDashoffset = String(295 * clamp(A.dashCd / 1.25, 0, 1));
  H.dash.classList.toggle('cool', A.dashCd > 0);
}
function updatePips(b) {
  const fill = (el, n) => { [...el.children].forEach((p, i) => p.classList.toggle('on', i < n)); };
  fill($('#h-me-pips'), b.score[0]); fill($('#h-op-pips'), b.score[1]);
}

function showVS(b) {
  const vs = $('#vs');
  $('#vs-a').textContent = b.playerCfg.name; $('#vs-a-who').textContent = 'Du';
  $('#vs-b').textContent = b.oppCfg.name; $('#vs-b-who').textContent = b.opts.oppName || 'Gegner';
  vs.classList.remove('out'); vs.hidden = false;
  audio.whoosh(1); setTimeout(() => audio.boom(0.6), 250);
}
function hideVS() { const vs = $('#vs'); vs.classList.add('out'); setTimeout(() => { vs.hidden = true; }, 380); }

function setLaunchUI(on) {
  $('#launch').hidden = !on;
  $('#controls').style.visibility = on ? 'hidden' : 'visible';
  ripReset();
}
function setHint(t) { $('#l-hint').textContent = t; }
function showPower(p, label) {
  const el = $('#l-power');
  el.innerHTML = `${Math.round(Math.min(p, 1.06) * 100)}%<small>${label}</small>`;
  el.style.color = label === 'Perfekt' ? 'var(--heat)' : label === 'Frühstart' || label === 'Zu spät' ? 'var(--bad)' : 'var(--text)';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  if (label === 'Perfekt') { punch(0.012, 0.1, 0.15, 0xffb23e); }
}

// ---------------------------------------------------------------------------
// Eingabe im Kampf
const input = { jx: 0, jy: 0, keys: new Set(), joyId: null, jox: 0, joy: 0 };
const joyEl = $('#joy'), knobEl = $('#joy-knob');
function joyHome() {
  joyEl.style.position = 'fixed';
  joyEl.style.left = (Math.max(16, VW * 0.0) + 92) + 'px';
  joyEl.style.top = (VH - 120 - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab') || 0)) + 'px';
  knobEl.style.transform = 'translate(0,0)';
  joyEl.classList.add('idle');
}
joyHome();
addEventListener('resize', joyHome);

function applyPlayerInput(t) {
  let x = input.jx, y = input.jy;
  const k = input.keys;
  const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const ky = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
  t.input.x = x; t.input.z = y;
}

function inBattle() { return game.battle && !game.battle.attract && screen === 'battle'; }

window.addEventListener('pointerdown', e => {
  audio.unlock();
  if (!inBattle()) return;
  const b = game.battle;
  if (b.paused) return;
  if (b.phase === 'fight' && input.joyId === null && e.target.closest?.('.abtn, .icon-btn') == null && e.clientX < VW * 0.62 && e.clientY > VH * 0.2) {
    input.joyId = e.pointerId; input.jox = e.clientX; input.joy = e.clientY;
    joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
    joyEl.classList.remove('idle');
  }
}, { passive: true });
window.addEventListener('pointermove', e => {
  if (e.pointerId === input.joyId) {
    let dx = e.clientX - input.jox, dy = e.clientY - input.joy;
    const max = 52, l = Math.hypot(dx, dy);
    if (l > max) { // Joystick folgt dem Finger
      input.jox += dx * (1 - max / l); input.joy += dy * (1 - max / l);
      joyEl.style.left = input.jox + 'px'; joyEl.style.top = input.joy + 'px';
      dx *= max / l; dy *= max / l;
    }
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, Math.hypot(dx, dy) / max);
    const dead = 0.12;
    const s = m < dead ? 0 : (m - dead) / (1 - dead);
    const a = Math.atan2(dy, dx);
    input.jx = Math.cos(a) * s; input.jy = Math.sin(a) * s;
  }
}, { passive: true });
function endJoy(e) {
  if (e.pointerId === input.joyId) { input.joyId = null; input.jx = input.jy = 0; joyHome(); }
}
window.addEventListener('pointerup', endJoy);
window.addEventListener('pointercancel', endJoy);

function bindAction(el, fn) {
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audio.unlock(); el.classList.add('press'); fn(); });
  const up = () => el.classList.remove('press');
  el.addEventListener('pointerup', up); el.addEventListener('pointerleave', up); el.addEventListener('pointercancel', up);
}
function doDash() {
  const b = game.battle; if (!inBattle() || b.phase !== 'fight' || b.paused) return;
  const t = b.sim.a;
  applyPlayerInput(t);
  if (b.sim.dash(t, t.input.x, t.input.z)) vib(15);
}
function doSpecial() {
  const b = game.battle; if (!inBattle() || b.phase !== 'fight' || b.paused) return;
  b.sim.useSpecial(b.sim.a);
}
bindAction($('#b-dash'), doDash);
bindAction($('#b-special'), doSpecial);

// Reißleine
const rip = $('#rip'), ripHandle = $('#rip-handle'), ripFill = $('#rip-fill');
let ripState = { id: null, y0: 0, off: 0 };
function ripReset() {
  ripState = { id: null, y0: 0, off: 0 };
  ripHandle.style.transform = ''; ripFill.style.height = '0';
  ripHandle.classList.remove('grab'); rip.classList.remove('armed');
}
ripHandle.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation(); audio.unlock();
  const b = game.battle; if (!b || b.phase !== 'launch' || b.launch.fired) return;
  if (!game.battle.hums.length) game.battle.startHums();
  ripState.id = e.pointerId; ripState.y0 = e.clientY;
  ripHandle.setPointerCapture?.(e.pointerId);
  ripHandle.classList.add('grab');
  b.grab();
  vib(10);
});
ripHandle.addEventListener('pointermove', e => {
  if (e.pointerId !== ripState.id) return;
  const b = game.battle; if (!b) return;
  const track = rip.clientHeight - 60;
  const off = clamp(e.clientY - ripState.y0, 0, track);
  ripState.off = off;
  ripHandle.style.transform = `translateY(${off}px)`;
  ripFill.style.height = off + 'px';
  b.pullProgress(off / track);
  if (b.launch.fired) { ripState.id = null; setTimeout(ripReset, 250); }
});
const ripUp = e => {
  if (e.pointerId !== ripState.id) return;
  ripState.id = null;
  ripHandle.classList.remove('grab');
  ripHandle.style.transition = 'transform .25s cubic-bezier(.2,1.4,.4,1)';
  ripHandle.style.transform = ''; ripFill.style.height = '0';
  setTimeout(() => { ripHandle.style.transition = ''; }, 260);
  game.battle?.release();
};
ripHandle.addEventListener('pointerup', ripUp);
ripHandle.addEventListener('pointercancel', ripUp);

// Zielen
const aimZone = $('#aim-zone');
let aimState = null;
aimZone.addEventListener('pointerdown', e => { aimState = { id: e.pointerId, x: e.clientX }; aimZone.setPointerCapture?.(e.pointerId); });
aimZone.addEventListener('pointermove', e => {
  if (!aimState || e.pointerId !== aimState.id) return;
  const b = game.battle; if (!b || b.phase !== 'launch' || b.launch.fired) return;
  const dx = e.clientX - aimState.x; aimState.x = e.clientX;
  b.launch.aim = clamp(b.launch.aim + dx * 0.007, -Math.PI / 2 - 1.25, -Math.PI / 2 + 1.25);
});
aimZone.addEventListener('pointerup', () => { aimState = null; });

// Tastatur
let spaceAt = 0;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  input.keys.add(e.code);
  const b = game.battle;
  if (!inBattle()) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (e.repeat) return;
    if (b.phase === 'launch') { audio.unlock(); if (!b.hums.length) b.startHums(); b.grab(); spaceAt = performance.now() / 1000; }
    else doDash();
  }
  if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') doSpecial();
  if (b.phase === 'launch' && (e.code === 'ArrowLeft' || e.code === 'KeyA')) b.launch.aim = clamp(b.launch.aim - 0.12, -Math.PI / 2 - 1.25, -Math.PI / 2 + 1.25);
  if (b.phase === 'launch' && (e.code === 'ArrowRight' || e.code === 'KeyD')) b.launch.aim = clamp(b.launch.aim + 0.12, -Math.PI / 2 - 1.25, -Math.PI / 2 + 1.25);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
addEventListener('keyup', e => {
  input.keys.delete(e.code);
  const b = game.battle;
  if (e.code === 'Space' && inBattle() && b.phase === 'launch' && !b.launch.fired && b.launch.grabbed) {
    const now = performance.now() / 1000;
    if (b.launch.sub !== 'go') { b.firePlayer(0.5 * 0.9, 'Frühstart', true); return; }
    const react = now - b.launch.goT;
    const power = clamp(1.06 - react * 1.25, 0.4, 1.04);
    b.firePlayer(power, react < 0.2 ? 'Perfekt' : power > 0.82 ? 'Stark' : power > 0.6 ? 'Gut' : 'Schwach', false);
    void spaceAt;
  }
});

function togglePause(force) {
  const b = game.battle;
  if (!inBattle()) return;
  b.paused = force ?? !b.paused;
  $('#m-pause').hidden = !b.paused;
  if (audio.ctx) b.paused ? audio.ctx.suspend() : audio.ctx.resume();
}
$('#btn-pause').addEventListener('click', () => togglePause(true));
$('#p-resume').addEventListener('click', () => togglePause(false));
$('#p-quit').addEventListener('click', () => {
  $('#m-pause').hidden = true;
  if (audio.ctx) audio.ctx.resume();
  const b = game.battle; b.paused = false;
  b.score[1] = BEST_OF; b.forfeit = true;
  finishMatch(b);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && inBattle() && game.battle.phase === 'fight') togglePause(true); });

// ---------------------------------------------------------------------------
// Spielzustand & Bildschirme
const game = { battle: null, mode: 'tour', oppIndex: 0, slot: save.active, diff: save.diff ?? 1, lastMatch: null };
let screen = 'title';

function show(name) {
  screen = name;
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + name));
  if (name === 'title') renderTitle();
}
$$('[data-back]').forEach(b => b.addEventListener('click', () => { audio.tick(); goTitle(); }));
$$('[data-go]').forEach(b => b.addEventListener('click', () => {
  audio.unlock(); audio.select();
  const g = b.dataset.go;
  if (g === 'garage') openGarage();
  else openSelect(g);
}));

function goTitle() {
  if (!game.battle || !game.battle.attract) startAttract();
  setCam('title');
  renderScene = 'arena';
  show('title');
}

function startAttract() {
  if (game.battle) game.battle.dispose();
  const a = randomTopCfg(), b = randomTopCfg();
  game.battle = new Battle({ attract: true, playerCfg: a, oppCfg: b, persA: 'aggro', persB: 'stamina' });
}

function randomTopCfg() {
  const pick = l => l[Math.random() * l.length | 0];
  const pool = k => CATALOG[k].filter(p => save.unlocked.includes(p.id) || Math.random() < 0.3);
  const names = ['Rostzahn', 'Kaltfront', 'Splitter', 'Brandung', 'Wirbelwind', 'Schrotflug', 'Glimmer', 'Eisenkralle', 'Nordlicht', 'Funkenregen'];
  const c = pick(SWATCHES.slice(0, 10));
  return { name: pick(names), ring: pick(pool('ring')).id, disk: pick(pool('disk')).id, tip: pick(pool('tip')).id, core: pick(pool('core')).id,
    dir: Math.random() < 0.7 ? 'R' : 'L', color: c, accent: pick(SWATCHES), glow: pick(SWATCHES.slice(0, 10)), finish: pick(FINISHES).id };
}

function renderTitle() {
  const p = Math.min(save.progress, OPPONENTS.length);
  $('#tour-prog').textContent = p >= OPPONENTS.length ? 'Champion · alle besiegt' : `Gegner ${p + 1} von ${OPPONENTS.length}`;
  $('#garage-sub').textContent = `${save.unlocked.length} von ${RINGS.length + DISKS.length + TIPS.length + CORES.length} Teilen`;
  $('#record').textContent = save.wins + save.losses ? `Bilanz ${save.wins} Siege · ${save.losses} Niederlagen` : '';
}

// --- Gegnerwahl --------------------------------------------------------------
function topType(cfg) {
  const st = computeStats(cfg);
  const arr = [['Angriff', st.atk], ['Abwehr', st.def], ['Ausdauer', st.sta]].sort((a, b) => b[1] - a[1]);
  return arr[0][1] - arr[1][1] < 8 ? 'Balance' : arr[0][0];
}
const BEATS = { Angriff: 'Ausdauer', Ausdauer: 'Abwehr', Abwehr: 'Angriff' };

function openSelect(mode) {
  game.mode = mode;
  $('#sel-eyebrow').textContent = mode === 'tour' ? 'Liga' : 'Freier Kampf';
  $('#sel-title').textContent = mode === 'tour' ? 'Die Liga der Sechs' : 'Wähle deinen Gegner';
  $('#diff').hidden = mode === 'tour';
  game.oppIndex = mode === 'tour' ? Math.min(save.progress, OPPONENTS.length - 1) : Math.min(save.progress, OPPONENTS.length - 1);
  renderSelect();
  setCam('menu');
  show('select');
}

function renderSelect() {
  const lad = $('#ladder');
  lad.innerHTML = '';
  const list = [...OPPONENTS.map((o, i) => ({ ...o, i }))];
  if (game.mode === 'free') list.push({ id: 'random', i: -1, name: 'Zufallsgegner', title: 'Neue Teile bei jedem Kampf', personality: 'adaptive', top: null });
  list.forEach((o, idx) => {
    const done = o.i >= 0 && o.i < save.progress;
    const current = o.i === Math.min(save.progress, OPPONENTS.length - 1) && save.progress < OPPONENTS.length;
    const avail = o.i < 0 || done || current;
    const el = document.createElement('button');
    el.className = 'foe' + (game.oppIndex === o.i ? ' on' : '') + (done ? ' done' : '') + (!avail ? ' locked' : '');
    el.style.animationDelay = (idx * 0.04) + 's';
    const ptype = PERSONALITIES[o.personality];
    el.innerHTML = `<span class="rank">${o.i >= 0 ? o.i + 1 : '?'}</span><span><b>${o.name}</b><span>${avail ? (o.top ? `${o.top.name} · ${ptype}` : o.title) : 'Noch gesperrt'}</span></span><span class="st">${done ? 'Besiegt' : current ? 'Nächster' : !avail ? '' : 'Offen'}</span>`;
    el.disabled = !avail;
    el.addEventListener('click', () => { if (!avail) return; audio.tick(); game.oppIndex = o.i; renderSelect(); });
    lad.appendChild(el);
  });
  // Kreisel-Auswahl
  const ps = $('#pick-slots');
  ps.innerHTML = '';
  save.slots.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'slot' + (game.slot === i ? ' on' : '');
    b.innerHTML = `<b>${escapeHtml(s.name)}</b><span>${topType(s)}</span>`;
    b.addEventListener('click', () => { audio.tick(); game.slot = save.active = i; persist(); renderSelect(); });
    ps.appendChild(b);
  });
  $$('#diff button').forEach(b => b.classList.toggle('on', +b.dataset.d === game.diff));
  // Hinweis zum Duell
  const me = save.slots[game.slot];
  const opp = game.oppIndex >= 0 ? OPPONENTS[game.oppIndex] : null;
  const m = $('#matchup');
  if (opp) {
    const a = topType(me), b = topType(opp.top);
    let verdict = 'Ausgeglichenes Duell.';
    if (BEATS[a] === b) verdict = `${a} schlägt ${b}: Vorteil für dich.`;
    else if (BEATS[b] === a) verdict = `${b} schlägt ${a}: probier einen anderen Kreisel.`;
    m.innerHTML = `<b>${escapeHtml(me.name)}</b> (${a}) gegen <b>${opp.top.name}</b> (${b}). ${verdict}`;
  } else m.innerHTML = `<b>${escapeHtml(me.name)}</b> (${topType(me)}) gegen einen zufällig gebauten Kreisel.`;
  const won = opp && game.oppIndex < save.progress;
  $('#btn-fight').firstChild.textContent = won && game.mode === 'tour' ? 'Revanche starten ' : 'Kampf starten ';
}
$$('#diff button').forEach(b => b.addEventListener('click', () => { audio.tick(); game.diff = save.diff = +b.dataset.d; persist(); renderSelect(); }));
$('#btn-fight').addEventListener('click', () => { audio.unlock(); audio.select(); startMatch(); });

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function startMatch() {
  const me = { ...save.slots[game.slot] };
  let oppCfg, opts;
  if (game.oppIndex >= 0) {
    const o = OPPONENTS[game.oppIndex];
    oppCfg = { ...o.top };
    let skill = o.skill;
    if (game.mode === 'free') skill = clamp(skill + [-0.25, 0, 0.2][game.diff], 0.05, 1);
    opts = { skill, personality: o.personality, power: o.power, oppName: o.name };
  } else {
    oppCfg = randomTopCfg();
    const t = topType(oppCfg);
    const skill = [0.3, 0.55, 0.85][game.diff];
    opts = { skill, personality: t === 'Angriff' ? 'aggro' : t === 'Abwehr' ? 'guard' : t === 'Ausdauer' ? 'stamina' : 'adaptive', power: [0.7, 0.95], oppName: 'Zufallsgegner' };
  }
  if (game.battle) game.battle.dispose();
  game.battle = new Battle({ playerCfg: me, oppCfg, ...opts });
  game.lastMatch = { oppIndex: game.oppIndex, mode: game.mode };
  $('#h-me-name').textContent = me.name;
  $('#h-op-name').textContent = oppCfg.name;
  hudCache = {};
  updatePips(game.battle);
  renderScene = 'arena';
  show('battle');
  setLaunchUI(false);
  $('#controls').style.visibility = 'hidden';
  game.battle.start();
}

function finishMatch(b) {
  const won = b.score[0] > b.score[1];
  const rewards = [];
  if (won) save.wins++; else save.losses++;
  if (won && game.lastMatch.mode === 'tour' && game.lastMatch.oppIndex === save.progress && save.progress < OPPONENTS.length) {
    const o = OPPONENTS[save.progress];
    for (const id of o.rewards) if (!save.unlocked.includes(id)) { save.unlocked.push(id); rewards.push(id); }
    save.progress++;
  }
  persist();
  audio.stopHums();
  $('#letterbox').classList.remove('on');
  clearCallout();
  setLaunchUI(false);
  renderResult(b, won, rewards);
  setCam('menu');
  show('result');
  if (won) { audio.jingle(true); vib([40, 60, 40, 60, 120]); }
}

function renderResult(b, won, rewards) {
  const el = $('#res');
  const o = game.lastMatch.oppIndex >= 0 ? OPPONENTS[game.lastMatch.oppIndex] : null;
  const kindLabel = { out: 'Ring-Out', spin: 'Spin-Finish', time: 'Zeitsieg', draw: 'Unentschieden' };
  const rounds = b.rounds.map((r, i) => `<span class="${r.winner === 0 ? 'w' : ''}">R${i + 1} · ${kindLabel[r.kind] || r.kind}${r.winner === 1 ? ' · verloren' : ''}</span>`).join('');
  const rewardHtml = rewards.map(id => {
    const k = partKind(id), p = getPart(k, id);
    return `<div class="reward">${partIcon(k, p)}<div><b>Neu: ${p.name}</b><span>${kindName(k)} freigeschaltet. Bau ihn in der Werkstatt ein.</span></div></div>`;
  }).join('');
  const nextAvail = game.lastMatch.mode === 'tour' && won && save.progress < OPPONENTS.length;
  const champion = game.lastMatch.mode === 'tour' && won && save.progress >= OPPONENTS.length && rewards.length;
  el.innerHTML = `
    <div class="eyebrow">${b.forfeit ? 'Aufgegeben' : o ? 'gegen ' + o.name : 'gegen ' + escapeHtml(b.oppCfg.name)}</div>
    <div class="res-title ${won ? 'win' : 'lose'}">${champion ? 'Champion' : won ? 'Sieg' : 'Niederlage'}</div>
    <div class="res-score"><b>${b.score[0]} : ${b.score[1]}</b><span class="help">${escapeHtml(b.playerCfg.name)} gegen ${escapeHtml(b.oppCfg.name)}</span></div>
    <div class="res-rounds">${rounds}</div>
    <div class="res-stats">
      <div><b>${b.totals.hits}</b><span>Treffer</span></div>
      <div><b>${Math.round(b.totals.maxHit * RPM)}</b><span>Härtester Treffer U/min</span></div>
      <div><b>${b.totals.specials}</b><span>Spezial</span></div>
    </div>
    ${rewardHtml}
    ${!won && o ? `<p class="help">Tipp: ${escapeHtml(o.top.name)} ist ein ${topType(o.top)}-Kreisel. ${counterTip(topType(o.top))}</p>` : ''}
    <div class="res-btns">
      ${nextAvail ? '<button class="btn primary" id="r-next">Nächster Gegner</button>' : '<button class="btn primary" id="r-again">Revanche</button>'}
      <button class="btn" id="r-garage">Werkstatt</button>
      <button class="btn" id="r-menu">Menü</button>
    </div>`;
  $('#r-next')?.addEventListener('click', () => { audio.select(); game.oppIndex = save.progress; startMatch(); });
  $('#r-again')?.addEventListener('click', () => { audio.select(); startMatch(); });
  $('#r-garage').addEventListener('click', () => { audio.select(); openGarage(); });
  $('#r-menu').addEventListener('click', () => { audio.tick(); goTitle(); });
}
function counterTip(t) {
  return { Angriff: 'Ein Abwehr-Kreisel mit Kugel-Spitze und schwerer Scheibe hält dagegen.', Abwehr: 'Ein Ausdauer-Kreisel mit Spitz-Spitze und Orbit-Ring dreht ihn aus.',
    Ausdauer: 'Ein Angriffs-Kreisel mit Flach-Spitze und Klingen-Ring wirft ihn hinaus.', Balance: 'Steuere aktiv und spar dein Spezial für den Moment am Ausgang.' }[t];
}
function kindName(k) { return { ring: 'Angriffsring', disk: 'Gewichtsscheibe', tip: 'Spitze', core: 'Kern' }[k]; }

// --- Teile-Icons ---------------------------------------------------------------
const glyphCache = {};
function partIcon(kind, p, color = '#ffb23e') {
  if (kind === 'ring') {
    const pts = ringOutline(p.shape, p.n, 1, 90).map(([x, y]) => `${(24 + x * 34).toFixed(1)},${(24 + y * 34).toFixed(1)}`).join(' ');
    return `<svg class="ic" viewBox="0 0 48 48"><polygon points="${pts}" fill="${color}" fill-opacity=".18" stroke="${color}" stroke-width="1.6"/><circle cx="24" cy="24" r="7" fill="none" stroke="${color}" stroke-width="1.4"/></svg>`;
  }
  if (kind === 'disk') {
    let shape;
    if (p.shape === 'octa' || p.shape === 'titan') {
      const k = p.shape === 'octa' ? 8 : 10;
      const pts = []; for (let i = 0; i < k; i++) { const a = i / k * TAU + Math.PI / k; const r = (p.shape === 'titan' && i % 2 ? 17.5 : 19); pts.push(`${(24 + Math.cos(a) * r).toFixed(1)},${(24 + Math.sin(a) * r).toFixed(1)}`); }
      shape = `<polygon points="${pts.join(' ')}" fill="#b9c0cc" fill-opacity=".2" stroke="#b9c0cc" stroke-width="1.6"/>`;
    } else {
      const r = p.shape === 'wide' ? 20 : p.shape === 'light' ? 17 : 18.5;
      shape = `<circle cx="24" cy="24" r="${r}" fill="#b9c0cc" fill-opacity=".2" stroke="#b9c0cc" stroke-width="${p.shape === 'heavy' || p.shape === 'wide' ? 3 : 1.6}"/>`;
    }
    const holes = p.shape === 'heavy' ? 0 : p.shape === 'light' ? 5 : p.shape === 'wide' ? 8 : 6;
    let h = '';
    for (let i = 0; i < holes; i++) { const a = i / holes * TAU; h += `<circle cx="${(24 + Math.cos(a) * 11).toFixed(1)}" cy="${(24 + Math.sin(a) * 11).toFixed(1)}" r="${p.shape === 'light' ? 3.3 : 1.8}" fill="#070912" stroke="#b9c0cc" stroke-width=".8"/>`; }
    return `<svg class="ic" viewBox="0 0 48 48">${shape}${h}<circle cx="24" cy="24" r="4.5" fill="#070912" stroke="#b9c0cc"/></svg>`;
  }
  if (kind === 'tip') {
    const paths = {
      flat: 'M10 8h28l-6 18h-4l-1 10h-6l-1-10h-4z', rubber: 'M10 8h28l-6 18h-3l-1 12h-8l-1-12h-3z', sharp: 'M10 8h28l-8 16-6 18-6-18z',
      ball: 'M10 8h28l-7 16a7 7 0 0 1-14 0z', semi: 'M10 8h28l-7 18-3 10h-8l-3-10z', bearing: 'M10 8h28l-8 14-6 20-6-20z',
    };
    return `<svg class="ic" viewBox="0 0 48 48"><path d="${paths[p.shape]}" fill="${p.shape === 'rubber' ? '#555' : color}" fill-opacity=".25" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>${p.shape === 'bearing' ? `<circle cx="24" cy="26" r="4" fill="none" stroke="${color}"/>` : ''}</svg>`;
  }
  if (kind === 'core') {
    const key = p.glyph + color;
    if (!glyphCache[key]) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      drawGlyph(c.getContext('2d'), p.glyph, 96, color);
      glyphCache[key] = c.toDataURL();
    }
    return `<img class="ic" alt="" src="${glyphCache[key]}">`;
  }
  return '';
}

// --- Werkstatt -----------------------------------------------------------------
const G = { view: null, tab: 'ring', paintTarget: 'color', yaw: 0.4, yawV: 0, drag: null, explode: 0, prevStats: null, drop: null };

function openGarage() {
  renderScene = 'garage';
  if (!G.view) { G.view = new TopView(save.slots[game.slot], { shadows: true, effects: false }); garageScene.add(G.view.root); }
  else G.view.setConfig(save.slots[game.slot]);
  G.prevStats = computeStats(save.slots[game.slot]);
  renderGarage();
  show('garage');
}

function renderGarage() {
  const cfg = save.slots[game.slot];
  // Slots
  const sl = $('#g-slots'); sl.innerHTML = '';
  save.slots.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'slot' + (i === game.slot ? ' on' : '');
    b.innerHTML = `<span>Kreisel ${i + 1}</span><b>${escapeHtml(s.name)}</b>`;
    b.addEventListener('click', () => {
      if (i === game.slot) return;
      audio.whoosh(0.6);
      game.slot = save.active = i; persist();
      G.view.setConfig(save.slots[i]);
      G.prevStats = computeStats(save.slots[i]);
      gWaves.ring(0, 0.02, 0, save.slots[i].glow, 1.4, 0.4);
      renderGarage();
    });
    sl.appendChild(b);
  });
  const nameIn = $('#top-name');
  if (document.activeElement !== nameIn) nameIn.value = cfg.name;
  $('#g-type').textContent = topType(cfg);
  renderStats();
  $$('#g-tabs .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === G.tab));
  renderCards();
}

function renderStats() {
  const cfg = save.slots[game.slot];
  const st = computeStats(cfg), prev = G.prevStats || st;
  const rows = [['ANG', 'atk'], ['ABW', 'def'], ['AUS', 'sta'], ['TMP', 'spd']];
  const box = $('#g-stats');
  if (!box.children.length) {
    box.innerHTML = rows.map(([l, k]) => `<div class="stat" data-k="${k}"><span>${l}</span><span class="sbar"><i></i><em></em></span><span class="v">0</span></div>`).join('');
  }
  for (const [, k] of rows) {
    const row = box.querySelector(`[data-k="${k}"]`);
    const bar = row.querySelector('i'), em = row.querySelector('em');
    const v = st[k], pv = prev[k];
    bar.style.width = v + '%';
    row.querySelector('.v').textContent = v;
    if (v !== pv) {
      em.className = v > pv ? 'up' : 'down';
      em.style.left = Math.min(v, pv) + '%'; em.style.width = Math.abs(v - pv) + '%'; em.style.opacity = '1';
      clearTimeout(em._t); em._t = setTimeout(() => { em.style.opacity = '0'; }, 1400);
    }
  }
  $('#g-weight').textContent = st.grams + ' g';
  $('#g-special').textContent = getPart('core', cfg.core).specialName;
  $('#g-dir').textContent = cfg.dir === 'L' ? 'Links' : 'Rechts';
  G.prevStats = st;
}

function renderCards() {
  const cfg = save.slots[game.slot];
  const box = $('#g-cards');
  box.innerHTML = '';
  box.scrollLeft = 0;
  if (G.tab === 'paint') {
    const wrap = document.createElement('div');
    wrap.className = 'paint';
    const targets = [['color', 'Ring'], ['accent', 'Akzent'], ['glow', 'Leuchten']];
    wrap.innerHTML = `
      <div class="paint-row"><span>Farbe für</span><div class="seg" id="pt-target">${targets.map(([k, l]) => `<button data-k="${k}" class="${G.paintTarget === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="swatches">${SWATCHES.map(c => `<button class="sw${cfg[G.paintTarget] === c ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
      <div class="paint-row"><span>Oberfläche</span><div class="seg" id="pt-finish">${FINISHES.map(f => `<button data-f="${f.id}" class="${cfg.finish === f.id ? 'on' : ''}">${f.name}</button>`).join('')}</div></div>`;
    box.appendChild(wrap);
    wrap.querySelectorAll('#pt-target button').forEach(b => b.addEventListener('click', () => { audio.tick(); G.paintTarget = b.dataset.k; renderCards(); }));
    wrap.querySelectorAll('.sw').forEach(b => b.addEventListener('click', () => { audio.tick(); cfg[G.paintTarget] = b.dataset.c; applyCfg(null); renderCards(); }));
    wrap.querySelectorAll('#pt-finish button').forEach(b => b.addEventListener('click', () => { audio.tick(); cfg.finish = b.dataset.f; applyCfg(null); renderCards(); }));
    return;
  }
  const kind = G.tab;
  if (kind === 'core') {
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = `<span class="code">DREH</span><b>Drehrichtung</b><span class="d">Gleiche Richtung prallt hart ab. Gegenläufig klaut Drehung.</span><div class="seg"><button data-d="R" class="${cfg.dir !== 'L' ? 'on' : ''}">Rechts</button><button data-d="L" class="${cfg.dir === 'L' ? 'on' : ''}">Links</button></div>`;
    d.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (cfg.dir === b.dataset.d) return; cfg.dir = b.dataset.d; audio.whoosh(0.7); applyCfg('ring'); renderCards(); }));
    box.appendChild(d);
  }
  CATALOG[kind].forEach((p, i) => {
    const locked = !save.unlocked.includes(p.id);
    const el = document.createElement('button');
    el.className = 'card' + (cfg[kind] === p.id ? ' on' : '') + (locked ? ' locked' : '');
    const sgn = v => (v > 0 ? '+' : '') + v;
    el.innerHTML = `${locked ? '' : `<span class="code">${kind.toUpperCase().slice(0, 1)}-${String(i + 1).padStart(2, '0')} · ${p.g}g</span>`}${partIcon(kind, p, locked ? '#8b94ae' : '#ffb23e')}<b>${p.name}</b>
      <span class="mini"><span>A <i>${sgn(p.atk)}</i></span><span>D <i>${sgn(p.def)}</i></span><span>S <i>${sgn(p.sta)}</i></span><span>T <i>${sgn(p.spd)}</i></span></span>
      <span class="d">${locked ? unlockHint(p.id) : p.desc}</span>`;
    el.addEventListener('click', () => {
      if (locked) { audio.beep(220, 0.1, 'square', 0.06); el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 220 }); return; }
      if (cfg[kind] === p.id) return;
      cfg[kind] = p.id;
      applyCfg(kind);
      box.querySelectorAll('.card').forEach(c => c.classList.remove('on'));
      el.classList.add('on');
    });
    box.appendChild(el);
  });
  const cur = box.querySelector('.card.on');
  if (cur) requestAnimationFrame(() => { box.scrollLeft = Math.max(0, cur.offsetLeft - 16); });
}

function unlockHint(id) {
  const o = OPPONENTS.find(o => o.rewards.includes(id));
  return o ? `Besiege ${o.name} in der Liga.` : 'Noch gesperrt.';
}

function applyCfg(kind) {
  const cfg = save.slots[game.slot];
  persist();
  G.view.setConfig(cfg);
  if (kind) {
    const part = G.view.parts[kind];
    if (part) { part.position.y = 1.4; part.userData.dropping = true; }
    G.drop = { kind, t: 0 };
    audio.whoosh(0.8);
  }
  renderStats();
  $('#g-type').textContent = topType(cfg);
  renderSlotsNames();
}
function renderSlotsNames() {
  $$('#g-slots .slot b').forEach((b, i) => { b.textContent = save.slots[i].name; });
}
$('#top-name').addEventListener('input', e => {
  const v = e.target.value.trim().slice(0, 14);
  save.slots[game.slot].name = v || 'Namenlos';
  persist(); renderSlotsNames();
});
$$('#g-tabs .tab').forEach(t => t.addEventListener('click', () => { audio.tick(); G.tab = t.dataset.tab; renderGarage(); }));

// Drehen der Vorschau
canvas.addEventListener('pointerdown', e => { if (screen === 'garage') { G.drag = { id: e.pointerId, x: e.clientX, t: performance.now() }; } });
addEventListener('pointermove', e => { if (G.drag && e.pointerId === G.drag.id) { const dx = e.clientX - G.drag.x; G.drag.x = e.clientX; G.yaw += dx * 0.01; G.yawV = dx * 0.01 * 60; } });
addEventListener('pointerup', e => { if (G.drag && e.pointerId === G.drag.id) G.drag = null; });

function updateGarage(dt, time) {
  const v = G.view; if (!v) return;
  if (!G.drag) { G.yawV *= Math.exp(-3 * dt); G.yaw += (G.yawV + 0.25) * dt; }
  const portrait = VH > VW;
  const dist = portrait ? 5.2 / Math.max(0.5, Math.min(1, VW / VH * 1.6)) : VH > 620 ? 6.4 : 4.6;
  gcam.position.set(Math.sin(G.yaw) * dist, dist * 0.52, Math.cos(G.yaw) * dist);
  gcam.lookAt(0, 0.28, 0);
  const exploding = G.tab !== 'paint';
  G.explode = damp(G.explode, exploding ? 1 : 0, 5, dt);
  v.setExplode(G.explode, exploding ? G.tab : null);
  // Hineinfallendes Teil
  if (G.drop) {
    G.drop.t += dt;
    const part = v.parts[G.drop.kind];
    if (part && part.userData.dropping && G.drop.t > 0.18) {
      part.userData.dropping = false;
      const y = 0.4;
      gSparks.burst(0, y, 0, 40, { speed: 3, up: 2, colors: [0xffffff, 0xffd27a, new THREE.Color(save.slots[game.slot].glow).getHex()], size: 1.4, grav: 6 });
      gWaves.ring(0, 0.02, 0, save.slots[game.slot].glow, 1.6, 0.45);
      gWaves.flash(0, y, 0, 0xffffff, 1.6, 0.18);
      audio.clash(1.4, true); vib(20);
      punch(0.006, 0, 0.06);
      G.drop = null;
    }
  }
  v.spinG.rotation.y += dt * (0.6 + G.explode * 0.2);
  v.root.position.y = 0.02 + Math.sin(time * 1.6) * 0.02 + G.explode * 0.36;
  v.tiltG.rotation.set(Math.sin(time * 0.9) * 0.04, 0, Math.cos(time * 0.7) * 0.04);
  garageScene.userData.ticks.rotation.y -= dt * 0.2;
  gSparks.update(dt, () => 0);
  gWaves.update(dt);
}

// --- Einstellungen ---------------------------------------------------------------
function renderSettings() {
  $$('#set-q button').forEach(b => b.classList.toggle('on', b.dataset.v === save.settings.quality));
  $$('#set-snd button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === save.settings.sound));
  $$('#set-vib button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === save.settings.vib));
}
$('#btn-settings').addEventListener('click', () => { audio.unlock(); audio.tick(); renderSettings(); $('#m-settings').hidden = false; });
$$('#m-settings [data-close]').forEach(b => b.addEventListener('click', () => { audio.tick(); $('#m-settings').hidden = true; }));
$$('#set-q button').forEach(b => b.addEventListener('click', () => { save.settings.quality = b.dataset.v; quality = resolveQuality(b.dataset.v); persist(); resize(); renderSettings(); }));
$$('#set-snd button').forEach(b => b.addEventListener('click', () => { save.settings.sound = b.dataset.v === '1'; audio.setEnabled(save.settings.sound); persist(); renderSettings(); audio.tick(); }));
$$('#set-vib button').forEach(b => b.addEventListener('click', () => { save.settings.vib = b.dataset.v === '1'; persist(); renderSettings(); vib(30); }));
$('#set-reset').addEventListener('click', () => {
  confirmBox('Fortschritt löschen?', 'Alle Kreisel, freigeschalteten Teile und Liga-Siege werden zurückgesetzt.', () => {
    save = freshSave(); persist(); game.slot = 0; $('#m-settings').hidden = true; renderTitle();
  });
});
function confirmBox(title, text, yes) {
  $('#cf-title').textContent = title; $('#cf-text').textContent = text;
  const m = $('#m-confirm'); m.hidden = false;
  $('#cf-yes').onclick = () => { m.hidden = true; yes(); };
  $('#cf-no').onclick = () => { m.hidden = true; };
}

// ---------------------------------------------------------------------------
// Hauptschleife
let renderScene = 'arena';
let last = performance.now();
const perf = { acc: 0, frames: 0, slowSecs: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = now / 1000;
  autoQuality(realDt);

  if (renderScene === 'arena') {
    const b = game.battle;
    let dt = realDt;
    if (b) {
      b.update(realDt, realDt);
      if (b.paused) dt = 0;
      else dt = realDt * b.slow * (b.hitStop > 0 ? 0.06 : 1);
    }
    sparks.update(dt, floorY);
    waves.update(dt);
    stadium.update(time, realDt);
    updateCamera(realDt, time);
  } else {
    updateGarage(realDt, time);
  }

  fxS.aberr *= Math.exp(-6 * realDt); fxS.zoom *= Math.exp(-5 * realDt); fxS.flash *= Math.exp(-9 * realDt);
  FU.uAberr.value = fxS.aberr; FU.uZoom.value = fxS.zoom; FU.uSlow.value = fxS.slow; FU.uTime.value = time;
  FU.uFlash.value.set(fxS.flashC.r * fxS.flash, fxS.flashC.g * fxS.flash, fxS.flashC.b * fxS.flash);

  const scene = renderScene === 'arena' ? arena : garageScene;
  const camera = renderScene === 'arena' ? cam : gcam;
  if (quality === 'low') {
    renderer.render(scene, camera);
  } else {
    renderPass.scene = scene; renderPass.camera = camera;
    bloom.strength = renderScene === 'arena' ? 0.75 : 0.55;
    composer.render(realDt);
  }
}
function floorY(x, z) {
  const r = Math.hypot(x, z);
  if (r < ARENA_R) return bowlY(r);
  if (r < ARENA_R + 0.55) return bowlY(ARENA_R) + 0.75;
  return -0.2;
}
function autoQuality(dt) {
  if (save.settings.quality !== 'auto' || screen !== 'battle') return;
  perf.acc += dt; perf.frames++;
  if (perf.acc >= 2) {
    const fps = perf.frames / perf.acc;
    perf.slowSecs = fps < 40 ? perf.slowSecs + 1 : 0;
    perf.acc = 0; perf.frames = 0;
    if (perf.slowSecs >= 2 && quality !== 'low') {
      quality = quality === 'high' ? 'medium' : 'low';
      perf.slowSecs = 0;
      resize();
    }
  }
}

// Start
startAttract();
setCam('title');
show('title');
requestAnimationFrame(frame);
Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise(r => setTimeout(r, 1500))]).then(() => {
  setTimeout(() => { const l = $('#loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 500); }, 250);
});

// Für Tests
window.__spinforge = { game, save: () => save, sim: () => game.battle?.sim, show, openGarage, openSelect, startMatch };
