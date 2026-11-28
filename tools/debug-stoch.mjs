import { Simulation } from '../src/sim/engine.js';

const sim = new Simulation({ na: 1, mix: 1, seed: 7, stochastic: true }, { seed: 7, stochastic: true, dt: 0.05, maxTime: 180 });
for (let i = 0; i < 30; i++) sim.update(0.05);
const th = sim.threats[0];
console.log('launch', th.launch, 'aim', th.aim, 'speed', th.cruiseSpeed.toFixed(1), 'theta', (th.theta * 180 / Math.PI).toFixed(2), 'pred', th.predicted);
for (let i = 0; i < 3000; i++) {
  sim.update(0.05);
  if (i % 20 === 0) {
    const tr = sim.radar.tracks.get(th.id);
    console.log(`t=${sim.t.toFixed(1)} true=${th.pos.x.toFixed(0)},${th.pos.y.toFixed(0)},${th.pos.z.toFixed(0)} state=${th.state} track=${tr ? `${tr.hits}/${tr.confirmed} est=${tr.pos.x.toFixed(0)},${tr.pos.y.toFixed(0)},${tr.pos.z.toFixed(0)} vel=${tr.vel.x.toFixed(0)},${tr.vel.y.toFixed(0)},${tr.vel.z.toFixed(0)} pred=${tr.predicted ? Math.hypot(tr.predicted.x, tr.predicted.z).toFixed(0) : '-'}` : '-'}`);
  }
  if (sim.done) break;
}
console.log('end', sim.t, th.state, 'stats', sim.stats);
console.log(sim.events.filter(e => ['track','eval-lethal','eval-harmless','launch','kill','fail','impact'].includes(e.type)).slice(0, 30));
