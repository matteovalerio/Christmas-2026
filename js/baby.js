import { THREE, V, Spring, Spring3, mat, canvasTex, rand, clamp, lerp, drift } from './core.js';
import { sphere, ellipsoid, capsule, smin, smax, sculpt, frontZ } from './sdf.js';
import { SKIN, SoftTube, skinMat, fabric, fur, part, tube, plastic, knitTex } from './shapes.js';
import { makeFace } from './face.js';

export { SKIN };
const RED = 0xc42335;

/* ---------------- Sculptures (built once, shared by every level) ---------------- */
const headF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.2, -0.1, 1.24, 1.1, 1.14);
  const cheeks = smin(sphere(x, y, z, 0.44, -0.4, 0.42, 0.6), sphere(x, y, z, -0.44, -0.4, 0.42, 0.6), 0.5);
  d = smin(d, cheeks, 0.5);                                                   // chubby cheeks
  d = smin(d, sphere(x, y, z, 0, -0.84, 0.55, 0.24), 0.36);                   // little chin
  d = smin(d, sphere(x, y, z, 0, -0.45, 0.88, 0.26), 0.3);                    // muzzle
  d = smax(d, -sphere(ax, y, z, 0.43, 0.08, 1.36, 0.32), 0.28);               // eye sockets
  d = smin(d, ellipsoid(x, y, z, 0, -0.12, 1.15, 0.14, 0.11, 0.12), 0.1);     // button nose
  d = smin(d, ellipsoid(ax, y, z, 1.2, -0.08, -0.1, 0.13, 0.27, 0.2), 0.09);  // ears
  d = smax(d, -ellipsoid(ax, y, z, 1.36, -0.05, -0.02, 0.09, 0.16, 0.1), 0.08);
  return d;
};
const base = new THREE.Color(SKIN), blush = new THREE.Color(0xf5808a), deep = new THREE.Color(0xe99a80);
const spot = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
const headPaint = (x, y, z, nx, ny, nz, c) => {
  const ax = Math.abs(x);
  c.copy(base);
  c.lerp(deep, 0.35 * clamp(-ny * 0.9 - 0.1));
  c.lerp(blush, 0.62 * spot(ax, y, z, 0.76, -0.32, 0.92, 0.36));
  c.lerp(blush, 0.42 * spot(x, y, z, 0, -0.13, 1.28, 0.15));
  c.lerp(blush, 0.5 * spot(ax, y, z, 1.3, -0.07, 0, 0.26));
  c.lerp(blush, 0.2 * spot(x, y, z, 0, -0.84, 0.78, 0.2));
};
const handF = (x, y, z) => {
  let d = ellipsoid(x, y, z, 0, 0, 0, 0.33, 0.35, 0.2);
  for (let i = 0; i < 4; i++) {
    const k = i - 1.5, top = 0.52 - Math.abs(k) * 0.05 - (k > 1 ? 0.03 : 0);
    d = smin(d, capsule(x, y, z, k * 0.15, 0.2, 0, k * 0.195, top, 0.02, 0.09, 0.078), 0.055);
  }
  d = smin(d, capsule(x, y, z, -0.2, -0.08, 0.04, -0.46, 0.13, 0.1, 0.11, 0.085), 0.08);  // thumb
  d = smin(d, sphere(x, y, z, -0.17, -0.1, 0.1, 0.13), 0.1);                              // thumb pad
  return smin(d, capsule(x, y, z, 0, -0.2, -0.01, 0, -0.5, -0.03, 0.18, 0.17), 0.1);       // wrist
};
const handPaint = (x, y, z, nx, ny, nz, c) => {
  c.copy(base);
  c.lerp(blush, 0.4 * clamp((y - 0.36) * 5) + 0.22 * clamp(nz) * spot(x, y, 0, 0, -0.02, 0, 0.3) + 0.35 * spot(x, y, z, -0.47, 0.14, 0.12, 0.12));
};
const footF = (x, y, z) => {
  let d = sphere(x, y, z, 0, -0.02, -0.02, 0.19);
  d = smin(d, capsule(x, y, z, 0, -0.05, 0, 0.01, -0.34, 0.02, 0.17, 0.185), 0.12);
  const toes = [[-0.145, -0.52, 0.085], [-0.045, -0.535, 0.062], [0.04, -0.52, 0.057], [0.115, -0.49, 0.052], [0.178, -0.45, 0.048]];
  for (const [tx, ty, r] of toes) d = smin(d, sphere(x, y, z, tx, ty, 0.05, r), 0.045);
  return smin(d, capsule(x, y, z, 0, 0.05, -0.02, 0, 0.32, -0.02, 0.17, 0.18), 0.1);
};
const footPaint = (x, y, z, nx, ny, nz, c) => {
  c.copy(base);
  c.lerp(blush, 0.45 * clamp((-0.44 - y) * 7) + 0.3 * spot(x, y, z, 0, -0.08, 0.17, 0.2) + 0.25 * spot(x, y, z, 0, -0.36, 0.2, 0.16));
};
const HIPS = V(0, -2.35, 0.05);
const hipsF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, HIPS.x, HIPS.y, HIPS.z, 0.84, 0.66, 0.56);
  return smin(d, capsule(ax, y, z, 0.35, -2.5, 0.08, 0.72, -2.66, 0.18, 0.33, 0.29), 0.16);
};
const torsoSeatedF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, -1.85, -0.1, 1.12, 0.95, 0.88);
  d = smin(d, ellipsoid(x, y, z, 0, -1.15, -0.12, 0.74, 0.55, 0.6), 0.4);
  return smin(d, sphere(ax, y, z, 0.66, -1.08, -0.05, 0.33), 0.25);
};
const torsoLyingF = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, -1.48, -0.1, 1.0, 0.72, 0.74);
  d = smin(d, ellipsoid(x, y, z, 0, -1.0, -0.12, 0.76, 0.5, 0.58), 0.35);
  d = smin(d, sphere(ax, y, z, 0.68, -0.98, -0.05, 0.31), 0.25);
  return smax(d, -(y + 2.02), 0.12);
};
const lazy = (fn) => { let g; return () => (g ??= fn()); };
const HEAD = lazy(() => sculpt(headF, [-1.5, -1.3, -1.45, 1.5, 1.5, 1.5], 0.052, { color: headPaint }));
const HAND = lazy(() => sculpt(handF, [-0.7, -0.75, -0.35, 0.5, 0.75, 0.35], 0.033, { color: handPaint }));
const FOOT = lazy(() => sculpt(footF, [-0.36, -0.7, -0.34, 0.36, 0.6, 0.34], 0.034, { color: footPaint }));
const HIPSG = lazy(() => sculpt(hipsF, [-1.2, -3.2, -0.7, 1.2, -1.55, 0.8], 0.05));
const TORSO_S = lazy(() => sculpt(torsoSeatedF, [-1.35, -3, -1.2, 1.35, -0.4, 1], 0.07));
const TORSO_L = lazy(() => sculpt(torsoLyingF, [-1.3, -2.3, -1.1, 1.3, -0.4, 0.9], 0.06));

const bibTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#fffaf2';
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(207,36,54,0.16)';
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { g.beginPath(); g.arc(x * 40 + (y % 2) * 20, y * 40, 5, 0, 7); g.fill(); }
  g.save();
  g.translate(s / 2, s * 0.42);
  g.fillStyle = '#cf2436';
  g.beginPath(); g.moveTo(0, 62); g.bezierCurveTo(-110, -20, -62, -92, 0, -38); g.bezierCurveTo(62, -92, 110, -20, 0, 62); g.fill();
  g.strokeStyle = '#ffd9dd'; g.lineWidth = 4; g.setLineDash([9, 7]);
  g.scale(0.82, 0.82); g.beginPath(); g.moveTo(0, 62); g.bezierCurveTo(-110, -20, -62, -92, 0, -38); g.bezierCurveTo(62, -92, 110, -20, 0, 62); g.stroke();
  g.restore();
});

/** Fold the fingers (uniform uCurl) with a smooth bend from the knuckles up */
export function handMaterial() {
  const u = { value: 0 };
  const m = skinMat(0xffffff, { vertexColors: true }, Object.assign((sh) => {
    sh.uniforms.uCurl = u;
    const bend = `float hs = max(0.0, position.y - 0.16); float hk = uCurl * 3.0 + 1e-4; float ha = hk * hs;`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uCurl;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${bend}
        objectNormal = vec3(objectNormal.x, objectNormal.y * cos(ha) - objectNormal.z * sin(ha), objectNormal.y * sin(ha) + objectNormal.z * cos(ha));`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        if (hs > 0.0) { transformed.y = 0.16 + sin(ha) / hk - position.z * sin(ha); transformed.z = (1.0 - cos(ha)) / hk + position.z * cos(ha); }`);
  }, { key: 'hand' }));
  return { m, u };
}
/** The Santa hat: a soft cone whose tip is a little chain of springs, so it flops and settles by itself */
function makeHat(head) {
  const hat = new THREE.Group();
  hat.position.set(0, 0.82, -0.06);
  hat.rotation.set(-0.1, 0, -0.16);
  head.add(hat);
  const red = fabric(0xc82338, { repeat: 6, scale: 1.2, fuzz: 0.8 });
  const shell = new SoftTube(red, { rings: 30, sides: 32, caps: false, radius: (q) => { const u = clamp((q - 0.2) / 0.8); return (q < 0.2 ? lerp(0.62, 0.98, q / 0.2) : 0.98) * Math.pow(1 - u, 0.62) * (1 - 0.18 * Math.sin(u * Math.PI)) + 0.1 + 0.025 * Math.sin(u * 26) * u * (1 - u) * 4; } });
  hat.add(shell.mesh);
  const brim = part(new THREE.TorusGeometry(0.985, 0.165, 18, 72), mat(0xffffff, { roughness: 1 }), 0, 0.02, 0);
  brim.rotation.x = Math.PI / 2;
  brim.scale.set(1, 0.97, 1.05);
  const brimFur = fur(brim.geometry, { color: 0xfffaf4, length: 0.11, density: 24, layers: 18, droop: 0.12 });
  brim.add(brimFur);
  const pom = part(new THREE.SphereGeometry(0.19, 24, 18), mat(0xffffff, { roughness: 1 }));
  pom.add(fur(pom.geometry, { color: 0xfffaf4, length: 0.12, density: 24, layers: 18, droop: 0.2 }));
  hat.add(brim, pom);
  const REST = [V(0, 0.02, 0), V(0.02, 0.5, -0.06), V(0.2, 0.86, -0.1), V(0.62, 0.98, 0.0), V(0.98, 0.7, 0.16)];
  const nodes = REST.map((p, i) => ({ p: V(), v: V(), f: [0, 14, 5, 2.8, 2.1][i], z: [1, 1, 0.5, 0.34, 0.3][i], l: p.clone() }));
  let ready = false;
  const w = V(), pts = [V(-0.01, -0.34, 0.03), ...nodes.map((n) => n.l)];
  return {
    hat, brim, pom,
    reset() { ready = false; },
    update(dt) {
      hat.updateWorldMatrix(true, false);
      const n = Math.ceil(dt / (1 / 120)), h = dt / n;
      nodes.forEach((o, i) => {
        w.copy(REST[i]);
        hat.localToWorld(w);
        if (!ready || i < 2) { o.p.copy(w); o.v.set(0, 0, 0); } else {
          const k = (o.f * Math.PI * 2) ** 2, c = 2 * o.z * o.f * Math.PI * 2;
          for (let s = 0; s < n; s++) {
            o.v.addScaledVector(_q.subVectors(w, o.p), k * h).multiplyScalar(Math.max(0, 1 - c * h));
            o.p.addScaledVector(o.v, h);
          }
          // the fabric only gives so much
          o.p.sub(w).clampLength(0, 0.1 + i * 0.09).add(w);
        }
        hat.worldToLocal(o.l.copy(o.p));
      });
      ready = true;
      shell.update(pts, _z);
      pom.position.copy(nodes[4].l).addScaledVector(_q.subVectors(nodes[4].l, nodes[3].l).normalize(), 0.12);
    },
  };
}
const _q = V(), _z = V(0, 0, 1);

/**
 * Builds the baby.
 * opts.body: 'seated' | 'lying' | false
 * opts.hands: false | [baseLeft, baseRight]
 */
export function makeBaby({ body = 'seated', hands = null, bib = true, legs = false } = {}) {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const targets = []; // raycast targets (dirt + occluders)

  const suit = fabric(RED, { bump: knitTex, repeat: 5, scale: 1.4 });
  const white = mat(0xffffff, { roughness: 1 });

  /* body */
  const bodyG = new THREE.Group();
  rig.add(bodyG);
  let torso = null;
  if (body) {
    torso = part(body === 'seated' ? TORSO_S() : TORSO_L(), suit);
    bodyG.add(torso);
    const collar = part(new THREE.TorusGeometry(0.6, 0.12, 14, 48), white, 0, -0.68, -0.08);
    collar.rotation.x = Math.PI / 2 - 0.12;
    collar.add(fur(collar.geometry, { color: 0xfffaf4, length: 0.1, density: 24 }));
    bodyG.add(collar);
  }
  if (body === 'lying') {
    const hem = part(new THREE.TorusGeometry(0.86, 0.1, 14, 56), white, 0, -1.93, -0.1);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.0, 0.76, 1);
    hem.add(fur(hem.geometry, { color: 0xfffaf4, length: 0.1, density: 24 }));
    bodyG.add(hem);
    for (const y of [-1.2, -1.55]) {
      const b = part(new THREE.SphereGeometry(0.075, 18, 12), plastic(0xfff6e4), 0, y, frontZ(torsoLyingF, 0, y) + 0.01);
      b.scale.z = 0.5;
      bodyG.add(b);
    }
  }
  if (bib && body) {
    // a real bib: a half moon laid over the tummy, with a scalloped border
    const R = 20, A = 60, P = [], Uv = [], I = [], edge = [];
    for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) {
      const k = r / R, an = Math.PI * (1 + a / A), sc = 1 + 0.045 * Math.cos(a / A * Math.PI * 2 * 9) * k * k;
      const x = Math.cos(an) * (0.3 + 0.58 * k * sc), y = -0.72 + Math.sin(an) * (0.16 + 0.78 * k * sc);
      const z = (frontZ(torsoSeatedF, x, y) ?? 0) + 0.05 + 0.02 * k * Math.cos(a / A * Math.PI * 2 * 9);
      P.push(x, y, z); Uv.push(x / 1.8 + 0.5, (y + 1.75) / 1.15);
      if (r === R && a > 1 && a < A - 1) edge.push(V(x, y, z));
      if (r < R && a < A) { const o = r * (A + 1) + a; I.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const cloth = fabric(0xffffff, { map: bibTex, side: THREE.DoubleSide, repeat: 3, fuzz: 0.25 });
    bodyG.add(part(g, cloth), tube(edge, 0.034, fabric(0x2f8a55, { fuzz: 0.5 }), { rings: 90, sides: 8 }));
  }

  /* neck + head */
  const neck = new THREE.Group();
  neck.position.set(0, -0.4, -0.05);
  rig.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.95, 0.1);
  neck.add(head);
  const face = makeFace({
    head, geometry: HEAD(), f: headF, skin: SKIN,
    eye: { x: 0.43, y: 0.08, r: 0.27, sink: 0.45, toe: 0.16, iris: ['#4a2a18', '#8a5530', '#c08a52'] },
    mouth: { y: -0.47, r: 0.03, color: 0xe08279 },
    brow: { y: 0.47, dx: 0.02, w: 0.27, r: 0.024, arch: 0.2, color: 0xb5825a },
    cheek: { x: 0.62, y: -0.4, z: 0.74, r: 0.4 },
    userData: { dirtable: 'face', anchor: head, sdf: headF },
  });
  face.skull.userData.displace = face.displace;
  targets.push(...face.targets);
  const hairM = mat(0x9a6538, { roughness: 0.75 });
  // one rebellious curl escaping from the hat
  const curl = Array.from({ length: 14 }, (_, i) => {
    const k = i / 13, a = 1.9 - k * 7.4, q = 0.17 * (1 - k * 0.62);
    return V(0.02 + Math.cos(a) * q, 0.74 + Math.sin(a) * q, 1.06 - Math.sin(a) * q * 0.55 + k * 0.05);
  });
  curl.unshift(V(-0.12, 1.02, 0.86));
  head.add(tube(curl, (u) => 0.042 * (1 - u * 0.65), hairM, { rings: 60, sides: 9 }));
  const hat = makeHat(head);
  targets.push(hat.brim);

  /* hands + arms */
  const handList = [];
  if (hands) hands.forEach((baseV, idx) => {
    const side = idx === 0 ? -1 : 1;
    const g = new THREE.Group();
    const { m, u } = handMaterial();
    const palm = part(HAND(), m);
    palm.scale.x = side;
    palm.userData = { dirtable: 'hand', anchor: g, sdf: handF };
    g.add(palm);
    targets.push(palm);
    const arm = new SoftTube(suit, { rings: 22, sides: 18, caps: false, uv: [2, 1.4], radius: (k) => lerp(0.3, 0.19, k) + 0.025 * Math.sin(k * 21) * k });
    const cuff = part(new THREE.TorusGeometry(0.2, 0.075, 12, 30), white);
    cuff.add(fur(cuff.geometry, { color: 0xfffaf4, length: 0.08, density: 26, layers: 12 }));
    rig.add(g, arm.mesh, cuff);
    g.userData = {
      base: baseV.clone(), offset: V(), side, palm, tilt: -side * 0.15, rot: V(), curl: 0.12, curlU: u,
      pos: new Spring3(baseV, 4.2, 0.55), curlS: new Spring(0.12, 4, 0.6), rotS: new Spring3(V(), 3.2, 0.5),
      arm, cuff, shoulder: V(side * 0.7, body === 'lying' ? -0.98 : -1.08, 0), pts: [V(), V(), V()],
    };
    g.position.copy(baseV);
    handList.push(g);
  });

  /* hips and legs (changing table) */
  let hips = null;
  const legList = [];
  if (legs) {
    hips = part(HIPSG(), skinMat(SKIN));
    hips.userData = { dirtable: 'bottom', anchor: rig, sdf: hipsF };
    rig.add(hips);
    targets.push(hips);
    for (const s of [-1, 1]) {
      const legM = skinMat(SKIN);
      // plump thigh, crease at the knee, soft calf, crease at the ankle
      const leg = new SoftTube(legM, { rings: 34, sides: 22, caps: true, radius: (u) => lerp(0.33, 0.185, Math.pow(u, 0.8)) + 0.035 * Math.sin(clamp(u * 2) * Math.PI) - 0.03 * Math.exp(-(((u - 0.52) / 0.045) ** 2)) + 0.03 * Math.exp(-(((u - 0.74) / 0.14) ** 2)) - 0.012 * Math.exp(-(((u - 0.24) / 0.03) ** 2)) });
      const foot = part(FOOT(), skinMat(0xffffff, { vertexColors: true }));
      foot.scale.x = s;
      rig.add(leg.mesh, foot);
      legList.push({
        s, leg, foot, hip: V(s * 0.5, -2.56, 0.12),
        kneeRest: V(s * 1.28, -2.86, 0.62), ankleRest: V(s * 0.98, -3.5, 0.5),
        knee: new Spring3(V(s * 1.28, -2.86, 0.62), 2.6, 0.45), ankle: new Spring3(V(s * 0.98, -3.5, 0.5), 2.6, 0.42),
        pts: [V(), V(), V(), V(), V()], kick: 0, roll: new Spring(0, 2.4, 0.4),
      });
    }
  }

  const dropM = new THREE.MeshPhysicalMaterial({ color: 0xd5f0ff, transparent: true, opacity: 0.75, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.4 });
  const drops = [-1, 1, -1, 1].map((s, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), dropM);
    m.visible = false;
    head.add(m);
    return { m, s, k: 0, v: 0.5 + i * 0.13 };
  });

  /* ---- behaviour ---- */
  const yaw = new Spring(0, 1.7, 0.6), pitch = new Spring(0, 1.7, 0.6), roll = new Spring(0, 1.5, 0.42);
  const squash = new Spring(0, 3.4, 0.28), lean = new Spring3(V(), 1.9, 0.6), lid = new Spring(0, 0.9, 1);
  const tmp = V(), kneeDir = V();
  let kickT = 1.5, seed = rand(0, 50);
  const api = {
    group, rig, head, neck, face, hat, targets, hands: handList, legs: legList, hips, torso, HIPS,
    lidTarget: 0, wiggle: 0, mouth: 'smile',
    lookTarget: V(0, 0, 5),
    idle: 1,
    follow: 0.45,          // how much the head turns towards what she looks at
    lean: V(),             // offset of the head (reaching for the spoon, pulling back…)
    tilt: 0, nod: 0,
    kicking: 0.35,         // how lively the legs are
    legsUp: 0,             // 0 frog legs … 1 legs lifted
    crying: 0,
    squash,
    hipsZ: (x, y) => frontZ(hipsF, x, y, 2, -1) ?? 0,
    setMouth(kind) { if (api.mouth !== kind) { api.mouth = kind; face.set(kind); } },
    snap(kind) { api.mouth = kind; face.snap(kind); lid.set(api.lidTarget); hat.reset(); },
    update(dt, t) {
      const T = t + seed, id = api.idle;
      api.wiggle *= Math.pow(0.08, dt);

      /* breathing drives chest, shoulders and head together */
      const br = Math.sin(T * 1.9) * 0.5 + 0.5;
      bodyG.scale.set(1 + br * 0.012, 1 + br * 0.008, 1 + br * 0.022);

      /* head follows the eyes, late and softly */
      neck.updateWorldMatrix(true, false);
      neck.worldToLocal(tmp.copy(api.lookTarget)).sub(head.position);
      yaw.target = clamp(Math.atan2(tmp.x, Math.max(0.6, tmp.z)), -0.9, 0.9) * api.follow + drift(T * 0.45, 11) * 0.07 * id;
      pitch.target = clamp(-Math.atan2(tmp.y, Math.max(0.8, tmp.z)), -0.6, 0.6) * api.follow + api.nod + drift(T * 0.4, 12) * 0.045 * id;
      roll.target = api.tilt + drift(T * 0.33, 13) * 0.075 * id - yaw.x * 0.12;
      yaw.update(dt); pitch.update(dt); roll.update(dt); squash.update(dt);
      lean.target.copy(api.lean); lean.update(dt);
      neck.rotation.set(pitch.x * 0.55, yaw.x * 0.5 + Math.sin(T * 17) * api.wiggle * 0.7, roll.x + Math.sin(T * 17 + 0.9) * api.wiggle * 0.8, 'YXZ');
      head.rotation.set(pitch.x * 0.45, yaw.x * 0.5, 0, 'YXZ');
      head.position.set(lean.x.x, 0.95 + lean.x.y + br * 0.02 * id + squash.x * 0.4, 0.1 + lean.x.z);
      const q = clamp(squash.x, -0.25, 0.25);
      head.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45);

      /* hands: springs carry them, wrists trail behind */
      for (const h of handList) {
        const u = h.userData;
        u.pos.target.set(
          u.base.x + u.offset.x + drift(T * 0.5, 21 + u.side) * 0.06 * id,
          u.base.y + u.offset.y + drift(T * 0.6, 23 + u.side) * 0.08 * id + br * 0.03,
          u.base.z + u.offset.z + drift(T * 0.4, 25 + u.side) * 0.05 * id);
        h.position.copy(u.pos.update(dt));
        u.rotS.target.copy(u.rot); u.rotS.update(dt);
        h.rotation.set((u.grip || 0) + u.rotS.x.x + clamp(u.pos.v.y * 0.05, -0.5, 0.5), u.rotS.x.y, u.tilt + u.rotS.x.z + drift(T * 0.7, 27 + u.side) * 0.12 * id - clamp(u.pos.v.x * 0.05, -0.4, 0.4));
        u.curlS.target = u.curl + (drift(T * 0.8, 29 + u.side) * 0.5 + 0.5) * 0.22 * id;
        u.curlU.value = clamp(u.curlS.update(dt), 0, 1.1);
        /* arm: shoulder → elbow (kept slightly out and down) → wrist */
        const [a, b, c] = u.pts;
        a.copy(u.shoulder);
        c.set(0, -0.42, -0.03).applyEuler(h.rotation).add(h.position);
        const len = tmp.subVectors(c, a).length(), bend = Math.sqrt(Math.max(0.01, 0.96 * 0.96 - len * len * 0.25));
        b.copy(a).lerp(c, 0.5).add(kneeDir.set(u.side * 0.5, -0.86, 0.05).multiplyScalar(bend));
        u.arm.update(u.pts, _z);
        u.cuff.position.copy(c).addScaledVector(tmp.subVectors(c, b).normalize(), 0.02);
        u.cuff.quaternion.setFromUnitVectors(_z, tmp);
      }

      /* legs */
      if (legList.length) {
        kickT -= dt;
        if (kickT < 0) {
          kickT = rand(0.35, 1.6) / (0.4 + api.kicking);
          const l = legList[Math.random() < 0.5 ? 0 : 1], p = api.kicking * rand(0.6, 1.2);
          l.ankle.v.add(V(l.s * rand(1, 3), rand(-3, 2), rand(3, 8)).multiplyScalar(p));
          l.knee.v.add(V(l.s * rand(-1, 2), rand(1, 4), rand(1, 4)).multiplyScalar(p));
          l.roll.kick(rand(-5, 5) * p);
        }
        const up = api.legsUp;
        for (const l of legList) {
          l.knee.target.copy(l.kneeRest).lerp(tmp.set(l.s * 0.98, -2.12, 1.25), up);
          l.ankle.target.copy(l.ankleRest).lerp(tmp.set(l.s * 0.72, -1.62, 1.75), up);
          l.knee.target.y += drift(T * 0.5, 31 + l.s) * 0.06; l.ankle.target.y += drift(T * 0.6, 33 + l.s) * 0.1;
          l.knee.update(dt); l.ankle.update(dt); l.roll.update(dt);
          const [p0, p1, p2, p3, p4] = l.pts;
          p0.copy(l.hip); p2.copy(l.knee.x); p4.copy(l.ankle.x);
          p1.copy(p0).lerp(p2, 0.5).add(tmp.set(0, 0.03, 0.08));
          p3.copy(p2).lerp(p4, 0.5).add(tmp.set(l.s * 0.07, 0, 0.05));
          l.leg.update(l.pts, _z);
          // the foot continues the shin, toes flexed towards the camera
          tmp.subVectors(p4, p3).normalize();
          l.foot.position.copy(p4).addScaledVector(tmp, 0.05);
          l.foot.quaternion.setFromUnitVectors(kneeDir.set(0, -1, 0), tmp);
          l.foot.rotateY(l.s * 0.3 + l.roll.x * 0.3);
          l.foot.rotateX(-0.55 - l.roll.x * 0.4);
        }
      }

      lid.target = api.lidTarget;
      face.lidDrop = clamp(lid.update(dt));
      face.gaze.copy(api.lookTarget);
      face.tremble = api.crying ? Math.max(face.tremble, 0.55) : face.tremble === 0.55 ? 0 : face.tremble;
      face.update(dt, T);
      /* tears run down the cheeks */
      for (const d of drops) {
        if (d.k <= 0 && !api.crying) { d.m.visible = false; continue; }
        d.k += dt * d.v;
        if (d.k >= 1) { d.k = api.crying ? 0.001 : 0; d.v = rand(0.55, 0.9); }
        const k = d.k, e = k * k * (1.6 - 0.6 * k), x = d.s * (0.55 + 0.2 * Math.sin(e * 2)), y = -0.16 - e * 0.68;
        d.m.visible = k > 0.001;
        d.m.position.set(x, y, face.Z(x, y) + 0.015);
        const g = Math.min(1, k * 5) * Math.min(1, (1 - k) * 6) * 0.05;
        d.m.scale.set(g, g * (1.25 + e * 0.8), g * 0.7);
      }
      hat.update(dt);
    },
  };
  api.snap('smile');
  return api;
}
