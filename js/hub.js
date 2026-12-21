import { THREE, V, Spring, mat, canvasTex, tween, setFraming, easeInOut, easeInOutCubic, easeOutCubic, pickAt, pointer, rand, clamp, smooth, drift, camera, glowTex, sfx, wait } from './core.js';
import { sphere, smin, sculpt } from './sdf.js';
import { fabric, fur, part, rbox, lathe, tube, metal, plastic, glow, garland, snowfall, woodTex, contact } from './shapes.js';
import { nightSky, makeTree } from './decor.js';

/*
 * The hub: a log cabin on a snowy night with one door per level.
 */
const DOORS = [
  { color: 0xb8283a, emoji: '🥄', label: 'Pappa', glow: 0xffc880, room: ['#ffe9b8', '#f3b566', '#a9652f'] },
  { color: 0x2b5a9c, emoji: '🌙', label: 'Nanna', glow: 0xbcd0ff, room: ['#dfe6ff', '#8fa2dc', '#54508c'] },
  { color: 0x2b7a4b, emoji: '🧷', label: 'Cambio', glow: 0xffc9d6, room: ['#fff0ea', '#f3b3bd', '#a86a58'] },
];
const SPACING = 2.45;
const FLOOR = -2.4;
const HOUSE = 5.1;     // half width of the cabin
const OPEN = -1.25;    // how far a completed door stays open

function signTexture(i, d, done) {
  return canvasTex(768, (g, w, h) => {
    g.fillStyle = done ? '#eefaf0' : '#fff6e6';
    g.beginPath(); g.roundRect(0, 0, w, h, 46); g.fill();
    g.strokeStyle = done ? '#2f9d5a' : '#c8902f';
    g.lineWidth = 9;
    g.beginPath(); g.roundRect(20, 20, w - 40, h - 40, 32); g.stroke();
    g.fillStyle = '#b8283a';
    g.font = 'bold 142px Fredoka, sans-serif';
    const tw = g.measureText(`${done ? '✅' : i + 1 + '.'} ${d.label}`).width, fit = w - 120;
    if (tw > fit) g.font = `bold ${Math.floor(142 * fit / tw)}px Fredoka, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${done ? '✅' : i + 1 + '.'} ${d.label}`, w / 2, h / 2 + 8);
  }, 272);
}
/** what you glimpse through the door: a lit room with its symbol */
function roomTexture(d) {
  return canvasTex(384, (g, w, h) => {
    const [light, midc, dark] = d.room;
    const wall = g.createRadialGradient(w / 2, h * 0.36, 10, w / 2, h * 0.4, h * 0.62);
    wall.addColorStop(0, light); wall.addColorStop(0.5, midc); wall.addColorStop(1, dark);
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 32, h * 0.8);
    const fl = g.createLinearGradient(0, h * 0.8, 0, h);
    fl.addColorStop(0, midc); fl.addColorStop(1, dark);
    g.fillStyle = fl; g.fillRect(0, h * 0.8, w, h * 0.2);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, h * 0.79, w, 7);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(w / 2, h * 0.9, w * 0.38, h * 0.04, 0, 0, 7); g.fill();
    g.fillStyle = '#000'; g.font = '150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(120,60,20,0.4)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
    g.fillText(d.emoji, w / 2, h * 0.47);
  }, 704);
}

const snowM = () => mat(0xf3f7ff, { roughness: 0.92, envMapIntensity: 0.9 });
const lump = (m, x, y, z, sx, sy, sz) => { const s = part(new THREE.SphereGeometry(1, 28, 16), m, x, y, z); s.scale.set(sx, sy, sz); return s; };

/** Snow lying on a straight edge: a soft irregular ridge */
function snowCap(len, depth, h, seed = 0) {
  const nx = 40, na = 12, P = [], I = [];
  for (let i = 0; i <= nx; i++) for (let a = 0; a <= na; a++) {
    const u = i / nx - 0.5, th = (a / na) * Math.PI, e = Math.pow(clamp((0.5 - Math.abs(u)) * 12), 0.5);
    const k = (0.75 + 0.35 * drift(i * 0.35, seed)) * e;
    P.push(u * len, Math.sin(th) * h * k - (a === 0 || a === na ? 0.03 : 0), Math.cos(th) * depth * 0.5 * (0.93 + 0.12 * drift(i * 0.5, seed + 3)) * (0.4 + 0.6 * e));
    if (i < nx && a < na) { const o = i * (na + 1) + a; I.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

/* ---------------- Cabin ---------------- */
function makeCabin(env, snow) {
  const bark = woodTex('#8a5a38', 'rgba(50,22,8,0.9)', 1), wood = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 1.4, roughness: 0.85, envMapIntensity: 0.7 });
  const logGeo = new THREE.CylinderGeometry(0.2, 0.2, 1, 18, 1).rotateZ(Math.PI / 2);
  { const uv = logGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 1.6, uv.getX(i)); }
  const logs = new THREE.InstancedMesh(logGeo, wood, 80);
  logs.castShadow = logs.receiveShadow = true;
  logs.frustumCulled = false;
  logs.raycast = () => {};
  env.add(logs);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  /** the wall is rebuilt around the doors when their distance changes */
  const layout = (sp) => {
    let n = 0;
    for (let r = 0; r < 14; r++) {
      const y = FLOOR + 0.1 + r * 0.365, spans = y < FLOOR + 3.05 ? [-HOUSE, -sp - 0.86, -sp + 0.86, -0.86, 0.86, sp - 0.86, sp + 0.86, HOUSE] : [-HOUSE, HOUSE];
      for (let i = 0; i < spans.length; i += 2) {
        const ext = r % 2 ? 0.22 : 0.1, a = spans[i] - (i === 0 ? ext : 0), b = spans[i + 1] + (i === spans.length - 2 ? ext : 0);
        logs.setMatrixAt(n, m.compose(V((a + b) / 2, y, -0.2), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), r * 2.1 + i), V(b - a, 1, 1)));
        logs.setColorAt(n++, col.setScalar(0.82 + 0.3 * ((r * 7 + i * 3) % 5) / 5));
      }
    }
    logs.count = n;
    logs.instanceMatrix.needsUpdate = true;
    logs.instanceColor.needsUpdate = true;
  };
  // porch beam and rafters
  const beam = part(new THREE.CylinderGeometry(0.11, 0.11, HOUSE * 2 + 0.8, 16), wood, 0, 2.06, 0.42);
  beam.rotation.z = Math.PI / 2;
  env.add(beam);
  for (let i = -6; i <= 6; i++) { const r = part(rbox(0.13, 0.16, 1.7, 0.03), wood, i * 0.86, 2.36, 0.3); r.rotation.x = 0.32; env.add(r); }

  // roof: one thick blanket of snow with a soft drooping lip
  const nx = 150, prof = [[0.1, 2.52], [0.95, 2.22], [1.16, 2.22], [1.27, 2.32], [1.26, 2.47], [1.13, 2.61], [0.85, 2.76], [0.4, 2.97], [-0.4, 3.36], [-1.4, 3.86], [-2.4, 4.32], [-2.9, 4.45], [-3.4, 4.3]], P = [], I = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j < prof.length; j++) {
    const x = (i / nx - 0.5) * (HOUSE * 2 + 1), [z, y] = prof[j], lip = j > 0 && j < 6 ? 1 : 0.35;
    const e = Math.pow(clamp((0.5 - Math.abs(i / nx - 0.5)) * 26), 0.5);
    P.push(x, y + lip * 0.09 * drift(x * 1.3, 40) - (j > 1 && j < 5 ? 0.05 * drift(x * 3.1, 41) + 0.03 : 0) - (1 - e) * 0.15 * (j > 2 ? 1 : 0), z + lip * 0.07 * drift(x * 1.7, 42));
    if (j > 5) P[P.length - 2] += 0.13 * drift(x * 0.8, 50 + j * 0.0) * drift(j * 0.6, 51) + 0.07 * drift(x * 1.9 + j, 52);
    if (i < nx && j < prof.length - 1) { const o = i * prof.length + j; I.push(o, o + prof.length, o + 1, o + 1, o + prof.length, o + prof.length + 1); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  rg.setIndex(I); rg.computeVertexNormals();
  env.add(part(rg, Object.assign(snow.clone(), { side: THREE.DoubleSide })));

  // icicles
  const N = 46, ice = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 1, 10).translate(0, -0.5, 0).rotateX(0), new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, roughness: 0.06, transparent: true, opacity: 0.72, clearcoat: 1, envMapIntensity: 2.4 }), N);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * HOUSE * 1.95 + rand(-0.07, 0.07), k = rand(0.5, 1.2);
    ice.setMatrixAt(i, m.compose(V(x, 2.27 + 0.09 * drift(x * 1.3, 40), 1.12), new THREE.Quaternion(), V(k, rand(0.1, 0.3) * k, k)));
  }
  ice.raycast = () => {};
  env.add(ice);

  // chimney
  const brick = canvasTex(256, (g, s) => {
    g.fillStyle = '#c9b8a8'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { g.fillStyle = `hsl(${rand(6, 16)},${rand(38, 52)}%,${rand(30, 42)}%)`; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); }
  });
  env.add(part(rbox(0.95, 1.9, 0.8, 0.03), new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 }), 1.9, 4.6, -1.9), part(rbox(1.15, 0.2, 1, 0.05), mat(0x8a6a5c), 1.9, 5.55, -1.9));
  env.add(part(snowCap(1.15, 1.0, 0.22, 9), snow, 1.9, 5.63, -1.9));
  const smoke = Array.from({ length: 7 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xc9cde6, transparent: true, depthWrite: false }));
    s.raycast = () => {}; s.userData.k = i / 7; env.add(s); return s;
  });
  return {
    layout,
    update(dt, t) {
      for (const s of smoke) {
        s.userData.k = (s.userData.k + dt * 0.11) % 1;
        const k = s.userData.k;
        s.position.set(1.9 + k * 0.9 + Math.sin(t * 0.6 + k * 5) * 0.14 * k, 5.7 + k * 2.4, -1.9);
        s.scale.setScalar(0.7 + k * 2.1);
        s.material.opacity = 0.42 * smooth(0, 0.15, k) * (1 - k);
      }
    },
  };
}

/* ---------------- Small decorations ---------------- */
function ribbon(points, w, m) { return tube(points, w, m, { rings: 40, sides: 12, flat: 0.22, caps: false, ref: V(0, 0, 1) }); }
function makeBow(m, s = 1) {
  const g = new THREE.Group();
  for (const k of [-1, 1]) {
    g.add(ribbon([V(0, 0, 0.02), V(k * 0.1, 0.09, 0.05), V(k * 0.2, 0.09, 0.06), V(k * 0.23, 0.01, 0.05), V(k * 0.16, -0.05, 0.03), V(0, 0, 0.02)], 0.045, m));
    g.add(ribbon([V(0, 0, 0.02), V(k * 0.06, -0.12, 0.05), V(k * 0.12, -0.27, 0.03)], (u) => 0.035 + 0.02 * u, m));
  }
  const n = part(new THREE.SphereGeometry(0.05, 16, 12), m, 0, 0, 0.045); n.scale.set(1, 1.05, 0.8);
  g.add(n);
  g.scale.setScalar(s);
  return g;
}
const wreathGeo = new THREE.TorusGeometry(0.3, 0.075, 14, 56);
function makeWreath() {
  const g = new THREE.Group();
  const ring = part(wreathGeo, mat(0x15432a, { roughness: 1 }));
  ring.add(fur(wreathGeo, { color: 0x2f7a4a, length: 0.1, density: 30, layers: 14, droop: 0.25 }));
  g.add(ring);
  const berry = plastic(0xd3202f, { roughness: 0.12 }), gold = metal(0xf0bf52);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    if (i % 2) g.add(part(new THREE.SphereGeometry(0.047, 18, 14), gold, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.14, { cast: false }));
    else for (let k = 0; k < 3; k++) g.add(part(new THREE.SphereGeometry(0.026, 14, 10), berry, Math.cos(a) * 0.31 + Math.cos(k * 2.1) * 0.03, Math.sin(a) * 0.31 + Math.sin(k * 2.1) * 0.03, 0.15, { cast: false }));
  }
  const bow = makeBow(fabric(0xc42335, { fuzz: 0.9, repeat: 1 }), 0.95);
  bow.position.set(0, -0.3, 0.13);
  g.add(bow);
  return g;
}
function makeGift(w, h, color, ribbonColor) {
  const g = new THREE.Group(), r = plastic(ribbonColor, { roughness: 0.35 });
  g.add(part(rbox(w, h, w, 0.03), plastic(color, { roughness: 0.45 }), 0, h / 2, 0), part(rbox(w + 0.04, 0.1, w + 0.04, 0.03), plastic(color, { roughness: 0.45 }), 0, h - 0.03, 0));
  g.add(part(rbox(0.09, h + 0.05, w + 0.055, 0.02), r, 0, h / 2 + 0.005, 0), part(rbox(w + 0.055, h + 0.05, 0.09, 0.02), r, 0, h / 2 + 0.005, 0));
  const b = makeBow(r, 0.95); b.position.set(0, h + 0.09, 0.03); g.add(b);
  const c = part(snowCap(w * 0.6, w * 0.5, 0.06, w * 30), snowM(), w * 0.14, h + 0.015, -w * 0.18); g.add(c);
  return g;
}
function makeLantern() {
  const g = new THREE.Group(), iron = mat(0x23242c, { metalness: 0.7, roughness: 0.4 });
  g.add(tube([V(0, 0.42, -0.28), V(0, 0.5, -0.1), V(0, 0.42, 0)], 0.022, iron, { rings: 14, sides: 8 }));
  g.add(part(lathe([[0, 0.36], [0.05, 0.34], [0.17, 0.2], [0.18, 0.17], [0, 0.17]], 6), iron), part(lathe([[0, -0.2], [0.13, -0.2], [0.15, -0.16], [0, -0.15]], 6), iron));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(part(new THREE.CylinderGeometry(0.01, 0.01, 0.36, 6), iron, Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14, { cast: false })); }
  const flame = new THREE.Mesh(lathe([[0, -0.11], [0.05, -0.07], [0.055, -0.02], [0.03, 0.06], [0, 0.13]], 14), new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false }));
  const near = glow(0xffb65c, 0.95, 0.9), far = glow(0xff9a45, 3.4, 0.34);
  near.position.z = far.position.z = 0.1;
  g.add(flame, near, far, part(snowCap(0.26, 0.24, 0.1, 5), snowM(), 0, 0.27, 0));
  g.userData.update = (t, i) => {
    const f = 0.9 + 0.1 * drift(t * 5, i) + 0.05 * drift(t * 13, i + 9);
    flame.scale.set(f, 0.95 + 0.14 * drift(t * 6, i + 4), f);
    near.material.opacity = 0.85 * f; far.material.opacity = 0.34 * f;
  };
  return g;
}
function makeSnowman(snow) {
  const g = new THREE.Group();
  const f = (x, y, z) => smin(smin(sphere(x, y, z, 0, 0.5, 0, 0.62), sphere(x, y, z, 0, 1.28, 0, 0.45), 0.12), sphere(x, y, z, 0, 1.86, 0, 0.34), 0.08) + 0.008 * Math.sin(x * 21 + y * 9) * Math.sin(z * 17 - y * 13);
  g.add(part(sculpt(f, [-0.75, -0.2, -0.75, 0.75, 2.3, 0.75], 0.06), snow));
  const coal = mat(0x1c1a20, { roughness: 0.5 }), stick = mat(0x5f3f28, { roughness: 0.95 });
  for (const s of [-1, 1]) {
    g.add(part(new THREE.SphereGeometry(0.042, 14, 10), coal, s * 0.12, 1.94, 0.31));
    g.add(tube([V(s * 0.38, 1.36, 0.05), V(s * 0.72, 1.52, 0.12), V(s * 0.98, 1.8, 0.1)], (u) => 0.035 - 0.015 * u, stick, { rings: 14, sides: 8 }), tube([V(s * 0.8, 1.6, 0.12), V(s * 0.98, 1.6, 0.16)], 0.016, stick, { rings: 6, sides: 6 }));
  }
  for (let i = -2; i <= 2; i++) g.add(part(new THREE.SphereGeometry(0.024, 10, 8), coal, i * 0.055, 1.76 + i * i * 0.011, 0.33 - Math.abs(i) * 0.012));
  for (const y of [1.12, 1.36]) g.add(part(new THREE.SphereGeometry(0.045, 14, 10), coal, 0, y, y > 1.2 ? 0.44 : 0.46));
  const carrot = part(new THREE.ConeGeometry(0.052, 0.36, 14), mat(0xee7a24, { roughness: 0.6 }), 0.02, 1.85, 0.48);
  carrot.rotation.x = Math.PI / 2 + 0.1;
  const sc = fabric(0x2f6fb0, { repeat: 3 });
  g.add(carrot, tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return V(Math.cos(a) * 0.3, 1.6 + 0.02 * Math.sin(a * 3), Math.sin(a) * 0.3); }), 0.085, sc, { rings: 40, caps: false, ref: V(0, 1, 0) }),
    tube([V(0.16, 1.58, 0.32), V(0.22, 1.36, 0.47), V(0.24, 1.08, 0.5)], (u) => 0.075 + 0.02 * u, sc, { flat: 0.4 }));
  const hat = new THREE.Group(); hat.position.set(0.03, 2.13, -0.02); hat.rotation.z = -0.14;
  const felt = fabric(0x272430, { fuzz: 0.5 });
  hat.add(part(lathe([[0, 0], [0.42, 0], [0.44, 0.02], [0.42, 0.045], [0.27, 0.05], [0.25, 0.08], [0.27, 0.45], [0.25, 0.48], [0, 0.48]], 40), felt), part(new THREE.CylinderGeometry(0.262, 0.262, 0.1, 40, 1, true), fabric(0xc42335), 0, 0.12, 0), part(snowCap(0.46, 0.46, 0.07, 17), snow, 0, 0.475, 0));
  g.add(hat);
  return g;
}

/* ---------------- Doors ---------------- */
function makeDoor(d, i, snow, shared) {
  const g = new THREE.Group();
  g.position.y = FLOOR;
  const { white, brass, matTex } = shared;
  /* frame */
  for (const s of [-1, 1]) {
    g.add(part(rbox(0.17, 3.02, 0.3, 0.035), white, s * 0.865, 1.5, 0.06), part(rbox(0.23, 0.3, 0.36, 0.035), white, s * 0.865, 0.15, 0.07), part(rbox(0.22, 0.12, 0.35, 0.03), white, s * 0.865, 2.86, 0.07));
  }
  g.add(part(rbox(2.0, 0.2, 0.36, 0.035), white, 0, 3.02, 0.08), part(rbox(2.14, 0.08, 0.46, 0.03), white, 0, 3.15, 0.1), part(snowCap(2.12, 0.48, 0.15, i * 11 + 1), snow, 0, 3.18, 0.11));
  /* room behind */
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.94), new THREE.MeshBasicMaterial({ map: roomTexture(d), toneMapped: false }));
  back.position.set(0, 1.44, -0.62);
  const side = new THREE.MeshBasicMaterial({ color: d.room[1], toneMapped: false }), low = new THREE.MeshBasicMaterial({ color: d.room[2], toneMapped: false });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.94), side); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 0.79, 1.44, -0.24); g.add(w); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), low); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.03, -0.24);
  g.add(back, floor, part(rbox(1.75, 0.09, 0.42, 0.03), mat(0x9b938c, { roughness: 0.9 }), 0, 0.0, 0.14));
  /* leaf */
  const pivot = new THREE.Group();
  pivot.position.set(-0.77, 0.03, 0.08);
  const paint = new THREE.MeshPhysicalMaterial({ color: d.color, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35, bumpMap: shared.grain, bumpScale: 0.35 });
  const deep = paint.clone(); deep.color.multiplyScalar(0.68);
  pivot.add(part(rbox(1.53, 2.86, 0.1, 0.02), paint, 0.77, 1.44, 0));
  for (const [y, h] of [[0.74, 1.02], [2.08, 1.24]]) for (const z of [1, -1]) {
    pivot.add(part(rbox(1.18, h, 0.05, 0.025), deep, 0.77, y, z * 0.035), part(rbox(1.0, h - 0.18, 0.09, 0.04), paint, 0.77, y, z * 0.035));
  }
  for (const y of [0.35, 1.44, 2.5]) pivot.add(part(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 12), brass, 0.0, y, 0.055, { cast: false }));
  const handle = new THREE.Group();
  handle.position.set(1.4, 1.36, 0.05);
  handle.add(part(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 12).rotateX(Math.PI / 2), brass, 0, 0, 0.06), tube([V(0.01, 0, 0.12), V(-0.09, 0.008, 0.13), V(-0.2, -0.014, 0.12)], (u) => 0.027 - 0.006 * Math.sin(u * 3), brass, { rings: 16, sides: 12 }));
  pivot.add(handle, part(rbox(0.09, 0.32, 0.03, 0.014), brass, 1.4, 1.31, 0.06));
  const wreath = makeWreath();
  wreath.position.set(0.77, 2.12, 0.14);
  pivot.add(wreath);
  const plaque = new THREE.Group();
  plaque.position.set(0.77, 0.76, 0.085);
  const rim = part(new THREE.TorusGeometry(0.285, 0.028, 12, 48), brass);
  const disc = part(new THREE.CircleGeometry(0.285, 48), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 0.8, map: canvasTex(256, (c, s) => {
    c.fillStyle = '#fff7ea'; c.fillRect(0, 0, s, s);
    c.font = '148px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d.emoji, s / 2, s / 2 + 8);
  }) }), 0, 0, 0.006, { cast: false });
  plaque.add(rim, disc);
  pivot.add(plaque);
  g.add(pivot);
  /* doormat and light spilling on the snow */
  const dm = part(rbox(1.25, 0.05, 0.62, 0.02), fabric(0xffffff, { map: matTex, fuzz: 0.4 }), 0, 0.04, 0.72);
  const spillG = new THREE.BufferGeometry();
  spillG.setAttribute('position', new THREE.Float32BufferAttribute([-0.75, 0, 0, 0.75, 0, 0, -1.7, 0, 3.4, 1.7, 0, 3.4], 3));
  spillG.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  spillG.setIndex([0, 2, 1, 1, 2, 3]);
  const spill = new THREE.Mesh(spillG, new THREE.MeshBasicMaterial({ map: shared.spillTex, color: d.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  spill.position.set(0, 0.1, 0.3); spill.raycast = () => {};
  const halo = glow(d.glow, 1, 0);
  halo.scale.set(3.4, 5, 1); halo.position.set(0, 1.4, 0.5);
  g.add(dm, spill, halo);
  /* hanging sign */
  const signTex = [signTexture(i, d, false), signTexture(i, d, true)];
  const sign = new THREE.Group();
  sign.position.set(0, 4.4, 0.52);
  const face = new THREE.MeshStandardMaterial({ map: signTex[0], transparent: true, roughness: 0.55 });
  const board = new THREE.Group();
  board.position.y = -0.62;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.595), face);
  plate.position.z = 0.056; plate.receiveShadow = true;
  board.add(part(rbox(1.78, 0.69, 0.1, 0.05), shared.wood), plate, part(snowCap(1.74, 0.17, 0.075, i * 5 + 30), snow, 0, 0.335, 0.0));
  sign.add(board);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
    const l = part(new THREE.TorusGeometry(0.026, 0.008, 6, 14), brass, s * 0.68, -0.02 - k * 0.045, 0, { cast: false });
    l.scale.y = 1.25; l.rotation.y = (k % 2) * Math.PI / 2;
    sign.add(l);
  }
  g.add(sign);
  return { g, pivot, handle, wreath, sign, board, face, signTex, spill, halo, done: false, angle: new Spring(0, 1.5, 0.42), swing: new Spring(0, 0.75, 0.12), turn: 0, busy: false, hover: new Spring(1, 3, 0.5) };
}

export function createHub() {
  const env = new THREE.Group();
  const snow = snowM();

  /* surroundings */
  const sky = nightSky(66, 27, { moon: [0.62, 0.62, 0.017], res: 2048 });
  env.add(sky);
  const groundG = new THREE.PlaneGeometry(70, 46, 140, 92).rotateX(-Math.PI / 2);
  {
    const p = groundG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), far = clamp((Math.hypot(x * 0.55, z) - 1.6) / 5);
      p.setY(i, (0.32 * drift(x * 0.42 + 3, 60) * drift(z * 0.5 + 9, 61) + 0.1 * drift(x * 1.1 + z * 0.4, 62)) * far + 0.03 * drift(x * 2.3 + z, 63));
    }
    groundG.computeVertexNormals();
  }
  const ground = part(groundG, fabric(0xeaf0ff, { repeat: 40, scale: 0.7, fuzz: 0.25 }), 0, FLOOR - 0.035, 0, { cast: false });
  env.add(ground);
  const trees = [[-6.6, -1.2, 1.5], [6.9, -1.0, 1.4], [-9.4, -3.2, 1.9], [9.8, -3.4, 2.0], [-5.7, 1.3, 0.95], [12.4, -1.6, 1.6], [-12.2, -1.4, 1.7]].map(([x, z, s], i) => {
    const t = makeTree({ scale: s, decorated: i < 2 || i === 4, snow: true, layers: i < 2 || i === 4 ? 9 : 5 });
    t.position.set(x, FLOOR - 0.05, z);
    t.rotation.y = i * 1.3;
    const c = contact(s * 3, s * 2.6, 0.45); c.position.set(x, FLOOR + 0.06, z);
    env.add(t, c);
    t.userData.ground = c;
    return t;
  });
  const cabin = makeCabin(env, snow);
  const lights = garland([-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => V(k * (HOUSE + 0.2), 2.3, 1.22)), { spacing: 0.42, sag: 0.17 });
  env.add(lights);

  /* doors */
  const spillTex = canvasTex(128, (g, s) => {
    const a = g.createLinearGradient(0, 0, 0, s); a.addColorStop(0, 'rgba(255,255,255,0.85)'); a.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = a; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'destination-in';
    const b = g.createLinearGradient(0, 0, s, 0); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(0.25, '#000'); b.addColorStop(0.75, '#000'); b.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = b; g.fillRect(0, 0, s, s);
  });
  const matTex = canvasTex(256, (g, w, h) => {
    g.fillStyle = '#a5232f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff0d8'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#fff0d8'; g.font = 'bold 48px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('❄ ❄ ❄', w / 2, h / 2);
  }, 128);
  const plank = woodTex('#7a4a2a', 'rgba(40,16,4,0.9)', 1);
  const shared = { white: mat(0xf7f1e6, { roughness: 0.5 }), brass: metal(0xe0ac45, { roughness: 0.25 }), spillTex, matTex, grain: plank, wood: new THREE.MeshStandardMaterial({ map: plank, roughness: 0.7 }) };
  const doors = DOORS.map((d, i) => { const o = makeDoor(d, i, snow, shared); env.add(o.g); return o; });

  /* props */
  const lanterns = Array.from({ length: 4 }, () => { const l = makeLantern(); env.add(l); return l; });
  const drifts = [[-4.6, 0.75, 1.0, 0.28, 0.5], [4.7, 0.7, 0.9, 0.3, 0.5], [-1.22, 0.32, 0.26, 0.14, 0.22], [1.22, 0.32, 0.26, 0.15, 0.22]].map(([x, z, a, b, c]) => { const m = lump(snow, x, FLOOR, z, a, b, c); env.add(m); return m; });
  const snowman = makeSnowman(snow);
  const gifts = new THREE.Group();
  for (const [w, h, c, r, x, z, ry] of [[0.72, 0.55, 0xb8283a, 0xf2c14e, 0, 0, 0.25], [0.5, 0.68, 0x2b5a9c, 0xf5f0e6, 0.72, 0.12, -0.3], [0.42, 0.34, 0x2b7a4b, 0xd3202f, 0.3, 0.66, 0.6]]) {
    const b = makeGift(w, h, c, r); b.position.set(x, 0, z); b.rotation.y = ry; gifts.add(b);
  }
  const shadowA = contact(2.1, 1.9, 0.5), shadowB = contact(2.4, 2.0, 0.45);
  env.add(snowman, gifts, shadowA, shadowB);
  const flakes = snowfall(520, V(-9, -3, -1.5), V(9, 8, 9), 0.1);
  env.add(flakes);

  let hovered = -1, clock = 0;
  return {
    group: env,
    framing: { look: V(0, 0.06, 0), halfW: 3.7, halfH: 2.98, elev: 0.09 },
    /** Doors closer together on portrait screens */
    layout() {
      const portrait = camera.aspect < 0.8;
      const sp = portrait ? 2.02 : SPACING;
      doors.forEach((d, i) => { d.g.position.x = (i - 1) * sp; });
      cabin.layout(sp);
      this.framing.halfW = portrait ? 3.12 : 3.7;
      this.framing.elev = portrait ? 0.17 : 0.09;
      lanterns.forEach((l, i) => {
        const inner = i === 1 || i === 2;
        l.visible = !(portrait && inner);
        l.position.set(inner ? (i === 1 ? -0.5 : 0.5) * sp : (i ? 1 : -1) * (sp + (portrait ? 0.98 : 1.28)), 0.25, 0.32);
        l.scale.setScalar(inner ? 0.95 : 1.05);
      });
      for (const tr of trees) tr.visible = tr.userData.ground.visible = !portrait;     // out of the picture on a phone
      drifts[2].visible = drifts[3].visible = !portrait;
      snowman.position.set(portrait ? -1.25 : 4.55, FLOOR + 0.12, portrait ? 8.4 : 1.7);
      snowman.rotation.y = portrait ? 0.35 : -0.4;
      gifts.position.set(portrait ? 0.75 : -4.35, FLOOR + 0.03, portrait ? 7.6 : 1.5);
      shadowA.position.set(snowman.position.x, FLOOR + 0.07, snowman.position.z);
      shadowB.position.set(gifts.position.x + 0.3, FLOOR + 0.07, gifts.position.z + 0.2);
      sky.position.set(portrait ? -5 : 0, portrait ? 11 : 8.4, -17);
    },
    doorX(i) { return doors[i].g.position.x; },
    show(done) {
      this.layout();
      env.visible = true;
      doors.forEach((d, i) => {
        d.done = !!done[i];
        d.busy = false;
        d.turn = 0;
        d.angle.set(d.done ? OPEN : 0);
        d.face.map = d.signTex[d.done ? 1 : 0];
        d.swing.kick(rand(-0.5, 0.5));
      });
    },
    hide() { env.visible = false; },
    doorUnderPointer() {
      const g = pickAt(doors.map((d) => d.g), 0);
      return doors.findIndex((d) => d.g === g);
    },
    /** handle down, the door gives, light pours out, then it swings open while the camera walks in */
    async openDoor(i) {
      const d = doors[i], x = d.g.position.x;
      d.busy = true;
      const from = d.angle.x;
      const walk = setFraming({ look: V(x, -0.95, -0.4), halfW: 0.6, halfH: 0.74, elev: 0.03 }, 2.3, easeInOutCubic);
      const open = (async () => {
        if (!d.done) {
          await wait(0.2);
          sfx.latch();
          await tween(0.24, (k) => { d.turn = k; }, easeInOut);
          await tween(0.3, (k) => { d.angle.set(from + (-0.13 - from) * k); }, easeOutCubic);
          await wait(0.12);
        }
        sfx.creak();
        const a = d.angle.x;
        tween(0.4, (k) => { d.turn = Math.min(d.turn, 1 - k); });
        await tween(1.15, (k) => { d.angle.set(a + (-1.85 - a) * k); }, easeInOutCubic);
      })();
      await Promise.all([walk, open]);
    },
    update(dt, t) {
      clock += dt;
      if (pointer.type === 'mouse') {
        const h = this.doorUnderPointer();
        if (h !== hovered) { hovered = h; if (h >= 0) doors[h].swing.kick(0.9); }
      } else hovered = -1;
      doors.forEach((d, i) => {
        if (!d.busy) {
          d.angle.target = (d.done ? OPEN : 0) + (i === hovered ? -0.14 : 0) + (d.done ? 0.025 * drift(t * 0.35, i + 70) : 0);
          d.angle.update(dt);
          if (!d.done && d.angle.x > 0) { d.angle.x = 0; d.angle.v *= -0.25; }        // it knocks against the frame
        }
        d.pivot.rotation.y = d.angle.x;
        d.handle.rotation.z = d.turn * 0.75;
        const open = smooth(0, 0.7, -d.angle.x);
        d.spill.material.opacity = 0.55 * open;
        d.halo.material.opacity = 0.12 * open;
        d.wreath.rotation.z = clamp(d.angle.v * 0.05, -0.12, 0.12);
        d.swing.target = 0.035 * drift(clock * 0.5, i + 80);
        d.sign.rotation.x = d.swing.update(dt);
        d.sign.rotation.z = 0.012 * drift(clock * 0.4, i + 90);
        d.hover.target = i === hovered ? 1.05 : 1;
        d.board.scale.setScalar(d.hover.update(dt));
      });
      trees.forEach((tr) => tr.visible && tr.userData.update(t));
      lanterns.forEach((l, i) => l.visible && l.userData.update(t, i));
      lights.userData.update(t);
      cabin.update(dt, t);
      flakes.userData.update(dt, t);
    },
  };
}
