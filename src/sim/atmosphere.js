// Atmósfera, horizonte radar y viento.
// Referencias: U.S. Standard Atmosphere 1976 (NASA TM-X-74335);
// horizonte radar con refracción 4/3: R_h[km] = 4.12 (sqrt(h1[m]) + sqrt(h2[m])).

export const G = 9.80665;          // m/s^2
export const RHO0 = 1.225;         // kg/m^3 al nivel del mar
export const K_HORIZON = 4.12;     // km por sqrt(m), tierra 4/3

// Densidad ISA 0-30 km (troposfera + estratosfera inferior). Se evalúa la
// fórmula exacta para conservar la suavidad que exige RK4 de cuarto orden.
export function airDensity(h) {
  if (h <= 0) return RHO0;
  if (h <= 11000) return RHO0 * Math.pow(1 - 2.25577e-5 * h, 4.2559);
  if (h >= 30000) return 0.01841;
  return 0.36391 * Math.exp(-(h - 11000) / 6341.62);
}

export function radarHorizonKm(hRadar, hTarget) {
  return K_HORIZON * (Math.sqrt(Math.max(0, hRadar)) + Math.sqrt(Math.max(0, hTarget)));
}

// Viento: dirección meteorológica "desde" (0 = norte, pi/2 = este), perfil de ley
// de potencia sobre el mar (alpha = 0.11), tope 2.2 veces el viento a 10 m.
// Retorna el vector velocidad del aire (hacia donde sopla).
export function windVector(wind, h) {
  if (!wind || wind.speed <= 0) return { x: 0, z: 0, speed: 0 };
  const factor = Math.min(2.2, Math.pow(Math.max(h, 2) / 10, 0.11));
  const speed = wind.speed * factor;
  return {
    x: -speed * Math.sin(wind.dir),
    z: speed * Math.cos(wind.dir),
    speed,
  };
}

export function seaStateHeight(ss) {
  // Altura significativa aproximada (m) por escala Douglas 0-6.
  return 0.05 + 0.32 * Math.pow(ss, 1.35);
}

export function compassToRad(deg) {
  return (deg * Math.PI) / 180;
}

export function bearingBetween(ax, az, bx, bz) {
  return Math.atan2(bx - ax, -(bz - az)); // 0 = norte (-z), sentido horario
}
