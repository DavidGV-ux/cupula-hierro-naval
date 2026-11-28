// Efectos: humo, fuego, explosiones, detonaciones, salpicaduras, estelas y
// destellos. Todo procedural y con pools fijos para no crear basura por frame.
import * as THREE from 'three';

function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  const grad = g.createRadialGradient(128, 128, 70, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.15)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(128, 128, 128, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 180.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.12, r) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

class ParticlePool {
  constructor(scene, max, blending, tex, scale) {
    this.max = max;
    this.particles = [];
    this.cursor = 0;
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setDrawRange(0, max);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: scale }, uTex: { value: tex } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
    for (let i = 0; i < max; i++) {
      this.particles.push({ life: 0, maxLife: 1, size: 0, grow: 0, alpha: 0, drag: 1, grav: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, color: new THREE.Color(), tex: tex });
      this.sizes[i] = 0;
      this.alphas[i] = 0;
    }
  }

  emit(o) {
    let p = null;
    for (let k = 0; k < this.max; k++) {
      const cand = this.particles[(this.cursor + k) % this.max];
      if (cand.life <= 0) {
        p = cand;
        this.cursor = (this.cursor + k + 1) % this.max;
        break;
      }
    }
    if (!p) return;
    p.life = p.maxLife = o.life;
    p.size = o.size;
    p.grow = o.grow ?? 0;
    p.alpha = o.alpha ?? 1;
    p.drag = o.drag ?? 0.6;
    p.grav = o.grav ?? 0;
    p.pos.x = o.pos.x; p.pos.y = o.pos.y; p.pos.z = o.pos.z;
    p.vel.x = o.vel?.x ?? 0; p.vel.y = o.vel?.y ?? 0; p.vel.z = o.vel?.z ?? 0;
    p.color.set(o.color ?? '#ffffff');
    if (o.tex) p.tex = o.tex;
  }

  update(dt) {
    const pos = this.positions;
    const col = this.colors;
    const sizes = this.sizes;
    const alphas = this.alphas;
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (p.life <= 0) {
        alphas[i] = 0;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        alphas[i] = 0;
        continue;
      }
      const damp = Math.pow(p.drag, dt * 60);
      p.vel.x *= damp;
      p.vel.z *= damp;
      p.vel.y = p.vel.y * damp + p.grav * dt;
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;
      if (p.pos.y < 0.2) {
        p.pos.y = 0.2;
        p.vel.y = Math.abs(p.vel.y) * 0.15;
      }
      const f = p.life / p.maxLife;
      pos[i * 3] = p.pos.x;
      pos[i * 3 + 1] = p.pos.y;
      pos[i * 3 + 2] = p.pos.z;
      col[i * 3] = p.color.r;
      col[i * 3 + 1] = p.color.g;
      col[i * 3 + 2] = p.color.b;
      sizes[i] = p.size + p.grow * (1 - f);
      alphas[i] = p.alpha * Math.min(1, f * 2.4) * Math.min(1, (1 - f) * 8 + 0.15);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

export class Effects {
  constructor(scene, quality = 'alta', pixelRatio = 1) {
    this.scene = scene;
    this.scale = (window.innerHeight * 0.5) / Math.tan((55 * Math.PI) / 360) * pixelRatio;
    this.tex = radialTexture();
    const maxSmoke = quality === 'baja' ? 900 : quality === 'media' ? 1600 : 2600;
    const maxGlow = quality === 'baja' ? 300 : quality === 'media' ? 600 : 1000;
    this.smoke = new ParticlePool(scene, maxSmoke, THREE.NormalBlending, this.tex, this.scale);
    this.glow = new ParticlePool(scene, maxGlow, THREE.AdditiveBlending, this.tex, this.scale);

    this.flashTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,180,80,0)');
    this.ringTex = ringTexture();
    this.flashes = [];
    this.rings = [];
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      s.visible = false;
      s.renderOrder = 21;
      scene.add(s);
      this.flashes.push({ sprite: s, life: 0, maxLife: 1, size: 1 });
    }
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      s.visible = false;
      s.renderOrder = 22;
      scene.add(s);
      this.rings.push({ sprite: s, life: 0, maxLife: 1, size: 1, from: 1 });
    }
    this.timers = new Map();
    this.funnelTimer = 0;
    this.shockwaves = [];
  }

  setPixelScale(scale) {
    this.scale = scale;
    this.smoke.mat.uniforms.uScale.value = scale;
    this.glow.mat.uniforms.uScale.value = scale;
  }

  flash(pos, size = 60, color = '#ffd9a0', life = 0.5) {
    const f = this.flashes.find((x) => x.life <= 0);
    if (!f) return;
    f.life = f.maxLife = life;
    f.size = size;
    f.sprite.position.set(pos.x, pos.y, pos.z);
    f.sprite.material.color.set(color);
    f.sprite.visible = true;
  }

  ring(pos, size = 120, color = '#ffe3b0', life = 0.9, from = 0.1) {
    const r = this.rings.find((x) => x.life <= 0);
    if (!r) return;
    r.life = r.maxLife = life;
    r.size = size;
    r.from = from;
    r.sprite.position.set(pos.x, pos.y, pos.z);
    r.sprite.material.color.set(color);
    r.sprite.visible = true;
  }

  puff(pos, opts = {}) {
    this.smoke.emit({
      pos,
      vel: opts.vel ?? { x: 0, y: 1.5, z: 0 },
      life: opts.life ?? 2.4,
      size: opts.size ?? 7,
      grow: opts.grow ?? 14,
      alpha: opts.alpha ?? 0.5,
      drag: opts.drag ?? 0.55,
      grav: opts.grav ?? 0.6,
      color: opts.color ?? '#9aa3ac',
    });
  }

  spark(pos, opts = {}) {
    this.glow.emit({
      pos,
      vel: opts.vel ?? { x: 0, y: 0, z: 0 },
      life: opts.life ?? 0.5,
      size: opts.size ?? 4,
      grow: opts.grow ?? 2,
      alpha: opts.alpha ?? 0.95,
      drag: opts.drag ?? 0.5,
      grav: opts.grav ?? 0,
      color: opts.color ?? '#ffb45c',
    });
  }

  explosion(pos, scale = 1, water = false) {
    const n = Math.round(26 * scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI * 0.55;
      const sp = (18 + Math.random() * 55) * scale;
      this.spark(pos, {
        vel: { x: Math.cos(a) * Math.cos(e) * sp, y: Math.sin(e) * sp, z: Math.sin(a) * Math.cos(e) * sp },
        life: 0.35 + Math.random() * 0.8,
        size: (5 + Math.random() * 9) * scale,
        grow: 6 * scale,
        color: Math.random() < 0.4 ? '#fff0c0' : '#ff8a3a',
        grav: -6,
      });
    }
    for (let i = 0; i < Math.round(14 * scale); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (4 + Math.random() * 16) * scale;
      this.puff(pos, {
        vel: { x: Math.cos(a) * sp, y: 2 + Math.random() * 12 * scale, z: Math.sin(a) * sp },
        life: 2.2 + Math.random() * 2.5,
        size: (10 + Math.random() * 16) * scale,
        grow: 24 * scale,
        alpha: 0.34,
        color: water ? '#c7d7de' : '#6f7378',
        grav: 0.5,
      });
    }
    this.flash(pos, 55 * scale, water ? '#dff4ff' : '#ffd9a0', 0.4);
    if (water) {
      this.ring(pos, 95 * scale, '#dff4ff', 0.9);
      for (let i = 0; i < 18 * scale; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 8 + Math.random() * 26;
        this.puff({ x: pos.x, y: 1.5, z: pos.z }, {
          vel: { x: Math.cos(a) * sp, y: 18 + Math.random() * 30, z: Math.sin(a) * sp },
          life: 1.3 + Math.random(),
          size: 5 + Math.random() * 6,
          grow: 8,
          alpha: 0.7,
          color: '#e8f4f8',
          grav: -22,
        });
      }
    } else {
      this.ring(pos, 120 * scale, '#ffcf8a', 0.55);
    }
  }

  detonation(pos, kill) {
    this.explosion(pos, kill ? 0.7 : 0.45);
    if (!kill) {
      this.puff(pos, { life: 3.2, size: 14, grow: 26, alpha: 0.28, color: '#8b9298', vel: { x: 0, y: 2, z: 0 } });
    }
  }

  splash(pos, small = false) {
    const scale = small ? 0.55 : 1;
    this.ring({ x: pos.x, y: 1, z: pos.z }, 70 * scale, '#e6f7ff', 1.4, 0.15);
    for (let i = 0; i < 22 * scale; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2 + Math.random() * 14) * scale;
      this.puff({ x: pos.x, y: 0.5, z: pos.z }, {
        vel: { x: Math.cos(a) * sp, y: (12 + Math.random() * 28) * scale, z: Math.sin(a) * sp },
        life: 1.4 + Math.random() * 1.4,
        size: (3 + Math.random() * 5) * scale,
        grow: 6 * scale,
        alpha: 0.72,
        color: '#eaf6fb',
        grav: -20,
      });
    }
    this.puff({ x: pos.x, y: 2, z: pos.z }, { life: 2.4, size: 8 * scale, grow: 20 * scale, alpha: 0.3, color: '#cfdde4', vel: { x: 0, y: 3, z: 0 } });
  }

  launch(pos, up = { x: 0, y: 1, z: 0 }) {
    this.flash(pos, 26, '#ffc46a', 0.35);
    this.ring(pos, 34, '#ffcf8a', 0.4);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 5 + Math.random() * 18;
      this.puff(pos, {
        vel: { x: Math.cos(a) * sp + up.x * 5, y: 4 + Math.random() * 8, z: Math.sin(a) * sp + up.z * 5 },
        life: 2.2 + Math.random() * 1.8,
        size: 6 + Math.random() * 6,
        grow: 18,
        alpha: 0.42,
        color: '#b8bcc0',
        grav: 1.2,
      });
    }
    for (let i = 0; i < 10; i++) {
      this.spark(pos, {
        vel: { x: (Math.random() - 0.5) * 30, y: Math.random() * 18, z: (Math.random() - 0.5) * 30 },
        life: 0.3 + Math.random() * 0.5,
        size: 3 + Math.random() * 4,
        color: '#ffb45c',
        grav: -4,
      });
    }
  }

  // Estelas de amenazas e interceptores, y humo de chimeneas.
  updateTrails(dt, sim, camera, night) {
    if (!sim) return;
    for (const th of sim.threats) {
      if (!th.alive) {
        this.timers.delete(`t${th.id}`);
        continue;
      }
      const key = `t${th.id}`;
      let tm = (this.timers.get(key) ?? 0) - dt;
      if (tm <= 0) {
        tm = th.type === 'ballistic' ? 0.055 : 0.045;
        const p = th.pos;
        this.puff({ x: p.x, y: p.y, z: p.z }, {
          life: 3.4 + Math.random() * 2.2,
          size: th.type === 'ballistic' ? 7 : 5,
          grow: th.type === 'ballistic' ? 26 : 18,
          alpha: th.type === 'ballistic' ? 0.4 : 0.3,
          color: th.type === 'ballistic' ? '#c9cdd2' : '#aab2ba',
          vel: { x: (Math.random() - 0.5) * 2, y: 1.5 + Math.random(), z: (Math.random() - 0.5) * 2 },
          drag: 0.85,
          grav: 0.8,
        });
        this.spark({ x: p.x, y: p.y, z: p.z }, {
          life: 0.22,
          size: th.type === 'ballistic' ? 7 : 5,
          grow: 2,
          color: th.type === 'ballistic' ? '#ffd28a' : '#ffb05a',
          alpha: 0.85,
        });
      }
      this.timers.set(key, tm);
    }
    for (const it of sim.fire.interceptors) {
      if (it.done) {
        this.timers.delete(`i${it.id}`);
        continue;
      }
      const key = `i${it.id}`;
      let tm = (this.timers.get(key) ?? 0) - dt;
      if (tm <= 0) {
        tm = 0.03;
        const p = it.pos;
        this.puff({ x: p.x, y: p.y, z: p.z }, {
          life: 2.4 + Math.random(),
          size: 3.2,
          grow: 12,
          alpha: 0.32,
          color: '#d5d9dd',
          vel: { x: (Math.random() - 0.5) * 1.5, y: 0.5, z: (Math.random() - 0.5) * 1.5 },
          drag: 0.8,
          grav: 0.4,
        });
        this.spark({ x: p.x, y: p.y, z: p.z }, { life: 0.18, size: 4.5, grow: 1, color: '#9fd8ff', alpha: 0.9 });
      }
      this.timers.set(key, tm);
    }

    this.funnelTimer -= dt;
    if (this.funnelTimer <= 0) {
      this.funnelTimer = 0.16;
      for (const z of [10, 25]) {
        this.puff({ x: (Math.random() - 0.5) * 2, y: 28 + Math.random() * 2, z }, {
          life: 4 + Math.random() * 3,
          size: 4,
          grow: 26,
          alpha: night > 0.4 ? 0.22 : 0.3,
          color: night > 0.4 ? '#5a6068' : '#8d949b',
          vel: { x: 1.4 + Math.random() * 1.5, y: 3.2, z: 0.8 },
          drag: 0.9,
          grav: 0.4,
        });
      }
    }
  }

  update(dt) {
    this.smoke.update(dt);
    this.glow.update(dt);
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / f.maxLife);
      f.sprite.material.opacity = k * k;
      const s = f.size * (1.6 - 0.6 * k);
      f.sprite.scale.set(s, s, 1);
      if (f.life <= 0) f.sprite.visible = false;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = Math.max(0, r.life / r.maxLife);
      const s = r.size * (r.from + (1 - k) * 1.4);
      r.sprite.scale.set(s, s, 1);
      r.sprite.material.opacity = k * 0.7;
      if (r.life <= 0) r.sprite.visible = false;
    }
  }
}
