import { THREE, mat, canvasTex, rand } from './core.js';

export const SKIN = 0xf6c6a2;
const skinMat = mat(SKIN, { roughness: 0.75 });
const lidMat = mat(SKIN, { roughness: 0.75, side: THREE.DoubleSide });
const whiteMat = mat(0xffffff, { roughness: 0.2 });
const pupilMat = mat(0x2a1a14, { roughness: 0.15 });
const lipMat = mat(0xb8404f, { roughness: 0.5 });
const redMat = mat(0xc62f3a, { roughness: 0.85 });
const fluffMat = mat(0xffffff, { roughness: 1 });
const lashMat = mat(0x5a3324, { roughness: 0.6 });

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
});

/** A capsule going from a to b */
export function limb(a, b, radius, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 6, 14), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/**
 * Builds the baby.
 * opts.body: 'seated' | 'lying' | false
 * opts.hands: false | [baseLeft, baseRight]
 */
export function makeBaby({ body = 'seated', hands = null, bib = true, legs = false } = {}) {
  const group = new THREE.Group();
  const rig = new THREE.Group(); // gently bobbing inner group
  group.add(rig);
  const targets = []; // raycast targets (dirt + occluders)

  /* body */
  let torso = null;
  if (body === 'seated') {
    torso = new THREE.Mesh(new THREE.SphereGeometry(1.05, 48, 32), redMat);
    torso.scale.set(1.15, 1, 0.85);
    torso.position.set(0, -1.55, -0.15);
    rig.add(torso);
  } else if (body === 'lying') {
    torso = new THREE.Mesh(new THREE.SphereGeometry(1.05, 48, 32), redMat);
    torso.scale.set(1.08, 0.88, 0.78);
    torso.position.set(0, -1.38, -0.15);
    rig.add(torso);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 12, 48), fluffMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.08, 0.78, 1);
    belt.position.set(0, -1.95, -0.12);
    rig.add(belt);
  }
  if (bib && body) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ map: bibTex, roughness: 0.9 }));
    b.position.set(0, -0.6, 0.8);
    b.rotation.x = 0.12;
    rig.add(b);
  }

  /* head */
  const head = new THREE.Group();
  head.position.set(0, 0.55, 0.05);
  rig.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.3, 64, 48), skinMat);
  skull.scale.set(1, 0.95, 0.92);
  skull.userData = { dirtable: 'face', anchor: head, offset: 0.03 };
  head.add(skull);
  targets.push(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 16), skinMat);
    ear.scale.set(0.6, 1, 0.8);
    ear.position.set(s * 1.27, 0, -0.05);
    head.add(ear);
  }

  const eyes = [];
  const lidGeo = new THREE.SphereGeometry(0.255, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const lashGeo = new THREE.TorusGeometry(0.16, 0.022, 8, 24, Math.PI);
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
    const lid = new THREE.Mesh(lidGeo, lidMat);
    const lash = new THREE.Mesh(lashGeo, lashMat);
    lash.rotation.z = Math.PI;
    lash.position.set(0, 0.05, 0.26);
    lash.visible = false;
    eye.add(w, pupil, lid, lash);
    eye.userData = { pupil, lid, lash };
    head.add(eye);
    eyes.push(eye);
    targets.push(w, p, lid);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), skinMat);
  nose.position.set(0, -0.08, 1.17);
  nose.userData = { dirtable: 'face', anchor: head, offset: 0.03 };
  head.add(nose);
  targets.push(nose);

  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff7f8e, transparent: true, opacity: 0.45, roughness: 0.9, depthWrite: false });
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), cheekMat);
    c.position.set(s * 0.74, -0.2, 0.99);
    c.rotation.y = s * 0.62;
    head.add(c);
  }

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
  const sleepy = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 12, 24, Math.PI), lipMat);
  sleepy.rotation.set(0.35, 0, Math.PI);
  sleepy.position.set(0, -0.36, 1.16);
  head.add(smile, frown, mouthO, sleepy);
  targets.push(smile, frown, mouthO, sleepy);

  /* Santa hat */
  const hat = new THREE.Group();
  hat.position.set(0, 0.95, -0.05);
  hat.rotation.z = -0.22;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 40, 1, true), mat(0xd42a37, { roughness: 0.9 }));
  cone.position.y = 0.8;
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.19, 16, 48), fluffMat);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.08;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), fluffMat);
  pom.position.y = 1.6;
  hat.add(cone, brim, pom);
  head.add(hat);
  targets.push(cone, brim, pom);

  /* hands + arms */
  const handList = [];
  if (hands) {
    const fingerGeo = new THREE.CapsuleGeometry(0.085, 0.16, 6, 12);
    hands.forEach((baseV, idx) => {
      const side = idx === 0 ? -1 : 1;
      const g = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), skinMat);
      palm.scale.set(1, 1.08, 0.6);
      palm.userData = { dirtable: 'hand', anchor: g, offset: 0.04 };
      g.add(palm);
      targets.push(palm);
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(fingerGeo, skinMat);
        const k = i - 1.5;
        f.position.set(k * 0.165, 0.43 - Math.abs(k) * 0.05, -0.02);
        f.rotation.z = -k * 0.16;
        g.add(f);
        targets.push(f);
      }
      const thumb = new THREE.Mesh(fingerGeo, skinMat);
      thumb.position.set(-side * 0.36, 0.05, 0.02);
      thumb.rotation.z = side * 0.9;
      g.add(thumb);
      targets.push(thumb);
      const base = baseV.clone();
      g.position.copy(base);
      g.userData = { base, offset: new THREE.Vector3(), side, palm, tilt: -side * 0.15 };
      rig.add(g);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1, 20), redMat);
      arm.userData.shoulder = new THREE.Vector3(side * 0.95, body === 'lying' ? -0.95 : -1.15, 0.1);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 24), fluffMat);
      rig.add(arm, cuff);
      g.userData.arm = arm;
      g.userData.cuff = cuff;
      handList.push(g);
    });
  }

  /* hips, diaper area and legs (changing table) */
  let hips = null;
  if (legs) {
    hips = new THREE.Mesh(new THREE.SphereGeometry(0.78, 40, 28), skinMat);
    hips.scale.set(1.05, 0.8, 0.7);
    hips.position.set(0, -2.35, 0.05);
    hips.userData = { dirtable: 'bottom', anchor: rig, offset: 0.035 };
    rig.add(hips);
    targets.push(hips);
    for (const s of [-1, 1]) {
      const hip = new THREE.Vector3(s * 0.5, -2.55, 0.1);
      const knee = new THREE.Vector3(s * 1.3, -2.95, 0.45);
      const ankle = new THREE.Vector3(s * 0.95, -3.55, 0.55);
      rig.add(limb(hip, knee, 0.27, skinMat), limb(knee, ankle, 0.22, skinMat));
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), skinMat);
      foot.scale.set(0.85, 1.25, 0.75);
      foot.position.copy(ankle).add(new THREE.Vector3(-s * 0.05, -0.18, 0.05));
      rig.add(foot);
      for (let i = 0; i < 4; i++) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
        toe.position.copy(foot.position).add(new THREE.Vector3((i - 1.5) * 0.09, -0.27 + Math.abs(i - 1.5) * 0.02, 0.08));
        rig.add(toe);
      }
    }
  }

  /* ---- behaviour ---- */
  const api = {
    group, rig, head, targets, hands: handList, hips, torso,
    lid: 0, lidTarget: 0, wiggle: 0, mouth: 'smile',
    lookTarget: new THREE.Vector3(0, 0, 5),
    blinkTimer: 2,
    idle: 1,
    setMouth(kind) {
      api.mouth = kind;
      smile.visible = kind === 'smile';
      frown.visible = kind === 'frown';
      mouthO.visible = kind === 'open';
      sleepy.visible = kind === 'sleepy';
    },
    update(dt, t) {
      api.wiggle *= Math.pow(0.04, dt);
      head.rotation.z = (Math.sin(t * 1.3) * 0.05) * api.idle + Math.sin(t * 24) * api.wiggle;
      head.rotation.x = Math.sin(t * 0.9) * 0.03 * api.idle;
      rig.position.y = Math.sin(t * 2) * 0.03 * api.idle;
      for (const h of handList) {
        const { base, offset, side, tilt } = h.userData;
        h.position.set(base.x + offset.x, base.y + offset.y + Math.sin(t * 3 + side) * 0.06 * api.idle, base.z + offset.z);
        h.rotation.z = tilt + Math.sin(t * 2.4 + side * 2) * 0.08 * api.idle;
      }
      updateArms();
      // eyelids & blinking
      api.blinkTimer -= dt;
      const blink = api.blinkTimer < 0.12 ? 1 : 0;
      if (api.blinkTimer < 0) api.blinkTimer = rand(2, 4.5);
      api.lid += (api.lidTarget - api.lid) * Math.min(1, dt * 5);
      const v = Math.max(api.lid, api.lidTarget < 0.6 ? blink : 0);
      for (const e of eyes) {
        e.userData.lid.rotation.x = -1.57 + v * 3.17;
        e.userData.lash.visible = v > 0.9;
        const local = e.worldToLocal(api.lookTarget.clone()).normalize();
        e.userData.pupil.position.lerp(local.multiplyScalar(0.12), 0.25);
      }
    },
  };
  api.setMouth('smile');

  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
  function updateArms() {
    for (const h of handList) {
      const { arm, cuff } = h.userData;
      const sh = arm.userData.shoulder;
      _w.set(0, -0.36, -0.05).applyEuler(h.rotation).add(h.position);
      _v.subVectors(_w, sh);
      const len = _v.length();
      arm.position.copy(sh).addScaledVector(_v, 0.5);
      arm.scale.set(1, len, 1);
      arm.quaternion.setFromUnitVectors(_up, _v.normalize());
      cuff.position.copy(_w);
      cuff.quaternion.setFromUnitVectors(_z, _v);
    }
  }
  return api;
}
