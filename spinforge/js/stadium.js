// Arena: Schale, Wände mit zwei Ausgängen, Umgebung und Licht.
import * as THREE from 'three';
import { ARENA_R, GAPS, GAP_HW, bowlY } from './sim.js';
import { radialTex } from './topModel.js';

const TAU = Math.PI * 2;

// Ring-Band zwischen zwei Kreisen über einen Winkelbereich (Winkel wie atan2(z, x))
function arcBand(r1, y1, r2, y2, a1, a2, segs = 48, uRepeat = 1) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = a1 + (a2 - a1) * t;
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * r1, y1, s * r1, c * r2, y2, s * r2);
    uv.push(t * uRepeat, 0, t * uRepeat, 1);
    if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

class ArcCurve extends THREE.Curve {
  constructor(r, y, a1, a2) { super(); this.r = r; this.y = y; this.a1 = a1; this.a2 = a2; }
  getPoint(t, target = new THREE.Vector3()) {
    const a = this.a1 + (this.a2 - this.a1) * t;
    return target.set(Math.cos(a) * this.r, this.y, Math.sin(a) * this.r);
  }
}

function floorTexture() {
  const W = 2048, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // v (y) = Radius 0 (oben) .. Rand (unten); u (x) = Winkel
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a3248'); g.addColorStop(0.5, '#1c2233'); g.addColorStop(1, '#121725');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // gebürstete Struktur
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 30 + Math.random() * 120, 1);
  }
  // konzentrische Rillen
  const rings = [0.18, 0.36, 0.55, 0.72, 0.86, 0.94];
  rings.forEach((v, i) => {
    ctx.fillStyle = i === 3 ? 'rgba(255,178,62,0.55)' : 'rgba(150,175,230,0.16)';
    ctx.fillRect(0, v * H - (i === 3 ? 2 : 1), W, i === 3 ? 4 : 2);
  });
  // Speichen
  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * W;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(150,175,230,0.14)' : 'rgba(150,175,230,0.05)';
    ctx.fillRect(x - 1, H * 0.2, 2, H * 0.8);
  }
  // Ausgangszonen markieren (u = 0.25 und 0.75 entsprechen Winkel 0 und π)
  for (const u of [0.25, 0.75]) {
    const hw = (GAP_HW / TAU) * W;
    const cx = u * W;
    const gg = ctx.createLinearGradient(0, H * 0.7, 0, H);
    gg.addColorStop(0, 'rgba(255,60,60,0)'); gg.addColorStop(1, 'rgba(255,70,50,0.5)');
    ctx.fillStyle = gg; ctx.fillRect(cx - hw, H * 0.7, hw * 2, H * 0.3);
    ctx.fillStyle = 'rgba(255,90,60,0.85)';
    for (let k = -3; k <= 3; k++) {
      ctx.save(); ctx.translate(cx + k * hw / 3.5, H * 0.92);
      ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(0, 0); ctx.lineTo(10, -14); ctx.lineTo(10, -6); ctx.lineTo(0, 8); ctx.lineTo(-10, -6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function centerTexture() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.translate(S / 2, S / 2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, S / 2);
  g.addColorStop(0, '#323c58'); g.addColorStop(0.7, '#262e45'); g.addColorStop(1, 'rgba(38,46,69,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, S / 2, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,178,62,0.8)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, S * 0.3, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,178,62,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, S * 0.36, 0, TAU); ctx.stroke();
  // Zahnkranz-Emblem
  ctx.fillStyle = 'rgba(255,178,62,0.85)';
  for (let i = 0; i < 12; i++) {
    ctx.save(); ctx.rotate(i / 12 * TAU);
    ctx.fillRect(-9, -S * 0.2, 18, 26);
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, S * 0.15, 0, TAU); ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(255,178,62,0.85)'; ctx.stroke();
  ctx.font = '700 30px Unbounded, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(220,230,255,0.55)';
  const txt = 'SPINFORGE · ARENA · ';
  for (let i = 0; i < txt.length * 2; i++) {
    ctx.save(); ctx.rotate(i / (txt.length * 2) * TAU); ctx.fillText(txt[i % txt.length], 0, -S * 0.42); ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStadium(scene, quality) {
  const group = new THREE.Group();
  scene.add(group);
  const H = bowlY(ARENA_R);

  // Schale
  const prof = [];
  for (let i = 0; i <= 40; i++) { const r = (i / 40) * ARENA_R; prof.push(new THREE.Vector2(Math.max(r, 0.001), bowlY(r))); }
  const bowlGeo = new THREE.LatheGeometry(prof, 128);
  const bowlTex = floorTexture();
  const bowl = new THREE.Mesh(bowlGeo, new THREE.MeshStandardMaterial({ map: bowlTex, metalness: 0.55, roughness: 0.42, envMapIntensity: 0.6, side: THREE.DoubleSide }));
  bowl.receiveShadow = true;
  group.add(bowl);

  // Mitte
  const cGeo = new THREE.CircleGeometry(1.7, 64);
  cGeo.rotateX(-Math.PI / 2);
  const p = cGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, bowlY(r) + 0.006); }
  cGeo.computeVertexNormals();
  const cTex = centerTexture();
  const center = new THREE.Mesh(cGeo, new THREE.MeshStandardMaterial({ map: cTex, emissiveMap: cTex, transparent: true, metalness: 0.4, roughness: 0.5, emissive: 0xffb23e, emissiveIntensity: 0.0 }));
  center.receiveShadow = true;
  group.add(center);

  // Wände zwischen den Ausgängen
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x232a3e, metalness: 0.7, roughness: 0.4, envMapIntensity: 0.35 });
  const wallTop = new THREE.MeshStandardMaterial({ color: 0x2e3650, metalness: 0.85, roughness: 0.3, envMapIntensity: 0.4 });
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb23e).multiplyScalar(2.2), toneMapped: false });
  const exitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3b30).multiplyScalar(2.4), toneMapped: false });
  const WH = 0.75, RO = ARENA_R + 0.55;
  const sorted = [...GAPS].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const a1 = sorted[i] + GAP_HW;
    const a2 = (i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU) - GAP_HW;
    const inner = new THREE.Mesh(arcBand(ARENA_R, H - 0.05, ARENA_R, H + WH, a1, a2, 64), wallMat);
    inner.material.side = THREE.DoubleSide;
    const top = new THREE.Mesh(arcBand(ARENA_R, H + WH, RO, H + WH, a1, a2, 64), wallTop);
    top.material.side = THREE.DoubleSide;
    const outer = new THREE.Mesh(arcBand(RO, H + WH, RO, -0.2, a1, a2, 64), wallMat);
    group.add(inner, top, outer);
    const neon = new THREE.Mesh(new THREE.TubeGeometry(new ArcCurve(ARENA_R + 0.04, H + WH + 0.01, a1 + 0.01, a2 - 0.01), 96, 0.035, 6, false), neonMat);
    group.add(neon);
    const neon2 = new THREE.Mesh(new THREE.TubeGeometry(new ArcCurve(RO - 0.03, H + WH * 0.5, a1, a2), 96, 0.02, 5, false), neonMat);
    group.add(neon2);
    // Endpfosten mit Warnlicht
    for (const a of [a1, a2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.62, WH + 0.25, 0.22), wallTop);
      post.position.set(Math.cos(a) * (ARENA_R + 0.28), H + WH * 0.5, Math.sin(a) * (ARENA_R + 0.28));
      post.rotation.y = -a;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.24), exitMat);
      lamp.position.set(post.position.x, H + WH + 0.1, post.position.z);
      lamp.rotation.y = -a;
      group.add(post, lamp);
    }
  }

  // Ausgänge: Rutsche nach außen mit Warnstreifen
  const chuteMat = new THREE.MeshStandardMaterial({ color: 0x141824, metalness: 0.5, roughness: 0.6, emissive: 0xff3020, emissiveIntensity: 0.06, envMapIntensity: 0.3 });
  for (const g of GAPS) {
    const chute = new THREE.Mesh(arcBand(ARENA_R - 0.02, H - 0.02, ARENA_R + 1.1, H - 0.75, g - GAP_HW, g + GAP_HW, 16), chuteMat);
    chute.material.side = THREE.DoubleSide;
    group.add(chute);
    const strip = new THREE.Mesh(new THREE.TubeGeometry(new ArcCurve(ARENA_R + 0.02, H + 0.02, g - GAP_HW, g + GAP_HW), 24, 0.03, 5, false), exitMat);
    group.add(strip);
  }

  // Sockel und Boden
  const base = new THREE.Mesh(new THREE.CylinderGeometry(RO + 0.4, RO + 1.1, 0.5, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x151a28, metalness: 0.7, roughness: 0.4 }));
  base.position.y = 0.05;
  group.add(base);
  const baseNeon = new THREE.Mesh(new THREE.TorusGeometry(RO + 0.75, 0.03, 6, 128), neonMat);
  baseNeon.rotation.x = Math.PI / 2;
  baseNeon.position.y = 0.3;
  group.add(baseNeon);

  const floorTexC = document.createElement('canvas'); floorTexC.width = floorTexC.height = 512;
  {
    const ctx = floorTexC.getContext('2d');
    ctx.fillStyle = '#080a12'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(90,120,200,0.22)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke(); }
  }
  const ft = new THREE.CanvasTexture(floorTexC); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(14, 14); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ map: ft, metalness: 0.5, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  group.add(floor);

  // Lichtsäulen rundherum
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x121624, metalness: 0.8, roughness: 0.3 });
  const capMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x45c8ff).multiplyScalar(2), toneMapped: false });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + TAU / 16, r = 13;
    const h = 5 + (i % 2) * 2.5;
    const pl = new THREE.Mesh(new THREE.BoxGeometry(0.8, h, 0.8), pillarMat);
    pl.position.set(Math.cos(a) * r, h / 2 - 0.2, Math.sin(a) * r);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.84), capMat);
    cap.position.set(pl.position.x, h - 0.2, pl.position.z);
    group.add(pl, cap);
  }

  // Lichtkegel (Volumen-Andeutung)
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0x8fb4ff) }, uI: { value: 0.16 } },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN,vV)),1.5); gl_FragColor = vec4(uColor*uI*f*vY*vY, 1.); }',
  });
  const beams = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + 0.4;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 3.6, 16, 32, 1, true), beamMat);
    cone.position.set(Math.cos(a) * 4, 8, Math.sin(a) * 4);
    cone.lookAt(0, 30, 0);
    cone.rotation.x += 0;
    const dir = new THREE.Vector3(-Math.cos(a) * 4, -16, -Math.sin(a) * 4).normalize();
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    cone.position.set(Math.cos(a) * 7.5, 9.5, Math.sin(a) * 7.5);
    group.add(cone);
    beams.push(cone);
  }

  // Schwebende Staubpartikel
  const N = quality === 'low' ? 120 : 320;
  const dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * TAU, r = 2 + Math.random() * 14; dp[i * 3] = Math.cos(a) * r; dp[i * 3 + 1] = Math.random() * 9; dp[i * 3 + 2] = Math.sin(a) * r; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.08, map: radialTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fc0ff, opacity: 0.6 }));
  group.add(dust);

  // Licht
  const hemi = new THREE.HemisphereLight(0x9ab4ff, 0x20141c, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0e0, 2.4);
  key.position.set(4, 14, 7);
  key.castShadow = quality !== 'low';
  key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  const sc = key.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 2; sc.far = 30;
  key.shadow.bias = -0.0008;
  key.shadow.radius = 3;
  scene.add(key);
  const rimA = new THREE.PointLight(0xffa040, 40, 22, 2); rimA.position.set(8, 4, 0);
  const rimB = new THREE.PointLight(0x40c8ff, 40, 22, 2); rimB.position.set(-8, 4, 0);
  const rimC = new THREE.PointLight(0xff50c0, 18, 20, 2); rimC.position.set(0, 5, -9);
  scene.add(rimA, rimB, rimC);

  const flash = new THREE.PointLight(0xffffff, 0, 9, 2);
  flash.position.set(0, 1, 0);
  scene.add(flash);

  return {
    group, flash, key, center, dust, beams,
    update(time, dt) {
      dust.rotation.y += dt * 0.02;
      const pos = dg.attributes.position;
      for (let i = 0; i < N; i++) { let y = pos.getY(i) + dt * 0.15; if (y > 9) y = 0; pos.setY(i, y); }
      pos.needsUpdate = true;
      neonMat.color.setRGB(1, 0.7, 0.24).multiplyScalar(2 + Math.sin(time * 2) * 0.25);
      if (flash.intensity > 0) flash.intensity = Math.max(0, flash.intensity - dt * 160);
      center.material.emissiveIntensity = Math.max(0, center.material.emissiveIntensity - dt * 2);
    },
  };
}
