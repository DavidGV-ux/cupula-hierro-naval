// Worker de Monte Carlo: mantiene la interfaz fluida mientras corren cientos de
// simulaciones completas (mismo motor que la vista 3D).
import { runMonteCarlo } from './montecarlo.js';

self.onmessage = (event) => {
  const { opts } = event.data || {};
  try {
    const result = runMonteCarlo(opts, (progress) => {
      self.postMessage({ type: 'progress', progress });
    });
    self.postMessage({ type: 'done', result });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.stack || err) });
  }
};
