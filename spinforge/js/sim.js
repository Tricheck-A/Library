// Kampf-Simulation: Kreisel-Physik in der Schale, Kollisionen, Spezialangriffe und KI.
// Reines JavaScript ohne three.js, damit es auch headless testbar ist.
import { deriveParams } from './parts.js';

export const ARENA_R = 6.0;
export const BOWL_A = 0.055;        // Höhe der Schale: y = a * r²
export const BOWL_K = 1.0;          // Rückstellkraft Richtung Mitte
export const GAPS = [0, Math.PI];   // Ausgänge links und rechts (Winkel in der x-z-Ebene)
export const GAP_HW = 0.42;         // halbe Breite eines Ausgangs in Radiant
export const SPIN_MAX = 1000;
const RIM = 12;                     // Randgeschwindigkeit bei voller Drehung
const FIXED = 1 / 120;

export const bowlY = r => BOWL_A * r * r;
function capSpeed(t, m) { const s = Math.hypot(t.vx, t.vz); if (s > m) { t.vx *= m / s; t.vz *= m / s; } }

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
export function nearestGap(x, z) {
  const a = Math.atan2(z, x);
  let best = GAPS[0], bd = 9;
  for (const g of GAPS) { const d = Math.abs(angDiff(a, g)); if (d < bd) { bd = d; best = g; } }
  return { angle: best, dist: bd };
}
export function inGap(x, z) { return nearestGap(x, z).dist < GAP_HW; }

export class SimTop {
  constructor(cfg, id) {
    this.cfg = cfg;
    this.p = deriveParams(cfg);
    this.id = id;
    this.R = this.p.radius;
    this.dir = this.p.dir;
    this.reset(0, 0);
  }
  reset(x, z) {
    this.x = x; this.z = z; this.vx = 0; this.vz = 0;
    this.y = 2.4; this.vy = 0;
    this.spin = 0; this.launchSpin = SPIN_MAX;
    this.state = 'ready';
    this.input = { x: 0, z: 0 };
    this.tkx = 0; this.tkz = 0; this.tkvx = 0; this.tkvz = 0; // Kipp-Impuls (Feder)
    this.precess = Math.random() * 6.28;
    this.wander = Math.random() * 6.28;
    this.gauge = 0; this.dashCd = 0; this.dashT = 0; this.dashMul = 1;
    this.special = null; this.specialT = 0; this.windup = 0;
    this.stateT = 0; this.lastHit = 0; this.edgeCd = 0; this.wallCd = 0;
    this.stats = { hits: 0, maxHit: 0, specials: 0, dashes: 0 };
    this.finish = null;
  }
  get sf() { return clamp(this.spin / SPIN_MAX, 0, 1); }
  get active() { return this.state === 'spin'; }
  massMul() { return this.special === 'fortress' ? 3 : 1; }
  fortressMul() { return this.special === 'fortress' ? 1.9 : 1; }
  tilt() {
    const s = this.sf;
    return 0.035 + Math.pow(Math.max(0, 0.38 - s), 1.4) * 1.25;
  }
}

export class Sim {
  constructor(cfgA, cfgB) {
    this.a = new SimTop(cfgA, 0);
    this.b = new SimTop(cfgB, 1);
    this.tops = [this.a, this.b];
    this.events = [];
    this.t = 0;
    this.acc = 0;
    this.contactCd = 0;
  }
  other(t) { return t === this.a ? this.b : this.a; }

  place() {
    this.a.reset(0, 3.2);
    this.b.reset(0, -3.2);
    this.t = 0;
  }

  launch(top, power, aim) {
    // power 0..1.08, aim = Richtung der Startgeschwindigkeit in Radiant
    top.state = 'air';
    top.y = 2.6; top.vy = -1;
    const sp = 1.6 + power * 3.2;
    top.vx = Math.cos(aim) * sp; top.vz = Math.sin(aim) * sp;
    top.spin = top.launchSpin = SPIN_MAX * clamp(0.5 + 0.5 * power, 0.45, 1.04);
    top.spin = Math.min(top.spin, SPIN_MAX);
    top.launchPower = power;
  }

  dash(top, dx, dz) {
    if (!top.active || top.dashCd > 0) return false;
    let l = Math.hypot(dx, dz);
    if (l < 0.2) { const o = this.other(top); dx = o.x - top.x; dz = o.z - top.z; l = Math.hypot(dx, dz) || 1; }
    dx /= l; dz /= l;
    const sp = 4.6 + top.p.control * 0.55;
    top.vx = top.vx * 0.35 + dx * sp; top.vz = top.vz * 0.35 + dz * sp;
    top.dashT = 0.38; top.dashMul = 1.35; top.dashCd = 1.25;
    top.spin -= 14;
    top.stats.dashes++;
    this.events.push({ type: 'dash', top: top.id, dx, dz });
    return true;
  }

  useSpecial(top) {
    if (!top.active || top.gauge < 100 || top.special || top.windup > 0) return false;
    const o = this.other(top);
    top.gauge = 0;
    top.stats.specials++;
    const kind = top.p.special;
    this.events.push({ type: 'special', top: top.id, kind });
    if (kind === 'rush') {
      const dx = o.x - top.x, dz = o.z - top.z, l = Math.hypot(dx, dz) || 1;
      const sp = 8.2 + top.p.control * 0.5;
      top.vx = dx / l * sp; top.vz = dz / l * sp;
      top.dashT = 0.75; top.dashMul = 2.1; top.special = 'rush'; top.specialT = 0.75;
    } else if (kind === 'fortress') {
      top.special = 'fortress'; top.specialT = 3.5;
    } else if (kind === 'cyclone') {
      top.special = 'cyclone'; top.specialT = 3.0;
    } else if (kind === 'thunder') {
      top.special = 'thunder'; top.specialT = 0.9; top.windup = 0.5;
    } else if (kind === 'phantom') {
      const g = nearestGap(o.x, o.z).angle;
      let px = o.x - Math.cos(g) * 1.7, pz = o.z - Math.sin(g) * 1.7;
      const pr = Math.hypot(px, pz);
      if (pr > 4.8) { px *= 4.8 / pr; pz *= 4.8 / pr; }
      this.events.push({ type: 'phantom', top: top.id, fx: top.x, fz: top.z, tx: px, tz: pz });
      top.x = px; top.z = pz;
      const dx = o.x - px, dz = o.z - pz, l = Math.hypot(dx, dz) || 1;
      top.vx = dx / l * 8.5; top.vz = dz / l * 8.5;
      top.dashT = 0.55; top.dashMul = 1.9; top.special = 'phantom'; top.specialT = 0.55;
    }
    return true;
  }

  step(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= FIXED) {
      this.acc -= FIXED;
      this.fixedStep(FIXED);
    }
  }

  fixedStep(dt) {
    this.t += dt;
    if (this.contactCd > 0) this.contactCd -= dt;
    for (const top of this.tops) this.stepTop(top, dt);
    const A = this.a, B = this.b;
    if ((A.active || A.state === 'down') && (B.active || B.state === 'down')) this.collide(A, B, dt);
  }

  stepTop(t, dt) {
    t.stateT += dt;
    // Kipp-Feder (Wackeln nach Treffern)
    t.tkvx += (-t.tkx * 60 - t.tkvx * 7) * dt; t.tkvz += (-t.tkz * 60 - t.tkvz * 7) * dt;
    t.tkx += t.tkvx * dt; t.tkz += t.tkvz * dt;
    t.precess += (2.5 + (1 - t.sf) * 9) * dt * t.dir;

    if (t.state === 'air') {
      t.vy -= 20 * dt; t.y += t.vy * dt;
      t.x += t.vx * dt * 0.6; t.z += t.vz * dt * 0.6;
      const r = Math.hypot(t.x, t.z), ground = bowlY(r);
      if (t.y <= ground) {
        t.y = ground; t.state = 'spin'; t.stateT = 0;
        t.tkvx += (Math.random() - 0.5) * 2; t.tkvz += (Math.random() - 0.5) * 2;
        this.events.push({ type: 'land', top: t.id, x: t.x, z: t.z, power: t.launchPower || 0.7 });
      }
      return;
    }
    if (t.state === 'out') {
      t.vy -= 16 * dt; t.y += t.vy * dt;
      t.x += t.vx * dt; t.z += t.vz * dt;
      t.vx *= 1 - 0.4 * dt; t.vz *= 1 - 0.4 * dt;
      return;
    }
    if (t.state === 'ready') return;

    const r = Math.hypot(t.x, t.z) || 1e-6;
    const sf = t.sf, sfs = Math.sqrt(sf);
    let ax = -t.x * BOWL_K, az = -t.z * BOWL_K;

    if (t.state === 'down') {
      t.vx -= t.vx * 3 * dt; t.vz -= t.vz * 3 * dt;
      t.vx += ax * 0.3 * dt; t.vz += az * 0.3 * dt;
      t.x += t.vx * dt; t.z += t.vz * dt;
      t.y = bowlY(Math.hypot(t.x, t.z));
      this.wall(t, dt);
      return;
    }

    if (t.dashCd > 0) t.dashCd -= dt;
    if (t.dashT > 0) { t.dashT -= dt; if (t.dashT <= 0) t.dashMul = 1; }
    if (t.edgeCd > 0) t.edgeCd -= dt;
    if (t.wallCd > 0) t.wallCd -= dt;
    t.gauge = Math.min(100, t.gauge + 3.2 * dt);

    // Spezial-Zustände
    if (t.special) {
      t.specialT -= dt;
      const o = this.other(t);
      if (t.special === 'cyclone') {
        t.spin = Math.min(SPIN_MAX, t.spin + 95 * dt);
        if (o.active) {
          const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz) || 1;
          if (d < 4.8) { const f = 15 / (d + 0.7) * dt / o.massMul(); o.vx += dx / d * f; o.vz += dz / d * f; }
        }
      }
      if (t.special === 'thunder' && t.windup > 0) {
        t.windup -= dt;
        if (t.windup <= 0 && o.active) {
          const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz) || 1;
          const k = 1 / (o.p.defMul * o.fortressMul());
          o.vx += dx / d * 6.5 * k; o.vz += dz / d * 6.5 * k;
          const dmg = 125 * k / o.p.inertia;
          o.spin -= dmg;
          o.tkvx += dx / d * 4; o.tkvz += dz / d * 4;
          t.stats.hits++; t.stats.maxHit = Math.max(t.stats.maxHit, dmg);
          this.events.push({ type: 'thunder', top: t.id, x: o.x, z: o.z, fx: t.x, fz: t.z, power: 3 });
        }
      }
      if (t.specialT <= 0) { t.special = null; t.windup = 0; }
    }

    // Spitzen-Antrieb: tangentiale Bahn in Drehrichtung
    const agg = t.p.aggression;
    if (r > 0.25) {
      const tx = -t.dir * t.z / r, tz = t.dir * t.x / r;
      ax += tx * agg * 1.75 * sfs; az += tz * agg * 1.75 * sfs;
    }
    t.wander += (Math.random() - 0.5) * dt * 5;
    const wob = Math.max(0, 0.3 - sf);
    const wanderF = agg * 0.9 * sfs + wob * 3.5;
    ax += Math.cos(t.wander) * wanderF; az += Math.sin(t.wander) * wanderF;

    // Steuerung (Spieler oder KI)
    const ctl = t.p.control * (0.3 + 0.7 * sfs) * (t.special === 'fortress' ? 0.25 : 1);
    ax += t.input.x * ctl; az += t.input.z * ctl;

    const damp = t.p.damping + 0.15 + (t.special === 'fortress' ? 2.5 : 0);
    const speed = Math.hypot(t.vx, t.vz);
    const quad = t.dashT > 0 ? 0.012 : 0.05;
    t.vx += (ax - t.vx * damp - t.vx * speed * quad) * dt;
    t.vz += (az - t.vz * damp - t.vz * speed * quad) * dt;
    t.x += t.vx * dt; t.z += t.vz * dt;
    t.y = bowlY(Math.hypot(t.x, t.z));

    // Drehverlust
    const loss = t.p.decay * (1 + wob * 3) + speed * 0.32 * (0.3 + agg);
    t.spin -= loss * dt;

    this.wall(t, dt);

    if (t.spin <= 0 && t.state === 'spin') {
      t.spin = 0; t.state = 'down'; t.stateT = 0; t.finish = 'spin';
      t.special = null;
      this.events.push({ type: 'down', top: t.id, x: t.x, z: t.z });
    }
  }

  wall(t, dt) {
    const r = Math.hypot(t.x, t.z);
    const lim = ARENA_R - t.R * 0.85;
    if (r <= lim) return;
    const nx = t.x / r, nz = t.z / r;
    const vr = t.vx * nx + t.vz * nz;
    if (inGap(t.x, t.z)) {
      if (r > ARENA_R - 0.12) {
        if (vr > 2.5 && t.state === 'spin') {
          t.state = 'out'; t.stateT = 0; t.finish = 'out'; t.special = null;
          t.vy = 2.2 + vr * 0.25;
          t.vx += nx * 1.5; t.vz += nz * 1.5;
          this.events.push({ type: 'out', top: t.id, x: t.x, z: t.z, nx, nz });
        } else {
          t.x = nx * (ARENA_R - 0.12); t.z = nz * (ARENA_R - 0.12);
          if (vr > 0) { t.vx -= nx * vr * 1.4; t.vz -= nz * vr * 1.4; }
          if (t.edgeCd <= 0 && t.state === 'spin') {
            t.edgeCd = 1.2;
            this.events.push({ type: 'edge', top: t.id, x: t.x, z: t.z });
          }
        }
      }
      return;
    }
    t.x = nx * lim; t.z = nz * lim;
    if (vr > 0) {
      const e = 0.35 + t.p.bounce * 0.35;
      t.vx -= nx * vr * (1 + e); t.vz -= nz * vr * (1 + e);
      // Rand-Grind: Drehung schiebt seitlich an der Wand entlang
      const tx = -t.dir * nz, tz = t.dir * nx;
      const push = t.sf * 1.4;
      t.vx += tx * push; t.vz += tz * push;
      t.spin -= Math.min(vr, 8) * 3.5 + 25 * dt;
      t.tkvx -= nx * vr * 0.8; t.tkvz -= nz * vr * 0.8;
      if (vr > 0.9 && t.wallCd <= 0) {
        t.wallCd = 0.12;
        this.events.push({ type: 'wall', top: t.id, x: nx * ARENA_R, z: nz * ARENA_R, power: vr, nx, nz });
      }
    }
  }

  collide(A, B, dt) {
    const dx = B.x - A.x, dz = B.z - A.z;
    const d = Math.hypot(dx, dz), minD = A.R + B.R;
    if (d >= minD || d < 1e-6) return;
    const nx = dx / d, nz = dz / d;
    const mA = A.p.mass * A.massMul(), mB = B.p.mass * B.massMul();
    const iA = 1 / mA, iB = 1 / mB, iS = iA + iB;
    const pen = minD - d;
    A.x -= nx * pen * iA / iS; A.z -= nz * pen * iA / iS;
    B.x += nx * pen * iB / iS; B.z += nz * pen * iB / iS;

    const vn = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
    const tx = nz, tz = -nx;
    const sA = A.active ? A.sf : 0, sB = B.active ? B.sf : 0;
    const slip = (-A.dir * sA * RIM) + (-B.dir * sB * RIM) + ((A.vx - B.vx) * tx + (A.vz - B.vz) * tz);
    const sameDir = A.dir === B.dir;
    const e = 0.3 + 0.5 * (A.p.bounce + B.p.bounce) / 2;
    const gripAvg = (A.p.grip + B.p.grip) / 2;
    const approaching = vn < -0.15;
    const jn = approaching ? -(1 + e) * vn / iS : 0;
    const spinFactor = Math.sqrt(Math.min(sA, sB) + 0.02);
    const fresh = this.contactCd <= 0;
    const jc = (fresh ? 0.05 : 0.012) * Math.abs(slip) * (0.45 + gripAvg) * spinFactor;
    const J = jn + jc;
    if (J < 0.02) return;

    const dashA = A.dashT > 0 ? A.dashMul : 1, dashB = B.dashT > 0 ? B.dashMul : 1;
    const reflectA = A.special === 'fortress' ? 1.4 : 1, reflectB = B.special === 'fortress' ? 1.4 : 1;
    const kA = clamp(B.p.atkMul * B.p.smash * dashB * reflectB / (A.p.defMul * (1 + A.p.footing * 0.5) * A.fortressMul()), 0.4, 2.2);
    const kB = clamp(A.p.atkMul * A.p.smash * dashA * reflectA / (B.p.defMul * (1 + B.p.footing * 0.5) * B.fortressMul()), 0.4, 2.2);
    const upA = 1 + B.p.upper * 0.4, upB = 1 + A.p.upper * 0.4;

    const KN = 0.62;
    A.vx -= nx * J * iA * kA * upA * KN; A.vz -= nz * J * iA * kA * upA * KN;
    B.vx += nx * J * iB * kB * upB * KN; B.vz += nz * J * iB * kB * upB * KN;
    capSpeed(A, 10); capSpeed(B, 10);

    // Seitliche Ablenkung durch Reibung der Ränder
    const jt = clamp(slip * 0.05 * (0.3 + gripAvg) / iS, -J * 0.9, J * 0.9);
    A.vx -= tx * jt * iA; A.vz -= tz * jt * iA;
    B.vx += tx * jt * iB; B.vz += tz * jt * iB;

    // Drehschaden
    const dirF = sameDir ? 1 : 0.6;
    if (A.active) A.spin -= (jn * 4.4 + jc * 3.4) * Math.pow(kA, 0.75) / A.p.inertia * dirF * (A.dashT > 0 ? 0.7 : 1);
    if (B.active) B.spin -= (jn * 4.4 + jc * 3.4) * Math.pow(kB, 0.75) / B.p.inertia * dirF * (B.dashT > 0 ? 0.7 : 1);
    if (!sameDir && A.active && B.active) {
      const steal = (B.spin - A.spin) * 0.035 * gripAvg * Math.min(1, J);
      A.spin += steal; B.spin -= steal;
    }

    // Kippen
    const tk = Math.min(J, 6) * 0.9;
    A.tkvx -= nx * tk * kA * upA; A.tkvz -= nz * tk * kA * upA;
    B.tkvx += nx * tk * kB * upB; B.tkvz += nz * tk * kB * upB;

    if (A.active) A.gauge = Math.min(100, A.gauge + J * 4.5);
    if (B.active) B.gauge = Math.min(100, B.gauge + J * 5.5);

    if (fresh || approaching) {
      this.contactCd = 0.07;
      if (J > 0.25) {
        const dmgToB = (jn * 6.5 + jc * 5) * kB, dmgToA = (jn * 6.5 + jc * 5) * kA;
        A.stats.hits++; B.stats.hits++;
        A.stats.maxHit = Math.max(A.stats.maxHit, dmgToB);
        B.stats.maxHit = Math.max(B.stats.maxHit, dmgToA);
        A.lastHit = B.lastHit = this.t;
        this.events.push({
          type: 'hit', x: A.x + nx * A.R, z: A.z + nz * A.R, nx, nz, power: J, sameDir,
          special: (A.dashT > 0 && A.dashMul > 1.6) || (B.dashT > 0 && B.dashMul > 1.6),
          dmgA: dmgToA, dmgB: dmgToB,
        });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// KI-Gegner
export class AIController {
  constructor(sim, me, personality, skill) {
    this.sim = sim; this.me = me; this.opp = sim.other(me);
    this.personality = personality; this.skill = skill;
    this.timer = 0; this.tx = 0; this.tz = 0;
    this.mode = personality === 'adaptive' ? 'aggro' : personality;
    this.counterT = 0; this.wantDash = 0;
    this.noiseA = Math.random() * 6.28;
  }

  update(dt) {
    const me = this.me, o = this.opp, sim = this.sim, sk = this.skill;
    if (!me.active) { me.input.x = me.input.z = 0; return; }
    this.timer -= dt;
    const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz) || 1;
    const oActive = o.active;

    if (this.timer <= 0) {
      this.timer = 0.38 - sk * 0.26 + Math.random() * 0.1;
      if (this.personality === 'adaptive') {
        const lead = me.spin - o.spin;
        this.mode = lead > 120 ? 'stamina' : (o.p.stats.sta > me.p.stats.sta + 15 ? 'aggro' : (lead < -80 ? 'aggro' : 'counter'));
      }
      this.plan(d);
    }

    // Steuerung Richtung Ziel
    let sx = this.tx - me.x, sz = this.tz - me.z;
    const sl = Math.hypot(sx, sz);
    let strength = clamp(sl / 1.2, 0, 1) * (0.55 + sk * 0.45);
    if (sl > 1e-3) { sx /= sl; sz /= sl; } else { sx = sz = 0; }

    // Unschärfe bei schwacher KI
    this.noiseA += (Math.random() - 0.5) * dt * 6;
    const noise = (1 - sk) * 0.55;
    sx += Math.cos(this.noiseA) * noise; sz += Math.sin(this.noiseA) * noise;

    // Randsicherung
    const r = Math.hypot(me.x, me.z);
    const g = nearestGap(me.x, me.z);
    if (r > 3.9 && g.dist < GAP_HW + 0.5) {
      const w = (0.4 + sk * 1.2) * clamp((r - 3.9) / 1.5, 0, 1);
      sx -= me.x / r * w * 1.6; sz -= me.z / r * w * 1.6;
    }
    const il = Math.hypot(sx, sz);
    if (il > 1) { sx /= il; sz /= il; }
    me.input.x = sx * strength; me.input.z = sz * strength;

    if (!oActive) return;

    // Angriffe
    const closing = -((o.vx - me.vx) * dx + (o.vz - me.vz) * dz) / d;
    const m = this.mode;
    if (me.dashCd <= 0 && Math.random() < dt * (2 + sk * 8)) {
      if (m === 'aggro' && d < 3.4 && d > 1.0) {
        const px = o.x + o.vx * 0.15, pz = o.z + o.vz * 0.15;
        sim.dash(me, px - me.x + (Math.random() - 0.5) * (1 - sk) * 2, pz - me.z + (Math.random() - 0.5) * (1 - sk) * 2);
      } else if (m === 'guard' && d < 2.2 && closing > 1.5) {
        sim.dash(me, dx, dz);
      } else if (m === 'counter') {
        if (o.dashT > 0 && d < 3.5 && this.counterT <= 0) {
          // seitlich ausweichen, dann kontern
          const side = Math.random() < 0.5 ? 1 : -1;
          if (sk > 0.4) { sim.dash(me, -dz * side, dx * side); this.counterT = 0.45; }
        }
      } else if (m === 'stamina' && d < 1.6 && closing > 2) {
        sim.dash(me, -dz, dx);
      }
    }
    if (this.counterT > 0) {
      this.counterT -= dt;
      if (this.counterT <= 0 && me.dashCd <= 0.6) { me.dashCd = 0; sim.dash(me, dx, dz); }
    }

    // Spezial
    if (me.gauge >= 100 && Math.random() < dt * (0.6 + sk * 2.5)) {
      const kind = me.p.special;
      const oppNearGap = nearestGap(o.x, o.z).dist < 0.8 && Math.hypot(o.x, o.z) > 3;
      let use = false;
      if (kind === 'rush') use = d < 4 && (oppNearGap || sk < 0.5 || Math.random() < 0.3);
      else if (kind === 'fortress') use = d < 2.6 && (closing > 1.5 || o.dashT > 0);
      else if (kind === 'cyclone') use = me.sf < 0.6 || (d < 2.2 && oppNearGap);
      else if (kind === 'thunder') use = oppNearGap || o.sf < 0.35 || Math.random() < 0.15;
      else if (kind === 'phantom') use = d < 5 && (Math.hypot(o.x, o.z) > 2.5 || Math.random() < 0.2);
      if (use) sim.useSpecial(me);
    }
  }

  plan(d) {
    const me = this.me, o = this.opp, sk = this.skill;
    const m = this.mode;
    if (m === 'aggro') {
      // Von der dem Ausgang abgewandten Seite anfahren, damit Treffer Richtung Ausgang schieben
      const g = nearestGap(o.x, o.z).angle;
      const behind = sk > 0.45 ? 0.9 * sk : 0;
      this.tx = o.x + o.vx * 0.3 - Math.cos(g) * behind;
      this.tz = o.z + o.vz * 0.3 - Math.sin(g) * behind;
    } else if (m === 'guard') {
      const dx = o.x - me.x, dz = o.z - me.z, l = Math.hypot(dx, dz) || 1;
      this.tx = -dx / l * 0.6; this.tz = -dz / l * 0.6;
    } else if (m === 'stamina') {
      // Abstand halten, weg von Ausgängen
      const a = Math.atan2(o.z, o.x) + Math.PI;
      let best = a;
      for (const g of GAPS) if (Math.abs(angDiff(a, g)) < 0.8) best = g + (angDiff(a, g) > 0 ? 0.9 : -0.9);
      const rad = d < 2.5 ? 2.6 : 1.6;
      this.tx = Math.cos(best) * rad; this.tz = Math.sin(best) * rad;
    } else if (m === 'counter') {
      this.tx = (o.x) * 0.25; this.tz = (o.z) * 0.25;
      if (d > 3.5 && sk > 0.5 && Math.random() < 0.4) { this.tx = o.x * 0.6; this.tz = o.z * 0.6; }
    }
  }
}
