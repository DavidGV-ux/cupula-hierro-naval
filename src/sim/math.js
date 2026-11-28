// Utilidades vectoriales y geométricas compartidas por simulación y render.
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function norm(v) {
  const n = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Punto del segmento AB más cercano a P, con su distancia.
export function closestPointOnSegment(a, b, p) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const point = { x: a.x + abx * t, y: a.y + aby * t, z: a.z + abz * t };
  return { point, d: Math.hypot(point.x - p.x, point.y - p.y, point.z - p.z), t };
}

// Distancia mínima entre el segmento AB y el punto P (para no "atravesar" el
// buque con pasos de integración grandes).
export function segmentPointDistance(a, b, p) {
  return closestPointOnSegment(a, b, p).d;
}
