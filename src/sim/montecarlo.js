// Monte Carlo: N corridas por nivel de saturación, intervalos de confianza de
// Wilson 95 %, comparación determinística y análisis de sensibilidad.
import { Simulation } from './engine.js';
import { hashSeed } from './rng.js';

export function wilsonInterval(successes, n, z = 1.96) {
  if (n <= 0) return { p: 0, low: 0, high: 0 };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return {
    p,
    low: Math.max(0, center - half),
    high: Math.min(1, center + half),
  };
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function summarize(rows, level, runs) {
  const wins = rows.filter((r) => r.survived).length;
  const ci = wilsonInterval(wins, rows.length);
  return {
    level,
    runs: rows.length,
    plannedRuns: runs,
    survival: ci.p,
    ciLow: ci.low,
    ciHigh: ci.high,
    meanNeutralized: mean(rows.map((r) => r.neutralized)),
    meanInterceptors: mean(rows.map((r) => r.interceptors)),
    meanDetection: mean(rows.filter((r) => r.detection !== null).map((r) => r.detection)),
    meanEnd: mean(rows.map((r) => r.endTime)),
    rows,
  };
}

function runOne(params, seed, { dt, maxTime, stopOnHit }) {
  const sim = new Simulation(params, { seed, stochastic: true, dt, maxTime, stopOnHit });
  sim.runHeadless(maxTime);
  return {
    seed,
    survived: !sim.ship.destroyed,
    impacts: sim.stats.impacts,
    neutralized: sim.stats.neutralized,
    interceptors: sim.stats.interceptors || sim.fire.launched,
    attempts: sim.threats.reduce((a, t) => a + t.attempts, 0),
    detection: sim.stats.firstDetection,
    endTime: sim.stats.endTime ?? sim.t,
    threats: sim.stats.launched,
    seaCrashes: sim.stats.seaCrashes,
    clutter: sim.stats.clutter,
  };
}

function deterministicRun(params, seed, { dt, maxTime, stopOnHit }) {
  const sim = new Simulation({ ...params, stochastic: false }, { seed, stochastic: false, dt, maxTime, stopOnHit });
  sim.runHeadless(maxTime);
  return {
    seed,
    survived: !sim.ship.destroyed,
    impacts: sim.stats.impacts,
    neutralized: sim.stats.neutralized,
    interceptors: sim.fire.launched,
    detection: sim.stats.firstDetection,
    endTime: sim.stats.endTime ?? sim.t,
  };
}

export function runMonteCarlo(opts, onProgress = () => {}) {
  const {
    runs = 100,
    levels = [5, 10, 20],
    baseSeed = 2026,
    params = {},
    sensitivityRuns = 50,
    dt = 0.05,
    maxTime = 180,
    sensitivity = true,
  } = opts;

  const total =
    runs * levels.length +
    levels.length +
    (sensitivity ? sensitivityRuns * 8 : 0);
  let done = 0;
  const tick = (label) => {
    done++;
    if (done % 3 === 0 || done === total) onProgress({ done, total, label });
  };

  const summary = [];
  for (const level of levels) {
    const rows = [];
    for (let r = 0; r < runs; r++) {
      const seed = hashSeed(baseSeed, level, r, 17);
      rows.push(runOne({ ...params, na: level }, seed, { dt, maxTime, stopOnHit: true }));
      tick(`N_a = ${level} · corrida ${r + 1}/${runs}`);
    }
    summary.push(summarize(rows, level, runs));
  }

  const deterministic = [];
  for (const level of levels) {
    deterministic.push({
      level,
      ...deterministicRun({ ...params, na: level }, hashSeed(baseSeed, level, 999), {
        dt: 0.02,
        maxTime,
        stopOnHit: true,
      }),
    });
    tick(`Determinístico N_a = ${level}`);
  }

  const sensitivitySea = [];
  const sensitivityWind = [];
  if (sensitivity) {
    for (const ss of [0, 2, 4, 6]) {
      const rows = [];
      for (let r = 0; r < sensitivityRuns; r++) {
        const seed = hashSeed(baseSeed, 9100 + ss, r, 23);
        rows.push(
          runOne({ ...params, na: 10, seaState: ss }, seed, { dt, maxTime, stopOnHit: true })
        );
        tick(`Sensibilidad mar ${ss} · ${r + 1}/${sensitivityRuns}`);
      }
      const ci = wilsonInterval(rows.filter((x) => x.survived).length, rows.length);
      sensitivitySea.push({ seaState: ss, survival: ci.p, low: ci.low, high: ci.high, runs: rows.length });
    }
    for (const wind of [0, 6, 12, 18]) {
      const rows = [];
      for (let r = 0; r < sensitivityRuns; r++) {
        const seed = hashSeed(baseSeed, 9300 + wind, r, 29);
        rows.push(
          runOne({ ...params, na: 10, windSpeed: wind }, seed, { dt, maxTime, stopOnHit: true })
        );
        tick(`Sensibilidad viento ${wind} · ${r + 1}/${sensitivityRuns}`);
      }
      const ci = wilsonInterval(rows.filter((x) => x.survived).length, rows.length);
      sensitivityWind.push({ wind, survival: ci.p, low: ci.low, high: ci.high, runs: rows.length });
    }
  }

  onProgress({ done: total, total, label: 'Completado' });

  return {
    meta: {
      baseSeed,
      runs,
      levels,
      sensitivityRuns,
      dt,
      maxTime,
      generatedAt: new Date().toISOString(),
      params,
    },
    levels: summary,
    deterministic,
    sensitivitySea,
    sensitivityWind,
  };
}
