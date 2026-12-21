import * as THREE from 'three';

export { THREE };

/* ---------------- Small helpers ---------------- */
export const $ = (s) => document.querySelector(s);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const now = () => performance.now() / 1000;

export function isShown(o) {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

/* ---------------- Renderer / scene / camera ---------------- */
export const canvas = $('#scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

const hemi = new THREE.HemisphereLight(0xfff4e6, 0x6a4a5a, 1.7);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(3, 5, 7);
const rimLight = new THREE.DirectionalLight(0x9fc8ff, 1.2);
rimLight.position.set(-5, 3, -3);
scene.add(hemi, keyLight, rimLight);

export const lighting = {
  setNight(on) {
    hemi.intensity = on ? 1.0 : 1.7;
    hemi.color.set(on ? 0xc8d4ff : 0xfff4e6);
    keyLight.intensity = on ? 1.4 : 2.2;
    keyLight.color.set(on ? 0xcfdcff : 0xffffff);
    document.body.classList.toggle('night', on);
  },
};

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

export function canvasTex(size, draw, height = size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  draw(c.getContext('2d'), size, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------------- Framing (keeps the subject on screen at any aspect) ---------------- */
export const framing = { look: new THREE.Vector3(0, -0.15, 0.4), halfW: 2.95, halfH: 2.75 };
const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

export function applyCamera() {
  const t = tanHalf();
  const d = Math.max(framing.halfH / t, framing.halfW / (t * camera.aspect));
  camera.position.set(framing.look.x, framing.look.y + 0.2, framing.look.z + d);
  camera.lookAt(framing.look);
}
export function setFraming(f, duration = 0) {
  if (!duration) {
    framing.look.copy(f.look);
    framing.halfW = f.halfW;
    framing.halfH = f.halfH;
    applyCamera();
    return Promise.resolve();
  }
  const l0 = framing.look.clone(), w0 = framing.halfW, h0 = framing.halfH;
  return tween(duration, (k) => {
    framing.look.lerpVectors(l0, f.look, k);
    framing.halfW = w0 + (f.halfW - w0) * k;
    framing.halfH = h0 + (f.halfH - h0) * k;
    applyCamera();
  });
}
/** pixels per world unit for things lying on the plane z = z */
export function pxPerUnit(z) {
  return window.innerHeight / (2 * Math.max(0.5, camera.position.z - z) * tanHalf());
}
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyCamera();
}
window.addEventListener('resize', resize);
resize();

/* ---------------- Tweens ---------------- */
const tweens = [];
export const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
export const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
export const easeIn = (k) => k * k;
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

/* ---------------- Particles ---------------- */
const particles = [];
const sphereGeo = new THREE.SphereGeometry(1, 10, 8);
const starShape = new THREE.Shape();
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
  const r = i % 2 ? 0.35 : 1;
  starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
export const starGeo = new THREE.ShapeGeometry(starShape);
const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.9);
heartShape.bezierCurveTo(-1.2, -0.1, -0.9, 0.9, 0, 0.35);
heartShape.bezierCurveTo(0.9, 0.9, 1.2, -0.1, 0, -0.9);
const heartGeo = new THREE.ShapeGeometry(heartShape);
const planeGeo = new THREE.PlaneGeometry(1, 1);
const zTex = canvasTex(64, (g, s) => {
  g.fillStyle = '#ffffff';
  g.font = 'bold 54px Fredoka, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Z', s / 2, s / 2 + 2);
});

export function emit(geo, material, pos, scale, { vel, life = 1, gravity = -6, spin = 0, opacity = 1, sx } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.copy(pos);
  m.scale.setScalar(scale);
  if (sx) m.scale.x *= sx;
  m.rotation.z = spin ? rand(0, 6.28) : 0;
  scene.add(m);
  particles.push({ m, vel, life, max: life, gravity, spin, opacity });
}
export function clearParticles() {
  for (const p of particles) { scene.remove(p.m); p.m.material.dispose(); }
  particles.length = 0;
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vel.y += p.gravity * dt;
    p.m.position.addScaledVector(p.vel, dt);
    p.m.rotation.z += p.spin * dt;
    p.m.rotation.x += p.spin * 0.5 * dt;
    p.m.material.opacity = clamp(p.life / (p.max * 0.4)) * p.opacity;
    if (p.life <= 0) {
      scene.remove(p.m);
      p.m.material.dispose();
      particles.splice(i, 1);
    }
  }
}
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...extra });

export function splash(pos, color, n = 10) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color, transparent: true, roughness: 0.4 }), pos, rand(0.03, 0.07), {
      vel: new THREE.Vector3(rand(-2, 2), rand(0.5, 3), rand(0.5, 2.5)), life: rand(0.5, 0.9), gravity: -9,
    });
  }
}
export function sparkle(pos, n = 8) {
  for (let i = 0; i < n; i++) {
    emit(starGeo, basic(pick([0xfff27a, 0xffffff, 0xffd23f])), pos, rand(0.06, 0.13),
      { vel: new THREE.Vector3(rand(-1.6, 1.6), rand(-0.5, 2), rand(0, 1.5)), life: rand(0.6, 1), gravity: -1.5, spin: rand(-6, 6) });
  }
}
export function bubbles(pos, n = 2) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color: 0xeaf7ff, transparent: true, roughness: 0.05, metalness: 0.1, depthWrite: false }),
      pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.25, 0.25), 0.1)), rand(0.03, 0.09),
      { vel: new THREE.Vector3(rand(-0.3, 0.3), rand(0.4, 1.2), rand(0, 0.3)), life: rand(0.7, 1.3), gravity: 0.3, opacity: 0.55 });
  }
}
export function hearts(n = 14, center = new THREE.Vector3(0, 0.2, 1.6)) {
  for (let i = 0; i < n; i++) {
    emit(heartGeo, basic(pick([0xff4d6d, 0xff8fa3, 0xffffff])),
      center.clone().add(new THREE.Vector3(rand(-1.5, 1.5), rand(-0.7, 0.8), 0)), rand(0.12, 0.22),
      { vel: new THREE.Vector3(rand(-1.5, 1.5), rand(1.5, 3.5), rand(0, 1)), life: rand(1.4, 2.2), gravity: -0.8, spin: rand(-1, 1) });
  }
}
export function confetti(n = 6) {
  for (let i = 0; i < n; i++) {
    emit(planeGeo, basic(pick([0xff4455, 0xffd23f, 0x3fd2ff, 0x5dff7a, 0xffffff]), { depthWrite: true }),
      new THREE.Vector3(rand(-5, 5), framing.look.y + framing.halfH + 1.5, rand(-1, 2)), rand(0.08, 0.14),
      { vel: new THREE.Vector3(rand(-0.6, 0.6), rand(-1.5, -0.5), 0), life: 5, gravity: -0.4, spin: rand(-6, 6), sx: 1.6 });
  }
}
export function tears(pos, n = 4) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color: 0x7fd0ff, transparent: true, roughness: 0.1 }),
      pos.clone().add(new THREE.Vector3(rand(-0.05, 0.05), 0, 0)), rand(0.04, 0.06),
      { vel: new THREE.Vector3(Math.sign(pos.x || 1) * rand(0.8, 1.8), rand(1, 2.2), rand(0.3, 1)), life: rand(0.6, 0.9), gravity: -8 });
  }
}
export function zzz(pos) {
  emit(planeGeo, basic(0xffffff, { map: zTex }), pos, rand(0.22, 0.34),
    { vel: new THREE.Vector3(rand(0.2, 0.6), rand(0.5, 0.9), 0), life: 2, gravity: 0, opacity: 0.9 });
}
export function fountain(pos, color, n = 40) {
  for (let i = 0; i < n; i++) {
    emit(sphereGeo, new THREE.MeshStandardMaterial({ color, transparent: true, roughness: 0.1 }), pos, rand(0.03, 0.06), {
      vel: new THREE.Vector3(rand(-0.6, 0.6), rand(3.5, 5.5), rand(0.8, 1.8)), life: rand(0.9, 1.3), gravity: -9,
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
  creak: () => tone(140, 0.5, { type: 'sawtooth', vol: 0.03, slide: 1.6 }),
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

/* ---------------- Cloth (follows the pointer while cleaning) ---------------- */
export const CLOTH_Z = 1.95;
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
export const cloth = new THREE.Group();
export const clothMesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.06), [
  mat(0x7cc7f2), mat(0x7cc7f2), mat(0x7cc7f2), mat(0x7cc7f2),
  new THREE.MeshStandardMaterial({ map: clothTex, roughness: 1 }), mat(0x7cc7f2),
]);
clothMesh.rotation.set(-0.15, 0.1, 0.12);
cloth.add(clothMesh);
cloth.visible = false;
scene.add(cloth);
export const clothState = { enabled: false };
const _ct = new THREE.Vector3();
function updateCloth() {
  pointerOnPlane(CLOTH_Z, _ct);
  cloth.position.lerp(_ct, 0.5);
  cloth.visible = clothState.enabled && pointer.active;
  canvas.style.cursor = clothState.enabled ? 'none' : 'pointer';
}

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
  snowPos[i * 3 + 1] = rand(-9, 9);
  snowPos[i * 3 + 2] = rand(-10, -1);
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.16, map: dotTex, transparent: true, depthWrite: false, opacity: 0.85 })));

export const garland = new THREE.Group();
const bulbs = [];
const LIGHT_COLORS = [0xff4455, 0xffd23f, 0x3fd2ff, 0x5dff7a, 0xff8cf0];
for (let i = 0; i < 21; i++) {
  const x = -7.5 + i * 0.75;
  const c = LIGHT_COLORS[i % LIGHT_COLORS.length];
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1 }));
  m.position.set(x, -0.35 * Math.cosh(x / 3.2) + 0.35, 0);
  m.userData.phase = Math.random() * 6;
  garland.add(m);
  bulbs.push(m);
}
garland.position.set(0, 3.4, -2.5);
scene.add(garland);

/* ---------------- Main loop ---------------- */
let last = performance.now();
let frameFn = () => {};
export function onFrame(fn) { frameFn = fn; }
function loop(ms) {
  const dt = Math.min((ms - last) / 1000, 0.05);
  last = ms;
  const t = ms / 1000;
  updateTweens(dt);
  updateParticles(dt);
  const pos = snowGeo.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) {
    pos[i * 3 + 1] -= dt * (0.4 + (i % 7) * 0.08);
    pos[i * 3] += Math.sin(t + i) * dt * 0.15;
    if (pos[i * 3 + 1] < -9) pos[i * 3 + 1] = 9;
  }
  snowGeo.attributes.position.needsUpdate = true;
  for (const l of bulbs) l.material.emissiveIntensity = 0.6 + 0.6 * Math.sin(t * 2.5 + l.userData.phase);
  garland.position.y = framing.look.y + framing.halfH + 0.25;
  updateCloth();
  frameFn(dt, t);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
