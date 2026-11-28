// Buque destructor procedural: casco lofted, superestructura, VLS, cañón,
// CIWS, radares giratorios, luces y detalles. Sin modelos externos.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const HULL_SECTIONS = [
  { z: -79, b: 0.55, d: 8.9, k: -0.4 },
  { z: -74, b: 3.2, d: 8.6, k: -1.6 },
  { z: -66, b: 5.6, d: 8.2, k: -2.8 },
  { z: -54, b: 7.6, d: 7.9, k: -4.0 },
  { z: -36, b: 8.7, d: 7.7, k: -4.7 },
  { z: -12, b: 9.0, d: 7.6, k: -5.0 },
  { z: 14, b: 9.0, d: 7.5, k: -5.0 },
  { z: 40, b: 8.8, d: 7.4, k: -4.8 },
  { z: 62, b: 8.4, d: 7.3, k: -4.4 },
  { z: 76, b: 8.0, d: 7.2, k: -4.0 },
];

const CROSS = [
  [0.0, 0.0],
  [0.38, 0.12],
  [0.74, 0.32],
  [0.92, 0.56],
  [1.0, 0.79],
  [0.995, 0.94],
  [0.94, 1.0],
];

function hullPoint(sec, u, side) {
  const y = sec.k + (sec.d - sec.k) * u;
  const x = sec.b * CROSS.find((c) => c[1] === u)[0] * side;
  return [x, y];
}

// El casco se construye con 7 puntos por sección; el color por vértice pinta
// la obra viva (rojo) bajo la línea de flotación.
function buildHull() {
  const positions = [];
  const colors = [];
  const indices = [];
  const grey = new THREE.Color('#a6b3c0');
  const red = new THREE.Color('#5d2a26');
  const dark = new THREE.Color('#39434d');
  const rowLen = CROSS.length * 2;

  for (const sec of HULL_SECTIONS) {
    for (let side = -1; side <= 1; side += 2) {
      for (const [fx, fu] of CROSS) {
        const y = sec.k + (sec.d - sec.k) * fu;
        const x = sec.b * fx * side;
        positions.push(x, y, sec.z);
        const c = y < 0.15 ? red.clone().lerp(dark, Math.max(0, -y / 5) * 0.55) : grey;
        colors.push(c.r, c.g, c.b);
      }
    }
  }

  const n = HULL_SECTIONS.length;
  const idx = (si, sideIdx, pi) => si * rowLen + sideIdx * CROSS.length + pi;
  for (let s = 0; s < n - 1; s++) {
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      for (let p = 0; p < CROSS.length - 1; p++) {
        const a = idx(s, sideIdx, p);
        const b = idx(s + 1, sideIdx, p);
        const c = idx(s + 1, sideIdx, p + 1);
        const d = idx(s, sideIdx, p + 1);
        if (sideIdx === 0) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }
  }

  // Cubierta con ligera brusca (camber).
  const deckStart = positions.length / 3;
  for (const sec of HULL_SECTIONS) {
    for (const xf of [-0.94, 0, 0.94]) {
      positions.push(sec.b * xf, sec.d + (xf === 0 ? 0.22 : 0), sec.z);
      const c = new THREE.Color('#6f7b87');
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let s = 0; s < n - 1; s++) {
    for (let j = 0; j < 2; j++) {
      const a = deckStart + s * 3 + j;
      const b = deckStart + (s + 1) * 3 + j;
      const c = deckStart + (s + 1) * 3 + j + 1;
      const d = deckStart + s * 3 + j + 1;
      indices.push(a, c, b, a, d, c);
    }
  }

  // Espejo de popa.
  const transomStart = positions.length / 3;
  const last = HULL_SECTIONS[HULL_SECTIONS.length - 1];
  const portEdge = [];
  const starEdge = [];
  for (let p = 0; p < CROSS.length; p++) {
    const y = last.k + (last.d - last.k) * CROSS[p][1];
    const x = last.b * CROSS[p][0];
    portEdge.push([-x, y]);
    starEdge.push([x, y]);
  }
  const ring = [...portEdge, ...starEdge.reverse()];
  for (const [x, y] of ring) {
    positions.push(x, y, last.z + 0.01);
    const c = y < 0.15 ? red : new THREE.Color('#7b8794');
    colors.push(c.r, c.g, c.b);
  }
  for (let i = 1; i < ring.length - 1; i++) indices.push(transomStart, transomStart + i, transomStart + i + 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeNumberTexture(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(30,38,46,0.92)';
  g.font = 'bold 150px Helvetica, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 112);
  g.font = 'bold 34px Helvetica, Arial, sans-serif';
  g.fillStyle = 'rgba(30,38,46,0.75)';
  g.fillText(sub, 256, 212);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Ship {
  constructor(scene) {
    this.group = new THREE.Group();
    this.hullGroup = new THREE.Group();
    this.group.add(this.hullGroup);
    scene.add(this.group);

    this.mats = {
      hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.22 }),
      deck: new THREE.MeshStandardMaterial({ color: '#5a6672', roughness: 0.88, metalness: 0.08 }),
      super: new THREE.MeshStandardMaterial({ color: '#aebbc8', roughness: 0.7, metalness: 0.2 }),
      superDark: new THREE.MeshStandardMaterial({ color: '#808c99', roughness: 0.68, metalness: 0.25 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a3138', roughness: 0.6, metalness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: '#12222e', roughness: 0.12, metalness: 0.9, emissive: '#0a2233', emissiveIntensity: 0.5 }),
      metal: new THREE.MeshStandardMaterial({ color: '#aab4be', roughness: 0.35, metalness: 0.8 }),
      white: new THREE.MeshStandardMaterial({ color: '#d7dde3', roughness: 0.6 }),
      red: new THREE.MeshStandardMaterial({ color: '#8c2f2a', roughness: 0.6 }),
      radar: new THREE.MeshStandardMaterial({ color: '#39434f', roughness: 0.45, metalness: 0.55 }),
    };

    const hull = new THREE.Mesh(buildHull(), this.mats.hull);
    hull.castShadow = true;
    hull.receiveShadow = true;
    this.hullGroup.add(hull);
    this.hullMesh = hull;

    // Superestructura principal y puente.
    this.box(0, 17.3, 6, 13.6, 19.6, 42, this.mats.super, 0.45);
    this.box(0, 24.2, -11, 11.6, 5.2, 15, this.mats.super, 0.5);
    this.box(0, 27.1, -12, 9.6, 1.6, 11, this.mats.superDark, 0.35);

    // Ventanas del puente: franjas oscuras ligeramente inclinadas.
    for (let i = -4; i <= 4; i++) {
      const w = 1.05;
      this.box(i * 1.22, 25.3, -18.58, w, 1.05, 0.08, this.mats.glass, 0.02);
    }
    this.box(-5.86, 25.0, -11, 0.08, 1.0, 13.5, this.mats.glass, 0.02);
    this.box(5.86, 25.0, -11, 0.08, 1.0, 13.5, this.mats.glass, 0.02);

    // Mástil y plataforma del radar principal.
    this.cylinder(0, 30.0, 1.5, 0.55, 0.4, 7.5, this.mats.metal);
    this.box(0, 33.9, 1.5, 3.0, 0.35, 3.0, this.mats.superDark, 0.08);
    this.radarGroup = new THREE.Group();
    this.radarGroup.position.set(0, 34.9, 1.5);
    this.group.add(this.radarGroup);
    const panelGeo = new RoundedBoxGeometry(6.6, 3.9, 0.32, 2, 0.12);
    for (let i = 0; i < 2; i++) {
      const panel = new THREE.Mesh(panelGeo, this.mats.radar);
      panel.position.z = i === 0 ? -0.28 : 0.28;
      panel.rotation.x = i === 0 ? -0.12 : 0.12;
      panel.castShadow = true;
      this.radarGroup.add(panel);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(6.1, 3.45),
        new THREE.MeshStandardMaterial({ color: '#1d3d52', roughness: 0.35, metalness: 0.4, emissive: '#0d3348', emissiveIntensity: 0.6 })
      );
      face.position.z = i === 0 ? -0.46 : 0.46;
      face.rotation.y = i === 0 ? Math.PI : 0;
      this.radarGroup.add(face);
    }
    this.cylinder(0, 35.1, 1.5, 0.28, 0.28, 2.6, this.mats.metal);

    // Radares de navegación.
    this.navBar = new THREE.Group();
    this.navBar.position.set(2.6, 29.6, -8.5);
    const navMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.3), this.mats.dark);
    this.navBar.add(navMesh);
    this.group.add(this.navBar);

    // Chimeneas inclinadas.
    for (const [z, h] of [[10, 8.6], [25, 7.4]]) {
      const funnel = new THREE.Mesh(new RoundedBoxGeometry(4.4, h, 6.2, 2, 0.35), this.mats.super);
      funnel.position.set(0, 19.2 + h / 2, z);
      funnel.rotation.x = -0.08;
      funnel.castShadow = true;
      this.group.add(funnel);
      this.box(0, 19.2 + h + 0.1, z + 0.34, 3.9, 0.35, 5.6, this.mats.dark, 0.12);
    }

    // Hangar y cubierta de vuelo.
    this.box(0, 11.9, 50, 12.4, 8.6, 20, this.mats.super, 0.4);
    this.box(0, 7.55, 63, 9.0, 0.22, 12, this.mats.deck, 0.1);
    const helo = new THREE.Mesh(new THREE.RingGeometry(4.4, 4.75, 48), new THREE.MeshBasicMaterial({ color: '#cfd8e0', side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
    helo.rotation.x = -Math.PI / 2;
    helo.position.set(0, 7.69, 62);
    this.group.add(helo);
    const hMark = this.box(0, 7.7, 62, 3.4, 0.02, 0.6, this.mats.white, 0);
    hMark.rotation.y = 0;
    this.box(0, 7.7, 62, 0.6, 0.02, 3.0, this.mats.white, 0);

    // Lanzadores verticales (32 celdas) a proa.
    const vls = new THREE.Group();
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.16, 1.02, 1, 0.03), this.mats.superDark);
        cell.position.set((c - 3.5) * 1.14, 8.02, -45 + r * 1.14);
        vls.add(cell);
      }
    }
    const vlsBase = new THREE.Mesh(new RoundedBoxGeometry(9.6, 0.55, 5.2, 2, 0.1), this.mats.superDark);
    vlsBase.position.set(0, 7.75, -43.3);
    vls.add(vlsBase);
    this.group.add(vls);

    // Cañón de 127 mm.
    const gun = new THREE.Group();
    gun.position.set(0, 8.1, -57);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 1.1, 24), this.mats.superDark);
    turret.position.y = 0.55;
    gun.add(turret);
    const body = new THREE.Mesh(new RoundedBoxGeometry(4.2, 2.0, 5.0, 3, 0.5), this.mats.super);
    body.position.set(0, 1.9, -0.4);
    body.rotation.x = 0.06;
    gun.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 7.2, 12), this.mats.metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.35, -4.6);
    gun.add(barrel);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.7, 12), this.mats.dark);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 2.35, -8.1);
    gun.add(muzzle);
    gun.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.group.add(gun);

    // CIWS: dos montajes, proa y popa.
    for (const [x, z] of [[-4.2, -30], [4.2, -30], [0, 41]]) {
      const ciws = new THREE.Group();
      ciws.position.set(x, 19.9, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.7, 18), this.mats.superDark);
      ciws.add(base);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), this.mats.white);
      dome.position.y = 1.1;
      dome.rotation.x = Math.PI;
      ciws.add(dome);
      const gat = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 2.2, 12), this.mats.dark);
      gat.rotation.x = Math.PI / 2 - 0.15;
      gat.position.set(0, 1.0, -1.5);
      ciws.add(gat);
      ciws.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.group.add(ciws);
    }

    // Botes y grúas laterales.
    for (const side of [-1, 1]) {
      const boat = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.5, 6.5, 2, 0.4), this.mats.white);
      boat.position.set(side * 7.5, 13.0, 27);
      boat.castShadow = true;
      this.group.add(boat);
      this.box(side * 7.5, 13.9, 27, 1.4, 0.2, 4.6, this.mats.superDark, 0.05);
    }

    // Detalles de cubierta: bitas, anclas, mamparos.
    for (let i = 0; i < 7; i++) {
      this.box(-7.4 + (i % 2) * 14.8, 8.0, -60 + i * 2.6, 0.4, 0.5, 0.4, this.mats.dark, 0.04);
    }
    for (const side of [-1, 1]) {
      this.box(side * 7.7, 8.4, -64, 1.0, 1.6, 2.6, this.mats.dark, 0.12);
    }

    // Barandillas.
    this.group.add(this.buildRailings());

    // Número de gallardete y nombre.
    const numTex = makeNumberTexture('D-61', 'CÚPULA DE HIERRO NAVAL');
    const decalMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const side of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), decalMat);
      decal.position.set(side * 8.42, 3.6, -58);
      decal.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      this.group.add(decal);
    }

    // Luces de navegación y cubierta (emisivas, sin coste de luces reales).
    this.lights = new THREE.Group();
    const lamp = (x, y, z, color, size = 0.22) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color }));
      m.position.set(x, y, z);
      this.lights.add(m);
      return m;
    };
    this.redLight = lamp(-8.7, 10.2, -18, '#ff3b30', 0.26);
    this.greenLight = lamp(8.7, 10.2, -18, '#30ff6a', 0.26);
    this.mastLight = lamp(0, 36.4, 1.5, '#fff4d6', 0.3);
    this.deckLights = [];
    for (let i = 0; i < 6; i++) {
      this.deckLights.push(lamp((i % 2 ? 1 : -1) * 6.6, 8.4, -50 + i * 16, '#ffd9a0', 0.16));
    }
    this.group.add(this.lights);

    // Pequeño reflector sobre el puente.
    const search = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.8, 14), this.mats.dark);
    search.position.set(-4.5, 29.4, -14);
    search.rotation.x = 0.5;
    this.group.add(search);

    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.lights.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

    this.time = 0;
    this.damage = 0;
    this.roll = 0;
    this.pitch = 0;
    this.heave = 0;
  }

  box(x, y, z, w, h, d, mat, radius = 0.25) {
    const geo = radius > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, Math.min(w, h, d) * 0.2)) : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  cylinder(x, y, z, rTop, rBottom, h, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 14), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    this.group.add(m);
    return m;
  }

  buildRailings() {
    const positions = [];
    const sections = HULL_SECTIONS.filter((s) => s.z > -73);
    for (const side of [-1, 1]) {
      let prev = null;
      for (const s of sections) {
        const x = side * s.b * 0.93;
        const y = s.d + 1.05;
        const p = [x, y, s.z];
        if (prev) {
          positions.push(...prev, ...p);
          positions.push(prev[0], prev[1] - 1.05, prev[2], prev[0], prev[1], prev[2]);
        }
        prev = p;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#aeb8c2', transparent: true, opacity: 0.7 });
    return new THREE.LineSegments(geo, mat);
  }

  update(dt, env, time, night, scanRpm = 60) {
    this.time = time;
    this.radarGroup.rotation.y += dt * (scanRpm / 60) * Math.PI * 2;
    this.navBar.rotation.y += dt * 4.2;

    if (env) {
      this.roll += (env.roll - this.roll) * Math.min(1, dt * 3);
      this.pitch += (env.pitch - this.pitch) * Math.min(1, dt * 3);
      this.heave += (env.heave - this.heave) * Math.min(1, dt * 3);
    }
    this.group.position.y = this.heave;
    this.group.rotation.z = this.roll;
    this.group.rotation.x = this.pitch;

    // Luces: encendidas de noche o con daño.
    const on = night > 0.25 || this.damage > 0;
    this.lights.visible = on;
    if (on) {
      const blink = (Math.sin(time * 3.2) > 0.55) ? 1 : 0.25;
      this.mastLight.material.color.setRGB(blink, blink * 0.95, blink * 0.8);
      for (let i = 0; i < this.deckLights.length; i++) {
        const b = 0.65 + 0.35 * Math.sin(time * 1.7 + i * 1.3);
        this.deckLights[i].material.color.setRGB(b, b * 0.82, b * 0.55);
      }
    }
  }

  setDamage(level) {
    this.damage = Math.max(this.damage, level);
    if (level > 0) {
      this.hullMesh.material.color.set('#6b6f73');
    }
  }

  getRadarWorld() {
    return new THREE.Vector3(0, this.group.position.y + 35, 1.5);
  }
}
