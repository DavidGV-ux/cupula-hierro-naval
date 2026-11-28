// Cielo procedural: gradiente día/atardecer/noche, sol, luna y estrellas.
// La iluminación se deriva de la hora solar (6 h amanecer, 12 h cenit, 18 h ocaso).
import * as THREE from 'three';

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Sky {
  constructor(scene) {
    this.group = new THREE.Group();
    this.uniforms = {
      uZenith: { value: new THREE.Color('#1d5f9e') },
      uHorizon: { value: new THREE.Color('#a9c9dd') },
      uSunColor: { value: new THREE.Color('#fff1d6') },
      uMoonColor: { value: new THREE.Color('#cfe0ff') },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uSunI: { value: 1 },
      uNight: { value: 0 },
    };

    const geo = new THREE.SphereGeometry(72000, 40, 24);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uHorizon, uSunColor, uMoonColor;
        uniform vec3 uSunDir, uMoonDir;
        uniform float uSunI, uNight;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));
          float sunD = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sunD, 9.0) * 0.10 + pow(sunD, 260.0) * 0.55) * uSunI;
          col += uSunColor * smoothstep(0.99930, 0.99972, sunD) * 3.2 * uSunI;
          float moonD = max(dot(d, uMoonDir), 0.0);
          col += uMoonColor * (smoothstep(0.99960, 0.99980, moonD) * 1.7 + pow(moonD, 500.0) * 0.18) * uNight;
          // Ruido de cuantización suave para evitar bandas en el degradado.
          col += (fract(sin(dot(d.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0035;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    this.stars = this.createStars(1600, 1.4);
    this.starsBright = this.createStars(220, 2.6);
    this.group.add(this.stars, this.starsBright);
    scene.add(this.group);

    this.setTime(17.4);
  }

  createStars(count, size) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const az = Math.random() * Math.PI * 2;
      const el = Math.asin(Math.random() * 0.98 + 0.01);
      const r = 66000;
      positions[i * 3] = r * Math.cos(el) * Math.sin(az);
      positions[i * 3 + 1] = r * Math.sin(el);
      positions[i * 3 + 2] = r * Math.cos(el) * Math.cos(az);
      const tint = 0.72 + Math.random() * 0.28;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint;
      colors[i * 3 + 2] = 0.9 + Math.random() * 0.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  setTime(hour) {
    this.hour = hour;
    const ang = ((hour - 6) / 12) * Math.PI;
    const el = Math.sin(ang) * 1.02;
    const sun = new THREE.Vector3(
      Math.cos(ang) * Math.cos(el),
      Math.sin(el),
      Math.sin(ang) * Math.cos(el)
    ).normalize();
    const moon = new THREE.Vector3(-sun.x, Math.max(0.16, -sun.y * 0.9), -sun.z).normalize();
    const dayF = smoothstep(-0.14, 0.24, sun.y);
    const dusk = Math.exp(-Math.pow((sun.y - 0.035) / 0.13, 2)) * (0.35 + 0.65 * dayF);
    const night = 1 - dayF;

    const nightZen = new THREE.Color('#02040c');
    const nightHor = new THREE.Color('#0a1730');
    const dayZen = new THREE.Color('#1d5f9e');
    const dayHor = new THREE.Color('#a9c9dd');
    const duskZen = new THREE.Color('#33305a');
    const duskHor = new THREE.Color('#f08a4b');

    const zen = nightZen.clone().lerp(dayZen, dayF).lerp(duskZen, dusk * 0.55);
    const hor = nightHor.clone().lerp(dayHor, dayF).lerp(duskHor, dusk * 0.8);
    this.uniforms.uZenith.value.copy(zen);
    this.uniforms.uHorizon.value.copy(hor);
    this.uniforms.uSunDir.value.copy(sun);
    this.uniforms.uMoonDir.value.copy(moon);
    this.uniforms.uSunI.value = Math.max(0, smoothstep(-0.03, 0.25, sun.y)) * 1.2;
    this.uniforms.uNight.value = night;
    this.uniforms.uSunColor.value
      .set('#ff5a2a')
      .lerp(new THREE.Color('#fff3dd'), smoothstep(0.02, 0.4, sun.y));
    this.uniforms.uMoonColor.value.set('#cfe0ff');

    this.stars.material.opacity = night * 0.9;
    this.starsBright.material.opacity = night * 0.95;
    this.stars.visible = night > 0.02;
    this.starsBright.visible = night > 0.02;

    const lightDir = sun.y > -0.02 ? sun.clone() : moon.clone();
    const lightColor = sun.y > -0.02
      ? new THREE.Color('#ff5a2a').lerp(new THREE.Color('#fff2dd'), smoothstep(0.02, 0.4, sun.y))
      : new THREE.Color('#8fb6ff');
    const lightIntensity = sun.y > -0.02
      ? 0.25 + 2.4 * smoothstep(-0.02, 0.35, sun.y)
      : 0.22 * night;

    return {
      sunDir: sun,
      moonDir: moon,
      dayF,
      night,
      dusk,
      zenith: zen,
      horizon: hor,
      lightDir,
      lightColor,
      lightIntensity,
      exposure: 0.85 + 0.45 * night,
    };
  }

  follow(camera) {
    this.group.position.copy(camera.position);
  }

  setStarCount(count) {
    // Las estrellas se generan una vez; se ajusta la visibilidad por capas.
    this.stars.geometry.setDrawRange(0, Math.min(count, this.stars.geometry.attributes.position.count));
    this.starsBright.geometry.setDrawRange(0, Math.min(Math.floor(count * 0.14), this.starsBright.geometry.attributes.position.count));
  }
}
