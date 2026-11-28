import { Simulation } from '../src/sim/engine.js';

for (const seed of [7, 2026, 42]) {
  const sim = new Simulation({ na: 10, mix: 0.5, seed, stochastic: true }, { seed, stochastic: true, dt: 0.02, maxTime: 180 });
  const mins = new Map();
  let guard = 0;
  while (!sim.done && guard++ < 20000) {
    sim.update(0.02);
    for (const it of sim.fire.interceptors) {
      const th = sim.threats.find((t) => t.id === it.targetId);
      if (!th) continue;
      const d = Math.hypot(th.pos.x - it.pos.x, th.pos.y - it.pos.y, th.pos.z - it.pos.z);
      if (!mins.has(it.id) || d < mins.get(it.id).d) mins.set(it.id, { d, t: sim.t, name: th.name, spd: it.speed, tti: th.state });
    }
  }
  console.log(`\nSEED ${seed} t=${sim.t.toFixed(1)} ship=${sim.ship.destroyed ? 'HUNDIDO' : 'OK'} stats=`, {
    launched: sim.stats.launched, tracked: sim.stats.tracked, lethal: sim.stats.lethal, harmless: sim.stats.harmlessEval,
    kills: sim.stats.neutralized, impacts: sim.stats.impacts, ints: sim.stats.interceptors, fails: sim.stats.interceptorFails,
  });
  console.log('threats', sim.threats.map((t) => `${t.name}/${t.type[0]}/${t.isDecoy ? 'D' : '-'}:${t.state}:a${t.attempts}`).join(' '));
  console.log('mins', [...mins.entries()].map(([id, m]) => `${id}:${m.name}:${m.d.toFixed(1)}m@${m.t.toFixed(1)}`).join(' | '));
  console.log('detonations', sim.fire.detonations.map((d) => `${d.d.toFixed(1)}m Pk${(d.pk * 100).toFixed(0)}% ${d.kill ? 'KILL' : 'fail'}`).join(' | '));
  console.log(sim.events.filter((e) => ['assign', 'launch', 'fail', 'kill', 'impact', 'eval-lethal', 'eval-harmless'].includes(e.type)).slice(-18).map((e) => `${e.t.toFixed(1)} ${e.type} ${e.text}`));
}
