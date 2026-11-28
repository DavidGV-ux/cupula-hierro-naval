// Monte Carlo offline: N corridas por nivel N_a = 5, 10, 20 (+ sensibilidad).
// Uso: node tools/run-mc.mjs [runs] [baseSeed] [salida]
// Genera docs/results.json y una tabla resumen en consola. Mismo motor que la app.
import { writeFileSync, mkdirSync } from 'node:fs';
import { runMonteCarlo } from '../src/sim/montecarlo.js';
import { runValidation } from '../src/sim/ballistics.js';
import { DEFAULTS } from '../src/data/defaults.js';

const runs = Math.max(1, parseInt(process.argv[2] ?? '200', 10));
const baseSeed = parseInt(process.argv[3] ?? String(DEFAULTS.seed), 10) >>> 0;
const out = process.argv[4] ?? 'docs/results.json';
const sensitivityRuns = Math.max(1, parseInt(process.env.SENS_RUNS ?? '50', 10));

const pct = (x) => `${(x * 100).toFixed(1)} %`;
const t0 = Date.now();

let lastLogged = -1;
const result = runMonteCarlo(
  {
    runs,
    levels: [5, 10, 20],
    baseSeed,
    params: { ...DEFAULTS },
    sensitivityRuns,
    dt: DEFAULTS.mcDt,
    maxTime: DEFAULTS.maxTime,
    sensitivity: true,
  },
  (p) => {
    const step = Math.floor(p.done / Math.max(1, p.total / 20));
    if (step !== lastLogged) {
      lastLogged = step;
      process.stderr.write(`\r  ${p.done}/${p.total} · ${p.label}          `);
    }
  }
);

const validation = runValidation();
const output = { ...result, validation, generatedAt: new Date().toISOString() };

mkdirSync(out.split('/').slice(0, -1).join('/') || '.', { recursive: true });
writeFileSync(out, JSON.stringify(output, null, 2));

process.stderr.write(`\n`);
console.log(`Monte Carlo · ${runs} corridas/nivel · semilla ${baseSeed} · Δt ${DEFAULTS.mcDt} s · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`N_a |  N | supervivencia | IC 95 % Wilson      | neutralizadas | interceptores | detección`);
for (const l of result.levels) {
  console.log(
    `${String(l.level).padStart(3)} | ${String(l.runs).padStart(3)} | ${pct(l.survival).padStart(13)} | [${pct(l.ciLow)}, ${pct(l.ciHigh)}] | ` +
      `${l.meanNeutralized.toFixed(2).padStart(13)} | ${l.meanInterceptors.toFixed(2).padStart(13)} | ${(l.meanDetection ?? NaN).toFixed(1)} s`
  );
}
console.log(`Determinista:`, result.deterministic.map((d) => `N_a=${d.level}:${d.survived ? 'OK' : 'HIT'}`).join(' '));
console.log(`Sensibilidad mar (N_a=10):`, result.sensitivitySea.map((s) => `SS${s.seaState}=${pct(s.survival)}`).join(' '));
console.log(`Sensibilidad viento (N_a=10):`, result.sensitivityWind.map((s) => `${s.wind}m/s=${pct(s.survival)}`).join(' '));
console.log(`Escrito: ${out}`);
