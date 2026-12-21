import {
  THREE, V, Spring, scene, camera, rand, pick, pointer, pxPerUnit, raycaster, isShown,
  cloth, CLOTH_Z, clothState, sparkle, bubbles, sfx, now, clamp,
} from './core.js';
import { gradient } from './sdf.js';

export const FOODS = [
  { name: 'carota', color: 0xf07a1c },
  { name: 'spinaci', color: 0x6f9e2c },
  { name: 'cioccolato', color: 0x6a3a1c },
  { name: 'pomodoro', color: 0xcf2f1c },
  { name: 'zucca', color: 0xf0a81f },
];

export const dirt = [];

/**
 * A thick, glossy blob of purée. It is modelled directly on the sculpted surface (every vertex is
 * projected on the distance field of the skin) so it wraps around cheeks, nose and fingers.
 */
const RINGS = 7, SEG = 30;
function splatGeometry(object, point, size, thick) {
  const f = object.userData.sdf;
  const n0 = gradient(f, point.x, point.y, point.z, V());
  const down = V(0, -1, 0).addScaledVector(n0, n0.y);
  if (down.lengthSq() < 0.01) down.set(1, 0, 0).addScaledVector(n0, -n0.x);
  down.normalize();
  const side = V().crossVectors(down, n0);
  const P = [], I = [];
  const n = V(), p = V();
  const blob = (cx, cy, R, seed, drip, h0) => {
    const o0 = P.length / 3;
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2, k = r / RINGS;
      const lobes = 1 + 0.12 * Math.sin(a * 2 + seed) + 0.07 * Math.sin(a * 5 + seed * 2.3) + 0.03 * Math.sin(a * 9 + seed * 4.1);
      const d = drip * (Math.exp(-(((a - 0.3) / 0.17) ** 2)) + 0.65 * Math.exp(-(((a - 5.8) / 0.15) ** 2)));   // runs down
      const rad = R * k * (lobes + d * k);
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      p.copy(point).addScaledVector(down, x).addScaledVector(side, y);
      for (let i = 0; i < 4; i++) {
        gradient(f, p.x, p.y, p.z, n);
        p.addScaledVector(n, -clamp(f(p.x, p.y, p.z), -0.2, 0.2));
      }
      const lump = 1 + 0.2 * Math.sin(x * 38 + seed * 3) * Math.sin(y * 34 + seed);
      const h = r === RINGS ? -0.012 : h0 * Math.sqrt(Math.max(0, 1 - k * k)) * lump * (1 + 0.5 * d) + 0.006;
      p.addScaledVector(n, h);
      P.push(p.x, p.y, p.z);
      if (r < RINGS) {
        const i = o0 + r * SEG + s, j = o0 + r * SEG + ((s + 1) % SEG);
        I.push(i, i + SEG, j, j, i + SEG, j + SEG);
      }
    }
  };
  const R = size / 2;
  blob(0, 0, R * 0.92, rand(0, 9), rand(0.4, 1.1), thick);
  for (let i = 0; i < 4; i++) {
    const a = rand(0, 6.28), q = R * rand(1.15, 1.5);
    blob(Math.cos(a) * q, Math.sin(a) * q, R * rand(0.1, 0.22), rand(0, 9), 0, thick * 0.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  return { g, n0 };
}

/**
 * Splat a stain on the first visible surface the camera sees in the direction of aim().
 * Only surfaces whose userData.dirtable === want are accepted.
 */
export function spawnDirt({ targets, aim, want, food = pick(FOODS), size = [0.3, 0.46], thick = 0.05 }) {
  scene.updateMatrixWorld(true);
  for (let attempt = 0; attempt < 30; attempt++) {
    const target = aim();
    raycaster.set(camera.position, target.sub(camera.position).normalize());
    const hit = raycaster.intersectObjects(targets, false).find((h) => isShown(h.object));
    if (!hit || hit.object.userData.dirtable !== want) continue;
    const o = hit.object, { anchor } = o.userData;
    const local = o.worldToLocal(hit.point.clone());
    const { g, n0 } = splatGeometry(o, local, rand(size[0], size[1]), thick);
    // object space -> decal space (origin on the skin, z along the normal)
    const d = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({
      color: food.color, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.1,
      transparent: true, opacity: food.opacity ?? 1, side: THREE.DoubleSide,
    }));
    d.position.copy(hit.point);
    const nw = n0.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(o.matrixWorld)).normalize();
    d.lookAt(hit.point.clone().add(nw));
    d.updateMatrixWorld(true);
    g.applyMatrix4(o.matrixWorld).applyMatrix4(d.matrixWorld.clone().invert());
    g.computeVertexNormals();
    d.renderOrder = 2;
    d.receiveShadow = true;
    anchor.attach(d);
    d.userData = {
      health: 1, food, opacity: food.opacity ?? 1, base: d.position.clone(), displace: o.userData.displace,
      pop: Object.assign(new Spring(0.25, 4.6, 0.38), { target: 1 }), smear: V(),
    };
    d.scale.setScalar(0.25);
    dirt.push(d);
    return d;
  }
  return null;
}

const _o = V(), _q = new THREE.Quaternion();
/** Every frame: splats land with a wobble, stick to the moving skin and thin out as they get wiped */
export function updateDirt(dt) {
  for (const d of dirt) {
    const u = d.userData, h = Math.max(0, u.health);
    const pop = u.pop.update(dt), s = (0.6 + 0.4 * h) * pop;
    d.scale.set(s, s, Math.max(0.05, s * h * (2 - pop)));
    u.smear.multiplyScalar(Math.exp(-7 * dt));
    if (u.displace) u.displace(u.base, d.position); else d.position.copy(u.base);
    d.position.add(u.smear);
    d.material.opacity = u.opacity * (0.25 + 0.75 * h);
  }
}

export function clearDirt() {
  for (const d of dirt) {
    d.parent?.remove(d);
    d.geometry.dispose();
    d.material.dispose();
  }
  dirt.length = 0;
}

let prev = null;
let lastCall = 0;
let squeakTimer = 0;
const _proj = V();

/** Rub the cloth over the stains. Returns true when something was rubbed this frame. */
export function wipeStep(dt, { onClean } = {}) {
  const tNow = now();
  if (tNow - lastCall > 0.15) prev = null;
  lastCall = tNow;
  if (!pointer.active) { prev = null; return false; }
  if (!prev) { prev = pointer.px.clone(); return false; }
  const mx = pointer.px.x - prev.x, my = pointer.px.y - prev.y;
  const move = Math.hypot(mx, my);
  prev.copy(pointer.px);
  if (move < 0.5) return false;
  const ppu = pxPerUnit(CLOTH_Z);
  const radius = 0.46 * ppu;
  const amount = (move / ppu) / 1.15;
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
    // dragged along by the cloth
    d.parent.getWorldQuaternion(_q).invert();
    u.smear.add(_o.set(mx, -my, 0).multiplyScalar(0.12 / ppu).applyQuaternion(_q)).clampLength(0, 0.09);
    if (u.health <= 0) {
      const wp = d.getWorldPosition(V());
      d.parent.remove(d);
      d.geometry.dispose();
      d.material.dispose();
      dirt.splice(i, 1);
      sparkle(wp, 8);
      sfx.pop();
      onClean?.(wp);
    }
  }
  if (touched) {
    clothState.rub = 1;
    if (isShown(cloth) && Math.random() < dt * 40) bubbles(cloth.position, 1);
    squeakTimer -= dt;
    if (squeakTimer <= 0) { sfx.squeak(); squeakTimer = 0.09; }
  }
  return touched;
}
