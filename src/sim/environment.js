// Ambiente: viento con ráfagas (proceso de Ornstein-Uhlenbeck), oleaje y
// movimiento del buque. La densidad del aire se evalúa en atmosphere.js.
import { seaStateHeight } from './atmosphere.js';

export class Environment {
  constructor(params, rng, stochastic) {
    this.params = params;
    this.rng = rng;
    this.stochastic = stochastic;
    this.wind = { speed: params.windSpeed, dir: (params.windDirDeg * Math.PI) / 180 };
    this.gust = 0;
    this.t = 0;
    this.clutterRate = 0;
    this.seaHeight = seaStateHeight(params.seaState);
    this.wavePhases = [rng.uniform(0, 6.283), rng.uniform(0, 6.283), rng.uniform(0, 6.283)];
    this.roll = 0;
    this.pitch = 0;
    this.heave = 0;
    this.update(0);
  }

  update(dt) {
    this.t += dt;
    const ss = this.params.seaState;
    // Ráfaga: OU con tiempo de correlación 8 s y sigma 0.25.
    if (this.stochastic && dt > 0) {
      const tau = 8;
      this.gust += (-this.gust / tau) * dt + 0.25 * Math.sqrt(dt) * this.rng.normal();
      this.gust = Math.max(-1.5, Math.min(1.5, this.gust));
    } else {
      this.gust = 0;
    }
    this.wind.speed = Math.max(0, this.params.windSpeed * (1 + 0.22 * this.gust));
    this.clutterRate = this.stochastic ? 0.015 + 0.055 * ss : 0;

    const hs = this.seaHeight;
    const ampRoll = Math.min(7, 0.35 + 0.55 * ss) * (Math.PI / 180);
    const ampPitch = Math.min(3.2, 0.18 + 0.25 * ss) * (Math.PI / 180);
    const wRoll = (2 * Math.PI) / (7.5 + 0.45 * ss);
    const wPitch = (2 * Math.PI) / (5.2 + 0.3 * ss);
    const wHeave = (2 * Math.PI) / (6.0 + 0.35 * ss);
    const p = this.wavePhases;
    this.roll = ampRoll * (0.65 * Math.sin(wRoll * this.t + p[0]) + 0.35 * Math.sin(1.7 * wRoll * this.t + p[1]));
    this.pitch = ampPitch * (0.6 * Math.sin(wPitch * this.t + p[1]) + 0.4 * Math.sin(1.9 * wPitch * this.t + p[2]));
    this.heave = 0.5 * hs * (0.7 * Math.sin(wHeave * this.t + p[2]) + 0.3 * Math.sin(1.5 * wHeave * this.t + p[0]));
  }

  get radarHeight() {
    return Math.max(2, this.params.mastHeight + this.heave);
  }

  get windText() {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round((((this.wind.dir * 180) / Math.PI) % 360) / 45) % 8;
    return `${this.wind.speed.toFixed(1)} m/s ${dirs[(idx + 8) % 8]}`;
  }
}
