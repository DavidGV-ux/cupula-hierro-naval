// Control de fuego: designación con latencia, umbral de TTI, solución de punto
// de intercepción (shooting method), canales, inventario y re-enganche.
// Interceptor: guiado por navegación proporcional 3D y espoleta de proximidad.
import { G } from './atmosphere.js';
import { integrateFixed } from './ballistics.js';
import { clamp, closestPointOnSegment, cross, dist, dot, norm, scale, sub } from './math.js';

const SHIP_LAUNCH = { x: 0, y: 9, z: 0 };
let INT_SEQ = 1;

export class Interceptor {
  constructor(opts) {
    this.id = INT_SEQ++;
    this.targetId = opts.targetId;
    this.params = opts.params;
    this.rng = opts.rng;
    this.pos = { ...opts.launchPos };
    this.dir = norm(sub(opts.pip, this.pos));
    this.speed = 0;
    this.t = 0;
    this.done = false;
    this.detonated = false;
    this.pip = { ...opts.pip };
    this.launchPos = { ...opts.launchPos };
    this.minDist = Infinity;
    this.lastDist = Infinity;
    this.maxSpeed = opts.params.interceptorSpeedMax;
  }

  update(dt, threat, t) {
    if (this.done) return null;
    this.t += dt;

    // Perfil de velocidad: boost lineal y sostenimiento.
    if (this.t < this.params.interceptorBoostTime) {
      this.speed = Math.min(this.maxSpeed, this.speed + this.params.interceptorBoost * dt);
    } else {
      this.speed = Math.min(this.maxSpeed, this.speed + this.params.interceptorSustain * dt);
    }
    if (this.speed <= 0) return null;

    if (!threat || !threat.alive) {
      this.done = true;
      return { type: 'expire', interceptor: this, reason: 'Blanco no disponible' };
    }

    const r = sub(threat.pos, this.pos);
    const vrel = sub(threat.vel, scale(this.dir, this.speed));
    const d = Math.hypot(r.x, r.y, r.z);
    const closing = dot(r, vrel) < 0;

    // PN verdadera en 3D: omega = (r x vrel)/|r|^2, a = N Vc (omega x r_hat).
    const r2 = Math.max(1, dot(r, r));
    const omega = cross(r, vrel);
    omega.x /= r2;
    omega.y /= r2;
    omega.z /= r2;
    const vc = Math.max(50, Math.hypot(vrel.x, vrel.y, vrel.z));
    const aCmd = cross(omega, norm(r));
    let ax = this.params.pnGain * vc * aCmd.x;
    let ay = this.params.pnGain * vc * aCmd.y + G; // compensación de gravedad
    let az = this.params.pnGain * vc * aCmd.z;
    // Solo componente lateral (no cambia el módulo de la velocidad).
    const radial = ax * this.dir.x + ay * this.dir.y + az * this.dir.z;
    ax -= radial * this.dir.x;
    ay -= radial * this.dir.y;
    az -= radial * this.dir.z;
    const aMax = this.params.interceptorMaxLatG * 9.80665;
    const am = Math.hypot(ax, ay, az);
    if (am > aMax) {
      ax = (ax / am) * aMax;
      ay = (ay / am) * aMax;
      az = (az / am) * aMax;
    }

    // Giro limitado y avance (evita virajes irrealistas a baja velocidad).
    const turnRateMax = 0.9; // rad/s
    const angle = Math.min((Math.min(am, aMax) / Math.max(30, this.speed)) * dt, turnRateMax * dt);
    const prevPos = { ...this.pos };
    if (am > 1e-6) {
      this.dir = norm({
        x: this.dir.x + (ax / am) * angle,
        y: this.dir.y + (ay / am) * angle,
        z: this.dir.z + (az / am) * angle,
      });
    }
    this.pos = {
      x: this.pos.x + this.dir.x * this.speed * dt,
      y: this.pos.y + this.dir.y * this.speed * dt,
      z: this.pos.z + this.dir.z * this.speed * dt,
    };

    // Espoleta: distancia mínima del segmento recorrido al blanco (evita que el
    // proyectil "atraviese" el radio de espoleta entre dos pasos).
    const closest = closestPointOnSegment(prevPos, this.pos, threat.pos);
    const dClosest = closest.d;
    if (dClosest < this.minDist) this.minDist = dClosest;
    if (dClosest <= this.params.fuzeRadius) {
      this.done = true;
      this.detonated = true;
      this.pos = closest.point;
      return { type: 'detonate', interceptor: this, threat, dist: dClosest };
    }

    // Paso perdido: la distancia dejó de cerrarse y ya pasó el punto cercano.
    if (!closing && d > this.minDist + 1 && this.minDist > this.params.fuzeRadius) {
      this.done = true;
      return { type: 'expire', interceptor: this, reason: 'Paso perdido' };
    }
    if (this.t > 26 || dist(this.pos, this.launchPos) > this.params.interceptorRange * 1.1) {
      this.done = true;
      return { type: 'expire', interceptor: this, reason: 'Alcance/tiempo' };
    }
    this.lastDist = d;
    return null;
  }
}

export class FireControl {
  constructor(params, rng, env) {
    this.params = params;
    this.rng = rng;
    this.env = env;
    this.interceptors = [];
    this.pending = [];
    this.inventory = params.interceptorInventory;
    this.cooldown = 0;
    this.outbox = [];
    this.launched = 0;
    this.kills = 0;
    this.failures = 0;
    this.detonations = [];
  }

  activeCount() {
    return this.interceptors.filter((i) => !i.done).length + this.pending.length;
  }

  flightTimeForRange(R) {
    const p = this.params;
    const tBoost = p.interceptorBoostTime;
    const vBoost = p.interceptorBoost * tBoost;
    const dBoost = 0.5 * p.interceptorBoost * tBoost * tBoost;
    if (R <= dBoost) return Math.sqrt((2 * R) / p.interceptorBoost);
    const v2 = vBoost * vBoost + 2 * p.interceptorSustain * (R - dBoost);
    const tSustain = (Math.sqrt(Math.max(0, v2)) - vBoost) / p.interceptorSustain;
    const vMax = p.interceptorSpeedMax;
    const dSustain = (vMax * vMax - vBoost * vBoost) / (2 * p.interceptorSustain);
    if (R <= dBoost + dSustain) return tBoost + tSustain;
    return tBoost + (vMax - vBoost) / p.interceptorSustain + (R - dBoost - dSustain) / vMax;
  }

  // Posición futura del blanco según la pista estimada.
  trackStateAt(track, threat, dt) {
    if (threat.type === 'ballistic') {
      const s = [track.pos.x, track.pos.y, track.pos.z, track.vel.x, track.vel.y, track.vel.z];
      const env = { cd: threat.cd, area: threat.area, mass: threat.mass, wind: this.env.wind };
      const out = integrateFixed(s, env, Math.max(0.05, dt), 0.25);
      return { x: out[0], y: out[1], z: out[2] };
    }
    return {
      x: track.pos.x + track.vel.x * dt,
      y: Math.max(2, track.pos.y + track.vel.y * dt),
      z: track.pos.z + track.vel.z * dt,
    };
  }

  solveIntercept(track, threat, t) {
    let tGo = 8;
    let point = this.trackStateAt(track, threat, tGo);
    for (let i = 0; i < 6; i++) {
      const range = dist(SHIP_LAUNCH, point);
      const flight = this.flightTimeForRange(range);
      if (!Number.isFinite(flight)) return { feasible: false };
      tGo = Math.max(0.4, flight);
      point = this.trackStateAt(track, threat, tGo);
      if (Math.abs(range - dist(SHIP_LAUNCH, point)) < 15) break;
    }
    const range = dist(SHIP_LAUNCH, point);
    const tti = track.predicted ? track.predicted.t - t : Infinity;
    const feasible =
      range <= this.params.interceptorRange &&
      tGo + 1.2 < tti &&
      tGo < 24 &&
      point.y > 15;
    return { feasible, point, tGo, tti, range };
  }

  update(dt, t, threats, tracks, shipDestroyed, log) {
    this.cooldown = Math.max(0, this.cooldown - dt);

    // Lanzamientos programados (latencia del control de fuego).
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      const th = threats.find((x) => x.id === p.threatId);
      if (!th || !th.alive || th.state === 'NEUTRALIZADA' || th.state === 'IMPACTO' || shipDestroyed) {
        this.pending.splice(i, 1);
        continue;
      }
      if (t < p.at) continue;
      const tr = tracks.find((x) => x.threatId === th.id && x.confirmed && !x.falseAlarm);
      const sol = tr ? this.solveIntercept(tr, th, t) : { feasible: false };
      const tti = tr?.predicted ? tr.predicted.t - t : 0;
      if (!sol.feasible || tti < this.params.ttiMin || this.inventory <= 0 || this.activeCount() >= this.params.fcChannels) {
        this.pending.splice(i, 1);
        log?.({
          t,
          type: 'abort',
          text: `Lanzamiento abortado ${th.name} · fuera de ventana`,
        });
        continue;
      }
      this.pending.splice(i, 1);
      const int = new Interceptor({
        targetId: th.id,
        pip: sol.point,
        params: this.params,
        rng: this.rng,
        launchPos: SHIP_LAUNCH,
      });
      this.interceptors.push(int);
      this.inventory--;
      this.launched++;
      this.cooldown = this.params.salvoInterval;
      th.attempts++;
      th.activeInterceptor = int.id;
      th.setState('ENGANCHADA', t, `Interceptor ${int.id} · TTI ${tti.toFixed(1)} s`);
      log?.({
        t,
        type: 'launch',
        text: `Lanzamiento ${int.id} → ${th.name} · PIP ${(sol.range / 1000).toFixed(1)} km · TTI ${tti.toFixed(1)} s`,
      });
      this.outbox.push({ type: 'launch', pos: { ...int.pos }, interceptor: int, threat: th });
    }

    // Actualización de interceptores y resolución de la intercepción.
    for (const int of this.interceptors) {
      if (int.done) continue;
      const th = threats.find((x) => x.id === int.targetId);
      const ev = int.update(dt, th, t);
      if (!ev) continue;
      if (ev.type === 'detonate') {
        const d = ev.dist;
        const pk = this.params.reliability * Math.exp(-Math.pow(d / this.params.killRadius, 2));
        const kill = this.params.stochastic ? this.rng.chance(pk) : d <= this.params.killRadius;
        this.detonations.push({ d, pk, kill, t });
        this.outbox.push({
          type: 'detonate',
          pos: { ...int.pos },
          threat: th,
          dist: d,
          pk,
          kill,
        });
        if (kill && th && th.alive) {
          th.resolve('NEUTRALIZADA', t, `Interceptor ${int.id} · espoleta ${d.toFixed(1)} m · Pk ${(pk * 100).toFixed(0)}%`);
          this.kills++;
        } else {
          this.failures++;
          if (th && th.alive) {
            th.activeInterceptor = null;
            th.lastFailT = t;
            th.setState('EVALUADA_LETAL', t, 'Fallo de intercepción · re-enganche');
          }
          log?.({
            t,
            type: 'fail',
            text: `Fallo con ${th?.name || 'blanco'} · espoleta ${d.toFixed(1)} m · Pk ${(pk * 100).toFixed(0)}%`,
          });
        }
      } else {
        this.failures++;
        if (th && th.alive) {
          th.activeInterceptor = null;
          th.lastFailT = t;
          th.setState('EVALUADA_LETAL', t, `Fallo (${ev.reason}) · re-enganche`);
        }
        log?.({
          t,
          type: 'fail',
          text: `Interceptor ${int.id} sin detonación (${ev.reason})`,
        });
      }
    }
    this.interceptors = this.interceptors.filter((i) => !i.done);

    if (shipDestroyed) return;

    // Designación: prioriza el TTI más corto. Solo pistas confirmadas y letales.
    const candidates = [];
    for (const tr of tracks) {
      if (!tr.confirmed || tr.falseAlarm || !tr.predicted) continue;
      const th = threats.find((x) => x.id === tr.threatId);
      if (!th || !th.alive) continue;
      if (th.state !== 'EVALUADA_LETAL') continue;
      if (th.activeInterceptor) continue;
      if (this.pending.some((p) => p.threatId === th.id)) continue;
      if (th.attempts >= this.params.maxAttempts) continue;
      if (t - th.lastFailT < 1.0) continue;
      const tti = tr.predicted.t - t;
      if (tti < this.params.ttiMin || tti > this.params.ttiMax) continue;
      candidates.push({ tr, th, tti });
    }
    candidates.sort((a, b) => a.tti - b.tti);
    for (const c of candidates) {
      if (this.activeCount() >= this.params.fcChannels) break;
      if (this.inventory <= 0) break;
      if (this.cooldown > 0) break;
      const sol = this.solveIntercept(c.tr, c.th, t);
      if (!sol.feasible) continue;
      this.pending.push({ threatId: c.th.id, at: t + this.params.latency, tti: c.tti });
      log?.({
        t,
        type: 'assign',
        text: `Designación ${c.th.name} · TTI ${c.tti.toFixed(1)} s · latencia ${this.params.latency.toFixed(1)} s`,
      });
    }
  }

  reset() {
    this.interceptors = [];
    this.pending = [];
    this.inventory = this.params.interceptorInventory;
    this.cooldown = 0;
    this.outbox = [];
    this.launched = 0;
    this.kills = 0;
    this.failures = 0;
    this.detonations = [];
  }
}

export function resetInterceptorSequence() {
  INT_SEQ = 1;
}
