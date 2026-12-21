import { THREE, V, Spring, Spring3, mat, canvasTex, rand, clamp, lerp, smooth, drift } from './core.js';
import { sphere, ellipsoid, capsule, smin, smax, sculpt, gradient } from './sdf.js';
import { SKIN, SoftTube, skinMat, fabric, fur, part, tube, knitTex } from './shapes.js';
import { handMaterial } from './baby.js';
import { makeFace } from './face.js';

/*
 * The big brother: same skin, same facial rig as the baby, but the proportions of a five year old,
 * a messy fringe, a Christmas jumper and a reindeer headband that wobbles every time he moves.
 * The head is sculpted at the baby's scale and then shrunk, so that expressions behave the same way.
 */
const HEAD_SCALE = 0.64;
const headF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.22, -0.12, 1.13, 1.1, 1.1);
  d = smin(d, ellipsoid(x, y, z, 0, -0.42, 0.2, 0.76, 0.6, 0.72), 0.45);       // jaw
  d = smin(d, sphere(ax, y, z, 0.42, -0.36, 0.5, 0.45), 0.4);                  // cheeks
  d = smin(d, sphere(x, y, z, 0, -0.88, 0.6, 0.18), 0.3);                      // chin
  d = smin(d, sphere(x, y, z, 0, -0.46, 0.84, 0.24), 0.3);                     // muzzle
  d = smax(d, -sphere(ax, y, z, 0.42, 0.04, 1.33, 0.31), 0.28);                // eye sockets
  d = smin(d, capsule(x, y, z, 0, 0.1, 0.96, 0, -0.12, 1.1, 0.05, 0.08), 0.16);
  d = smin(d, ellipsoid(x, y, z, 0, -0.17, 1.17, 0.13, 0.1, 0.12), 0.09);      // nose
  d = smin(d, ellipsoid(ax, y, z, 1.13, -0.08, -0.08, 0.13, 0.29, 0.21), 0.08); // ears that stick out
  return smax(d, -ellipsoid(ax, y, z, 1.27, -0.05, 0.0, 0.09, 0.18, 0.11), 0.07);
};
const base = new THREE.Color(SKIN), blush = new THREE.Color(0xf5808a), deep = new THREE.Color(0xe39478);
const spot = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
const headPaint = (x, y, z, nx, ny, nz, c) => {
  const ax = Math.abs(x);
  c.copy(base).lerp(deep, 0.4 * clamp(-ny * 0.9 - 0.1));
  c.lerp(blush, 0.42 * spot(ax, y, z, 0.72, -0.3, 0.86, 0.34));
  c.lerp(blush, 0.45 * spot(x, y, z, 0, -0.17, 1.27, 0.15));
  c.lerp(blush, 0.55 * spot(ax, y, z, 1.22, -0.07, 0, 0.26));
};
const LOCKS = [ // fringe: root, middle, tip
  [0.42, 1.2, 0.3, -0.3, 1.02, 0.86, -0.82, 0.52, 0.86], [0.45, 1.2, 0.32, -0.02, 0.98, 0.98, -0.46, 0.52, 1.06],
  [0.5, 1.18, 0.32, 0.24, 0.95, 1.0, -0.1, 0.56, 1.13], [0.55, 1.15, 0.3, 0.48, 0.9, 0.94, 0.28, 0.56, 1.08],
  [0.6, 1.12, 0.28, 0.74, 0.82, 0.78, 0.66, 0.5, 0.93], [0.7, 1.05, 0.2, 0.98, 0.62, 0.52, 0.98, 0.2, 0.62],
  [-0.3, 1.2, 0.3, -0.92, 0.74, 0.56, -1.05, 0.22, 0.56],
];
const hairF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.32, -0.2, 1.27, 1.16, 1.17);
  d = smax(d, (y - 0.86) * -0.617 + (z - 0.82) * 0.787, 0.14);                 // hairline
  d = smax(d, -(y + 0.52 + 0.1 * z), 0.16);
  d = smax(d, -sphere(ax, y, z, 1.3, -0.1, 0.0, 0.36), 0.1);                   // around the ears
  const a = Math.atan2(x - 0.2, z + 0.35);
  d += 0.02 * Math.sin(a * 15 + Math.sin(y * 3) * 1.5) + 0.01 * Math.sin(a * 31 + y * 5);
  for (const l of LOCKS) {
    const k = smin(capsule(x, y, z, l[0], l[1], l[2], l[3], l[4], l[5], 0.2, 0.19), capsule(x, y, z, l[3], l[4], l[5], l[6], l[7], l[8], 0.19, 0.035), 0.05);
    d = smin(d, k, 0.06);
  }
  d = smin(d, capsule(x, y, z, 0.12, 1.36, -0.45, 0.34, 1.72, -0.42, 0.15, 0.02), 0.12); // cowlick
  return smin(d, capsule(x, y, z, 0.0, 1.36, -0.5, -0.1, 1.66, -0.66, 0.13, 0.02), 0.12);
};
const antlerF = (x, y, z) => {
  let d = capsule(x, y, z, 0, -0.05, 0, 0.1, 0.4, 0, 0.13, 0.115);
  d = smin(d, capsule(x, y, z, 0.1, 0.4, 0, 0.42, 0.86, 0.02, 0.115, 0.075), 0.08);
  d = smin(d, capsule(x, y, z, 0.07, 0.36, 0, -0.18, 0.7, 0.04, 0.09, 0.07), 0.08);
  return smin(d, capsule(x, y, z, 0.24, 0.62, 0, 0.62, 0.6, 0.04, 0.085, 0.065), 0.08);
};
const handF = (x, y, z) => {
  let d = ellipsoid(x, y, z, 0, 0, 0, 0.29, 0.33, 0.155);
  for (let i = 0; i < 4; i++) {
    const k = i - 1.5, top = 0.64 - Math.abs(k + 0.2) * 0.07;
    d = smin(d, capsule(x, y, z, k * 0.135, 0.2, 0, k * 0.19, top, 0.02, 0.078, 0.066), 0.045);
  }
  d = smin(d, capsule(x, y, z, -0.17, -0.08, 0.04, -0.47, 0.2, 0.1, 0.1, 0.07), 0.08);
  d = smin(d, sphere(x, y, z, -0.15, -0.1, 0.08, 0.12), 0.1);
  return smin(d, capsule(x, y, z, 0, -0.2, -0.01, 0, -0.5, -0.02, 0.15, 0.14), 0.1);
};
const handPaint = (x, y, z, nx, ny, nz, c) => c.copy(base).lerp(blush, 0.35 * clamp((y - 0.44) * 5) + 0.2 * clamp(nz) * spot(x, y, 0, 0, -0.02, 0, 0.3));
const jumperF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 1.32, 0.02, 0.54, 0.52, 0.43);
  d = smin(d, ellipsoid(x, y, z, 0, 1.68, -0.02, 0.46, 0.36, 0.35), 0.28);
  d = smin(d, sphere(ax, y, z, 0.4, 1.79, -0.02, 0.19), 0.18);
  return smax(d, -(y - 0.98), 0.08);
};
const hipsF = (x, y, z) => smin(ellipsoid(x, y, z, 0, 0.98, 0, 0.45, 0.3, 0.36), capsule(Math.abs(x), y, z, 0.23, 0.95, 0, 0.25, 0.7, 0, 0.23, 0.21), 0.12);
const bootF = (x, y, z) => {
  let d = capsule(x, y, z, 0, 0.02, 0, 0, 0.26, -0.02, 0.17, 0.19);
  d = smin(d, capsule(x, y, z, 0, -0.03, 0, 0, -0.05, 0.27, 0.15, 0.17), 0.1);
  return smax(d, -(y + 0.16), 0.05);
};

/** Fair Isle jumper: one repeat of the pattern across, the whole torso in height */
const jumperTex = canvasTex(256, (g, w, h) => {
  const n = 16, rows = 44, c = w / n, r = h / rows;
  g.fillStyle = '#2c7a4b'; g.fillRect(0, 0, w, h);
  const put = (x, y, col) => { g.fillStyle = col; g.fillRect(((x + n) % n) * c, y * r, c + 0.5, r + 0.5); };
  const fill = (y, col) => { for (let x = 0; x < n; x++) put(x, y, col); };
  const cream = '#fff3e0', red = '#cf2f3d';
  for (let y = 0; y < rows; y++) if (y % 6 === 3 && (y < 9 || y > 32)) for (let x = (y % 12 === 3 ? 2 : 6); x < n; x += 8) put(x, y, cream);
  // the band: borders, zig zags and a snowflake
  fill(12, cream); fill(13, red); fill(14, cream); fill(28, cream); fill(29, red); fill(30, cream);
  for (let y = 15; y < 28; y++) fill(y, red);
  for (let x = 0; x < n; x++) { const z = Math.abs((x % 4) - 2); put(x, 15 + z, cream); put(x, 27 - z, cream); }
  const flake = ['...x...x...', '....x.x....', 'x....x....x', '.x.x.x.x.x.', '..x..x..x..', '...xxxxx...', '..x..x..x..', '.x.x.x.x.x.', 'x....x....x', '....x.x....', '...x...x...'];
  flake.forEach((s, y) => [...s].forEach((q, x) => { if (q === 'x') put(x + 3, y + 16, cream); }));
}, 704, { repeat: [10 / (Math.PI * 2), 1 / 1.3] });
jumperTex.offset.set(0.5, -0.92 / 1.3);
const scarfTex = canvasTex(64, (g, w, h) => {
  g.fillStyle = '#d0303e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff3e0';
  for (const y of [0.04, 0.12, 0.3, 0.55, 0.8]) g.fillRect(0, y * h, w, h * 0.045);
}, 512);

/** orientation of a hand from where the fingers point and where the palm looks */
const _x = V(), _y = V(), _zz = V(), _m = new THREE.Matrix4();
const aim = (q, f, p) => { _y.copy(f).normalize(); _zz.copy(p).addScaledVector(_y, -p.dot(_y)).normalize(); _x.crossVectors(_y, _zz); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _zz)); };
const Z = V(0, 0, 1);

export function makeBrother() {
  const group = new THREE.Group(), rig = new THREE.Group();
  group.add(rig);
  const wool = (o = {}) => fabric(0x2c7a4b, { bump: knitTex, repeat: 4, scale: 1.5, ...o });
  const denim = fabric(0x39598f, { repeat: 6, scale: 1.1, fuzz: 0.35 });

  /* body */
  const jumper = part(sculpt(jumperF, [-0.75, 0.85, -0.6, 0.75, 2.2, 0.6], 0.045), wool({ color: 0xffffff, map: jumperTex, repeat: 2.6 }));
  const ribs = new THREE.TorusGeometry(0.43, 0.065, 12, 160);
  { const p = ribs.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + 0.012 * Math.sin(a * 60); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } ribs.computeVertexNormals(); }
  const hem = part(ribs, wool(), 0, 1.0, 0.02);
  hem.rotation.x = Math.PI / 2; hem.scale.set(1.06, 0.86, 1);
  rig.add(jumper, hem, part(sculpt(hipsF, [-0.6, 0.45, -0.5, 0.6, 1.4, 0.5], 0.05), denim));

  /* scarf: a loop and one end that swings */
  const scarfM = fabric(0xffffff, { map: scarfTex, bump: knitTex, repeat: 4, scale: 1.6 });
  const loop = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return V(Math.cos(a) * 0.32, 2.03 + 0.035 * Math.sin(a * 2 + 1) - 0.05 * Math.sin(a), Math.sin(a) * 0.29 + 0.02); });
  rig.add(tube(loop, (u) => 0.125 + 0.012 * Math.sin(u * 40), scarfM, { rings: 60, sides: 14, caps: false, ref: V(0, 1, 0) }));
  const knot = part(new THREE.SphereGeometry(0.13, 20, 14), scarfM, 0.16, 1.97, 0.35);
  knot.scale.set(1, 0.95, 0.75);
  const tail = new SoftTube(scarfM, { rings: 20, sides: 14, flat: 0.34, radius: (u) => 0.1 + 0.05 * u });
  const fringe = new THREE.Group();
  for (let i = -3; i <= 3; i++) fringe.add(tube([V(i * 0.042, 0.02, 0), V(i * 0.046, -0.07, 0.01), V(i * 0.052, -0.13, 0)], 0.015, fabric(0xfff3e0), { rings: 6, sides: 6 }));
  rig.add(knot, tail.mesh, fringe);
  const tailN = [0.18, 0.4, 0.62].map((y, i) => new Spring3(V(0, 0, 0), [5, 2.6, 1.8][i], [0.5, 0.35, 0.25][i]));
  const tailP = [V(0.17, 1.95, 0.41), V(), V(), V()];

  /* head */
  const neck = new THREE.Group(), head = new THREE.Group();
  neck.position.y = 2.02;
  head.position.y = 0.74;
  head.scale.setScalar(HEAD_SCALE);
  neck.add(part(new THREE.CylinderGeometry(0.17, 0.2, 0.4, 20), skinMat(SKIN), 0, 0.08, 0), head);
  rig.add(neck);
  const face = makeFace({
    head, geometry: sculpt(headF, [-1.4, -1.25, -1.35, 1.4, 1.5, 1.4], 0.055, { color: headPaint }), f: headF, skin: SKIN,
    eye: { x: 0.42, y: 0.05, r: 0.245, sink: 0.46, toe: 0.15, iris: ['#23402c', '#4f7f4a', '#a9bd6a'] },
    mouth: { y: -0.5, r: 0.026, color: 0xd9776f },
    brow: { y: 0.39, dx: 0.02, w: 0.34, r: 0.036, arch: 0.18, color: 0x5a3219 },
    cheek: { x: 0.6, y: -0.38, z: 0.74, r: 0.36 }, teeth: 'kid', lashes: false, throatSize: [0.5, 0.34, 0.34, 0.14],
  });
  const hairM = mat(0x6e3f20, { roughness: 0.62, envMapIntensity: 0.9 });
  head.add(part(sculpt(hairF, [-1.5, -0.8, -1.6, 1.5, 1.9, 1.5], 0.05), hairM));
  const freckleM = new THREE.MeshStandardMaterial({ color: 0xcf8a63, roughness: 0.7 }), n = V(), q0 = V();
  const freckles = [[0.44, -0.27], [0.57, -0.2], [0.55, -0.34], [0.69, -0.27], [0.35, -0.2]].flatMap(([x, y]) => [-1, 1].map((s) => {
    const p = V(s * x + rand(-0.02, 0.02), y + rand(-0.02, 0.02), 0);
    p.z = face.Z(p.x, p.y);
    const m = new THREE.Mesh(new THREE.SphereGeometry(rand(0.02, 0.03), 10, 8), freckleM);
    m.quaternion.setFromUnitVectors(Z, gradient(headF, p.x, p.y, p.z, n));
    m.scale.z = 0.25;
    m.raycast = () => {};
    head.add(m);
    return { m, p };
  }));

  /* reindeer headband */
  const arc = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 1.06 - 0.09; return V(Math.cos(a) * 1.32, 0.32 + Math.sin(a) * 1.25, -0.06); });
  head.add(tube(arc, 0.055, fabric(0xc42335, { fuzz: 0.5 }), { rings: 60, sides: 12 }));
  const antlerG = sculpt(antlerF, [-0.35, -0.25, -0.2, 0.8, 1.05, 0.25], 0.04), antlerM = fabric(0x9a6233, { scale: 1.2, fuzz: 0.9 });
  const antlers = [-1, 1].map((s) => {
    const g = new THREE.Group(), m = part(antlerG, antlerM);
    m.scale.x = s;
    if (s < 0) { m.geometry = mirrored(antlerG); m.scale.x = 1; }
    g.position.set(s * 0.56, 1.42, -0.06);
    const ear = part(new THREE.SphereGeometry(0.2, 20, 14), antlerM, s * 0.42, -0.12, 0.03);
    ear.scale.set(1.5, 0.75, 0.4); ear.rotation.z = -s * 0.35;
    const inner = part(new THREE.SphereGeometry(0.2, 20, 14), fabric(0xf3b9a0), s * 0.43, -0.13, 0.075);
    inner.scale.set(1.1, 0.48, 0.25); inner.rotation.z = -s * 0.35;
    g.add(m, ear, inner);
    head.add(g);
    return { g, s, rz: new Spring(0, 3.4 + s * 0.25, 0.16), rx: new Spring(0, 3.8, 0.18) };
  });

  /* arms */
  const handG = sculpt(handF, [-0.65, -0.75, -0.3, 0.45, 0.85, 0.3], 0.033, { color: handPaint });
  const arms = [-1, 1].map((s) => {
    const { m, u } = handMaterial(), hand = part(s < 0 ? handG : mirrored(handG), m);
    hand.scale.setScalar(0.52);
    const sleeve = new SoftTube(wool({ repeat: 1 }), { rings: 24, sides: 18, caps: true, uv: [4, 5], radius: (k) => lerp(0.185, 0.135, k) + 0.012 * Math.sin(k * 26) * k });
    const cuff = part(new THREE.TorusGeometry(0.105, 0.05, 12, 28), wool());
    rig.add(hand, sleeve.mesh, cuff);
    return { s, hand, sleeve, cuff, u, shoulder: V(s * 0.43, 1.78, 0), pos: new Spring3(V(s * 0.72, 1.05, 0.15), 3, 0.55), want: new THREE.Quaternion(), f: V(s * 0.2, -1, 0.1), p: V(-s, 0, 0.3), curl: new Spring(0.3, 4, 0.7), pole: V(s * 0.6, -0.8, -0.35), pts: [V(), V(), V()] };
  });

  /* legs stand on the ground, the body moves over them */
  const bootG = sculpt(bootF, [-0.3, -0.3, -0.3, 0.3, 0.55, 0.55], 0.035);
  const legs = [-1, 1].map((s) => {
    const leg = new SoftTube(denim, { rings: 22, sides: 18, caps: true, radius: (k) => lerp(0.21, 0.18, k) + 0.006 * Math.sin(k * 30) * k });
    const boot = part(bootG, fabric(0xb3283a, { repeat: 2, fuzz: 0.4 }));
    const sole = part(new THREE.CapsuleGeometry(0.15, 0.27, 6, 20), mat(0xfff3e0, { roughness: 0.8 }), 0, -0.155, 0.12);
    sole.rotation.x = Math.PI / 2; sole.scale.set(1.12, 1, 0.3);
    const trim = part(new THREE.TorusGeometry(0.2, 0.055, 12, 32), mat(0xffffff, { roughness: 1 }), 0, 0.3, -0.02);
    trim.rotation.x = Math.PI / 2;
    trim.add(fur(trim.geometry, { color: 0xfffaf4, length: 0.06, density: 30, layers: 10 }));
    boot.add(sole, trim);
    group.add(leg.mesh, boot);
    return { s, leg, boot, lift: new Spring(0, 5, 0.6), pts: [V(), V(), V()] };
  });

  /* ---- acting ---- */
  const yaw = new Spring(0, 1.8, 0.55), pitch = new Spring(0, 1.8, 0.55), roll = new Spring(0, 1.7, 0.45);
  const crouch = new Spring(0, 3, 0.34), sway = new Spring(0, 1.6, 0.6), twist = new Spring(0, 1.6, 0.6);
  const tmp = V(), t2 = V(), e0 = new THREE.Euler(), qh = new THREE.Quaternion();
  let clock = 0, seed = rand(0, 40), prevV = 0, first = true, stomp = 0;
  const A = (a, x, y, z, f, p, curl) => { a.pos.target.set(a.s * x, y, z); a.f.set(a.s * f[0], f[1], f[2]); a.p.set(a.s * p[0], p[1], p[2]); a.curl.target = curl; };
  const rest = (a, t) => A(a, 0.7 + drift(t * 0.5, a.s) * 0.04, 1.02, 0.16, [0.12, -1, 0.15], [-1, 0, 0.2], 0.35);
  /* every gesture receives the inner arm (towards the middle of the screen), the outer one, time and time since it began */
  const GESTURES = {
    rest: (i, o, t) => { rest(i, t); rest(o, t); },
    /** hand by the mouth, calling out */
    call: (i, o, t) => { A(i, 0.56, 2.32 + Math.sin(t * 5) * 0.02, 0.62, [-0.25, 1, 0.1], [-0.9, 0, 0.35], 0.12); rest(o, t); api.nod = -0.12; },
    wave: (i, o, t) => {
      const s = Math.sin(t * 8.4), s2 = Math.sin(t * 8.4 - 0.7);
      A(i, 0.86 + s * 0.13, 2.36 - Math.abs(s) * 0.03, 0.3, [0.2 + s2 * 0.42, 1, 0.08], [0, 0, 1], 0.05); rest(o, t);
      crouch.target = Math.sin(t * 4.2) * 0.02; api.sway = 0.05 * Math.sin(t * 2.1);
    },
    /** both arms out, hands opening and closing: pick me up! */
    reach: (i, o, t) => {
      const c = 0.5 + 0.5 * Math.sin(t * 7), b = Math.max(0, Math.sin(t * 3.5));
      A(i, 0.62, 2.02 + b * 0.1, 0.78, [0.12, 0.8, 0.6], [-0.15, -0.35, 1], c * 0.75);
      A(o, 0.5, 1.98 + b * 0.1, 0.78, [0.12, 0.8, 0.6], [-0.15, -0.35, 1], c * 0.75);
      crouch.target = b * 0.1 - 0.05; api.nod = -0.08;
    },
    /** rubbing his tummy */
    yum: (i, o, t) => {
      A(i, 0.05 + Math.cos(t * 5) * 0.13, 1.42 + Math.sin(t * 5) * 0.1, 0.6, [-1, 0.12, 0.12], [0, 0, -1], 0.15); rest(o, t);
      api.tilt = 0.12 * Math.sin(t * 2.5); api.nod = 0.05;
    },
    /** no no no */
    nope: (i, o, t) => {
      const s = Math.sin(t * 7.5);
      A(i, 0.74 + s * 0.1, 2.12, 0.5, [s * 0.5, 1, 0.1], [0, 0, 1], 0.1);
      A(o, 0.72 - s * 0.1, 2.08, 0.5, [-s * 0.5, 1, 0.1], [0, 0, 1], 0.1);
      api.turn = 0.36 * Math.sin(t * 5.2);
    },
    /** fireworks: gather, then throw both arms up */
    boom: (i, o, t, g) => {
      const c = (g % 1.5) / 1.5, up = smooth(0.38, 0.5, c) * (1 - smooth(0.82, 1, c));
      for (const a of [i, o]) A(a, lerp(0.3, 0.92, up), lerp(1.6, 2.62, up), lerp(0.62, 0.2, up), [lerp(-0.2, 0.45, up), 1, 0.15], [0, 0, 1], up > 0.5 ? 0 : 1);
      crouch.target = lerp(0.1 * smooth(0, 0.3, c), -0.09, up); api.nod = -0.18 * up;
    },
    /** look what I can do: one hand points at himself, then both arms open */
    look: (i, o, t) => {
      const k = 0.5 + 0.5 * Math.sin(t * 3.4);
      A(i, lerp(0.2, 0.98, k), lerp(1.7, 1.95, k), lerp(0.62, 0.35, k), [lerp(-1, 0.75, k), 0.55, 0.15], [0, lerp(-0.2, 0.3, k), lerp(-1, 1, k) || 0.1], lerp(0.5, 0.05, k));
      rest(o, t); api.tilt = (k - 0.5) * 0.2;
    },
    happy: (i, o, t, g) => {
      const s = Math.sin(t * 9);
      for (const a of [i, o]) A(a, 0.72 + s * 0.05, 2.5, 0.28, [0.28 + s * 0.12, 1, 0.1], [0, 0, 1], 0.05);
      const c = (g * 1.9) % 1;                       // hop: crouch, fly, land
      crouch.target = c < 0.25 ? 0.16 : -0.06;
      api.jump = c > 0.25 && c < 0.85 ? 0.3 * Math.sin(((c - 0.25) / 0.6) * Math.PI) : 0;
    },
    /** fists up and down, feet stomping, head shaking */
    tantrum: (i, o, t, g) => {
      const w = t * 15;
      A(i, 0.6, 1.62 + Math.sin(w) * 0.34, 0.5, [0.05, 1, 0.25], [-0.45, 0, 1], 1.12);
      A(o, 0.6, 1.62 - Math.sin(w) * 0.34, 0.5, [0.05, 1, 0.25], [-0.45, 0, 1], 1.12);
      api.turn = 0.3 * Math.sin(t * 9); api.nod = 0.1; crouch.target = 0.05 + 0.05 * Math.abs(Math.sin(w * 0.5));
      legs[0].lift.target = Math.max(0, Math.sin(w * 0.5)) * 0.42; legs[1].lift.target = Math.max(0, -Math.sin(w * 0.5)) * 0.42;
      const st = Math.floor(w * 0.5 / Math.PI);
      if (st !== stomp) { stomp = st; api.onStomp?.(); }
    },
  };
  let gesture = 'rest', gestureT = 0;
  const api = {
    group, rig, head, neck, face, arms, crouch,
    inner: -1,                 // which hand is towards the middle of the screen
    lookTarget: V(0, 2.6, 12),
    talk: 0, nod: 0, tilt: 0, turn: 0, sway: 0, jump: 0, mood: 'smile',
    onStomp: null,
    act(name) { if (gesture !== name) { gesture = name; gestureT = 0; } },
    setMouth(kind) { api.mood = kind; face.set(kind); },
    snap(kind) { api.mood = kind; face.snap(kind); first = true; for (const s of [yaw, pitch, roll, sway, twist, crouch]) s.set(0); },
    update(dt, time) {
      clock += dt; gestureT += dt;
      const T = time + seed;
      api.nod = api.tilt = api.turn = api.sway = api.jump = 0;
      crouch.target = 0;
      for (const l of legs) l.lift.target = 0;
      const inner = arms[api.inner < 0 ? 0 : 1], outer = arms[api.inner < 0 ? 1 : 0];
      GESTURES[gesture](inner, outer, clock, gestureT);

      /* syllables */
      if (api.talk > 0) {
        api.talk -= dt;
        const k = Math.sin(clock * 21) > -0.25 ? 'shout' : 'smile';
        if (face.expr !== k) face.set(k);
        if (api.talk <= 0) face.set(api.mood);
      }

      /* body over planted feet */
      const br = Math.sin(T * 2.1) * 0.5 + 0.5;
      crouch.update(dt);
      sway.target = api.sway + drift(T * 0.4, 5) * 0.03; twist.target = api.turn * -0.3 + drift(T * 0.35, 6) * 0.05;
      sway.update(dt); twist.update(dt);
      rig.position.set(sway.x * 0.6, -crouch.x + api.jump, 0);
      rig.rotation.set(crouch.x * 0.5, twist.x, -sway.x);
      jumper.scale.set(1 + br * 0.012, 1, 1 + br * 0.024);

      /* head */
      neck.updateWorldMatrix(true, false);
      neck.worldToLocal(tmp.copy(api.lookTarget)).sub(head.position);
      yaw.target = clamp(Math.atan2(tmp.x, Math.max(0.6, tmp.z)), -0.9, 0.9) * 0.6 + api.turn + drift(T * 0.45, 7) * 0.07;
      pitch.target = clamp(-Math.atan2(tmp.y, Math.max(0.8, tmp.z)), -0.6, 0.6) * 0.5 + api.nod + drift(T * 0.4, 8) * 0.05;
      roll.target = api.tilt + drift(T * 0.33, 9) * 0.09;
      if (first) { yaw.set(yaw.target); pitch.set(pitch.target); }
      yaw.update(dt); pitch.update(dt); roll.update(dt);
      neck.rotation.set(pitch.x * 0.5, yaw.x * 0.45, roll.x * 0.6, 'YXZ');
      head.rotation.set(pitch.x * 0.5, yaw.x * 0.55, roll.x * 0.4, 'YXZ');
      const q = clamp(crouch.v * 0.03, -0.07, 0.07);
      head.scale.set(HEAD_SCALE * (1 + q * 0.5), HEAD_SCALE * (1 - q), HEAD_SCALE * (1 + q * 0.5));

      /* hands */
      for (const a of arms) {
        if (first) a.pos.set(a.pos.target);
        a.hand.position.copy(a.pos.update(dt));
        aim(a.want, a.f, a.p);
        a.hand.quaternion.slerp(a.want, first ? 1 : 1 - Math.exp(-13 * dt));
        a.u.value = clamp(a.curl.update(dt), 0, 1.15);
        const [s, e, w] = a.pts;
        s.copy(a.shoulder);
        w.set(0, -0.24, 0).applyQuaternion(a.hand.quaternion).add(a.hand.position);
        const len = tmp.subVectors(w, s).length(), bend = Math.sqrt(Math.max(0.002, 0.46 * 0.46 - len * len * 0.25));
        t2.copy(a.pole).addScaledVector(tmp, -a.pole.dot(tmp) / (len * len || 1)).normalize();
        e.copy(s).lerp(w, 0.5).addScaledVector(t2, bend);
        a.sleeve.update(a.pts, Z);
        a.cuff.position.copy(w);
        a.cuff.quaternion.setFromUnitVectors(Z, tmp.subVectors(w, e).normalize());
      }

      /* legs */
      for (const l of legs) {
        const up = Math.max(0, l.lift.update(dt)) + api.jump * 0.85, tuck = api.jump * 0.5;
        l.boot.position.set(l.s * 0.27, 0.1 + up, tuck * -0.35 + l.lift.x * 0.3);
        l.boot.rotation.set(tuck * 1.1 - l.lift.x * 0.3, l.s * 0.22, 0);
        const [h, k, f] = l.pts;
        h.set(l.s * 0.24, 0.86, 0).applyEuler(e0.set(rig.rotation.x, rig.rotation.y, rig.rotation.z)).add(rig.position);
        f.set(l.s * 0.27, 0.3 + up, l.boot.position.z);
        const len = tmp.subVectors(f, h).length();
        k.copy(h).lerp(f, 0.5); k.z += Math.sqrt(Math.max(0.004, 0.3 * 0.3 - len * len * 0.25)); k.x += l.s * 0.03;
        l.leg.update(l.pts, Z);
      }

      /* what is only attached keeps moving when he stops: antlers and scarf */
      const vy = roll.v + yaw.v * 0.6;
      for (const a of antlers) {
        a.rz.kick(clamp((vy - prevV) * -1.6, -2, 2)); a.rx.kick(clamp(crouch.v * dt * 14, -2, 2));
        a.g.rotation.set(clamp(a.rx.update(dt), -0.4, 0.4), 0, -a.s * 0.1 + clamp(a.rz.update(dt), -0.4, 0.4));
      }
      prevV = vy;
      tailN.forEach((o, i) => {
        o.target.set(rig.rotation.z * 0.4 * (i + 1) - yaw.v * 0.03 * (i + 1), 0, 0.02);
        if (!first) o.v.y += clamp(crouch.v * 0.4, -1, 1) * dt * 20;
        o.update(dt);
        tailP[i + 1].set(0.17 + 0.03 * (i + 1) + clamp(o.x.x, -0.3, 0.3), 1.95 - 0.21 * (i + 1) + clamp(o.x.y, -0.05, 0.15), 0.45 + 0.03 * Math.sin(i * 1.4) + clamp(o.x.z, 0, 0.2));
      });
      tail.update(tailP, Z);
      tmp.subVectors(tailP[3], tailP[2]).normalize();
      fringe.position.copy(tailP[3]).addScaledVector(tmp, 0.05);
      fringe.quaternion.copy(qh.setFromUnitVectors(t2.set(0, -1, 0), tmp));

      /* face */
      face.gaze.copy(api.lookTarget);
      face.update(dt, T);
      for (const f of freckles) face.displace(f.p, q0) && f.m.position.copy(q0);
      first = false;
    },
  };
  api.snap('smile');
  return api;
}

/** left/right copy of a geometry, with the winding fixed */
function mirrored(g) {
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, i = m.index;
  for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); n.setX(k, -n.getX(k)); }
  for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  return m;
}
