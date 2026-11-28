// Parámetros nominales del escenario. Unidades SI (m, s, rad) salvo indicación.
export const DEFAULTS = {
  // Ataque
  na: 10,
  deltaTa: 1.6,
  mix: 0.45,                 // fracción de amenazas balísticas
  launchSectorDeg: 70,
  ballisticRangeMin: 15000,
  ballisticRangeMax: 24000,
  skimRangeMin: 26000,
  skimRangeMax: 34000,
  skimSpeedMin: 285,
  skimSpeedMax: 320,
  skimAltMin: 8,
  skimAltMax: 18,

  // Ambiente
  seed: 2026,
  stochastic: true,
  seaState: 3,
  windSpeed: 5,
  windDirDeg: 250,

  // Radar
  radarRange: 40000,
  mastHeight: 18,
  scanRpm: 60,
  beamWidthDeg: 2.2,
  snr0Db: 26,
  snrRefRange: 25000,
  pfa: 1e-6,
  maxTracks: 32,

  // Control de fuego
  fcChannels: 4,
  latency: 1.4,
  ttiMin: 6,
  ttiMax: 30,
  maxAttempts: 2,
  salvoInterval: 1.2,

  // Interceptor
  interceptorSpeedMax: 900,
  interceptorRange: 12000,
  interceptorInventory: 12,
  interceptorBoost: 200,
  interceptorBoostTime: 2.5,
  interceptorSustain: 50,
  interceptorMaxLatG: 35,
  fuzeRadius: 18,
  killRadius: 9,
  reliability: 0.92,
  pnGain: 4.2,

  // Buque / evaluación
  shipHitRadius: 90,
  lethalRadius: 250,
  decoyChance: 0.08,

  // Simulación
  dt: 0.02,
  mcDt: 0.05,
  maxTime: 180,

  // Presentación
  quality: 'alta',
  timeOfDay: 16.2,
  speed: 1,
};

export const THREAT = {
  ballistic: {
    cd: 0.28,
    area: 0.07,
    mass: 620,
    rcs: 0.5,
    color: 0xff5a3c,
  },
  skimmer: {
    cd: 0.22,
    area: 0.055,
    mass: 340,
    rcs: 0.12,
    color: 0xffb03a,
  },
};

export const PRESETS = {
  prueba: { na: 5, deltaTa: 2.0, mix: 0.4, seaState: 2, windSpeed: 4, seed: 2026 },
  saturacion: { na: 10, deltaTa: 1.4, mix: 0.5, seaState: 3, windSpeed: 5, seed: 2026 },
  enjambre: { na: 20, deltaTa: 0.8, mix: 0.55, seaState: 4, windSpeed: 7, seed: 2026 },
  severo: { na: 15, deltaTa: 1.0, mix: 0.5, seaState: 6, windSpeed: 14, seed: 77 },
  noche: { timeOfDay: 22.5 },
};
