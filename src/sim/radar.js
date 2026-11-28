// Radar de exploración: barrido mecánico, horizonte con refracción, ecuación
// radar con Swerling I, capacidad de pistas, clutter de mar y filtro alfa-beta.
import { radarHorizonKm } from './atmosphere.js';
import { predictImpact, integrateFixed } from './ballistics.js';
import { dist } from './math.js';

const TWO_PI = Math.PI * 2;
const wrap = (a) => ((a % TWO_PI) + TWO_PI) % TWO_PI;
const angDiff = (a, b) => {
  let d = Math.abs(wrap(a) - wrap(b));
  if (d > Math.PI) d = TWO_PI - d;
  return d;
};

let TRACK_SEQ = 1;

export class Radar {
  constructor(params, env, rng) {
    this.params = params;
    this.env = env;
    this.rng = rng;
    this.omega = (TWO_PI * params.scanRpm) / 60;
    this.beam = 0;
    this.tracks = new Map(); // key: threatId o "C#"
    this.horizonKm = 0;
    this.lastClutterRev = -1;
    this.clutterCount = 0;
    this.scans = 0;
  }

  update(dt, threats, t, log) {
    const prevBeam = this.beam;
    this.beam = wrap(this.beam + this.omega * dt);
    const swept = this.omega * dt;
    const rev = Math.floor((t * this.omega) / TWO_PI);

    const radarH = this.env.radarHeight;
    this.horizonKm = radarHorizonKm(radarH, 10);

    // Barrido: una oportunidad de detección por revolución y por blanco.
    for (const th of threats) {
      if (!th.alive || th.state === 'NEUTRALIZADA' || th.state === 'IMPACTO') continue;
      const az = wrap(Math.atan2(th.pos.x, -th.pos.z));
      const rel = wrap(az - prevBeam);
      if (rel > swept + 1e-6) continue;
      this.scans++;
      this.attemptDetection(th, t, radarH, log);
    }

    // Actualización de pistas existentes (seguimiento continuo entre barridos).
    for (const [key, tr] of this.tracks) {
      if (tr.falseAlarm) {
        if (t > tr.expires) {
          this.tracks.delete(key);
          this.clutterCount++;
        }
        continue;
      }
      const th = threats.find((x) => x.id === tr.threatId);
      if (!th || !th.alive || th.state === 'NEUTRALIZADA' || th.state === 'IMPACTO') {
        this.tracks.delete(key);
        continue;
      }
      tr.tti = Math.max(0, tr.predicted ? tr.predicted.t - t : 0);
    }

    // Clutter marino: falsas alarmas de Poisson una vez por revolución.
    if (this.params.stochastic && this.env.clutterRate > 0 && rev !== this.lastClutterRev) {
      this.lastClutterRev = rev;
      const scanPeriod = 60 / this.params.scanRpm;
      const n = this.rng.poisson(this.env.clutterRate * scanPeriod);
      for (let i = 0; i < n; i++) {
        if (this.confirmedCount() >= this.params.maxTracks) break;
        const id = `C${TRACK_SEQ++}`;
        const az = this.rng.uniform(0, TWO_PI);
        const r = this.rng.uniform(0.55, 0.95) * this.params.radarRange;
        this.tracks.set(id, {
          id,
          threatId: null,
          name: 'ECOS',
          falseAlarm: true,
          confirmed: true,
          pos: { x: r * Math.sin(az), y: 0, z: -r * Math.cos(az) },
          vel: { x: 0, y: 0, z: 0 },
          lastSeen: t,
          misses: 0,
          hits: 1,
          createdAt: t,
          expires: t + this.rng.uniform(3, 6),
          evaluated: true,
          lethal: false,
          predicted: null,
          tti: 0,
        });
      }
    }
  }

  confirmedCount() {
    let n = 0;
    for (const tr of this.tracks.values()) if (tr.confirmed) n++;
    return n;
  }

  attemptDetection(th, t, radarH, log) {
    const range = Math.hypot(th.pos.x, th.pos.z, th.pos.y - radarH);
    const range2D = Math.hypot(th.pos.x, th.pos.z);
    const horizon = radarHorizonKm(radarH, Math.max(0, th.pos.y)) * 1000;
    const el = Math.atan2(th.pos.y - radarH, Math.max(1, range2D));
    const visible =
      range <= this.params.radarRange &&
      range2D <= horizon &&
      el >= -0.02 &&
      el <= (70 * Math.PI) / 180;

    if (!visible) {
      this.missTrack(th, t, log, 'Fuera de cobertura');
      return;
    }

    const snr = this.computeSNR(range, th.rcs);
    const pfa = this.params.pfa;
    const pd = this.params.stochastic
      ? Math.pow(pfa, 1 / (1 + snr))
      : snr >= 1
        ? 1
        : 0;
    const detected = this.params.stochastic ? this.rng.chance(pd) : pd === 1;

    if (!detected) {
      this.missTrack(th, t, log, 'Sin eco');
      return;
    }

    const key = th.id;
    let tr = this.tracks.get(key);
    const sigma = this.params.stochastic ? 10 : 0;
    const meas = {
      x: th.pos.x + this.rng.normal(0, sigma),
      y: th.pos.y + this.rng.normal(0, sigma * 0.6),
      z: th.pos.z + this.rng.normal(0, sigma),
    };
    const T = 60 / this.params.scanRpm;

    if (!tr) {
      if (this.confirmedCount() >= this.params.maxTracks) return;
      tr = {
        id: `T${TRACK_SEQ++}`,
        threatId: th.id,
        name: th.name,
        type: th.type,
        confirmed: false,
        falseAlarm: false,
        pos: meas,
        prevMeas: meas,
        vel: this.params.stochastic ? { x: 0, y: 0, z: 0 } : { ...th.vel },
        lastSeen: t,
        misses: 0,
        hits: 1,
        createdAt: t,
        evaluated: false,
        lethal: null,
        predicted: null,
        tti: 0,
        pd,
      };
      this.tracks.set(key, tr);
      log?.({
        t,
        type: 'radar',
        text: `Eco inicial ${th.name} · ${(range / 1000).toFixed(1)} km · Pd ${(pd * 100).toFixed(0)}%`,
      });
    } else {
      tr.hits++;
      tr.misses = 0;
      tr.lastSeen = t;
      if (!tr.confirmed && tr.hits >= 2) {
        tr.confirmed = true;
        th.detected = true;
        // Inicialización de dos puntos: velocidad exacta entre ecos consecutivos.
        if (this.params.stochastic) {
          tr.vel = {
            x: (meas.x - tr.prevMeas.x) / T,
            y: (meas.y - tr.prevMeas.y) / T,
            z: (meas.z - tr.prevMeas.z) / T,
          };
          tr.pos = meas;
        }
        if (th.state === 'NO_DETECTADA') {
          th.setState('RASTREADA', t, 'Pista confirmada');
          log?.({
            t,
            type: 'track',
            text: `Pista confirmada ${th.name} · ${(range / 1000).toFixed(1)} km · ${(th.pos.y).toFixed(0)} m`,
          });
        }
      } else if (tr.confirmed && this.params.stochastic) {
        if (th.type === 'ballistic') {
          // Predicción balística (gravedad + arrastre) y corrección de medición:
          // elimina el sesgo que un filtro de velocidad constante introduce en
          // la componente vertical.
          const env = { cd: th.cd, area: th.area, mass: th.mass, wind: this.env.wind };
          const s = [tr.pos.x, tr.pos.y, tr.pos.z, tr.vel.x, tr.vel.y, tr.vel.z];
          const pred = integrateFixed(s, env, T, 0.25);
          const rx = meas.x - pred[0];
          const ry = meas.y - pred[1];
          const rz = meas.z - pred[2];
          const alpha = 0.6;
          const beta = 0.22;
          tr.pos = { x: pred[0] + alpha * rx, y: pred[1] + alpha * ry, z: pred[2] + alpha * rz };
          tr.vel = {
            x: pred[3] + (beta * rx) / T,
            y: pred[4] + (beta * ry) / T,
            z: pred[5] + (beta * rz) / T,
          };
        } else {
          const alpha = 0.7;
          const beta = 0.22;
          const px = tr.pos.x + tr.vel.x * T;
          const py = tr.pos.y + tr.vel.y * T;
          const pz = tr.pos.z + tr.vel.z * T;
          const rx = meas.x - px;
          const ry = meas.y - py;
          const rz = meas.z - pz;
          tr.pos = { x: px + alpha * rx, y: py + alpha * ry, z: pz + alpha * rz };
          tr.vel = {
            x: tr.vel.x + (beta * rx) / T,
            y: tr.vel.y + (beta * ry) / T,
            z: tr.vel.z + (beta * rz) / T,
          };
        }
      } else {
        tr.pos = { x: th.pos.x, y: th.pos.y, z: th.pos.z };
        tr.vel = { ...th.vel };
      }
      tr.prevMeas = meas;
      tr.pd = pd;
    }
  }

  missTrack(th, t, log, reason) {
    const tr = this.tracks.get(th.id);
    if (!tr) return;
    tr.misses++;
    if (tr.misses >= 3) {
      this.tracks.delete(th.id);
      th.detected = false;
      if (th.state === 'RASTREADA') {
        th.setState('NO_DETECTADA', t, 'Pista perdida');
        log?.({ t, type: 'radar', text: `Pista perdida ${th.name} · ${reason}` });
      }
    }
  }

  computeSNR(range, rcs) {
    const r0 = this.params.snrRefRange;
    const snr0 = Math.pow(10, this.params.snr0Db / 10);
    return snr0 * Math.pow(r0 / Math.max(1, range), 4) * (rcs / 0.5);
  }

  // Predicción de impacto a partir de la pista estimada (no de la verdad).
  predictFromTrack(track, t, threat) {
    if (track.falseAlarm || !threat) return null;
    if (threat.type === 'ballistic') {
      const s = [
        track.pos.x,
        track.pos.y,
        track.pos.z,
        track.vel.x,
        track.vel.y,
        track.vel.z,
      ];
      const env = {
        cd: threat.cd,
        area: threat.area,
        mass: threat.mass,
        wind: this.env.wind,
      };
      const p = predictImpact(s, env, 0.6, 160);
      return { x: p.x, y: 0, z: p.z, t: t + p.t, maxAlt: p.maxAlt };
    }
    const R = Math.hypot(track.pos.x, track.pos.z);
    const speed = Math.max(80, Math.hypot(track.vel.x, track.vel.y, track.vel.z));
    // Si ya está en picado, se extrapola hasta el mar; si no, se calcula el
    // punto de máxima aproximación de su rumbo actual (permite distinguir un
    // señuelo que pasará de largo de una amenaza que va al buque).
    if (track.vel.y < -1 && track.pos.y < 250) {
      const tf = Math.max(0.1, track.pos.y / Math.abs(track.vel.y));
      return {
        x: track.pos.x + track.vel.x * tf,
        y: 0,
        z: track.pos.z + track.vel.z * tf,
        t: t + tf,
        maxAlt: track.pos.y,
      };
    }
    const vh2 = track.vel.x * track.vel.x + track.vel.z * track.vel.z;
    if (vh2 < 1) {
      return { x: track.pos.x, y: 0, z: track.pos.z, t: t + R / speed, maxAlt: track.pos.y };
    }
    let tca = -(track.pos.x * track.vel.x + track.pos.z * track.vel.z) / vh2;
    tca = Math.max(0, Math.min(tca, R / speed));
    const cx = track.pos.x + track.vel.x * tca;
    const cz = track.pos.z + track.vel.z * tca;
    return {
      x: cx,
      y: 0,
      z: cz,
      t: t + R / speed,
      maxAlt: track.pos.y,
    };
  }

  reset() {
    this.tracks.clear();
    this.beam = 0;
    this.clutterCount = 0;
  }
}
