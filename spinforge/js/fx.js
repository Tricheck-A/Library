// Effekte: Funken (gestreckte Partikel), Schockwellen, Leuchtspuren, Blitze und Bildschirm-Shader.
import * as THREE from 'three';
import { radialTex } from './topModel.js';

const TAU = Math.PI * 2;

export class Sparks {
  constructor(scene, max = 900) {
    this.max = max;
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('corner', new THREE.Float32BufferAttribute([-1, 0, 1, 0, -1, 1, 1, 1], 2));
    quad.setIndex([0, 2, 1, 1, 2, 3]);
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.InstancedBufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('iPos', this.aPos);
    quad.setAttribute('iVel', this.aVel);
    quad.setAttribute('iCol', this.aCol);
    quad.setAttribute('iSize', this.aSize);
    quad.instanceCount = 0;
    this.geo = quad;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uStretch: { value: 0.045 } },
      vertexShader: `
        attribute vec2 corner; attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute float iSize;
        uniform vec2 uRes; uniform float uStretch;
        varying vec4 vCol; varying vec2 vC;
        void main(){
          vec4 h = projectionMatrix * modelViewMatrix * vec4(iPos, 1.0);
          vec4 t = projectionMatrix * modelViewMatrix * vec4(iPos - iVel * uStretch, 1.0);
          vec2 hs = h.xy / h.w, ts = t.xy / t.w;
          vec2 d = (hs - ts) * uRes;
          float len = length(d);
          vec2 dir = len > 0.0001 ? d / len : vec2(1.0, 0.0);
          vec2 perp = vec2(-dir.y, dir.x);
          vec4 p = mix(h, t, corner.y);
          vec2 px = perp * corner.x * iSize + dir * (corner.y < 0.5 ? iSize : -iSize);
          p.xy += px / uRes * 2.0 * p.w;
          gl_Position = p;
          vCol = iCol; vC = corner;
        }`,
      fragmentShader: `
        varying vec4 vCol; varying vec2 vC;
        void main(){
          float a = (1.0 - vC.x * vC.x) * (1.0 - vC.y * 0.75);
          gl_FragColor = vec4(vCol.rgb * vCol.a * a, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(quad, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
    this.p = [];
    for (let i = 0; i < max; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 1, g: 1, b: 1, size: 2, grav: 9, drag: 1, still: false, bounce: false });
    this.alive = 0;
    this.tmpC = new THREE.Color();
  }

  setRes(w, h) { this.mat.uniforms.uRes.value.set(w, h); }

  emit(o) {
    if (this.alive >= this.max) return;
    const p = this.p[this.alive++];
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.life = p.max = o.life || 0.5;
    this.tmpC.set(o.color ?? 0xffc060);
    const m = o.intensity ?? 2.2;
    p.r = this.tmpC.r * m; p.g = this.tmpC.g * m; p.b = this.tmpC.b * m;
    p.size = o.size ?? 2; p.grav = o.grav ?? 9; p.drag = o.drag ?? 1.2; p.still = !!o.still; p.bounce = o.bounce ?? true;
  }

  burst(x, y, z, n, opt = {}) {
    const sp = opt.speed ?? 6, up = opt.up ?? 2.5;
    for (let i = 0; i < n; i++) {
      let dx, dz;
      if (opt.nx !== undefined) {
        const a = Math.atan2(opt.nz, opt.nx) + (Math.random() - 0.5) * (opt.spread ?? 2.2);
        dx = Math.cos(a); dz = Math.sin(a);
      } else { const a = Math.random() * TAU; dx = Math.cos(a); dz = Math.sin(a); }
      const s = sp * (0.3 + Math.random() * 0.9);
      const cols = opt.colors || [0xffffff, 0xffd27a, 0xff9a3d];
      this.emit({
        x, y, z, vx: dx * s, vz: dz * s, vy: up * (0.2 + Math.random()) ,
        life: (opt.life ?? 0.45) * (0.5 + Math.random()), color: cols[(Math.random() * cols.length) | 0],
        size: (opt.size ?? 1.6) * (0.6 + Math.random() * 0.8), grav: opt.grav ?? 12, drag: opt.drag ?? 1.4, intensity: opt.intensity ?? 2.4,
      });
    }
  }

  update(dt, floorY) {
    let n = this.alive;
    for (let i = 0; i < n; i++) {
      const p = this.p[i];
      p.life -= dt;
      if (p.life <= 0) {
        n--; const last = this.p[n]; this.p[n] = p; this.p[i] = last; i--;
        continue;
      }
      if (!p.still) {
        p.vy -= p.grav * dt;
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k; p.vy *= k; p.vz *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.bounce) { const fy = floorY(p.x, p.z); if (p.y < fy) { p.y = fy; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.7; p.vz *= 0.7; } }
      }
    }
    this.alive = n;
    for (let i = 0; i < n; i++) {
      const p = this.p[i], j = i * 3, k = i * 4;
      this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
      this.vel[j] = p.vx; this.vel[j + 1] = p.vy; this.vel[j + 2] = p.vz;
      const f = p.life / p.max;
      this.col[k] = p.r; this.col[k + 1] = p.g; this.col[k + 2] = p.b; this.col[k + 3] = Math.min(1, f * 1.6);
      this.size[i] = p.size * (0.4 + 0.6 * f);
    }
    this.geo.instanceCount = n;
    this.aPos.needsUpdate = this.aVel.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  }

  clear() { this.alive = 0; this.geo.instanceCount = 0; }
}

export class Shockwaves {
  constructor(scene, n = 10) {
    this.items = [];
    const geo = new THREE.RingGeometry(0.9, 1, 72);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }));
      m.visible = false; m.renderOrder = 9;
      scene.add(m);
      this.items.push({ m, t: 1, dur: 0.4, max: 3, kind: 'ring' });
    }
    this.flashes = [];
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }));
      s.visible = false; s.renderOrder = 11;
      scene.add(s);
      this.flashes.push({ s, t: 1, dur: 0.2, max: 2 });
    }
    this.fi = 0; this.ri = 0;
  }
  ring(x, y, z, color = 0xffd080, max = 3, dur = 0.42, width = 1) {
    const it = this.items[this.ri++ % this.items.length];
    it.m.position.set(x, y, z); it.t = 0; it.dur = dur; it.max = max; it.m.visible = true;
    it.m.material.color.set(color).multiplyScalar(2);
    it.m.scale.set(0.2, width, 0.2);
  }
  flash(x, y, z, color = 0xffffff, max = 2.5, dur = 0.18) {
    const f = this.flashes[this.fi++ % this.flashes.length];
    f.s.position.set(x, y, z); f.t = 0; f.dur = dur; f.max = max; f.s.visible = true;
    f.s.material.color.set(color).multiplyScalar(1.6);
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt / it.dur;
      if (it.t >= 1) { it.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - it.t, 3);
      const s = 0.2 + e * it.max;
      it.m.scale.set(s, 1, s);
      it.m.material.opacity = (1 - it.t) * (1 - it.t) * 0.7;
    }
    for (const f of this.flashes) {
      if (!f.s.visible) continue;
      f.t += dt / f.dur;
      if (f.t >= 1) { f.s.visible = false; continue; }
      f.s.scale.setScalar(f.max * (0.4 + f.t * 0.8));
      f.s.material.opacity = 1 - f.t;
    }
  }
}

// Leuchtspur als flaches Band hinter dem Kreisel
export class Trail {
  constructor(scene, color, n = 30) {
    this.n = n;
    this.pts = [];
    const g = new THREE.BufferGeometry();
    this.posA = new Float32Array(n * 2 * 3);
    this.alphaA = new Float32Array(n * 2);
    const edge = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { edge[i * 2] = -1; edge[i * 2 + 1] = 1; }
    g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
    g.setAttribute('position', new THREE.BufferAttribute(this.posA, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alphaA, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(1.1) }, uBoost: { value: 0 } },
      vertexShader: 'attribute float alpha; attribute float edge; varying float vA; varying float vE; void main(){ vA = alpha; vE = edge; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uBoost; varying float vA; varying float vE; void main(){ float e = 1.0 - vE * vE; float core = pow(e, 6.0); gl_FragColor = vec4((uColor * e * e + vec3(1.0) * core * 0.6) * (1.0 + uBoost) * vA, 1.); }',
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  setColor(c) { this.mat.uniforms.uColor.value.set(c).multiplyScalar(1.1); }
  reset() { this.pts.length = 0; this.alphaA.fill(0); this.geo.attributes.alpha.needsUpdate = true; }
  push(x, y, z, strength, width) {
    const last = this.pts[0];
    if (last && Math.hypot(last.x - x, last.z - z) < 0.06) { last.s = strength; last.y = y; }
    else { this.pts.unshift({ x, y, z, s: strength, w: width }); if (this.pts.length > this.n) this.pts.pop(); }
    const P = this.pts, n = P.length;
    for (let i = 0; i < this.n; i++) {
      const k = i * 6;
      if (i >= n) { this.alphaA[i * 2] = this.alphaA[i * 2 + 1] = 0; continue; }
      const p = P[i], q = P[Math.min(n - 1, i + 1)], o = P[Math.max(0, i - 1)];
      let dx = o.x - q.x, dz = o.z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const f = 1 - i / this.n;
      const w = p.w * (0.25 + 0.75 * f);
      this.posA[k] = p.x - dz * w; this.posA[k + 1] = p.y; this.posA[k + 2] = p.z + dx * w;
      this.posA[k + 3] = p.x + dz * w; this.posA[k + 4] = p.y; this.posA[k + 5] = p.z - dx * w;
      const a = f * f * p.s;
      this.alphaA[i * 2] = a; this.alphaA[i * 2 + 1] = a;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }
}

// Blitzstrahl aus einzelnen Segmenten
export function lightning(sparks, x, y, z, color) {
  const top = { x: x + (Math.random() - 0.5) * 3, y: y + 11, z: z + (Math.random() - 0.5) * 3 };
  let pts = [top, { x, y, z }];
  for (let it = 0; it < 5; it++) {
    const np = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      np.push(a, { x: (a.x + b.x) / 2 + (Math.random() - 0.5) * len * 0.35, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 + (Math.random() - 0.5) * len * 0.35 });
    }
    np.push(pts[pts.length - 1]);
    pts = np;
  }
  const stretch = sparks.mat.uniforms.uStretch.value;
  for (const s of [3.4, 1.4]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      sparks.emit({ x: b.x, y: b.y, z: b.z, vx: (b.x - a.x) / stretch, vy: (b.y - a.y) / stretch, vz: (b.z - a.z) / stretch,
        still: true, life: 0.32, color: s > 2 ? color : 0xffffff, size: s, intensity: s > 2 ? 2.5 : 4, bounce: false });
    }
  }
}

// Bildschirm-Shader: chromatische Aberration, Zoom-Unschärfe, Vignette, Farbblitz
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAberr: { value: 0 }, uZoom: { value: 0 }, uFlash: { value: new THREE.Vector3() }, uVig: { value: 1 },
    uSlow: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uTime: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAberr; uniform float uZoom; uniform vec3 uFlash; uniform float uVig; uniform float uSlow; uniform vec2 uCenter; uniform float uTime;
    varying vec2 vUv;
    void main(){
      vec2 d = vUv - uCenter;
      vec3 c;
      if (uZoom > 0.001) {
        c = vec3(0.0);
        for (int i = 0; i < 7; i++) { float k = float(i) / 6.0; c += texture2D(tDiffuse, uCenter + d * (1.0 - uZoom * k)).rgb; }
        c /= 7.0;
      } else c = texture2D(tDiffuse, vUv).rgb;
      if (uAberr > 0.0005) {
        vec2 o = d * uAberr;
        c.r = mix(c.r, texture2D(tDiffuse, vUv + o).r, 0.85);
        c.b = mix(c.b, texture2D(tDiffuse, vUv - o).b, 0.85);
      }
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(l) * vec3(0.85, 0.95, 1.25), uSlow * 0.55);
      float v = smoothstep(0.95, 0.3, length(d * vec2(1.0, 1.15)));
      c *= mix(1.0, v, 0.55 * uVig);
      c += uFlash;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
