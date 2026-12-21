import {
  THREE, scene, camera, rand, pick, canvasTex, pointer, pxPerUnit, raycaster, isShown,
  cloth, clothMesh, CLOTH_Z, sparkle, bubbles, sfx, tween, easeOutBack, now,
} from './core.js';

export const FOODS = [
  { name: 'carota', color: 0xf08a24 },
  { name: 'spinaci', color: 0x6f9e2c },
  { name: 'cioccolato', color: 0x6a3a1c },
  { name: 'pomodoro', color: 0xd13a22 },
  { name: 'zucca', color: 0xf2b134 },
];

function blobTexture() {
  return canvasTex(128, (g, s) => {
    const cx = s / 2, cy = s / 2, n = 14;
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
      const p = pts[i], q = pts[(i + 1) % n], r = pts[(i + 2) % n];
      if (i === 0) g.moveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      g.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2);
    }
    g.closePath();
    g.fill();
    for (let i = 0; i < 6; i++) {
      const a = rand(0, Math.PI * 2), d = rand(44, 58);
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rand(3, 7), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.ellipse(cx - 12, cy - 14, 9, 5, -0.6, 0, Math.PI * 2);
    g.fill();
  });
}
const BLOB_TEXTURES = Array.from({ length: 5 }, blobTexture);

export const dirt = [];

/**
 * Splat a stain on the first visible surface the camera sees in the direction of aim().
 * Only surfaces whose userData.dirtable === want are accepted.
 */
export function spawnDirt({ targets, aim, want, food = pick(FOODS), size = [0.24, 0.4] }) {
  scene.updateMatrixWorld(true);
  for (let attempt = 0; attempt < 40; attempt++) {
    const target = aim();
    raycaster.set(camera.position, target.sub(camera.position).normalize());
    const hit = raycaster.intersectObjects(targets, false).find((h) => isShown(h.object));
    if (!hit || hit.object.userData.dirtable !== want) continue;
    const { anchor, offset } = hit.object.userData;
    const n = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
    const material = new THREE.MeshStandardMaterial({
      map: pick(BLOB_TEXTURES), color: food.color, transparent: true, roughness: 0.3,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const s = rand(size[0], size[1]);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(s, s), material);
    d.position.copy(hit.point).addScaledVector(n, offset + (dirt.length % 12) * 0.0008);
    d.lookAt(hit.point.clone().addScaledVector(n, 2));
    d.rotateZ(rand(0, Math.PI * 2));
    d.renderOrder = 2;
    anchor.attach(d);
    d.userData = { health: 1, food };
    d.scale.setScalar(0.01);
    dirt.push(d);
    tween(0.25, (k) => d.scale.setScalar(Math.max(0.01, k) * (0.55 + 0.45 * Math.max(0, d.userData.health))), easeOutBack);
    return d;
  }
  return null;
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
const _proj = new THREE.Vector3();

/** Rub the cloth over the stains. Returns true when something was rubbed this frame. */
export function wipeStep(dt, { onClean } = {}) {
  const tNow = now();
  if (tNow - lastCall > 0.15) prev = null;
  lastCall = tNow;
  if (!pointer.active) { prev = null; return false; }
  if (!prev) { prev = pointer.px.clone(); return false; }
  const move = pointer.px.distanceTo(prev);
  prev.copy(pointer.px);
  if (move < 0.5) return false;
  const ppu = pxPerUnit(CLOTH_Z);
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
      onClean?.(wp);
    }
  }
  if (touched) {
    if (isShown(cloth)) bubbles(cloth.position, 2);
    squeakTimer -= dt;
    if (squeakTimer <= 0) { sfx.squeak(); squeakTimer = 0.09; }
    clothMesh.rotation.z = 0.12 + Math.sin(tNow * 20) * 0.12;
  }
  return touched;
}
