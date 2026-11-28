// Mundo 3D: renderer, cámara, luces, cielo, océano, buque, amenazas,
// interceptores, anillos de radar, líneas de enganche, etiquetas y efectos.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from './sky.js';
import { Ocean } from './ocean.js';
import { Ship } from './ship.js';
import { Effects } from './effects.js';
import { STATES, STATE_LABEL, STATE_COLOR } from '../sim/threat.js';
import { radarHorizonKm } from '../sim/atmosphere.js';

const QUALITY_PIXEL = { baja: 1, media: 1.25, alta: 1.6, ultra: 2 };

function missileMesh(type) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: type === 'ballistic' ? '#d9d3c7' : '#b9c2ca', roughness: 0.45, metalness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#3a4148', roughness: 0.5, metalness: 0.6 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#a83226', roughness: 0.5, metalness: 0.3 });
  const len = type === 'ballistic' ? 9.5 : 6.2;
  const rad = type === 'ballistic' ? 0.75 : 0.42;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 12), bodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.02, type === 'ballistic' ? 2.8 : 1.8, 12), type === 'ballistic' ? redMat : darkMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = len / 2 + (type === 'ballistic' ? 1.4 : 0.9);
  group.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.8, rad * 0.95, 0.5, 12), darkMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -len / 2;
  group.add(tail);
  if (type === 'skimmer') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 1.1), bodyMat);
    wing.position.z = 0.4;
    group.add(wing);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 1.0), darkMat);
    fin.position.z = -2.2;
    group.add(fin);
  } else {
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.6), darkMat);
      fin.position.z = -len / 2 + 0.7;
      fin.rotation.z = (i * Math.PI) / 2;
      group.add(fin);
    }
  }
  group.scale.setScalar(type === 'ballistic' ? 2.2 : 2.0);
  return group;
}

function interceptorMesh() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#e8edf2', roughness: 0.4, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: '#39434d', roughness: 0.5, metalness: 0.5 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.0, 10), white);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3, 10), dark);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 3.15;
  group.add(nose);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 1.1), dark);
    fin.position.z = -2.1;
    fin.rotation.z = (i * Math.PI) / 2;
    group.add(fin);
  }
  group.scale.setScalar(1.8);
  return group;
}

export class World {
  constructor(canvas, labelLayer, opts = {}) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.quality = opts.quality ?? 'alta';
    this.onSelect = opts.onSelect ?? (() => {});

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY_PIXEL[this.quality]));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#a9c9dd', 0.000024);

    this.camera = new THREE.PerspectiveCamera(52, 1, 1, 200000);
    this.camera.position.set(250, 122, 345);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 35, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 45;
    this.controls.maxDistance = 9000;
    this.controls.maxPolarAngle = Math.PI * 0.497;
    this.controls.autoRotateSpeed = 0.35;

    this.sky = new Sky(this.scene);
    this.ocean = new Ocean(this.scene, this.quality);
    this.ship = new Ship(this.scene);
    this.effects = new Effects(this.scene, this.quality, this.renderer.getPixelRatio());

    this.hemi = new THREE.HemisphereLight('#d6edff', '#2b4c63', 1.3);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality === 'baja' ? 1024 : 2048, this.quality === 'baja' ? 1024 : 2048);
    this.sun.shadow.camera.near = 50;
    this.sun.shadow.camera.far = 1600;
    this.sun.shadow.camera.left = -230;
    this.sun.shadow.camera.right = 230;
    this.sun.shadow.camera.top = 230;
    this.sun.shadow.camera.bottom = -230;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight('#a8d2ee', 1.05);
    this.fill.position.set(700, 330, 620);
    this.scene.add(this.fill);
    this.shipLight = new THREE.PointLight('#ffd6a0', 0, 220, 2);
    this.shipLight.position.set(0, 26, 0);
    this.scene.add(this.shipLight);

    this.threatMeshes = new Map();
    this.interceptorMeshes = new Map();
    this.threatLines = new Map();
    this.intLines = new Map();
    this.labels = new Map();
    this.pipMarkers = new Map();

    this.time = 0;
    this.hour = null;
    this.skyState = this.sky.setTime(17.4);
    this.buildRadar();
    this.buildCompass();
    this.setQuality(this.quality);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  buildRadar() {
    const group = new THREE.Group();
    group.position.y = 2;
    this.radarGroup = group;
    this.scene.add(group);

    const circle = (radius, color, opacity, dashed = false) => {
      const pts = [];
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = dashed
        ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 700, gapSize: 450, depthWrite: false })
        : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      const line = new THREE.Line(geo, mat);
      if (dashed) line.computeLineDistances();
      group.add(line);
      return line;
    };

    circle(10000, '#6fd7ff', 0.15);
    circle(20000, '#6fd7ff', 0.17);
    circle(30000, '#6fd7ff', 0.15);
    this.rangeRing = circle(40000, '#7fe3ff', 0.4);
    this.horizonRing = circle(30500, '#ffcf7a', 0.34, true);

    // Sector de barrido con desvanecido radial y angular.
    const sector = new THREE.RingGeometry(120, 40000, 96, 1, 0, 0.022);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color('#6fe0ff') }, uRange: { value: 40000 } },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uRange;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xy) / uRange;
          float a = pow(1.0 - clamp(r, 0.0, 1.0), 1.35) * 0.16;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sweep = new THREE.Mesh(sector, mat);
    this.sweep.rotation.x = -Math.PI / 2;
    this.sweep.position.y = 1;
    group.add(this.sweep);

    // Marcas cardinales.
    const labels = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['O', -1, 0]];
    for (const [txt, dx, dz] of labels) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(160,225,255,0.85)';
      g.font = 'bold 84px Helvetica, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(900, 900),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(dx * 1250, 2.5, dz * 1250);
      group.add(m);
    }
  }

  buildCompass() {
    // Círculo de referencia de 1 km alrededor del buque.
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 1000, 2, Math.sin(a) * 1000));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#8fd7f0', transparent: true, opacity: 0.1, depthWrite: false })
    );
    this.scene.add(line);
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY_PIXEL[q] ?? 1.5));
    this.ocean.setQuality(q);
    const shadows = q !== 'baja';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    this.sun.shadow.mapSize.set(q === 'ultra' ? 2048 : q === 'alta' ? 2048 : 1024, q === 'ultra' ? 2048 : q === 'alta' ? 2048 : 1024);
    const stars = q === 'baja' ? 500 : q === 'media' ? 950 : 1600;
    this.sky.setStarCount(stars);
    this.resize();
  }

  setTimeOfDay(hour) {
    if (Math.abs((this.hour ?? -99) - hour) < 0.001) return;
    this.hour = hour;
    this.skyState = this.sky.setTime(hour);
    const s = this.skyState;
    this.scene.fog.color.copy(s.horizon);
    this.scene.fog.density = 0.000018 + s.night * 0.000012;
    this.hemi.color.copy(s.horizon);
    this.hemi.groundColor.set('#16283a').lerp(new THREE.Color('#050a12'), s.night);
    this.hemi.intensity = 0.35 + 0.55 * s.dayF;
    this.sun.color.copy(s.lightColor);
    this.sun.intensity = s.lightIntensity;
    this.sun.position.copy(s.lightDir).multiplyScalar(900);
    this.sun.target.position.set(0, 0, 0);
    this.fill.intensity = 0.18 + 0.42 * s.dayF;
    this.renderer.toneMappingExposure = s.exposure;
    this.shipLight.intensity = s.night * 2.2;
  }

  setView(name) {
    const c = this.controls;
    c.autoRotate = false;
    if (name === 'libre') {
      this.camera.position.set(250, 122, 345);
      c.target.set(0, 35, 0);
    } else if (name === 'buque') {
      this.camera.position.set(0, 33, -32);
      c.target.set(0, 26, -900);
    } else if (name === 'aerea') {
      this.camera.position.set(0, 2100, 1150);
      c.target.set(0, 0, 0);
    } else if (name === 'cine') {
      this.camera.position.set(520, 210, 620);
      c.target.set(0, 55, 0);
      c.autoRotate = true;
    }
    c.update();
  }

  focusOn(pos) {
    this.controls.autoRotate = false;
    this.controls.target.set(pos.x, pos.y, pos.z);
    this.camera.position.set(pos.x + 380, pos.y + 200, pos.z + 380);
    this.controls.update();
  }

  reset() {
    for (const [, e] of this.threatMeshes) {
      this.scene.remove(e.group, e.line, e.pip);
      e.group.traverse((o) => {
        if (o.isMesh) { o.geometry.dispose?.(); o.material.dispose?.(); }
      });
      e.line.geometry.dispose();
      e.line.material.dispose();
      e.pip.geometry.dispose();
      e.pip.material.dispose();
    }
    this.threatMeshes.clear();
    for (const [, e] of this.interceptorMeshes) {
      this.scene.remove(e.group, e.line);
      e.group.traverse((o) => {
        if (o.isMesh) { o.geometry.dispose?.(); o.material.dispose?.(); }
      });
      e.line.geometry.dispose();
      e.line.material.dispose();
    }
    this.interceptorMeshes.clear();
    for (const [, el] of this.labels) el.remove();
    this.labels.clear();
    this.ship.damage = 0;
    this.ship.hullMesh.material.color.set('#ffffff');
    this.lastBurn = 0;
    this.effects.timers.clear();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.effects.setPixelScale((h * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360) * pr);
  }

  ensureThreatMesh(th) {
    let entry = this.threatMeshes.get(th.id);
    if (entry) return entry;
    const group = missileMesh(th.type);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.effects.tex,
        color: th.type === 'ballistic' ? '#ff8a4a' : '#ffbe62',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      })
    );
    sprite.scale.setScalar(th.type === 'ballistic' ? 55 : 40);
    group.add(sprite);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(th.type === 'ballistic' ? 2.2 : 1.4, th.type === 'ballistic' ? 9 : 6, 10),
      new THREE.MeshBasicMaterial({ color: '#ffb45c', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = th.type === 'ballistic' ? -12 : -8;
    group.add(flame);
    this.scene.add(group);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#8fd7f0', transparent: true, opacity: 0.22, depthWrite: false }));
    this.scene.add(line);

    const pip = new THREE.Mesh(
      new THREE.RingGeometry(24, 32, 40),
      new THREE.MeshBasicMaterial({ color: '#ffb03a', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
    );
    pip.rotation.x = -Math.PI / 2;
    pip.visible = false;
    this.scene.add(pip);

    entry = { group, sprite, flame, line, pip, pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.threatMeshes.set(th.id, entry);
    return entry;
  }

  syncThreats(sim, time) {
    const alive = new Set();
    for (const th of sim.threats) {
      if (!th.alive) continue;
      alive.add(th.id);
      const e = this.ensureThreatMesh(th);
      e.group.position.set(th.pos.x, th.pos.y, th.pos.z);
      e.look.set(th.pos.x + th.vel.x, th.pos.y + th.vel.y, th.pos.z + th.vel.z);
      if (th.speed > 1) e.group.lookAt(e.look);
      const flick = 0.65 + 0.35 * Math.sin(time * 55 + th.id);
      e.flame.scale.set(flick, 0.7 + 0.5 * flick, flick);
      e.sprite.material.opacity = 0.55 + 0.35 * flick;
      e.sprite.scale.setScalar((th.type === 'ballistic' ? 55 : 40) * (0.85 + 0.25 * flick));

      // Línea de seguimiento y PIP sobre el mar.
      const arr = e.line.geometry.attributes.position;
      arr.setXYZ(0, 0, 35, 0);
      arr.setXYZ(1, th.pos.x, th.pos.y, th.pos.z);
      arr.needsUpdate = true;
      e.line.visible = th.detected;
      const stateColor = STATE_COLOR[th.state] ?? '#8fd7f0';
      e.line.material.color.set(stateColor);

      const tr = sim.radar.tracks.get(th.id);
      const showPip = tr?.confirmed && tr.predicted && (th.state === STATES.LETHAL || th.state === STATES.ENGAGED || th.state === STATES.HARMLESS);
      e.pip.visible = !!showPip;
      if (showPip) {
        e.pip.position.set(tr.predicted.x, 3, tr.predicted.z);
        e.pip.material.color.set(th.state === STATES.HARMLESS ? '#8fd6a4' : '#ffb03a');
        const k = 0.85 + 0.15 * Math.sin(time * 4 + th.id);
        e.pip.scale.setScalar(k);
      }
    }
    for (const [id, e] of this.threatMeshes) {
      if (alive.has(id)) continue;
      this.scene.remove(e.group, e.line, e.pip);
      e.group.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose?.();
          o.material.dispose?.();
        }
      });
      e.line.geometry.dispose();
      e.line.material.dispose();
      e.pip.geometry.dispose();
      e.pip.material.dispose();
      this.threatMeshes.delete(id);
    }
  }

  syncInterceptors(sim, time) {
    const alive = new Set();
    for (const it of sim.fire.interceptors) {
      if (it.done) continue;
      alive.add(it.id);
      let e = this.interceptorMeshes.get(it.id);
      if (!e) {
        const group = interceptorMesh();
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: this.effects.tex, color: '#9fdcff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })
        );
        sprite.scale.setScalar(30);
        group.add(sprite);
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.9, 4.5, 8),
          new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        flame.rotation.x = -Math.PI / 2;
        flame.position.z = -6.2;
        group.add(flame);
        this.scene.add(group);
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#7fc9ff', transparent: true, opacity: 0.25, depthWrite: false }));
        this.scene.add(line);
        e = { group, sprite, flame, line };
        this.interceptorMeshes.set(it.id, e);
      }
      e.group.position.set(it.pos.x, it.pos.y, it.pos.z);
      e.group.lookAt(it.pos.x + it.dir.x, it.pos.y + it.dir.y, it.pos.z + it.dir.z);
      const flick = 0.7 + 0.3 * Math.sin(time * 60 + it.id);
      e.flame.scale.set(flick, 0.7 + 0.5 * flick, flick);
      e.sprite.material.opacity = 0.5 + 0.4 * flick;
      const th = sim.threats.find((x) => x.id === it.targetId);
      if (th?.alive) {
        const arr = e.line.geometry.attributes.position;
        arr.setXYZ(0, it.pos.x, it.pos.y, it.pos.z);
        arr.setXYZ(1, th.pos.x, th.pos.y, th.pos.z);
        arr.needsUpdate = true;
        e.line.visible = true;
      } else {
        e.line.visible = false;
      }
    }
    for (const [id, e] of this.interceptorMeshes) {
      if (alive.has(id)) continue;
      this.scene.remove(e.group, e.line);
      e.group.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose?.();
          o.material.dispose?.();
        }
      });
      e.line.geometry.dispose();
      e.line.material.dispose();
      this.interceptorMeshes.delete(id);
    }
  }

  updateLabels(sim) {
    const alive = new Set();
    const v = new THREE.Vector3();
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    for (const th of sim.threats) {
      if (!th.alive) continue;
      alive.add(th.id);
      let el = this.labels.get(th.id);
      if (!el) {
        el = document.createElement('button');
        el.className = 'threat-label';
        el.type = 'button';
        el.innerHTML = `<span class="dot"></span><span class="nm"></span><span class="st"></span>`;
        el.addEventListener('click', () => this.onSelect(th));
        this.labelLayer.appendChild(el);
        this.labels.set(th.id, el);
      }
      const stateColor = STATE_COLOR[th.state] ?? '#8fd7f0';
      el.style.setProperty('--st', stateColor);
      const nm = el.querySelector('.nm');
      const st = el.querySelector('.st');
      if (nm.textContent !== th.name) nm.textContent = th.name;
      const label = th.detected ? STATE_LABEL[th.state] : 'No detectada';
      if (st.textContent !== label) st.textContent = label;
      v.set(th.pos.x, th.pos.y, th.pos.z).project(this.camera);
      const visible = v.z > -1 && v.z < 1 && th.pos.y > -50;
      if (!visible) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'flex';
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -160%)`;
    }
    for (const [id, el] of this.labels) {
      if (alive.has(id)) continue;
      el.remove();
      this.labels.delete(id);
    }
  }

  handleEffects(list) {
    if (!list) return;
    for (const fx of list) {
      if (fx.type === 'threatLaunch') this.effects.launch(fx.pos);
      else if (fx.type === 'launch') this.effects.launch(fx.pos);
      else if (fx.type === 'detonate') {
        this.effects.detonation(fx.pos, fx.kill);
        this.effects.ring(fx.pos, fx.kill ? 180 : 90, fx.kill ? '#ffd9a0' : '#ff9a5a', 0.7);
      } else if (fx.type === 'fail') {
        this.effects.puff(fx.pos ?? { x: 0, y: 0, z: 0 }, { life: 1.2, size: 10, grow: 20, alpha: 0.2, color: '#7d848a' });
      } else if (fx.type === 'impact') {
        this.effects.explosion({ x: 0, y: 12, z: 0 }, 3.4, true);
        this.effects.flash({ x: 0, y: 20, z: 0 }, 400, '#fff0c0', 1.2);
        this.ship.setDamage(1);
      } else if (fx.type === 'splash') {
        this.effects.splash(fx.pos, fx.small);
      } else if (fx.type === 'explosion') {
        this.effects.explosion(fx.pos, fx.size ?? 1, false);
      }
    }
  }

  update(dt, sim, params) {
    this.time += dt;
    this.setTimeOfDay(params.timeOfDay);
    const s = this.skyState;
    this.sky.follow(this.camera);

    this.ocean.update(dt, {
      sky: s,
      seaState: params.seaState,
      windDir: sim?.env?.wind?.dir ?? 0.8,
      time: this.time,
    });
    this.ship.update(dt, sim?.env, this.time, s.night, params.scanRpm ?? 60);
    if (sim?.ship?.destroyed) {
      this.ship.setDamage(1);
      this.ship.group.rotation.z = this.ship.roll + 0.06;
      this.ship.group.rotation.x = this.ship.pitch + 0.02;
      if (this.time - (this.lastBurn ?? 0) > 0.12) {
        this.lastBurn = this.time;
        for (const [x, y, z] of [[2, 20, -8], [-3, 17, 12], [1, 24, 24]]) {
          this.effects.puff({ x, y, z }, {
            life: 5 + Math.random() * 3,
            size: 8,
            grow: 30,
            alpha: 0.35,
            color: '#3f4348',
            vel: { x: 2 + Math.random() * 2, y: 5 + Math.random() * 3, z: 1 + Math.random() },
            drag: 0.94,
            grav: 0.5,
          });
          if (Math.random() < 0.5) {
            this.effects.spark({ x, y: y - 1, z }, { life: 0.4, size: 8, grow: 3, color: '#ff9a3a', vel: { x: (Math.random() - 0.5) * 5, y: 5, z: (Math.random() - 0.5) * 5 } });
          }
        }
      }
    }

    this.syncThreats(sim, this.time);
    this.syncInterceptors(sim, this.time);
    this.handleEffects(sim?.drainEffects?.());

    // Barrido y anillos de radar.
    const rpm = params.scanRpm ?? 60;
    this.sweep.rotation.z = -sim.t * (rpm / 60) * Math.PI * 2;
    const horizon = radarHorizonKm(params.mastHeight ?? 18, 10);
    this.horizonRing.scale.setScalar(horizon / 30.5);
    this.rangeRing.scale.setScalar((params.radarRange ?? 40000) / 40000);

    this.effects.updateTrails(dt, sim, this.camera, s.night);
    this.effects.update(dt);
    this.updateLabels(sim);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
