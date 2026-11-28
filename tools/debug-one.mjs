import { Simulation } from '../src/sim/engine.js';

const sim = new Simulation({ na: 1, mix: 1, seed: 7, stochastic: false }, { seed: 7, stochastic: false, dt: 0.05, maxTime: 180 });
for (let i = 0; i < 30; i++) sim.update(0.05);
const th = sim.threats[0];
console.log('launch', th.launch, 'aim', th.aim, 'speed', th.cruiseSpeed, 'theta', (th.theta * 180 / Math.PI).toFixed(2), 'az', (th.azimuth * 180 / Math.PI).toFixed(1));
console.log('state0', th.s, 'pred', th.predicted, 'lethalInit', th.lethalInitial);
for (let i = 0; i < 3000; i++) {
  sim.update(0.05);
  if (i % 200 === 0) console.log(`t=${sim.t.toFixed(1)} pos=${th.pos.x.toFixed(0)},${th.pos.y.toFixed(0)},${th.pos.z.toFixed(0)} state=${th.state} tracks=${sim.radar.tracks.size}`);
  if (sim.done) break;
}
console.log('end', sim.t, th.state, 'pred', th.predicted, 'stats', sim.stats);
console.log('tracks', [...sim.radar.tracks.values()]);
console.log(sim.events.slice(0, 30));
