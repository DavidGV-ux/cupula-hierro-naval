import { Simulation } from '../src/sim/engine.js';

const sim = new Simulation({ na: 2, mix: 0.5, seed: 7, stochastic: true }, { seed: 7, stochastic: true, dt: 0.02, maxTime: 180 });
let lastInt = null;
for (let i = 0; i < 12000; i++) {
  sim.update(0.02);
  for (const it of sim.fire.interceptors) {
    if (it !== lastInt) {
      lastInt = it;
      console.log(`LAUNCH int ${it.id} -> target ${it.targetId} speed0 ${it.speed.toFixed(0)} pip ${it.pip.x.toFixed(0)},${it.pip.y.toFixed(0)},${it.pip.z.toFixed(0)}`);
    }
    if (i % 25 === 0) {
      const th = sim.threats.find((t) => t.id === it.targetId);
      const d = th ? Math.hypot(th.pos.x - it.pos.x, th.pos.y - it.pos.y, th.pos.z - it.pos.z) : -1;
      console.log(`t=${sim.t.toFixed(1)} int=${it.id} spd=${it.speed.toFixed(0)} pos=${it.pos.x.toFixed(0)},${it.pos.y.toFixed(0)},${it.pos.z.toFixed(0)} d=${d.toFixed(1)} tgt=${th?.name} state=${th?.state}`);
    }
  }
  if (sim.done) break;
}
console.log('END', sim.t, sim.stats);
console.log(sim.threats.map((t) => ({ name: t.name, type: t.type, state: t.state, att: t.attempts, decoy: t.isDecoy, pred: t.predicted, pos: t.pos })));
console.log(sim.events.filter((e) => ['assign', 'launch', 'fail', 'kill', 'impact', 'eval-lethal', 'eval-harmless', 'reengage'].includes(e.type)));
