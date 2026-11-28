// Océano: malla radial (densa cerca del buque), olas de 4 componentes,
// reflexión de cielo, destello solar/lunar, espuma de cresta y estela.
import * as THREE from 'three';
import { seaStateHeight } from '../sim/atmosphere.js';

const R_MAX = 45000;

function buildGrid(rings, segments) {
  const count = rings * segments;
  const positions = new Float32Array(count * 3);
  const indices = [];
  for (let i = 0; i < rings; i++) {
    const f = (i + 1) / rings;
    const r = 2 + (R_MAX - 2) * Math.pow(f, 2.55);
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const k = (i * segments + j) * 3;
      positions[k] = Math.cos(a) * r;
      positions[k + 1] = 0;
      positions[k + 2] = Math.sin(a) * r;
    }
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const j2 = (j + 1) % segments;
      const a = i * segments + j;
      const b = i * segments + j2;
      const c = (i + 1) * segments + j;
      const d = (i + 1) * segments + j2;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R_MAX + 100);
  return geo;
}

const QUALITY = {
  baja: { rings: 52, segments: 104 },
  media: { rings: 78, segments: 156 },
  alta: { rings: 108, segments: 216 },
  ultra: { rings: 144, segments: 288 },
};

export class Ocean {
  constructor(scene, quality = 'alta') {
    this.uniforms = {
      uTime: { value: 0 },
      uSeaHeight: { value: seaStateHeight(3) },
      uWindDir: { value: 0.8 },
      uWaveScale: { value: 1 },
      uZenith: { value: new THREE.Color('#1d5f9e') },
      uHorizon: { value: new THREE.Color('#a9c9dd') },
      uDeep: { value: new THREE.Color('#0a3550') },
      uSunDir: { value: new THREE.Vector3(0.3, 0.7, 0.2) },
      uMoonDir: { value: new THREE.Vector3(-0.3, -0.7, -0.2) },
      uSunColor: { value: new THREE.Color('#fff1d6') },
      uSunI: { value: 1 },
      uNight: { value: 0 },
      uFogColor: { value: new THREE.Color('#a9c9dd') },
      uFogDensity: { value: 0.000028 },
      uWake: { value: 1 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uSeaHeight, uWindDir, uWaveScale;
        varying vec3 vWorld;
        varying vec3 vNrm;
        varying float vCrest;

        void main() {
          vec3 p = position;
          vec2 xz = p.xz;
          float hs = max(0.12, uSeaHeight) * uWaveScale;
          vec2 w = vec2(cos(uWindDir), sin(uWindDir));
          vec2 w2 = vec2(-w.y, w.x);

          // Cinco trenes de olas con direcciones y longitudes no armónicas:
          // la mezcla evita el patrón de "corduroy" de una sola dirección.
          float l0 = 124.0 + 38.0 * hs;
          float l1 = 57.0 + 16.0 * hs;
          float l2 = 31.0 + 8.0 * hs;
          float l3 = 17.0 + 4.2 * hs;
          float l4 = 9.2 + 2.2 * hs;
          float k0 = 6.2831853 / l0, k1 = 6.2831853 / l1, k2 = 6.2831853 / l2, k3 = 6.2831853 / l3, k4 = 6.2831853 / l4;
          vec2 d0 = normalize(w * 0.98 + w2 * 0.18);
          vec2 d1 = normalize(w * 0.42 - w2 * 0.91);
          vec2 d2 = normalize(w * 0.77 + w2 * 0.64);
          vec2 d3 = normalize(-w * 0.34 + w2 * 0.94);
          vec2 d4 = normalize(-w * 0.86 - w2 * 0.51);
          float a0 = 0.22 * hs, a1 = 0.14 * hs, a2 = 0.085 * hs, a3 = 0.05 * hs, a4 = 0.028 * hs;
          float p0 = dot(d0, xz) * k0 + uTime * 0.62;
          float p1 = dot(d1, xz) * k1 + uTime * 1.05;
          float p2 = dot(d2, xz) * k2 + uTime * 1.55 + 1.3;
          float p3 = dot(d3, xz) * k3 + uTime * 2.15 + 2.7;
          float p4 = dot(d4, xz) * k4 + uTime * 2.85 + 0.6;
          float h = a0 * sin(p0) + a1 * sin(p1) + a2 * sin(p2) + a3 * sin(p3) + a4 * sin(p4);

          // Pendientes analíticas.
          vec2 grad = d0 * (a0 * k0 * cos(p0)) + d1 * (a1 * k1 * cos(p1)) + d2 * (a2 * k2 * cos(p2))
                    + d3 * (a3 * k3 * cos(p3)) + d4 * (a4 * k4 * cos(p4));

          p.y += h;
          vCrest = h / max(0.25, hs * 0.55);
          vNrm = normalize(vec3(-grad.x * 0.72, 1.0, -grad.y * 0.72));
          vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uHorizon, uDeep, uSunColor, uFogColor;
        uniform vec3 uSunDir, uMoonDir;
        uniform float uSunI, uNight, uFogDensity, uWake;
        varying vec3 vWorld;
        varying vec3 vNrm;
        varying float vCrest;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }

        void main() {
          float dist = length(cameraPosition - vWorld);
          // A distancia, la normal se aplana: evita aliasing del oleaje y del
          // destello cuando la malla es más gruesa que la longitud de onda.
          float far = smoothstep(900.0, 6500.0, dist);
          vec3 n = normalize(mix(vNrm, vec3(0.0, 1.0, 0.0), far * 0.92));
          vec3 V = normalize(cameraPosition - vWorld);

          // Fresnel + reflejo aproximado del cielo.
          float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);
          fres = 0.02 + 0.62 * fres;
          vec3 R = reflect(-V, n);
          R.y = abs(R.y) + 0.02;
          vec3 sky = mix(uHorizon, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.5));
          vec3 col = mix(uDeep, sky, clamp(fres, 0.0, 0.72));

          // Destello solar y lunar (Blinn-Phong de dos anchos).
          vec3 H = normalize(uSunDir + V);
          float nh = max(dot(n, H), 0.0);
          float glint = pow(nh, 1200.0) * 4.0 + pow(nh, 120.0) * 0.07;
          col += uSunColor * glint * max(uSunI, 0.0);
          vec3 HM = normalize(uMoonDir + V);
          float nhm = max(dot(n, HM), 0.0);
          col += vec3(0.65, 0.75, 1.0) * (pow(nhm, 900.0) * 1.1 + pow(nhm, 120.0) * 0.03) * uNight;

          // Espuma: crestas + ruido de superficie, desvanecida con la distancia.
          float crest = smoothstep(0.74, 1.05, vCrest);
          float grain = noise(vWorld.xz * 0.35 + vec2(0.0, uSunDir.x * 4.0));
          float foam = crest * (0.35 + 0.65 * grain) * (1.0 - smoothstep(800.0, 5000.0, dist));
          foam *= 0.20;

          // Estela del buque (popa hacia +z) y espuma de proa.
          float behind = vWorld.z - 62.0;
          if (behind > -8.0) {
            float width = 14.0 + max(0.0, behind) * 0.13;
            float lateral = abs(vWorld.x);
            float trail = exp(-pow(lateral / width, 2.0)) * exp(-max(0.0, behind) / 300.0);
            float streaks = 0.45 + 0.55 * noise(vec2(vWorld.x * 0.12, vWorld.z * 0.02));
            foam += trail * streaks * 0.045 * uWake;
          }
          float bow = exp(-length(vec2(vWorld.x * 0.45, vWorld.z + 72.0)) / 30.0);
          foam += bow * 0.24 * uWake * (0.6 + 0.4 * noise(vWorld.xz * 0.5));
          foam = clamp(foam, 0.0, 0.75);
          col = mix(col, vec3(0.72, 0.82, 0.88), foam);

          // Niebla exponencial hasta el color del horizonte.
          float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.55));
          col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(buildGrid(QUALITY[quality].rings, QUALITY[quality].segments), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.quality = quality;
    scene.add(this.mesh);
  }

  setQuality(q) {
    if (!QUALITY[q] || q === this.quality) return;
    this.quality = q;
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildGrid(QUALITY[q].rings, QUALITY[q].segments);
  }

  update(dt, { sky, seaState, windDir, time }) {
    this.uniforms.uTime.value = time;
    this.uniforms.uSeaHeight.value = seaStateHeight(seaState);
    this.uniforms.uWindDir.value = windDir;
    if (sky) {
      this.uniforms.uZenith.value.copy(sky.zenith);
      this.uniforms.uHorizon.value.copy(sky.horizon);
      this.uniforms.uFogColor.value.copy(sky.horizon);
      this.uniforms.uSunDir.value.copy(sky.sunDir);
      this.uniforms.uMoonDir.value.copy(sky.moonDir);
      this.uniforms.uSunColor.value.copy(sky.lightColor);
      this.uniforms.uSunI.value = sky.lightIntensity * 0.9;
      this.uniforms.uNight.value = sky.night;
      this.uniforms.uDeep.value.set('#0a3550').lerp(new THREE.Color('#03111c'), sky.night);
    }
  }
}
