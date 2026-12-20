import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Pappa di Natale – pulisci faccina e manine della bimba!
 * ------------------------------------------------------------------ */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* ---------------- Renderer / scene / camera ---------------- */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const LOOK = new THREE.Vector3(0, -0.15, 0.4);

scene.add(new THREE.HemisphereLight(0xfff4e6, 0x6a4a5a, 1.7));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(3, 5, 7);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x9fc8ff, 1.2);
rimLight.position.set(-5, 3, -3);
scene.add(rimLight);

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

/* ---------------- Canvas textures ---------------- */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function blobTexture() {
  return canvasTex(128, (g, s) => {
    const cx = s / 2, cy = s / 2;
    const n = 14;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = rand(30, 44);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    const grad = g.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 48);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#c9c9c9');
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) g.moveTo(mx, my);
      g.quadraticCurveTo(q[0], q[1], (q[0] + pts[(i + 2) % n][0]) / 2, (q[1] + pts[(i + 2) % n][1]) / 2);
    }
    g.closePath();
    g.fill();
    // droplets
    for (let i = 0; i < 6; i++) {
      const a = rand(0, Math.PI * 2), d = rand(44, 58), r = rand(3, 7);
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, Math.PI * 2);
      g.fill();
    }
    // glossy highlight
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.ellipse(cx - 12, cy - 14, 9, 5, -0.6, 0, Math.PI * 2);
    g.fill();
  });
}
const BLOB_TEXTURES = Array.from({ length: 5 }, blobTexture);

const FOODS = [
  { name: 'carota', color: 0xf08a24 },
  { name: 'spinaci', color: 0x6f9e2c },
  { name: 'cioccolato', color: 0x6a3a1c },
  { name: 'pomodoro', color: 0xd13a22 },
  { name: 'zucca', color: 0xf2b134 },
];

/* ---------------- Background: snow + Christmas lights ---------------- */
const dotTex = canvasTex(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});
const SNOW_N = 500;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = rand(-14, 14);
  snowPos[i * 3 + 1] = rand(-8, 8);
  snowPos[i * 3 + 2] = rand(-10, -1);
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  size: 0.16, map: dotTex, transparent: true, depthWrite: false, opacity: 0.85,
}));
scene.add(snow);

const lights = [];
const LIGHT_COLORS = [0xff4455, 0xffd23f, 0x3fd2ff, 0x5dff7a, 0xff8cf0];
for (let i = 0; i < 17; i++) {
  const x = -6 + i * 0.75;
  const y = 3.4 - 0.35 * Math.cosh((x) / 3.2) + 0.35;
  const c = LIGHT_COLORS[i % LIGHT_COLORS.length];
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1 }));
  m.position.set(x, y, -2.5);
  m.userData.phase = Math.random() * 6;
  scene.add(m);
  lights.push(m);
}

/* ---------------- The baby ---------------- */
const SKIN = 0xf6c6a2;
const skinMat = mat(SKIN, { roughness: 0.75 });
const baby = new THREE.Group();
scene.add(baby);

const raycastTargets = []; // everything that can hide / receive dirt

// Body with red onesie
const body = new THREE.Mesh(new THREE.SphereGeometry(1.05, 48, 32), mat(0xc62f3a, { roughness: 0.85 }));
body.scale.set(1.15, 1, 0.85);
body.position.set(0, -1.55, -0.15);
baby.add(body);

// Bib
const bibTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, s, s);
  g.strokeStyle = '#2f7d4f';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(s / 2, 0, s / 2 - 10, 0, Math.PI);
  g.stroke();
  g.fillStyle = '#c62f3a';
  g.font = 'bold 54px sans-serif';
  g.textAlign = 'center';
  g.fillText('❤', s / 2, s * 0.42);
  // holly berries
  for (const [x, y] of [[60, 70], [196, 70]]) {
    g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
  }
});
const bib = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48, Math.PI, Math.PI),
  new THREE.MeshStandardMaterial({ map: bibTex, roughness: 0.9 }));
// map UV for the half circle: geometry uv already spans the full circle; fine.
bib.position.set(0, -0.6, 0.8);
bib.rotation.x = 0.12;
baby.add(bib);

// Head
const head = new THREE.Group();
head.position.set(0, 0.55, 0.05);
baby.add(head);

const skull = new THREE.Mesh(new THREE.SphereGeometry(1.3, 64, 48), skinMat);
skull.scale.set(1, 0.95, 0.92);
skull.userData = { dirtable: 'face', anchor: head, offset: 0.03 };
head.add(skull);
raycastTargets.push(skull);

for (const s of [-1, 1]) {
  const ear = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 16), skinMat);
  ear.scale.set(0.6, 1, 0.8);
  ear.position.set(s * 1.27, 0, -0.05);
  head.add(ear);
}

// Eyes
const eyes = [];
const whiteMat = mat(0xffffff, { roughness: 0.2 });
const pupilMat = mat(0x2a1a14, { roughness: 0.15 });
for (const s of [-1, 1]) {
  const eye = new THREE.Group();
  eye.position.set(s * 0.43, 0.2, 1.0);
  const w = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), whiteMat);
  const pupil = new THREE.Group();
  const p = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 14), pupilMat);
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  shine.position.set(0.04, 0.05, 0.11);
  pupil.add(p, shine);
  pupil.position.set(0, 0, 0.12);
  eye.add(w, pupil);
  eye.userData.pupil = pupil;
  head.add(eye);
  eyes.push(eye);
  raycastTargets.push(w, p);
}

// Nose
const nose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), skinMat);
nose.position.set(0, -0.08, 1.17);
nose.userData = { dirtable: 'face', anchor: head, offset: 0.03 };
head.add(nose);
raycastTargets.push(nose);

// Cheeks
const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff7f8e, transparent: true, opacity: 0.45, roughness: 0.9, depthWrite: false });
const cheeks = [];
for (const s of [-1, 1]) {
  const c = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), cheekMat);
  c.position.set(s * 0.74, -0.2, 0.99);
  c.rotation.y = s * 0.62;
  head.add(c);
  cheeks.push(c);
}

// Mouths
const lipMat = mat(0xb8404f, { roughness: 0.5 });
const smile = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 12, 32, Math.PI), lipMat);
smile.rotation.set(0.35, 0, Math.PI);
smile.position.set(0, -0.3, 1.17);
const frown = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 12, 32, Math.PI), lipMat);
frown.rotation.set(0.35, 0, 0);
frown.position.set(0, -0.56, 1.1);
const mouthO = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 16), mat(0x7a2030, { roughness: 0.4 }));
mouthO.scale.set(1, 0.85, 0.35);
mouthO.position.set(0, -0.42, 1.12);
mouthO.rotation.x = 0.35;
head.add(smile, frown, mouthO);
raycastTargets.push(smile, frown, mouthO);
function setMouth(kind) {
  smile.visible = kind === 'smile';
  frown.visible = kind === 'frown';
  mouthO.visible = kind === 'open';
}
setMouth('smile');

// Santa hat
const hat = new THREE.Group();
hat.position.set(0, 0.95, -0.05);
hat.rotation.z = -0.22;
const hatRed = mat(0xd42a37, { roughness: 0.9 });
const hatWhite = mat(0xffffff, { roughness: 1 });
const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 40, 1, true), hatRed);
cone.position.y = 0.8;
const brim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.19, 16, 48), hatWhite);
brim.rotation.x = Math.PI / 2;
brim.position.y = 0.08;
const pom = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), hatWhite);
pom.position.y = 1.6;
hat.add(cone, brim, pom);
head.add(hat);
raycastTargets.push(cone, brim, pom);

// Hands + arms
const hands = [];
const fingerGeo = new THREE.CapsuleGeometry(0.085, 0.16, 6, 12);
function makeHand(side) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), skinMat);
  palm.scale.set(1, 1.08, 0.6);
  palm.userData = { dirtable: 'hand', anchor: g, offset: 0.04 };
  g.add(palm);
  raycastTargets.push(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, skinMat);
    const k = i - 1.5;
    f.position.set(k * 0.165, 0.43 - Math.abs(k) * 0.05, -0.02);
    f.rotation.z = -k * 0.16;
    g.add(f);
    raycastTargets.push(f);
  }
  const thumb = new THREE.Mesh(fingerGeo, skinMat);
  thumb.position.set(-side * 0.36, 0.05, 0.02);
  thumb.rotation.z = side * 0.9;
  g.add(thumb);
  raycastTargets.push(thumb);
  const base = new THREE.Vector3(side * 1.78, -0.95, 1.05);
  g.position.copy(base);
  g.rotation.z = -side * 0.15;
  g.userData = { base, offset: new THREE.Vector3(), side, palm };
  baby.add(g);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1, 20), mat(0xc62f3a, { roughness: 0.85 }));
  arm.userData.shoulder = new THREE.Vector3(side * 0.95, -1.15, 0.1);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 24), hatWhite);
  baby.add(arm, cuff);
  g.userData.arm = arm;
  g.userData.cuff = cuff;
  hands.push(g);
  return g;
}
makeHand(-1);
makeHand(1);

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function updateArms() {
  for (const h of hands) {
    const { arm, cuff } = h.userData;
    const sh = arm.userData.shoulder;
    _w.set(0, -0.36, -0.05).applyEuler(h.rotation).add(h.position); // wrist
    _v.subVectors(_w, sh);
    const len = _v.length();
    arm.position.copy(sh).addScaledVector(_v, 0.5);
    arm.scale.set(1, len, 1);
    arm.quaternion.setFromUnitVectors(_up, _v.normalize());
    cuff.position.copy(_w);
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v);
  }
}

// High-chair tray, bowl and spoon
const tray = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 2.3), mat(0xf3e6d3, { roughness: 0.5 }));
tray.position.set(0, -2.0, 0.85);
scene.add(tray);
const trayRim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.12), mat(0x2f7d4f, { roughness: 0.6 }));
trayRim.position.set(0, -1.9, 1.98);
scene.add(trayRim);

const bowl = new THREE.Group();
const bowlShell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  mat(0x3aa0d8, { side: THREE.DoubleSide, roughness: 0.3 }));
const bowlFood = new THREE.Mesh(new THREE.CircleGeometry(0.44, 32), mat(0xf08a24, { roughness: 0.35 }));
bowlFood.rotation.x = -Math.PI / 2;
bowlFood.position.y = -0.1;
bowl.add(bowlShell, bowlFood);
bowl.scale.set(1, 0.7, 1);
bowl.position.set(0.25, -1.55, 1.45);
scene.add(bowl);

const spoon = new THREE.Group();
const silver = mat(0xdfe5ec, { metalness: 0.9, roughness: 0.25 });
const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12), silver);
spoonBowl.scale.set(1, 0.35, 0.75);
const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 10), silver);
handle.rotation.z = Math.PI / 2 - 0.25;
handle.position.set(0.95, 0.22, 0);
const spoonFood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat(0xf08a24, { roughness: 0.35 }));
spoonFood.scale.set(1, 0.55, 0.8);
spoonFood.position.y = 0.06;
spoon.add(spoonBowl, handle, spoonFood);
const SPOON_HOME = new THREE.Vector3(4.6, -0.6, 1.6);
spoon.position.copy(SPOON_HOME);
scene.add(spoon);

/* ---------------- Cloth (follows the pointer) ---------------- */
const CLOTH_Z = 1.95;
const clothTex = canvasTex(128, (g, s) => {
  const n = 8, c = s / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#7cc7f2' : '#ffffff';
    g.fillRect(x * c, y * c, c, c);
  }
  g.strokeStyle = '#3a8fcf';
  g.lineWidth = 10;
  g.strokeRect(5, 5, s - 10, s - 10);
});
const cloth = new THREE.Group();
const clothMesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.06), [
  mat(0x7cc7f2), mat(0x7cc7f2), mat(0x7cc7f2), mat(0x7cc7f2),
  new THREE.MeshStandardMaterial({ map: clothTex, roughness: 1 }), mat(0x7cc7f2),
]);
clothMesh.rotation.set(-0.15, 0.1, 0.12);
cloth.add(clothMesh);
cloth.visible = false;
scene.add(cloth);

/* ---------------- Tweens ---------------- */
const tweens = [];
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
function tween(duration, onUpdate, ease = easeInOut) {
  return new Promise((res) => tweens.push({ t: 0, duration, onUpdate, ease, res }));
}
const wait = (s) => tween(s, () => {});
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(tw.t / tw.duration, 1);
    tw.onUpdate(tw.ease(k));
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}

/* ---------------- Particles ---------------- */
const particles = [];
const sphereGeo = new THREE.SphereGeometry(1, 10, 8);
const starShape = new THREE.Shape();
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
  const r = i % 2 ? 0.35 : 1;
  const fn = i ? 'lineTo' : 'moveTo';
  starShape[fn](Math.cos(a) * r, Math.sin(a) * r);
}
const starGeo = new THREE.ShapeGeometry(starShape);
const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.9);
heartShape.bezierCurveTo(-1.2, -0.1, -0.9, 0.9, 0, 0.35);
heartShape.bezierCurveTo(0.9, 0.9, 1.2, -0.1, 0, -0.9);
const heartGeo = new THREE.ShapeGeometry(heartShape);
const confettiGeo = new THREE.PlaneGeometry(1, 0.6);

function emit(geo, material, pos, scale, { vel, life = 1, gravity = -6, spin = 0, opacity = 1 }) {
  const m = new THREE.Mesh(geo, material);
  m.position.copy(pos);
  m.scale.setScalar(scale);
  m.rotation.z = rand(0, 6.28);
  scene.add(m);
  particles.push({ m, vel, life, max: life, gravity, spin, opacity });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vel.y += p.gravity * dt;
    p.m.position.addScaledVector(p.vel, dt);
    p.m.rotation.z += p.spin * dt;
    p.m.rotation.x += p.spin * 0.5 * dt;
    p.m.material.opacity = Math.max(0, Math.min(1, p.life / (p.max * 0.4))) * p.opacity;
    if (p.life <= 0) {
      scene.remove(p.m);
      p.m.material.dispose();
      particles.splice(i, 1);
    }
  }
}
function splash(pos, color, n = 10) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color, transparent: true, roughness: 0.4 }), pos, rand(0.03, 0.07), {
      vel: new THREE.Vector3(rand(-2, 2), rand(0.5, 3), rand(0.5, 2.5)), life: rand(0.5, 0.9), gravity: -9,
    });
  }
}
function sparkle(pos, n = 8) {
  for (let i = 0; i < n; i++) {
    emit(starGeo, new THREE.MeshBasicMaterial({ color: pick([0xfff27a, 0xffffff, 0xffd23f]), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
      pos, rand(0.06, 0.13), { vel: new THREE.Vector3(rand(-1.6, 1.6), rand(-0.5, 2), rand(0, 1.5)), life: rand(0.6, 1), gravity: -1.5, spin: rand(-6, 6) });
  }
}
function bubbles(pos, n = 2) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color: 0xeaf7ff, transparent: true, roughness: 0.05, metalness: 0.1, depthWrite: false }),
      pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.25, 0.25), 0.1)), rand(0.03, 0.09),
      { vel: new THREE.Vector3(rand(-0.3, 0.3), rand(0.4, 1.2), rand(0, 0.3)), life: rand(0.7, 1.3), gravity: 0.3, opacity: 0.55 });
  }
}
function hearts(n = 14) {
  for (let i = 0; i < n; i++) {
    emit(heartGeo, new THREE.MeshBasicMaterial({ color: pick([0xff4d6d, 0xff8fa3, 0xffffff]), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
      new THREE.Vector3(rand(-1.5, 1.5), rand(-0.5, 1), 1.6), rand(0.12, 0.22),
      { vel: new THREE.Vector3(rand(-1.5, 1.5), rand(1.5, 3.5), rand(0, 1)), life: rand(1.4, 2.2), gravity: -0.8, spin: rand(-1, 1) });
  }
}
function confetti(n = 6) {
  for (let i = 0; i < n; i++) {
    emit(confettiGeo, new THREE.MeshBasicMaterial({ color: pick([0xff4455, 0xffd23f, 0x3fd2ff, 0x5dff7a, 0xffffff]), transparent: true, side: THREE.DoubleSide }),
      new THREE.Vector3(rand(-5, 5), 4.5, rand(-1, 2)), rand(0.08, 0.14),
      { vel: new THREE.Vector3(rand(-0.6, 0.6), rand(-1.5, -0.5), 0), life: 4, gravity: -0.4, spin: rand(-6, 6) });
  }
}

/* ---------------- Dirt (decals) ---------------- */
const dirt = [];
const raycaster = new THREE.Raycaster();
const _nm = new THREE.Matrix3();

function spawnDirt(region, food = pick(FOODS)) {
  scene.updateMatrixWorld(true);
  for (let attempt = 0; attempt < 40; attempt++) {
    let target;
    if (region === 'face') {
      // mostly around the mouth/chin, sometimes cheeks and nose
      const p = new THREE.Vector3(rand(-0.85, 0.85), rand(-0.85, 0.05), 1.2);
      if (Math.random() < 0.25) p.set(rand(-0.9, 0.9), rand(-0.3, 0.45), 1.2);
      target = head.localToWorld(p);
    } else {
      const h = region === 'left' ? hands[0] : region === 'right' ? hands[1] : pick(hands);
      target = h.localToWorld(new THREE.Vector3(rand(-0.22, 0.22), rand(-0.25, 0.2), 0.3));
    }
    const dir = target.clone().sub(camera.position).normalize();
    raycaster.set(camera.position, dir);
    const hit = raycaster.intersectObjects(raycastTargets, false).find((h) => h.object.visible);
    if (!hit || !hit.object.userData.dirtable) continue;
    const want = region === 'face' ? 'face' : 'hand';
    if (hit.object.userData.dirtable !== want) continue;

    const { anchor, offset } = hit.object.userData;
    _nm.getNormalMatrix(hit.object.matrixWorld);
    const n = hit.face.normal.clone().applyMatrix3(_nm).normalize();
    const size = want === 'face' ? rand(0.24, 0.4) : rand(0.2, 0.3);
    const material = new THREE.MeshStandardMaterial({
      map: pick(BLOB_TEXTURES), color: food.color, transparent: true, roughness: 0.3,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
    d.position.copy(hit.point).addScaledVector(n, offset + dirt.length * 0.0006);
    d.lookAt(hit.point.clone().addScaledVector(n, 2));
    d.rotateZ(rand(0, Math.PI * 2));
    d.renderOrder = 2;
    anchor.attach(d);
    d.userData = { health: 1, food, baseScale: 1, grow: 0 };
    d.scale.setScalar(0.01);
    dirt.push(d);
    tween(0.25, (k) => d.scale.setScalar(Math.max(0.01, k) * (0.6 + 0.4 * d.userData.health)), easeOutBack);
    return d;
  }
  return null;
}
function clearAllDirt() {
  for (const d of dirt) { d.parent.remove(d); d.geometry.dispose(); d.material.dispose(); }
  dirt.length = 0;
}

/* ---------------- Audio (tiny synth) ---------------- */
let actx = null, muted = false;
function initAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
}
function tone(freq, dur = 0.15, { type = 'sine', vol = 0.12, slide = 0, delay = 0 } = {}) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(actx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
function noise(dur = 0.2, vol = 0.25, freq = 900) {
  if (!actx || muted) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const f = actx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = actx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(actx.destination);
  src.start();
}
const sfx = {
  splat: () => { noise(0.18, 0.35, 700); tone(180, 0.12, { type: 'sine', vol: 0.12, slide: 0.5 }); },
  nom: () => { tone(320, 0.08, { type: 'triangle' }); tone(260, 0.1, { type: 'triangle', delay: 0.1 }); },
  pop: () => { tone(880, 0.12, { type: 'sine', vol: 0.1, slide: 1.8 }); },
  squeak: () => tone(rand(1300, 1700), 0.05, { type: 'triangle', vol: 0.025 }),
  giggle: () => [700, 860, 760, 940].forEach((f, i) => tone(f, 0.09, { type: 'sine', vol: 0.07, delay: i * 0.09, slide: 1.15 })),
  raspberry: () => { tone(90, 0.35, { type: 'sawtooth', vol: 0.06, slide: 1.3 }); noise(0.3, 0.12, 400); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.1, delay: i * 0.11 })),
  jingle: () => {
    const E = 659, G = 784, C = 523, D = 587;
    const notes = [E, E, E, 0, E, E, E, 0, E, G, C, D, E];
    const lens = [0.18, 0.18, 0.36, 0.1, 0.18, 0.18, 0.36, 0.1, 0.18, 0.18, 0.27, 0.09, 0.6];
    let t = 0;
    notes.forEach((f, i) => { if (f) tone(f, lens[i] * 1.1, { type: 'triangle', vol: 0.1, delay: t }); t += lens[i]; });
  },
};

/* ---------------- UI helpers ---------------- */
const ui = {
  hud: $('#hud'), meal: $('#meal'), bar: $('#bar-fill'), hint: $('#hint'), toast: $('#toast'),
  intro: $('#intro'), prize: $('#prize'), mute: $('#mute'), lightbox: $('#lightbox'),
};
let toastTimer;
function toast(text, ms = 1400) {
  ui.toast.textContent = text;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
}
ui.mute.addEventListener('click', (e) => {
  e.stopPropagation();
  muted = !muted;
  ui.mute.textContent = muted ? '🔇' : '🔊';
});

/* ---------------- Pointer ---------------- */
const pointer = { ndc: new THREE.Vector2(0, 0), px: new THREE.Vector2(), prev: null, active: false, type: 'mouse' };
function setPointer(e) {
  pointer.px.set(e.clientX, e.clientY);
  pointer.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  pointer.type = e.pointerType;
}
canvas.addEventListener('pointerdown', (e) => {
  setPointer(e);
  pointer.active = true;
  pointer.prev = pointer.px.clone();
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  setPointer(e);
  if (e.pointerType === 'mouse') pointer.active = true;
});
const pointerEnd = (e) => {
  if (e.pointerType !== 'mouse' || e.type === 'pointerleave') { pointer.active = false; pointer.prev = null; }
};
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('pointerleave', pointerEnd);

/* ---------------- Game state ---------------- */
const MEALS = [
  { bites: 3, perBite: 3, slaps: 0, mischief: 0, intro: 'Prima pappa: carote! 🥕' },
  { bites: 3, perBite: 3, slaps: 2, mischief: 0, intro: 'Seconda pappa… con le manine! 🙌' },
  { bites: 4, perBite: 3, slaps: 2, mischief: 3, intro: 'Ultima pappa: il dolce! 🍫' },
];
let state = 'intro';
let mealIndex = 0;
let mealTotal = 0;      // dirt spawned this meal
let mealCleaned = 0;
let mischiefLeft = 0;
let mischiefTimer = 0;
let wiggle = 0;
let squeakTimer = 0;
let giggleCooldown = 0;

function updateHud() {
  ui.meal.textContent = `Pappa ${mealIndex + 1}/${MEALS.length}`;
  const pct = mealTotal ? (mealCleaned / mealTotal) * 100 : 0;
  ui.bar.style.width = `${pct}%`;
}
function addDirt(region, food) {
  const d = spawnDirt(region, food);
  if (d) { mealTotal++; updateHud(); }
  return d;
}

const spoonPath = (from, to, k, lift = 0.8) => {
  const p = from.clone().lerp(to, k);
  p.y += Math.sin(k * Math.PI) * lift;
  return p;
};

async function feedBite(food, perBite) {
  spoonFood.material.color.setHex(food.color);
  bowlFood.material.color.setHex(food.color);
  const bowlPos = new THREE.Vector3(0.45, -1.4, 1.45);
  const mouthPos = new THREE.Vector3(0.18, 0.15, 1.75);
  const from = spoon.position.clone();
  spoonFood.visible = false;
  await tween(0.55, (k) => spoon.position.copy(spoonPath(from, bowlPos, k, 0.3)));
  spoonFood.visible = true;
  await tween(0.2, (k) => { spoon.position.y = bowlPos.y - Math.sin(k * Math.PI) * 0.15; });
  setMouth('open');
  await tween(0.7, (k) => spoon.position.copy(spoonPath(bowlPos, mouthPos, k, 0.4)));
  // NOM!
  spoonFood.visible = false;
  setMouth('frown');
  sfx.nom();
  sfx.splat();
  wiggle = 0.12;
  head.updateMatrixWorld();
  splash(head.localToWorld(new THREE.Vector3(0, -0.45, 1.3)), food.color, 14);
  for (let i = 0; i < perBite; i++) addDirt('face', Math.random() < 0.75 ? food : pick(FOODS));
  await tween(0.45, (k) => spoon.position.copy(spoonPath(mouthPos, bowlPos, k, 0.3)));
}

async function slap() {
  // both hands smash the bowl/tray, then get messy
  await tween(0.22, (k) => hands.forEach((h) => h.userData.offset.set(0, k * 0.45, 0)));
  await tween(0.16, (k) => hands.forEach((h) => h.userData.offset.set(0, 0.45 - k * 0.95, 0.15 * k)), (k) => k * k);
  sfx.splat();
  wiggle = 0.1;
  for (const h of hands) {
    const food = pick(FOODS);
    splash(h.position.clone().add(new THREE.Vector3(0, -0.3, 0.3)), food.color, 12);
    addDirt(h === hands[0] ? 'left' : 'right', food);
    addDirt(h === hands[0] ? 'left' : 'right', food);
  }
  await tween(0.35, (k) => hands.forEach((h) => h.userData.offset.set(0, -0.5 * (1 - k), 0.15 * (1 - k))));
}

async function playMeal() {
  state = 'feeding';
  const meal = MEALS[mealIndex];
  mealTotal = 0;
  mealCleaned = 0;
  updateHud();
  ui.hint.textContent = 'È ora della pappa… 🥄';
  toast(meal.intro, 1600);
  await wait(0.9);
  const mainFood = mealIndex === 2 ? FOODS[2] : mealIndex === 0 ? FOODS[0] : pick(FOODS);
  for (let b = 0; b < meal.bites; b++) {
    const food = b === meal.bites - 1 && mealIndex === 1 ? FOODS[1] : mainFood;
    await feedBite(food, meal.perBite);
  }
  const from = spoon.position.clone();
  tween(0.6, (k) => spoon.position.copy(spoonPath(from, SPOON_HOME, k, 0.2)));
  for (let s = 0; s < meal.slaps; s++) await slap();
  setMouth('frown');
  mischiefLeft = meal.mischief;
  mischiefTimer = rand(4, 6);
  state = 'cleaning';
  ui.hint.textContent = 'Strofina il panno sulle macchie! 🧽';
}

async function mealDone() {
  state = 'celebrate';
  setMouth('smile');
  sfx.win();
  setTimeout(() => sfx.giggle(), 450);
  hearts(18);
  sparkle(head.localToWorld(new THREE.Vector3(0, 0, 1.3)), 16);
  toast(pick(['Pulitissima! ✨', 'Che profumino! 🌸', 'Bravissima! 💖']), 1600);
  ui.hint.textContent = '';
  wiggle = 0.15;
  await wait(2.0);
  mealIndex++;
  if (mealIndex < MEALS.length) {
    playMeal();
  } else {
    win();
  }
}

async function win() {
  state = 'prize';
  ui.hint.textContent = '';
  sfx.jingle();
  toast('Buon Natale! 🎄', 1800);
  hearts(30);
  await wait(1.8);
  ui.hud.classList.add('hidden');
  ui.prize.classList.remove('hidden');
}

function startGame() {
  initAudio();
  clearAllDirt();
  mealIndex = 0;
  ui.intro.classList.add('hidden');
  ui.prize.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  resetPrize();
  setMouth('smile');
  playMeal();
}
$('#start').addEventListener('click', startGame);
$('#again').addEventListener('click', startGame);

/* ---------------- Prize reveal ---------------- */
function resetPrize() {
  document.querySelectorAll('.slot').forEach((slot, i) => {
    slot.innerHTML = `<button class="gift"><span class="box">🎁</span><span>Apri il regalo n°${i + 1}</span></button>`;
  });
  $('#prize-note').classList.add('hidden');
  $('#again').classList.add('hidden');
}
document.querySelector('.gifts').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot');
  if (!slot) return;
  const gift = e.target.closest('.gift');
  if (gift) {
    initAudio();
    sfx.win();
    const img = document.createElement('img');
    img.className = 'voucher';
    img.src = slot.dataset.src;
    img.alt = slot.dataset.alt;
    slot.innerHTML = '';
    slot.appendChild(img);
    hearts(16);
    if (!document.querySelector('.gift')) {
      $('#prize-note').classList.remove('hidden');
      $('#again').classList.remove('hidden');
      sfx.jingle();
    }
    return;
  }
  const img = e.target.closest('.voucher');
  if (img) {
    ui.lightbox.querySelector('img').src = img.src;
    ui.lightbox.querySelector('img').alt = img.alt;
    ui.lightbox.classList.remove('hidden');
  }
});
ui.lightbox.addEventListener('click', () => ui.lightbox.classList.add('hidden'));

/* ---------------- Cleaning logic ---------------- */
const clothPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -CLOTH_Z);
const clothTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const _proj = new THREE.Vector3();

function pxPerUnit() {
  const d = camera.position.distanceTo(LOOK) - (CLOTH_Z - LOOK.z);
  return window.innerHeight / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}

function wipe(dt) {
  if (!pointer.active || !pointer.prev) { if (pointer.active) pointer.prev = pointer.px.clone(); return; }
  const move = pointer.px.distanceTo(pointer.prev);
  pointer.prev.copy(pointer.px);
  if (state !== 'cleaning' || move < 0.5) return;
  const ppu = pxPerUnit();
  const radius = 0.42 * ppu;
  const amount = (move / ppu) / 1.1;
  let touched = false;
  for (let i = dirt.length - 1; i >= 0; i--) {
    const d = dirt[i];
    d.getWorldPosition(_proj).project(camera);
    const sx = (_proj.x + 1) / 2 * window.innerWidth;
    const sy = (1 - _proj.y) / 2 * window.innerHeight;
    const dist = Math.hypot(sx - pointer.px.x, sy - pointer.px.y);
    if (dist > radius) continue;
    touched = true;
    const u = d.userData;
    u.health -= amount * (1 - 0.5 * dist / radius);
    d.material.opacity = 0.15 + 0.85 * Math.max(0, u.health);
    d.scale.setScalar(0.55 + 0.45 * Math.max(0, u.health));
    if (u.health <= 0) {
      const wp = d.getWorldPosition(new THREE.Vector3());
      d.parent.remove(d);
      d.geometry.dispose();
      d.material.dispose();
      dirt.splice(i, 1);
      sparkle(wp, 7);
      sfx.pop();
      mealCleaned++;
      updateHud();
    }
  }
  if (touched) {
    bubbles(cloth.position, 2);
    squeakTimer -= dt;
    if (squeakTimer <= 0) { sfx.squeak(); squeakTimer = 0.09; }
    wiggle = Math.max(wiggle, 0.05);
    if (giggleCooldown <= 0 && Math.random() < 0.02) { sfx.giggle(); giggleCooldown = 2.5; }
    clothMesh.rotation.z = 0.12 + Math.sin(performance.now() / 50) * 0.12;
  }
  if (dirt.length === 0 && mischiefLeft >= 0) {
    mischiefLeft = 0;
    mealDone();
  }
}

async function mischief() {
  // the baby blows a raspberry and messes up her face again
  setMouth('open');
  sfx.raspberry();
  wiggle = 0.14;
  const food = FOODS[2];
  head.updateMatrixWorld();
  splash(head.localToWorld(new THREE.Vector3(0, -0.45, 1.3)), food.color, 16);
  addDirt('face', food);
  toast('Pfffff! 😝', 900);
  await wait(0.5);
  if (state === 'cleaning') setMouth(mealCleaned / Math.max(1, mealTotal) > 0.5 ? 'smile' : 'frown');
}

/* ---------------- Resize / camera fit ---------------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needHalfH = 2.75, needHalfW = 2.95;
  const d = Math.max(needHalfH / t, needHalfW / (t * camera.aspect));
  camera.position.set(0, LOOK.y + 0.2, LOOK.z + d);
  camera.lookAt(LOOK);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ---------------- Main loop ---------------- */
let last = performance.now();
let blinkTimer = 2;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  updateTweens(dt);
  updateParticles(dt);

  // snow
  const pos = snowGeo.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) {
    pos[i * 3 + 1] -= dt * (0.4 + (i % 7) * 0.08);
    pos[i * 3] += Math.sin(t + i) * dt * 0.15;
    if (pos[i * 3 + 1] < -8) pos[i * 3 + 1] = 8;
  }
  snowGeo.attributes.position.needsUpdate = true;
  for (const l of lights) l.material.emissiveIntensity = 0.6 + 0.6 * Math.sin(t * 2.5 + l.userData.phase);

  // baby idle motion
  wiggle *= Math.pow(0.04, dt);
  giggleCooldown -= dt;
  head.rotation.z = Math.sin(t * 1.3) * 0.05 + Math.sin(t * 24) * wiggle;
  head.rotation.x = Math.sin(t * 0.9) * 0.03;
  baby.position.y = Math.sin(t * 2) * 0.03;
  for (const h of hands) {
    const { base, offset, side } = h.userData;
    h.position.set(
      base.x + offset.x,
      base.y + offset.y + Math.sin(t * 3 + side) * 0.06,
      base.z + offset.z,
    );
    h.rotation.z = -side * 0.15 + Math.sin(t * 2.4 + side * 2) * 0.08;
  }
  updateArms();

  // blink
  blinkTimer -= dt;
  const blink = blinkTimer < 0.12 ? 0.1 : 1;
  if (blinkTimer < 0) blinkTimer = rand(2, 4.5);
  eyes.forEach((e) => (e.scale.y = blink));

  // cloth & eyes follow the pointer
  raycaster.setFromCamera(pointer.ndc, camera);
  if (raycaster.ray.intersectPlane(clothPlane, clothTarget)) {
    cloth.position.lerp(clothTarget, 0.5);
  }
  const showCloth = pointer.active && (state === 'cleaning' || state === 'celebrate' || state === 'feeding');
  cloth.visible = showCloth;
  lookTarget.copy(pointer.active ? cloth.position : new THREE.Vector3(spoon.position.x, spoon.position.y, 3));
  for (const e of eyes) {
    const pupil = e.userData.pupil;
    const local = e.worldToLocal(lookTarget.clone()).normalize();
    pupil.position.lerp(local.multiplyScalar(0.12), 0.25);
  }

  if (state === 'cleaning') {
    wipe(dt);
    if (state === 'cleaning') {
      const remaining = dirt.length / Math.max(1, mealTotal);
      if (!mouthO.visible) setMouth(remaining < 0.5 ? 'smile' : 'frown');
      if (mischiefLeft > 0) {
        mischiefTimer -= dt;
        if (mischiefTimer <= 0 && dirt.length > 0) {
          mischiefLeft--;
          mischiefTimer = rand(5, 8);
          mischief();
        }
      }
    }
  } else {
    pointer.prev = pointer.active ? pointer.px.clone() : null;
  }

  if (state === 'prize' && Math.random() < 0.5) confetti(1);

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Debug hook for automated checks
window.__game = { get state() { return state; }, get dirt() { return dirt.length; }, startGame, win };
