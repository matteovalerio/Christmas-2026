import * as THREE from 'three';

export { THREE };

/* ---------------- Small helpers ---------------- */
export const $ = (s) => document.querySelector(s);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const now = () => performance.now() / 1000;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function isShown(o) {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

/* ---------------- Motion: springs and organic noise ---------------- */
const STEP = 1 / 120;
/** Damped spring. freq = oscillations per second, zeta = damping (1 = no overshoot, 0.4 = bouncy). */
export class Spring {
  constructor(value = 0, freq = 3, zeta = 0.6) {
    this.x = value; this.target = value; this.v = 0; this.freq = freq; this.zeta = zeta;
  }
  set(v) { this.x = this.target = v; this.v = 0; return this; }
  kick(v) { this.v += v; }
  update(dt) {
    const w = this.freq * Math.PI * 2, n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (this.target - this.x) - 2 * this.zeta * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
/** The same, on a vector */
export class Spring3 {
  constructor(value = V(), freq = 3, zeta = 0.6) {
    this.x = value.clone(); this.target = value.clone(); this.v = V(); this.freq = freq; this.zeta = zeta;
  }
  set(v) { this.x.copy(v); this.target.copy(v); this.v.set(0, 0, 0); return this; }
  update(dt) {
    const w = this.freq * Math.PI * 2, n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n;
    for (let i = 0; i < n; i++) for (const a of ['x', 'y', 'z']) {
      this.v[a] += (w * w * (this.target[a] - this.x[a]) - 2 * this.zeta * w * this.v[a]) * h;
      this.x[a] += this.v[a] * h;
    }
    return this.x;
  }
}
const hash1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Smooth 1D noise in [-1, 1]: idle motion that never visibly repeats, unlike a sine */
export function drift(t, seed = 0) {
  const i = Math.floor(t), f = t - i, k = f * f * f * (f * (f * 6 - 15) + 10);
  return lerp(hash1(i + seed * 57.3), hash1(i + 1 + seed * 57.3), k) * 2 - 1;
}

/* ---------------- Renderer / scene / camera ---------------- */
export const canvas = $('#scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 160);

/** Image based light: a small photo studio (soft boxes on a gradient) baked into an environment map */
function studio(top, bottom, boxes) {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(20, 32, 16);
  const c = new Float32Array(geo.attributes.position.count * 3);
  const a = new THREE.Color(top), b = new THREE.Color(bottom), m = new THREE.Color();
  for (let i = 0; i < c.length / 3; i++) {
    m.lerpColors(b, a, smooth(-14, 14, geo.attributes.position.getY(i)));
    m.toArray(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, color, power] of boxes) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    q.position.set(x, y, z);
    q.lookAt(0, 0, 0);
    s.add(q);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return tex;
}
const ENV_DAY = studio(0xe9dccb, 0x6b4a45, [[6, 8, 8, 7, 7, 0xfff3df, 6], [-9, 4, 4, 5, 8, 0xcfe2ff, 2.2], [0, 5, -10, 14, 4, 0xffd9a8, 1.6]]);
const ENV_NIGHT = studio(0x3a4a7c, 0x1b1c38, [[-7, 7, 6, 6, 6, 0xffcf95, 3.4], [9, 6, 3, 5, 8, 0x8fb0ff, 3], [0, 4, -10, 14, 4, 0x6f7fd0, 1]]);

const hemi = new THREE.HemisphereLight(0xfff4e6, 0x6a4a5a, 0.6);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.radius = 5;
keyLight.shadow.bias = -0.0006;
keyLight.shadow.normalBias = 0.035;
Object.assign(keyLight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
const rimLight = new THREE.DirectionalLight(0x9fc8ff, 1.2);
const warmLight = new THREE.PointLight(0xffb066, 0, 24, 1.6);
scene.add(hemi, keyLight, keyLight.target, rimLight, warmLight);

const LIGHTS = {
  day: { env: ENV_DAY, envI: 0.62, hemi: [0xfff1e0, 0x8a5a4c, 0.55], key: [0xfff0d9, 2.7, 4.5, 7.5, 9], rim: [0xffd2a0, 1.1, -6, 4, -4], warm: [0xffb066, 0, 0, 0, 0], size: 8 },
  table: { env: ENV_DAY, envI: 0.66, hemi: [0xfff4e8, 0xa07a68, 0.5], key: [0xfff1dd, 2.6, -5, 6, 10], rim: [0xbfd8ff, 0.8, 6, 3, 2], warm: [0xffb066, 0, 0, 0, 0], size: 8 },
  night: { env: ENV_NIGHT, envI: 0.6, hemi: [0x8fa4e8, 0x2b2340, 0.55], key: [0xffd3a0, 1.75, -5, 6.5, 8], rim: [0x8fb4ff, 2.4, 6, 5, -4], warm: [0xffa552, 26, -4.6, 0.6, 0.4], size: 8 },
  outdoor: { env: ENV_NIGHT, envI: 0.75, hemi: [0xa9bcff, 0x6a6c9c, 0.9], key: [0xbfd0ff, 1.5, 6, 9, 9], rim: [0xffc890, 0.5, -6, 2, 5], warm: [0xffb46a, 16, 0, 0.2, 5], size: 9 },
};
export const lighting = {
  set(name) {
    const l = LIGHTS[name];
    scene.environment = l.env;
    scene.environmentIntensity = l.envI;
    hemi.color.set(l.hemi[0]); hemi.groundColor.set(l.hemi[1]); hemi.intensity = l.hemi[2];
    keyLight.color.set(l.key[0]); keyLight.intensity = l.key[1]; keyLight.position.set(l.key[2], l.key[3], l.key[4]);
    rimLight.color.set(l.rim[0]); rimLight.intensity = l.rim[1]; rimLight.position.set(l.rim[2], l.rim[3], l.rim[4]);
    warmLight.color.set(l.warm[0]); warmLight.intensity = l.warm[1]; warmLight.position.set(l.warm[2], l.warm[3], l.warm[4]);
    const c = keyLight.shadow.camera;
    c.left = c.bottom = -l.size; c.right = c.top = l.size;
    c.updateProjectionMatrix();
    document.body.classList.toggle('night', name === 'night');
  },
};
lighting.set('outdoor');

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

export function canvasTex(size, draw, height = size, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  draw(c.getContext('2d'), size, height);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 4;
  return t;
}

/* ---------------- Framing (keeps the subject on screen at any aspect) ---------------- */
export const framing = { look: V(0, -0.15, 0.4), halfW: 2.95, halfH: 2.75, elev: 0.03 };
const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
/** Camera operator: gentle hand-held drift, push-ins and impact shakes on top of the framing */
export const cam = {
  zoom: new Spring(0, 0.55, 0.9),
  shake: 0,
  focus: new Spring3(V(), 0.55, 0.9),
  /** push in by k (0.1 = 10% closer), optionally leaning towards an offset */
  push(k = 0, x = 0, y = 0) { this.zoom.target = k; this.focus.target.set(x, y, 0); },
  reset() { this.zoom.set(0); this.focus.set(V()); this.shake = 0; },
};
let camT = 0;
export function applyCamera() {
  const t = tanHalf();
  const d = Math.max(framing.halfH / t, framing.halfW / (t * camera.aspect)) * (1 - cam.zoom.x);
  const s = cam.shake * cam.shake;
  const lx = framing.look.x + cam.focus.x.x, ly = framing.look.y + cam.focus.x.y, lz = framing.look.z;
  const e = framing.elev;
  camera.position.set(
    lx + drift(camT * 0.21, 1) * 0.16 + drift(camT * 17, 3) * s * 0.22,
    ly + Math.sin(e) * d + drift(camT * 0.17, 2) * 0.1 + drift(camT * 19, 4) * s * 0.22,
    lz + Math.cos(e) * d,
  );
  camera.lookAt(lx + drift(camT * 15, 5) * s * 0.06, ly + drift(camT * 16, 6) * s * 0.06, lz);
  camera.updateMatrixWorld();
}
export function setFraming(f, duration = 0, ease = easeInOutCubic) {
  const e1 = f.elev ?? 0.03;
  if (!duration) {
    framing.look.copy(f.look);
    framing.halfW = f.halfW;
    framing.halfH = f.halfH;
    framing.elev = e1;
    cam.reset();
    applyCamera();
    return Promise.resolve();
  }
  const l0 = framing.look.clone(), w0 = framing.halfW, h0 = framing.halfH, e0 = framing.elev;
  return tween(duration, (k) => {
    framing.look.lerpVectors(l0, f.look, k);
    framing.halfW = w0 + (f.halfW - w0) * k;
    framing.halfH = h0 + (f.halfH - h0) * k;
    framing.elev = e0 + (e1 - e0) * k;
  }, ease);
}
/** pixels per world unit for things lying on the plane z = z */
export function pxPerUnit(z) {
  return window.innerHeight / (2 * Math.max(0.5, camera.position.z - z) * tanHalf());
}

/* ---------------- Tweens ---------------- */
const tweens = [];
export const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
export const easeInOutCubic = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
export const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
export const easeInBack = (k) => { const c = 1.5; return (c + 1) * k * k * k - c * k * k; };
export const easeIn = (k) => k * k;
export const linear = (k) => k;
export function tween(duration, onUpdate, ease = easeInOut) {
  return new Promise((res) => tweens.push({ t: 0, duration, onUpdate, ease, res }));
}
export const wait = (s) => tween(s, () => {});
/** Drop every running tween. Their promises never resolve, so async sequences waiting on them simply stop. */
export function clearTweens() { tweens.length = 0; }
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    if (!tw) continue;
    tw.t += dt;
    const k = Math.min(tw.t / tw.duration, 1);
    tw.onUpdate(tw.ease(k));
    if (k >= 1) {
      const j = tweens.indexOf(tw);
      if (j >= 0) tweens.splice(j, 1);
      tw.res();
    }
  }
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyCamera();
}
window.addEventListener('resize', resize);
resize();

/* ---------------- Particles ---------------- */
const particles = [];
const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
const extrude = (shape, depth, bevel) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 4, curveSegments: 14, steps: 1 });
  g.center();
  return g;
};
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 0.95;
  starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
/** puffy five-pointed star */
export const starGeo = extrude(starShape, 0.16, 0.12);
const twinkleShape = new THREE.Shape();
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.17 : 1;
  twinkleShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
const twinkleGeo = new THREE.ShapeGeometry(twinkleShape);
const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.85);
heartShape.bezierCurveTo(-1.25, -0.05, -0.85, 0.95, 0, 0.35);
heartShape.bezierCurveTo(0.85, 0.95, 1.25, -0.05, 0, -0.85);
/** puffy heart */
export const heartGeo = extrude(heartShape, 0.2, 0.2);
const planeGeo = new THREE.PlaneGeometry(1, 1);
const zTex = canvasTex(128, (g, s) => {
  g.font = 'bold 104px Fredoka, "Trebuchet MS", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 14;
  g.strokeStyle = 'rgba(80,100,190,0.55)';
  g.strokeText('z', s / 2, s / 2 - 6);
  g.fillStyle = '#ffffff';
  g.fillText('z', s / 2, s / 2 - 6);
});
/** soft round glow, used for lamps, bulbs and snow */
export const glowTex = canvasTex(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});

/**
 * One particle. grow/shrink are the fractions of life spent scaling in and out (no pops, no plain fades),
 * drag slows it down, sway makes it float sideways, stretch elongates droplets along their velocity.
 */
function emit(geo, material, pos, scale, { vel, life = 1, gravity = -6, drag = 0, spin = null, sway = 0, grow = 0.12, shrink = 0.35, stretch = 0, sx = 1, face = false } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.copy(pos);
  m.scale.setScalar(0.0001);
  if (spin) m.rotation.set(rand(0, 6.28) * (face ? 0 : 1), rand(-0.6, 0.6), rand(-0.5, 0.5));
  scene.add(m);
  particles.push({ m, vel, life, max: life, gravity, drag, spin, sway, scale, grow, shrink, stretch, sx, ph: rand(0, 6.28) });
}
/** droplets land on this surface (e.g. the tray) and flatten instead of falling through it */
export const landing = { on: false, y: 0, x: 0, z0: 0, z1: 0 };
export function clearParticles() {
  for (const p of particles) { scene.remove(p.m); p.m.material.dispose(); }
  particles.length = 0;
}
const _up = V(0, 1, 0), _dir = V();
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.m);
      p.m.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y += p.gravity * dt;
    if (p.drag) p.vel.multiplyScalar(Math.exp(-p.drag * dt));
    p.m.position.addScaledVector(p.vel, dt);
    if (landing.on && p.stretch && p.vel.y < 0) {
      const q = p.m.position;
      if (q.y < landing.y && q.y > landing.y - 0.3 && Math.abs(q.x) < landing.x && q.z > landing.z0 && q.z < landing.z1) {
        q.y = landing.y + 0.005;
        p.vel.set(0, 0, 0); p.gravity = 0; p.stretch = 0; p.landed = true;
        p.max = p.life = 1.6; p.grow = 0.0001; p.m.quaternion.identity();
      }
    }
    const age = p.max - p.life;
    if (p.sway) p.m.position.x += Math.cos(age * 3 + p.ph) * p.sway * dt;
    const inK = clamp(age / (p.max * p.grow)), outK = clamp(p.life / (p.max * p.shrink));
    const s = p.scale * easeOutBack(inK) * easeOutCubic(outK);
    if (p.stretch) {
      const sp = p.vel.length();
      const q = 1 + Math.min(0.8, sp * p.stretch);
      p.m.quaternion.setFromUnitVectors(_up, _dir.copy(p.vel).divideScalar(sp || 1));
      p.m.scale.set(s / Math.sqrt(q), s * q, s / Math.sqrt(q));
    } else if (p.landed) p.m.scale.set(s * 1.7, s * 0.4, s * 1.7);
    else {
      p.m.scale.set(s * p.sx, s, s);
      if (p.spin) { p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt; p.m.rotation.z += p.spin.z * dt; }
    }
  }
}
const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, ...extra });
const glossy = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0 });

export function splash(pos, color, n = 10, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), r = rand(0.5, 2.1) * power;
    emit(sphereGeo, glossy(color), pos, Math.pow(Math.random(), 2) * 0.05 + 0.02, {
      vel: V(Math.cos(a) * r, Math.sin(a) * r * 0.8 + 1.3 * power, rand(0.6, 2) * power), life: rand(0.7, 1.1), gravity: -7, stretch: 0.16, grow: 0.05,
    });
  }
}
export function sparkle(pos, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), r = rand(0.5, 1.7);
    emit(twinkleGeo, flat(pick([0xfff3a0, 0xffffff, 0xffdf70])), pos, rand(0.09, 0.2),
      { vel: V(Math.cos(a) * r, Math.sin(a) * r + 0.3, rand(0, 0.8)), life: rand(0.8, 1.4), gravity: -0.4, drag: 2.2, spin: V(0, 0, rand(-2, 2)), grow: 0.25, shrink: 0.6, face: true });
  }
}
export function bubbles(pos, n = 2) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.02, metalness: 0, iridescence: 1, iridescenceIOR: 1.5, envMapIntensity: 2.2, depthWrite: false }),
      pos.clone().add(V(rand(-0.35, 0.35), rand(-0.28, 0.28), 0.12)), rand(0.03, 0.1),
      { vel: V(rand(-0.3, 0.3), rand(0.4, 1.1), rand(0, 0.3)), life: rand(0.9, 1.8), gravity: 0.25, sway: 0.25, shrink: 0.12 });
  }
}
export function hearts(n = 14, center = V(0, 0.2, 1.6)) {
  for (let i = 0; i < n; i++) {
    const c = pick([0xff4d6d, 0xff7d95, 0xffb3c1]);
    emit(heartGeo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.22, emissive: c, emissiveIntensity: 0.18 }),
      center.clone().add(V(rand(-1.5, 1.5), rand(-0.9, 0.5), rand(-0.3, 0.3))), rand(0.09, 0.2),
      { vel: V(rand(-0.9, 0.9), rand(1.1, 2.6), rand(0, 0.7)), life: rand(1.8, 3), gravity: 0.1, drag: 0.9, sway: rand(0.2, 0.6), spin: V(0, rand(-1.6, 1.6), 0), face: true });
  }
}
export function confetti(n = 6) {
  for (let i = 0; i < n; i++) {
    emit(planeGeo, new THREE.MeshStandardMaterial({ color: pick([0xff4455, 0xffd23f, 0x3fd2ff, 0x5dff7a, 0xffffff]), side: THREE.DoubleSide, roughness: 0.35, metalness: 0.3 }),
      V(rand(-5, 5), framing.look.y + framing.halfH + 1.5, rand(-1, 2)), rand(0.08, 0.14),
      { vel: V(rand(-0.6, 0.6), rand(-1.5, -0.5), 0), life: 6, gravity: -0.5, drag: 0.3, sway: 0.7, spin: V(rand(-4, 4), rand(-3, 3), rand(-2, 2)), sx: 1.6 });
  }
}
export function tears(pos, n = 4) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color: 0xa8e0ff, transparent: true, opacity: 0.85, roughness: 0.04, envMapIntensity: 2 }),
      pos.clone().add(V(rand(-0.05, 0.05), 0, 0)), rand(0.035, 0.055),
      { vel: V(Math.sign(pos.x || 1) * rand(0.6, 1.5), rand(1, 2), rand(0.3, 1)), life: rand(0.8, 1.2), gravity: -6, stretch: 0.3 });
  }
}
export function zzz(pos) {
  emit(planeGeo, flat(0xffffff, { map: zTex }), pos, rand(0.26, 0.42),
    { vel: V(rand(0.12, 0.35), rand(0.4, 0.62), 0.1), life: 3, gravity: 0, sway: 0.35, spin: V(0, 0, rand(-0.25, 0.05)), grow: 0.3, face: true });
}
/** a jet of droplets: call it every frame while it lasts */
export function jet(pos, vel, color, n = 2) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.05, transparent: true, opacity: 0.85 }), pos.clone().addScaledVector(vel, (i / n) * 0.016), rand(0.035, 0.055), {
      vel: vel.clone().add(V(rand(-0.13, 0.13), rand(-0.15, 0.15), rand(-0.1, 0.1))), life: rand(0.9, 1.15), gravity: -7.5, stretch: 0.35, grow: 0.03, shrink: 0.15,
    });
  }
}

/* ---------------- Audio (tiny synth) ---------------- */
let actx = null;
export const audio = { muted: false };
export function initAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
}
export function tone(freq, dur = 0.15, { type = 'sine', vol = 0.12, slide = 0, delay = 0 } = {}) {
  if (!actx || audio.muted) return;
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
function noise(dur = 0.2, vol = 0.25, freq = 900, type = 'lowpass') {
  if (!actx || audio.muted) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const f = actx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = actx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(actx.destination);
  src.start();
}
// Brahms' lullaby
const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25 };
const LULLABY = 'E4 E4 G4 E4 E4 G4 E4 G4 C5 B4 A4 A4 G4 D4 E4 F4 D4 D4 E4 F4 D4 F4 B4 A4 G4 B4 C5'.split(' ').map((n) => N[n]);

export const sfx = {
  splat: () => { noise(0.18, 0.35, 700); tone(180, 0.12, { vol: 0.12, slide: 0.5 }); },
  nom: () => { tone(320, 0.08, { type: 'triangle' }); tone(260, 0.1, { type: 'triangle', delay: 0.1 }); },
  pop: () => tone(880, 0.12, { vol: 0.1, slide: 1.8 }),
  tap: () => tone(660, 0.08, { type: 'triangle', vol: 0.1, slide: 1.3 }),
  squeak: () => tone(rand(1300, 1700), 0.05, { type: 'triangle', vol: 0.025 }),
  giggle: () => [700, 860, 760, 940].forEach((f, i) => tone(f, 0.09, { vol: 0.07, delay: i * 0.09, slide: 1.15 })),
  raspberry: () => { tone(90, 0.35, { type: 'sawtooth', vol: 0.06, slide: 1.3 }); noise(0.3, 0.12, 400); },
  cry: () => { tone(520, 0.35, { type: 'sawtooth', vol: 0.04, slide: 0.8 }); tone(560, 0.45, { type: 'sawtooth', vol: 0.04, slide: 0.75, delay: 0.38 }); },
  whoosh: () => noise(0.3, 0.2, 1800, 'bandpass'),
  pee: () => { noise(1.0, 0.18, 3000, 'highpass'); tone(700, 0.6, { vol: 0.03, slide: 0.6 }); },
  creak: () => tone(140, 0.9, { type: 'sawtooth', vol: 0.025, slide: 1.6 }),
  latch: () => { tone(420, 0.05, { type: 'square', vol: 0.03 }); tone(300, 0.06, { type: 'square', vol: 0.03, delay: 0.09 }); },
  velcro: () => noise(0.32, 0.16, 2600, 'bandpass'),
  thud: () => { tone(120, 0.16, { vol: 0.16, slide: 0.6 }); noise(0.12, 0.2, 500); },
  clink: () => { tone(2100, 0.12, { vol: 0.03 }); tone(3150, 0.18, { vol: 0.02, delay: 0.01 }); },
  gulp: () => { tone(240, 0.12, { vol: 0.09, slide: 0.6 }); tone(170, 0.12, { vol: 0.08, slide: 1.5, delay: 0.11 }); },
  lullaby: (i) => {
    const f = LULLABY[i % LULLABY.length];
    tone(f, 0.7, { vol: 0.12 });
    tone(f * 2, 0.5, { type: 'triangle', vol: 0.02 });
  },
  lullabyRest: (from) => {
    for (let k = 0; k < 6; k++) tone(LULLABY[(from + k) % LULLABY.length], 0.6, { vol: 0.09, delay: k * 0.45 });
  },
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
export const ui = {
  hud: $('#hud'), title: $('#level-name'), bar: $('#bar-fill'), hint: $('#hint'), toast: $('#toast'),
  timer: $('#timer'),
  setProgress(p) { this.bar.style.width = `${clamp(p) * 100}%`; },
  setHint(t) { this.hint.textContent = t; },
  setTitle(t) { this.title.textContent = t; },
};
let toastTimer;
export function toast(text, ms = 1400) {
  ui.toast.textContent = text;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
}

/* ---------------- Pointer ---------------- */
export const pointer = { ndc: new THREE.Vector2(0, 0), px: new THREE.Vector2(), active: false, type: 'mouse' };
const tapHandlers = new Set();
export function onTap(fn) { tapHandlers.add(fn); return () => tapHandlers.delete(fn); }
function setPointer(e) {
  pointer.px.set(e.clientX, e.clientY);
  pointer.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  pointer.type = e.pointerType;
}
canvas.addEventListener('pointerdown', (e) => {
  setPointer(e);
  pointer.active = true;
  canvas.setPointerCapture?.(e.pointerId);
  for (const fn of [...tapHandlers]) fn(pointer);
});
canvas.addEventListener('pointermove', (e) => {
  setPointer(e);
  if (e.pointerType === 'mouse') pointer.active = true;
});
const pointerEnd = (e) => {
  if (e.pointerType !== 'mouse' || e.type === 'pointerleave') pointer.active = false;
};
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('pointerleave', pointerEnd);

export const raycaster = new THREE.Raycaster();
const _p = new THREE.Vector3();
export function toScreen(obj, out = new THREE.Vector2()) {
  obj.getWorldPosition(_p).project(camera);
  return out.set((_p.x + 1) / 2 * window.innerWidth, (1 - _p.y) / 2 * window.innerHeight);
}
/** Which of `list` (objects or groups) is under the pointer? Falls back to the nearest one within a finger's reach. */
export function pickAt(list, reachPx = 55) {
  const shown = list.filter(isShown);
  if (!shown.length) return null;
  raycaster.setFromCamera(pointer.ndc, camera);
  for (const h of raycaster.intersectObjects(shown, true)) {
    if (!isShown(h.object)) continue;
    let o = h.object;
    while (o && !shown.includes(o)) o = o.parent;
    if (o) return o;
  }
  let best = null, bestD = reachPx;
  const s = new THREE.Vector2();
  for (const o of shown) {
    const d = toScreen(o, s).distanceTo(pointer.px);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}
export function pointerOnPlane(z, out = new THREE.Vector3()) {
  raycaster.setFromCamera(pointer.ndc, camera);
  raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), out);
  return out;
}

/* ---------------- Cloth (a soft sheet pinched in the middle that trails behind the pointer) ---------------- */
export const CLOTH_Z = 1.95;
const terry = canvasTex(128, (g, s) => {
  const d = g.createImageData(s, s);
  for (let i = 0; i < s * s; i++) { const v = 110 + Math.random() * 145; d.data.set([v, v, v, 255], i * 4); }
  g.putImageData(d, 0, 0);
}, 128, { srgb: false, repeat: [2, 2] });
const clothTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, s, s);
  const n = 8, c = s / n;
  g.fillStyle = 'rgba(70,160,222,0.42)';
  for (let i = 0; i < n; i += 2) { g.fillRect(i * c, 0, c, s); g.fillRect(0, i * c, s, c); }
  g.strokeStyle = '#3a8fcf';
  g.lineWidth = 12;
  g.strokeRect(6, 6, s - 12, s - 12);
  g.setLineDash([7, 5]);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.5;
  g.strokeRect(8, 8, s - 16, s - 16);
});
const wipeTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#fbfdff';
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(150,196,232,0.5)';
  g.font = '30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) g.fillText('♥', x * 56 + 16 + (y % 2) * 26, y * 54 + 20);
});
export const cloth = new THREE.Group();
const CW = 17, CH = 14, CLOTH_W = 0.92, CLOTH_H = 0.78;
const clothGeo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, CW - 1, CH - 1);
const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.95, side: THREE.DoubleSide, bumpMap: terry, bumpScale: 1.2 });
export const clothMesh = new THREE.Mesh(clothGeo, clothMat);
clothMesh.castShadow = true;
clothMesh.frustumCulled = false;
clothMesh.raycast = () => {};
cloth.add(clothMesh);
cloth.visible = false;
scene.add(cloth);
const rest = clothGeo.attributes.position.array.slice();
const lagX = new Float32Array(CW * CH), lagY = new Float32Array(CW * CH), lvX = new Float32Array(CW * CH), lvY = new Float32Array(CW * CH);
export const clothState = {
  enabled: false,
  rub: 0,
  use(kind) { clothMat.map = kind === 'wipe' ? wipeTex : clothTex; },
};
const _ct = V(), _prev = V();
const clothPop = new Spring(0, 3.2, 0.5);
function updateCloth(dt) {
  const show = clothState.enabled && pointer.active;
  canvas.style.cursor = clothState.enabled ? 'none' : 'pointer';
  pointerOnPlane(CLOTH_Z, _ct);
  if (show && !cloth.visible) { cloth.position.copy(_ct); clothPop.set(0.2); lagX.fill(0); lagY.fill(0); lvX.fill(0); lvY.fill(0); }
  clothPop.target = show ? 1 : 0;
  clothPop.update(dt);
  cloth.visible = show || (cloth.visible && clothPop.x > 0.25);
  if (!cloth.visible) return;
  _prev.copy(cloth.position);
  if (show) cloth.position.lerp(_ct, 1 - Math.exp(-34 * dt));
  const mx = cloth.position.x - _prev.x, my = cloth.position.y - _prev.y;
  clothState.rub = Math.max(0, clothState.rub - dt * 4);
  const P = clothGeo.attributes.position.array, t = now();
  const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n;
  for (let i = 0; i < CW * CH; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1];
    const r = Math.hypot(x / CLOTH_W, y / CLOTH_H) * 2;          // 0 at the fingers, ~1.4 in the corners
    lagX[i] -= mx; lagY[i] -= my;                                 // the sheet stays behind…
    const k = 1500 / (1 + r * r * 5), c = 2 * 0.42 * Math.sqrt(k); // …and catches up, corners last
    for (let j = 0; j < n; j++) {
      lvX[i] += (-k * lagX[i] - c * lvX[i]) * h; lagX[i] += lvX[i] * h;
      lvY[i] += (-k * lagY[i] - c * lvY[i]) * h; lagY[i] += lvY[i] * h;
    }
    const a = Math.atan2(y, x), rr = Math.min(1.3, r);
    const fold = (Math.sin(a * 5 + 0.6) * 0.05 + Math.sin(a * 3 - 1.1) * 0.045) * rr;
    const lagLen = Math.min(0.4, Math.hypot(lagX[i], lagY[i]));
    P[i * 3] = x * (1 - 0.13 * rr + 0.04 * Math.sin(a * 5)) + clamp(lagX[i], -0.45, 0.45);
    P[i * 3 + 1] = y * (1 - 0.1 * rr) - 0.05 * rr * rr + clamp(lagY[i], -0.45, 0.45);
    P[i * 3 + 2] = 0.1 * Math.exp(-r * r * 5) + fold * (1 - clothState.rub * 0.5) - 0.12 * rr * rr + lagLen * 0.25 * Math.sin(a * 4 + t * 9);
  }
  clothGeo.attributes.position.needsUpdate = true;
  clothGeo.computeVertexNormals();
  cloth.scale.setScalar(Math.max(0.01, clothPop.x));
  cloth.rotation.set(-0.12, 0.08, 0.1 + Math.sin(t * 17) * 0.05 * clothState.rub);
}

/* ---------------- Main loop ---------------- */
let last = performance.now();
let frameFn = () => {};
export function onFrame(fn) { frameFn = fn; }
// If the device cannot keep up, trade a little resolution for smooth motion
let slowT = 0, sampleT = 0, frames = 0;
function adaptQuality(raw) {
  if (raw > 0.25) return; // tab was in background
  sampleT += raw; frames++;
  if (sampleT < 1) return;
  const avg = sampleT / frames;
  sampleT = 0; frames = 0;
  slowT = avg > 1 / 42 ? slowT + 1 : 0;
  if (slowT >= 2 && pixelRatio > 1) {
    slowT = 0;
    pixelRatio = Math.max(1, pixelRatio - 0.25);
    renderer.setPixelRatio(pixelRatio);
    resize();
  }
}
function loop(ms) {
  const raw = (ms - last) / 1000;
  const dt = clamp(raw, 0.001, 0.05);
  last = ms;
  const t = ms / 1000;
  adaptQuality(raw);
  camT += dt;
  updateTweens(dt);
  updateParticles(dt);
  cam.zoom.update(dt);
  cam.focus.update(dt);
  cam.shake = Math.max(0, cam.shake - dt * 1.7);
  applyCamera();
  updateCloth(dt);
  frameFn(dt, t);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
