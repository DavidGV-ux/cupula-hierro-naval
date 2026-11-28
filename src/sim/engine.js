// Motor de simulación: orquesta amenazas, radar, evaluación, control de fuego,
// interceptores, impactos y bitácora de estados. Es la única fuente de verdad,
// tanto para la vista 3D como para Monte Carlo y la validación.
import { DEFAULTS } from '../data/defaults.js';
import { RNG } from './rng.js';
import { Environment } from './environment.js';
import { Radar } from './radar.js';
import { FireControl, resetInterceptorSequence } from './firecontrol.js';
import { createThreat, resetThreatSequence, STATES } from './threat.js';

export class Simulation {
  constructor(params = {}, opts = {}) {
    this.params = { ...DEFAULTS, ...params };
    this.stochastic = opts.stochastic ?? this.params.stochastic;
    this.params.stochastic = this.stochastic;
    this.seed = (opts.seed ?? this.params.seed) >>> 0;
    this.dt = opts.dt ?? this.params.dt;
    this.maxTime = opts.maxTime ?? this.params.maxTime;
    this.stopOnHit = opts.stopOnHit ?? false;

    resetThreatSequence();
    resetInterceptorSequence();

    this.rng = new RNG(this.seed);
    this.env = new Environment(this.params, this.rng, this.stochastic);
    this.radar = new Radar(this.params, this.env, this.rng);
    this.fire = new FireControl(this.params, this.rng, this.env);

    this.t = 0;
    this.threats = [];
    this.launched = 0;
    this.nextLaunch = 1.0;
    this.ship = { hp: 100, destroyed: false, hits: 0 };
    this.events = [];
    this.effects = [];
    this.finished = false;
    this.done = false;
    this.lastState = new Map();
    this.lastAlive = new Map();
    this.historyIndex = new Map();
    this.stats = {
      launched: 0,
      tracked: 0,
      lethal: 0,
      harmlessEval: 0,
      neutralized: 0,
      impacts: 0,
      seaCrashes: 0,
      interceptors: 0,
      interceptorFails: 0,
      clutter: 0,
      detectionTimes: [],
      firstDetection: null,
      firstImpact: null,
      endTime: null,
    };
    this.log({ type: 'system', text: `Simulación iniciada · semilla ${this.seed} · ${this.stochastic ? 'estocástica' : 'determinística'}` });
  }

  log(e) {
    this.events.push({ t: this.t, ...e });
    if (this.events.length > 260) this.events.shift();
  }

  update(dt) {
    if (this.done) return;
    dt = Math.min(0.1, dt);
    this.t += dt;
    this.env.update(dt);

    // Lanzamiento escalonado: N_a amenazas separadas por Δt_a.
    while (this.launched < this.params.na && this.t >= this.nextLaunch) {
      const th = createThreat(this.params, this.env, this.rng, this.t, this.launched);
      this.threats.push(th);
      this.launched++;
      this.nextLaunch += this.params.deltaTa;
      this.stats.launched++;
      this.effects.push({
        type: 'threatLaunch',
        pos: { ...th.pos },
        threat: th,
      });
      this.log({
        type: 'threat-launch',
        text: `Lanzamiento ${th.name} (${th.type === 'ballistic' ? 'balístico' : 'rasante'}) · ${(th.rangeToShip / 1000).toFixed(1)} km`,
      });
    }

    for (const th of this.threats) {
      if (!th.alive) continue;
      th.update(dt, this.t);
    }

    this.radar.update(dt, this.threats, this.t, (e) => this.log(e));
    this.updateEvaluations();
    this.fire.update(dt, this.t, this.threats, [...this.radar.tracks.values()], this.ship.destroyed, (e) => this.log(e));

    // Efectos generados por el control de fuego.
    if (this.fire.outbox.length) {
      for (const fx of this.fire.outbox) this.effects.push(fx);
      this.fire.outbox.length = 0;
    }

    this.detectTransitions();
    this.stats.clutter = this.radar.clutterCount;
    this.stats.interceptors = this.fire.launched;
    this.stats.interceptorFails = this.fire.failures;

    if (this.stopOnHit && this.ship.destroyed) {
      this.finished = true;
      this.done = true;
      this.stats.endTime = this.t;
      return;
    }

    const allSpawned = this.launched >= this.params.na;
    const threatsDone = this.threats.every((th) => !th.alive);
    const interceptorsDone = this.fire.interceptors.length === 0 && this.fire.pending.length === 0;
    if ((allSpawned && threatsDone && interceptorsDone) || this.t >= this.maxTime) {
      this.finished = true;
      this.done = true;
      this.stats.endTime = this.t;
    }
  }

  // Evaluación: la pista estimada (no la verdad) decide si la amenaza es letal.
  updateEvaluations() {
    for (const tr of this.radar.tracks.values()) {
      if (!tr.confirmed || tr.falseAlarm) continue;
      const th = this.threats.find((x) => x.id === tr.threatId);
      if (!th || !th.alive) continue;
      if (!tr.predicted || this.t - (tr.lastPredict || 0) > 0.4) {
        const pred = this.radar.predictFromTrack(tr, this.t, th);
        if (pred) {
          tr.predicted = pred;
          tr.lastPredict = this.t;
        }
      }
      if (!tr.predicted) continue;
      const lethal = Math.hypot(tr.predicted.x, tr.predicted.z) <= this.params.lethalRadius;
      if (!tr.evaluated && this.t - tr.createdAt >= 3.0 && tr.hits >= 4) {
        tr.evaluated = true;
        tr.lethal = lethal;
        th.lethal = lethal;
        th.predicted = tr.predicted;
        if (lethal) {
          th.setState(STATES.LETHAL, this.t, 'Evaluación: impacto letal');
          this.log({
            type: 'eval-lethal',
            text: `Evaluada LETAL ${th.name} · impacto previsto a ${Math.hypot(tr.predicted.x, tr.predicted.z).toFixed(0)} m`,
          });
        } else {
          th.setState(STATES.HARMLESS, this.t, 'Evaluación: impacto inocuo');
          this.log({
            type: 'eval-harmless',
            text: `Evaluada INOCUA ${th.name} · impacto previsto a ${Math.hypot(tr.predicted.x, tr.predicted.z).toFixed(0)} m`,
          });
        }
      } else if (tr.evaluated) {
        tr.lethal = lethal;
        // Re-evaluación conservadora: una pista inicialmente inocua que se
        // acerca al buque vuelve a evaluarse como letal (con histéresis).
        if (!lethal) tr.harmlessStreak = 0;
        else tr.harmlessStreak = (tr.harmlessStreak || 0) + 1;
        if (
          th.state === STATES.HARMLESS &&
          tr.harmlessStreak >= 2 &&
          Math.hypot(tr.predicted.x, tr.predicted.z) < this.params.lethalRadius * 0.85
        ) {
          th.setState(STATES.LETHAL, this.t, 'Re-evaluación: amenaza letal');
          this.log({
            type: 'eval-lethal',
            text: `Re-evaluada LETAL ${th.name} · impacto previsto a ${Math.hypot(tr.predicted.x, tr.predicted.z).toFixed(0)} m`,
          });
        }
      }
    }
  }

  detectTransitions() {
    for (const th of this.threats) {
      let idx = this.historyIndex.get(th.id) ?? 0;
      while (idx < th.history.length) {
        const entry = th.history[idx];
        const prev = this.lastState.get(th.id) ?? STATES.UNDETECTED;
        this.onStateChange(th, prev, entry);
        this.lastState.set(th.id, entry.state);
        idx++;
      }
      this.historyIndex.set(th.id, idx);

      const wasAlive = this.lastAlive.get(th.id);
      if (wasAlive === true && !th.alive && (th.state === STATES.HARMLESS || th.state === STATES.CRASHED)) {
        this.stats.seaCrashes++;
        this.effects.push({ type: 'splash', pos: { ...th.pos }, small: true });
      }
      this.lastAlive.set(th.id, th.alive);
    }
  }

  onStateChange(th, prev, entry) {
    switch (entry.state) {
      case STATES.TRACKED:
        this.stats.tracked++;
        if (this.stats.firstDetection === null) this.stats.firstDetection = entry.t;
        this.stats.detectionTimes.push(entry.t - th.launchedAt);
        break;
      case STATES.LETHAL:
        if (prev === STATES.TRACKED) this.stats.lethal++;
        if (prev === STATES.ENGAGED) {
          this.log({ type: 'reengage', text: `Re-enganche de ${th.name} tras fallo` });
        }
        break;
      case STATES.HARMLESS:
        if (prev === STATES.TRACKED) this.stats.harmlessEval++;
        break;
      case STATES.NEUTRALIZED:
        this.stats.neutralized++;
        this.log({
          type: 'kill',
          text: `Neutralizada ${th.name} · intento ${th.attempts}`,
        });
        break;
      case STATES.IMPACT:
        this.stats.impacts++;
        this.ship.hits++;
        this.ship.hp = 0;
        this.ship.destroyed = true;
        if (this.stats.firstImpact === null) this.stats.firstImpact = entry.t;
        this.effects.push({ type: 'impact', pos: { x: 0, y: 4, z: 0 } });
        this.log({ type: 'impact', text: `IMPACTO de ${th.name} · buque fuera de servicio` });
        if (this.stopOnHit) {
          this.finished = true;
          this.done = true;
        }
        break;
      default:
        break;
    }
  }

  runHeadless(maxTime = this.maxTime) {
    const dt = this.dt;
    let guard = 0;
    while (!this.done && this.t < maxTime && guard < 2e6) {
      this.update(dt);
      guard++;
    }
    if (!this.done) {
      this.done = true;
      this.stats.endTime = this.t;
    }
    return this.stats;
  }

  drainEffects() {
    if (!this.effects.length) return null;
    const out = this.effects;
    this.effects = [];
    return out;
  }

  get resolvedThreats() {
    return this.threats.filter((th) => !th.alive);
  }
}
