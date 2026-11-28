import { Simulation } from '../src/sim/engine.js';

const sim = new Simulation({ na: 10, mix: 0.5, seed: 42, stochastic: true }, { seed: 42, stochastic: true, dt: 0.02, maxTime: 180 });
let guard = 0;
while (!sim.done && guard++ < 20000) {
  sim.update(0.02);
  if (sim.t > 20 && sim.t < 40) {
    for (const name of ['B-02', 'B-03']) {
      const th = sim.threats.find((t) => t.name === name);
      if (!th) continue;
      const tr = sim.radar.tracks.get(th.id);
      if (Math.abs(sim.t % 1) < 0.011) {
        console.log(`${sim.t.toFixed(1)} ${name} st=${th.state} att=${th.attempts} act=${th.activeInterceptor} lastFail=${th.lastFailT.toFixed(1)} track=${tr ? `${tr.confirmed}/${tr.evaluated}/${tr.lethal} tti=${(tr.predicted?.t - sim.t).toFixed(1)} pred=${tr.predicted ? Math.hypot(tr.predicted.x, tr.predicted.z).toFixed(0) : '-'}` : 'none'} ints=${sim.fire.activeCount()} inv=${sim.fire.inventory} cd=${sim.fire.cooldown.toFixed(1)}`);
      }
    }
  }
}
console.log('history B-03', sim.threats.find((t) => t.name === 'B-03')?.history);
console.log(sim.events.filter((e) => e.text.includes('B-03')).map((e) => `${e.t.toFixed(1)} ${e.type} ${e.text}`));
