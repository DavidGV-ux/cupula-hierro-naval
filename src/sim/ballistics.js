// Cinemática de amenazas: integración RK4 de un punto material con gravedad y
// arrastre cuadrático. El mismo integrador se usa en la simulación en vivo, en
// Monte Carlo y en la validación determinística.
import { G, airDensity, windVector, bearingBetween } from './atmosphere.js';
import { segmentPointDistance } from './math.js';

export const AIR = { x: 0, z: 0 };

// Estado: [x, y, z, vx, vy, vz]
export function derivative(state, env) {
  const vx = state[3];
  const vy = state[4];
  const vz = state[5];
  const h = state[1];
  const w = env.wind ? windVector(env.wind, h) : AIR;
  const rvx = vx - w.x;
  const rvy = vy;
  const rvz = vz - w.z;
  const v = Math.hypot(rvx, rvy, rvz);
  const rho = airDensity(h);
  const beta = (0.5 * rho * env.cd * env.area) / env.mass;
  return [
    vx,
    vy,
    vz,
    -beta * v * rvx,
    -G - beta * v * rvy,
    -beta * v * rvz,
  ];
}

export function rk4Step(state, dt, env) {
  const k1 = derivative(state, env);
  const s2 = new Array(6);
  for (let i = 0; i < 6; i++) s2[i] = state[i] + (dt / 2) * k1[i];
  const k2 = derivative(s2, env);
  const s3 = new Array(6);
  for (let i = 0; i < 6; i++) s3[i] = state[i] + (dt / 2) * k2[i];
  const k3 = derivative(s3, env);
  const s4 = new Array(6);
  for (let i = 0; i < 6; i++) s4[i] = state[i] + dt * k3[i];
  const k4 = derivative(s4, env);
  for (let i = 0; i < 6; i++) {
    state[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  return state;
}

export function simulateGround(state0, env, dt = 0.25, maxT = 160) {
  const s = state0.slice();
  let t = 0;
  let maxAlt = s[1];
  while (t < maxT) {
    const yPrev = s[1];
    const xPrev = s[0];
    const zPrev = s[2];
    rk4Step(s, dt, env);
    t += dt;
    if (s[1] > maxAlt) maxAlt = s[1];
    if (s[1] <= 0 && yPrev > 0) {
      const f = yPrev / (yPrev - s[1]);
      return {
        x: xPrev + (s[0] - xPrev) * f,
        z: zPrev + (s[2] - zPrev) * f,
        t: t - dt + f * dt,
        maxAlt,
        speed: Math.hypot(s[3], s[4], s[5]),
      };
    }
  }
  return { x: s[0], z: s[2], t, maxAlt, speed: Math.hypot(s[3], s[4], s[5]) };
}

// Solución de tiro: busca el ángulo de elevación (solución baja) que hace que
// el proyectil, con arrastre, impacte a la distancia horizontal D. Método de
// Newton con derivada numérica y arranque en la solución de vacío.
export function solveLaunchElevation(launch, aim, speed, env, dt = 0.5) {
  const D = Math.hypot(aim.x - launch.x, aim.z - launch.z);
  const az = bearingBetween(launch.x, launch.z, aim.x, aim.z);
  const arg = (G * D) / (speed * speed);
  let theta = arg < 1 ? 0.5 * Math.asin(arg) : Math.PI / 4;
  theta = Math.min(Math.PI * 0.36, Math.max(0.05, theta));

  const rangeAt = (th) => {
    const vh = speed * Math.cos(th);
    const st = [
      launch.x,
      Math.max(0, launch.y),
      launch.z,
      vh * Math.sin(az),
      speed * Math.sin(th),
      -vh * Math.cos(az),
    ];
    return simulateGround(st, env, dt, 150);
  };

  for (let it = 0; it < 5; it++) {
    const r1 = rangeAt(theta);
    const err = Math.hypot(r1.x - aim.x, r1.z - aim.z);
    const signed = Math.hypot(r1.x - launch.x, r1.z - launch.z) - D;
    if (Math.abs(signed) < 40) break;
    const dth = 0.03;
    const r2 = rangeAt(theta + dth);
    const r2range = Math.hypot(r2.x - launch.x, r2.z - launch.z);
    const r1range = Math.hypot(r1.x - launch.x, r1.z - launch.z);
    const slope = (r2range - r1range) / dth;
    if (!Number.isFinite(slope) || Math.abs(slope) < 1) break;
    let step = -signed / slope;
    step = Math.max(-0.18, Math.min(0.18, step));
    theta = Math.max(0.04, Math.min(Math.PI * 0.42, theta + step));
    if (err < 20) break;
  }
  return { theta, azimuth: az };
}

export function launchState(launch, azimuth, theta, speed) {
  const vh = speed * Math.cos(theta);
  return [
    launch.x,
    Math.max(0, launch.y),
    launch.z,
    vh * Math.sin(azimuth),
    speed * Math.sin(theta),
    -vh * Math.cos(azimuth),
  ];
}

export function predictImpact(state, env, dt = 0.5, maxT = 150) {
  return simulateGround(state, env, dt, maxT);
}

// Integra un tiempo fijo (para comparar paso a paso en la validación).
export function integrateFixed(state0, env, T, dt) {
  const s = state0.slice();
  const n = Math.max(1, Math.round(T / dt));
  const h = T / n;
  for (let i = 0; i < n; i++) rk4Step(s, h, env);
  return s;
}

export function threatHitsShip(prev, cur, shipRadius = 90, maxAlt = 60) {
  if (cur[1] > maxAlt) return false;
  const p = { x: 0, y: 6, z: 0 };
  const a = { x: prev[0], y: prev[1], z: prev[2] };
  const b = { x: cur[0], y: cur[1], z: cur[2] };
  return segmentPointDistance(a, b, p) <= shipRadius;
}

// ---------- Validación determinística ----------

// Tiro parabólico en vacío: solución analítica exacta.
export function analyticVacuum(p0, v0, t) {
  return {
    x: p0[0] + v0[0] * t,
    y: p0[1] + v0[1] * t - 0.5 * G * t * t,
    z: p0[2] + v0[2] * t,
  };
}

// Arrastre lineal (Stokes): dv/dt = -k v + g, con solución cerrada.
export function analyticLinearDrag(p0, v0, k, t) {
  const vEq = [0, -G / k, 0];
  const e = Math.exp(-k * t);
  const p = [0, 0, 0];
  const v = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    v[i] = vEq[i] + (v0[i] - vEq[i]) * e;
    p[i] = p0[i] + vEq[i] * t + ((v0[i] - vEq[i]) * (1 - e)) / k;
  }
  return { p, v };
}

function rk4Linear(state, dt, k) {
  const f = (s) => [s[3], s[4], s[5], -k * s[3], -G - k * s[4], -k * s[5]];
  const k1 = f(state);
  const s2 = state.map((x, i) => x + (dt / 2) * k1[i]);
  const k2 = f(s2);
  const s3 = state.map((x, i) => x + (dt / 2) * k2[i]);
  const k3 = f(s3);
  const s4 = state.map((x, i) => x + dt * k3[i]);
  const k4 = f(s4);
  for (let i = 0; i < 6; i++) state[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return state;
}

export function runValidation() {
  const T = 40;
  const p0 = [0, 2000, 0];
  const v0 = [260, 210, -120];
  const dts = [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625];
  const vacuum = [];
  const linear = [];
  const quadratic = [];

  for (const dt of dts) {
    // Vacío: RK4 es exacto para aceleración constante (error de máquina).
    let s = [...p0, ...v0];
    let maxErr = 0;
    let t = 0;
    const n = Math.round(T / dt);
    for (let i = 0; i < n; i++) {
      rk4Step(s, dt, { cd: 0, area: 0, mass: 1 });
      t += dt;
      const a = analyticVacuum(p0, v0, t);
      maxErr = Math.max(maxErr, Math.hypot(s[0] - a.x, s[1] - a.y, s[2] - a.z));
    }
    vacuum.push({ dt, maxErr });

    // Arrastre lineal con solución analítica.
    const k = 0.02;
    s = [...p0, ...v0];
    t = 0;
    maxErr = 0;
    for (let i = 0; i < n; i++) {
      rk4Linear(s, dt, k);
      t += dt;
      const a = analyticLinearDrag(p0, v0, k, t);
      maxErr = Math.max(maxErr, Math.hypot(s[0] - a.p[0], s[1] - a.p[1], s[2] - a.p[2]));
    }
    linear.push({ dt, maxErr });

    // Arrastre cuadrático (modelo real): estimación por step-halving.
    const env = { cd: 0.3, area: 0.06, mass: 500, wind: { speed: 5, dir: 1.2 } };
    const base = [...p0, ...v0];
    const coarse = integrateFixed(base, env, 20, dt);
    const fine = integrateFixed(base, env, 20, dt / 2);
    const e = Math.hypot(coarse[0] - fine[0], coarse[1] - fine[1], coarse[2] - fine[2]);
    quadratic.push({ dt, maxErr: e / (Math.pow(2, 4) - 1) });
  }

  // Euler explícito en vacío para comparar el orden del integrador.
  const eulerDt = 0.05;
  let s = [...p0, ...v0];
  let t = 0;
  let eulerErr = 0;
  const n = Math.round(T / eulerDt);
  for (let i = 0; i < n; i++) {
    s[0] += s[3] * eulerDt;
    s[1] += s[4] * eulerDt;
    s[2] += s[5] * eulerDt;
    s[4] -= G * eulerDt;
    t += eulerDt;
    const a = analyticVacuum(p0, v0, t);
    eulerErr = Math.max(eulerErr, Math.hypot(s[0] - a.x, s[1] - a.y, s[2] - a.z));
  }

  const withOrder = (rows) =>
    rows.map((r, i) => ({
      ...r,
      order: i === 0 ? null : Math.log2(rows[i - 1].maxErr / Math.max(r.maxErr, 1e-16)),
    }));

  return {
    T,
    vacuum: withOrder(vacuum),
    linear: withOrder(linear),
    quadratic: withOrder(quadratic),
    euler: { dt: eulerDt, maxErr: eulerErr },
  };
}
