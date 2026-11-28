// Amenazas: cohete balístico no guiado y misil rasante guiado.
// Cinemática 3-DOF integrada con RK4, gravedad y arrastre cuadrático con viento.
import { G, airDensity, windVector } from './atmosphere.js';
import {
  predictImpact,
  rk4Step,
  solveLaunchElevation,
  launchState,
  threatHitsShip,
} from './ballistics.js';
import { clamp, segmentPointDistance } from './math.js';
import { THREAT } from '../data/defaults.js';

export const STATES = {
  UNDETECTED: 'NO_DETECTADA',
  TRACKED: 'RASTREADA',
  HARMLESS: 'EVALUADA_INOCUA',
  LETHAL: 'EVALUADA_LETAL',
  ENGAGED: 'ENGANCHADA',
  NEUTRALIZED: 'NEUTRALIZADA',
  IMPACT: 'IMPACTO',
  CRASHED: 'FALLIDA',
};

export const STATE_LABEL = {
  NO_DETECTADA: 'No detectada',
  RASTREADA: 'Rastreada',
  EVALUADA_INOCUA: 'Evaluada · inocua',
  EVALUADA_LETAL: 'Evaluada · letal',
  ENGANCHADA: 'Enganchada',
  NEUTRALIZADA: 'Neutralizada',
  IMPACTO: 'Impacto',
  FALLIDA: 'Fallida (mar)',
};

export const STATE_COLOR = {
  NO_DETECTADA: '#7c8798',
  RASTREADA: '#5ec8ff',
  EVALUADA_INOCUA: '#8fd6a4',
  EVALUADA_LETAL: '#ffb03a',
  ENGANCHADA: '#ff7a45',
  NEUTRALIZADA: '#59e39b',
  IMPACTO: '#ff3b5c',
  FALLIDA: '#66707f',
};

let SEQ = 1;

export class Threat {
  constructor(opts) {
    const { type, id, name, rng, params, env, t0, index, count } = opts;
    this.id = id;
    this.name = name;
    this.type = type;
    this.params = params;
    this.env = env;
    this.rng = rng;
    this.spec = THREAT[type];
    this.launchedAt = t0;
    this.index = index;
    this.state = STATES.UNDETECTED;
    this.stateT = t0;
    this.history = [];
    this.alive = true;
    this.resolved = false;
    this.detected = false;
    this.lethal = null;
    this.attempts = 0;
    this.activeInterceptor = null;
    this.lastFailT = -99;
    this.aim = { x: 0, z: 0 };
    this.maxAlt = 0;
    this.predicted = { x: 0, z: 0, t: 0 };
    this.speed = 0;
    this.rangeToShip = 0;
    this.altitude = 0;
    this.distanceFlown = 0;

    const sector = (params.launchSectorDeg * Math.PI) / 180;
    let az;
    if (params.stochastic) {
      az = rng.uniform(-sector / 2, sector / 2);
    } else {
      az = ((index + 0.5) / count - 0.5) * sector;
    }

    let range;
    if (type === 'ballistic') {
      range = params.stochastic
        ? rng.uniform(params.ballisticRangeMin, params.ballisticRangeMax)
        : (params.ballisticRangeMin + params.ballisticRangeMax) / 2;
    } else {
      range = params.stochastic
        ? rng.uniform(params.skimRangeMin, params.skimRangeMax)
        : (params.skimRangeMin + params.skimRangeMax) / 2;
    }

    const launch = {
      x: range * Math.sin(az),
      y: type === 'ballistic' ? 35 : 4,
      z: -range * Math.cos(az),
    };
    const disp = params.stochastic ? (type === 'ballistic' ? 70 : 90) : 0;
    let aimX = rng.normal(0, disp);
    let aimZ = rng.normal(0, disp);
    this.isDecoy = false;
    const decoy = params.stochastic ? rng.chance(params.decoyChance ?? 0.12) : index % 4 === 3;
    if (decoy) {
      this.isDecoy = true;
      const ang = rng.uniform(0, Math.PI * 2);
      const off = rng.uniform(1400, 3200);
      aimX += Math.sin(ang) * off;
      aimZ += Math.cos(ang) * off;
    }
    this.aim = { x: aimX, z: aimZ };

    this.cd = this.spec.cd;
    this.area = this.spec.area;
    this.mass = this.spec.mass;
    this.rcs = this.spec.rcs;
    this.ballisticEnv = { cd: this.cd, area: this.area, mass: this.mass, wind: env.wind };

    if (type === 'ballistic') {
      const base = 1.2 * Math.sqrt(G * range);
      const speed = base * (params.stochastic ? rng.clampNormal(1, 0.025, 0.94, 1.07) : 1);
      this.cruiseSpeed = speed;
      this.launch = launch;
      const sol = solveLaunchElevation(launch, this.aim, speed, this.ballisticEnv, 0.5);
      this.s = launchState(launch, sol.azimuth, sol.theta, speed);
      this.theta = sol.theta;
      this.azimuth = sol.azimuth;
    } else {
      this.cruiseSpeed = params.stochastic
        ? rng.uniform(params.skimSpeedMin, params.skimSpeedMax)
        : (params.skimSpeedMin + params.skimSpeedMax) / 2;
      this.cruiseAlt = params.stochastic
        ? rng.uniform(params.skimAltMin, params.skimAltMax)
        : (params.skimAltMin + params.skimAltMax) / 2;
      this.terminalRange = 2300;
      this.launch = launch;
      const azToAim = Math.atan2(this.aim.x - launch.x, -(this.aim.z - launch.z));
      this.s = [
        launch.x,
        launch.y,
        launch.z,
        this.cruiseSpeed * Math.sin(azToAim),
        0,
        -this.cruiseSpeed * Math.cos(azToAim),
      ];
      this.azimuth = azToAim;
      this.theta = 0;
    }

    this.pos = { x: this.s[0], y: this.s[1], z: this.s[2] };
    this.vel = { x: this.s[3], y: this.s[4], z: this.s[5] };
    this.sync();
    const pred = predictImpact(this.s, this.ballisticEnv, 0.5, 160);
    this.predicted = pred;
    this.lethalInitial = Math.hypot(pred.x, pred.z) <= params.lethalRadius;
    this.setState(STATES.UNDETECTED, t0, 'Lanzamiento');
  }

  setState(state, t, reason) {
    if (this.state === state) return;
    this.state = state;
    this.stateT = t;
    this.history.push({ t, state, reason });
    if (this.history.length > 24) this.history.shift();
  }

  sync() {
    this.pos.x = this.s[0];
    this.pos.y = this.s[1];
    this.pos.z = this.s[2];
    this.vel.x = this.s[3];
    this.vel.y = this.s[4];
    this.vel.z = this.s[5];
    this.speed = Math.hypot(this.s[3], this.s[4], this.s[5]);
    this.rangeToShip = Math.hypot(this.s[0], this.s[2]);
    this.altitude = this.s[1];
    if (this.s[1] > this.maxAlt) this.maxAlt = this.s[1];
  }

  update(dt, t) {
    if (!this.alive) return;
    const prev = { x: this.s[0], y: this.s[1], z: this.s[2] };
    if (this.type === 'ballistic') {
      this.ballisticEnv.wind = this.env.wind;
      rk4Step(this.s, dt, this.ballisticEnv);
    } else {
      this.stepSkimmer(dt);
    }
    this.distanceFlown += Math.hypot(this.s[0] - prev.x, this.s[1] - prev.y, this.s[2] - prev.z);
    this.sync();

    // Impacto en el buque (distancia al segmento para no atravesarlo).
    const cur = { x: this.s[0], y: this.s[1], z: this.s[2] };
    if (threatHitsShip([prev.x, prev.y, prev.z], [this.s[0], this.s[1], this.s[2]], this.params.shipHitRadius)) {
      this.resolve(STATES.IMPACT, t, 'Impacto en el buque');
      return;
    }
    // Impacto en el mar / fuera de la zona.
    if (this.s[1] <= 0) {
      const near = Math.hypot(this.s[0], this.s[2]) <= this.params.shipHitRadius;
      if (near) {
        this.resolve(STATES.IMPACT, t, 'Impacto en el buque');
      } else if (this.state === STATES.HARMLESS) {
        // Ya estaba evaluada como inocua: termina sin cambiar de estado.
        this.alive = false;
        this.resolved = true;
      } else {
        this.resolve(STATES.CRASHED, t, 'Caída al mar');
      }
      return;
    }
    if (this.rangeToShip > 90000) this.resolve(STATES.CRASHED, t, 'Fuera de zona');
  }

  // Misil rasante: piloto automático de rumbo y altura, con empuje limitado.
  // Se integra la misma ecuación de movimiento (gravedad + arrastre) y el empuje
  // compensa la pérdida de energía y el peso.
  stepSkimmer(dt) {
    const env = this.env;
    const threat = this;
    const accel = (s) => {
      const x = s[0];
      const y = s[1];
      const z = s[2];
      const vx = s[3];
      const vy = s[4];
      const vz = s[5];
      const h = Math.max(0, y);
      const w = windVector(env.wind, h);
      const rvx = vx - w.x;
      const rvy = vy;
      const rvz = vz - w.z;
      const v = Math.hypot(rvx, rvy, rvz);
      const rho = airDensity(h);
      const beta = (0.5 * rho * threat.cd * threat.area) / threat.mass;
      const R = Math.hypot(x, z);

      let desired;
      if (R < threat.terminalRange) {
        const dx = -x;
        const dy = 5 - y;
        const dz = -z;
        const n = Math.hypot(dx, dy, dz) || 1;
        desired = {
          x: (dx / n) * threat.cruiseSpeed,
          y: (dy / n) * threat.cruiseSpeed,
          z: (dz / n) * threat.cruiseSpeed,
        };
      } else {
        const n = Math.hypot(x, z) || 1;
        const vyDes = clamp(1.4 * (threat.cruiseAlt - y), -22, 22);
        desired = {
          x: (-x / n) * threat.cruiseSpeed,
          y: vyDes,
          z: (-z / n) * threat.cruiseSpeed,
        };
      }
      let ax = (desired.x - vx) / 1.6;
      let ay = (desired.y - vy) / 1.6;
      let az = (desired.z - vz) / 1.6;
      const aMag = Math.hypot(ax, ay, az);
      const maxA = 48;
      if (aMag > maxA) {
        ax = (ax / aMag) * maxA;
        ay = (ay / aMag) * maxA;
        az = (az / aMag) * maxA;
      }
      ax += -beta * v * rvx;
      ay += -G - beta * v * rvy;
      az += -beta * v * rvz;
      return [vx, vy, vz, ax, ay, az];
    };

    // RK4 con la función de aceleración dependiente del estado.
    const s = this.s;
    const k1 = accel(s);
    const s2 = s.map((x, i) => x + (dt / 2) * k1[i]);
    const k2 = accel(s2);
    const s3 = s.map((x, i) => x + (dt / 2) * k2[i]);
    const k3 = accel(s3);
    const s4 = s.map((x, i) => x + dt * k3[i]);
    const k4 = accel(s4);
    for (let i = 0; i < 6; i++) s[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }

  resolve(state, t, reason) {
    if (!this.alive) return;
    this.alive = false;
    this.resolved = true;
    this.setState(state, t, reason);
  }

  predict(env, dt = 0.5) {
    if (this.type === 'ballistic') {
      this.ballisticEnv.wind = env.wind;
      return predictImpact(this.s, this.ballisticEnv, dt, 160);
    }
    const R = this.rangeToShip;
    const t = R / Math.max(50, this.cruiseSpeed);
    return { x: this.aim.x, z: this.aim.z, t, maxAlt: this.maxAlt };
  }
}

export function pickThreatType(params, rng, index) {
  if (params.stochastic) return rng.chance(params.mix) ? 'ballistic' : 'skimmer';
  return index % 2 === 0 ? 'ballistic' : 'skimmer';
}

export function createThreat(params, env, rng, t0, index) {
  const type = pickThreatType(params, rng, index);
  const prefix = type === 'ballistic' ? 'B' : 'S';
  const id = SEQ++;
  return new Threat({
    type,
    id,
    name: `${prefix}-${String(index + 1).padStart(2, '0')}`,
    rng,
    params,
    env,
    t0,
    index,
    count: params.na,
  });
}

export function createThreatSet(params, env, rng, t0) {
  const threats = [];
  for (let i = 0; i < params.na; i++) {
    threats.push(createThreat(params, env, rng, t0, i));
  }
  return threats;
}

export function resetThreatSequence() {
  SEQ = 1;
}
