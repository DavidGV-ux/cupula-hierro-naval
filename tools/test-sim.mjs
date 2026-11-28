import { Simulation } from '../src/sim/engine.js';
import { runValidation } from '../src/sim/ballistics.js';
import { runMonteCarlo } from '../src/sim/montecarlo.js';

console.log('--- VALIDACIÓN ---');
const v = runValidation();
console.log('vacío', v.vacuum.map((r) => `${r.dt}:${r.maxErr.toExponential(2)}`).join(' '));
console.log('lineal', v.linear.map((r) => `${r.dt}:${r.maxErr.toExponential(2)} ord ${r.order?.toFixed(2)}`).join(' | '));
console.log('cuadrático', v.quadratic.map((r) => `${r.dt}:${r.maxErr.toExponential(2)} ord ${r.order?.toFixed(2)}`).join(' | '));
console.log('Euler', v.euler);

for (const na of [5, 10, 20]) {
  const t0 = performance.now();
  const sim = new Simulation({ na, seed: 2026, stochastic: true }, { seed: 2026, stochastic: true, dt: 0.05, maxTime: 180 });
  sim.runHeadless();
  const ms = performance.now() - t0;
  console.log(`\n--- N_a=${na} (${ms.toFixed(0)} ms) ---`);
  console.log({
    t: sim.t.toFixed(1),
    ship: sim.ship,
    stats: { ...sim.stats, detectionTimes: sim.stats.detectionTimes.length },
    fire: { launched: sim.fire.launched, kills: sim.fire.kills, fails: sim.fire.failures, inv: sim.fire.inventory },
    threats: sim.threats.map((t) => `${t.name}:${t.state}:att${t.attempts}`),
  });
  console.log(sim.events.filter((e) => ['kill', 'impact', 'fail', 'eval-harmless', 'threat-launch'].includes(e.type)).slice(-12));
}

const t0 = performance.now();
const mc = runMonteCarlo({ runs: 20, levels: [5, 10, 20], baseSeed: 2026, sensitivityRuns: 5 });
console.log(`\nMC quick ${(performance.now() - t0).toFixed(0)} ms`);
console.log(mc.levels.map((l) => `${l.level}: ${(l.survival * 100).toFixed(0)}% [${(l.ciLow * 100).toFixed(0)},${(l.ciHigh * 100).toFixed(0)}] kills ${l.meanNeutralized.toFixed(1)}`));
console.log('det', mc.deterministic.map((d) => `${d.level}:${d.survived ? 'vive' : 'hundido'} kills ${d.neutralized}`));
console.log('sea', mc.sensitivitySea);
console.log('wind', mc.sensitivityWind);
