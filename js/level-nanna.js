import {
  THREE, V, $, scene, camera, cam, mat, canvasTex, rand, clamp, lerp, now, tween, wait, ui, toast, sfx, lighting,
  hearts, tears, zzz, sparkle, Spring, starGeo, drift,
} from './core.js';
import { makeBaby } from './baby.js';
import { ellipsoid, smin, sculpt } from './sdf.js';
import { fabric, part, rbox, lathe, woodTex, SoftTube, tube, garland, contact, warmUp, knitTex } from './shapes.js';
import { makeRoom, makeLamp, makeTeddy, wallpaper } from './decor.js';

/*
 * Rock the cradle with a steady rhythm: left, right, left…
 * Too fast, irregular or same side twice and the baby wakes up.
 */
const GOOD_GAIN = 0.085;
const BAD_LOSS = 0.2;
const MIN_IV = 0.5;   // faster than this = too fast
const MAX_IV = 1.9;   // slower than this = lost the rhythm
const REG_TOL = 0.38; // allowed change between two consecutive swings
const BEAT = 1.0;     // suggested seconds per swing (metronome)
const FLOOR = -2.45;
const GRIP = 2.0;    // hands resting on the quilt, fingers over the hem
const R = 2.3;        // radius of the rockers: the cradle really rolls on them

/** Wooden board from an outline, with rounded edges and cut-outs */
function board(points, holes, material, depth = 0.12) {
  const s = new THREE.Shape(points);
  s.holes.push(...holes);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 4, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3, uv.getY(k) * 0.3);
  return part(g, material);
}
const starHole = (cx, cy, r) => new THREE.Path(Array.from({ length: 10 }, (_, i) => {
  const a = -(i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.5 : r;
  return new THREE.Vector2(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
}));
const heartHole = (cx, cy, s) => {
  const p = new THREE.Path();
  p.moveTo(cx, cy - 0.8 * s);
  p.bezierCurveTo(cx + 1.25 * s, cy - 0.05 * s, cx + 0.85 * s, cy + 0.95 * s, cx, cy + 0.35 * s);
  p.bezierCurveTo(cx - 0.85 * s, cy + 0.95 * s, cx - 1.25 * s, cy - 0.05 * s, cx, cy - 0.8 * s);
  return p;
};

export function createNanna(ctx) {
  const env = new THREE.Group();

  /* the bedroom at night */
  const room = makeRoom({
    paper: wallpaper('#5a6aa8', '#5462a0', 'rgba(255,226,150,0.85)'),
    win: { x: 3.25, y: 1.7, w: 2.5, h: 3.0 }, dado: -0.7, floorY: FLOOR, wallZ: -4.2, panel: 0xc9d0ea,
    curtainColor: 0x7f8fd0, floor: ['#8a6a58', 'rgba(50,25,20,0.9)'], moon: [0.44, 0.4, 0.07],
  });
  const lights = garland([V(-9, 4.6, -3.95), V(-4.4, 4.7, -3.95), V(0.6, 4.4, -3.95), V(5, 4.7, -3.95), V(9, 4.5, -3.95)], { sag: 0.6, size: 1.15, colors: [0xffd98a, 0xffc46a, 0xffe6b0] });
  const wood = new THREE.MeshStandardMaterial({ map: woodTex('#d9a874', 'rgba(130,70,30,0.8)', 1, false), roughness: 0.42 });
  const woodDark = new THREE.MeshStandardMaterial({ map: woodTex('#a8713f', 'rgba(80,35,12,0.9)', 1, false), roughness: 0.45 });
  const table = new THREE.Group();
  table.add(part(lathe([[0, 1.5], [0.8, 1.5], [0.84, 1.55], [0.8, 1.6], [0, 1.6]], 48), woodDark), part(lathe([[0.5, 0], [0.46, 0.08], [0.14, 0.2], [0.1, 0.5], [0.17, 0.8], [0.1, 1.1], [0.14, 1.4], [0.3, 1.5]], 28), woodDark));
  table.position.set(-3.45, FLOOR, -2.3);
  const lamp = makeLamp();
  lamp.position.set(-3.45, FLOOR + 1.6, -2.3);
  const teddy = makeTeddy();
  teddy.position.set(3.05, FLOOR + 0.92, -0.9);
  teddy.rotation.y = -0.45;
  const rugTex = canvasTex(512, (g, s) => {
    ['#f0e4d4', '#8fa3dc', '#f0e4d4', '#d9798a', '#f0e4d4', '#8fa3dc', '#f0e4d4'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(s / 2, s / 2, s / 2 * (1 - i * 0.14), 0, 7); g.fill(); });
  });
  const rug = part(new THREE.CylinderGeometry(3.5, 3.55, 0.07, 72), fabric(0xffffff, { map: rugTex, bump: knitTex, repeat: 26, scale: 2.4 }), 0, FLOOR + 0.03, 0.35, { cast: false });
  env.add(room, lights, table, lamp, teddy, rug);

  /* cradle: its origin is the centre of the circle drawn by the rockers */
  const cradle = new THREE.Group();
  env.add(cradle);
  const arc = (r, a0, a1, z, n = 13) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)); return V(Math.sin(a) * r, -Math.cos(a) * r, z); });
  for (const z of [-0.95, 1.12]) {
    const pts = arc(R - 0.1, -0.92, 0.92, z);
    pts.unshift(V(pts[0].x - 0.12, pts[0].y + 0.3, z)); pts.push(V(-pts[0].x, pts[0].y, z));
    cradle.add(tube(pts, (u) => 0.12 - 0.045 * Math.pow(Math.abs(u * 2 - 1), 8), woodDark, { rings: 60, sides: 12 }));
  }
  cradle.add(tube([V(0, -R + 0.22, -0.95), V(0, -R + 0.22, 1.12)], 0.08, woodDark));
  const P2 = (x, y) => new THREE.Vector2(x, y);
  const curve = (f, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(a, b, i / n); return P2(x, f(x)); });
  const sideL = (x0, y0, x1, y1) => [P2(x0, y0), P2(x1, y1)];
  const footTop = (x) => -0.92 + 0.72 * Math.pow(Math.abs(x) / 1.95, 2.4);
  const foot = board([...sideL(-1.35, -1.92, 1.35, -1.92), ...curve(footTop, 1.95, -1.95, 40)], [heartHole(0, -1.4, 0.25), starHole(-0.8, -1.38, 0.18), starHole(0.8, -1.38, 0.18)], wood);
  foot.position.z = 1.12;
  const headTop = (x) => 0.35 + 1.65 * Math.pow(Math.max(0, Math.cos((x / 1.95) * Math.PI / 2)), 0.6);
  const headB = board([...sideL(-1.35, -1.92, 1.35, -1.92), ...curve(headTop, 1.95, -1.95, 60)], [starHole(-1.35, 0.72, 0.15), starHole(1.35, 0.72, 0.15)], wood);
  headB.position.z = -1.15;
  cradle.add(foot, headB);
  const lining = part(new THREE.PlaneGeometry(2.7, 0.86), fabric(0xf7ead8), 0, -1.46, 1.0);
  cradle.add(lining);
  for (const s of [-1, 1]) {
    cradle.add(tube([V(s * 1.93, 0.28, -1.15), V(s * 1.93, -0.12, 0), V(s * 1.93, -0.24, 1.12)], 0.09, woodDark));
    cradle.add(tube([V(s * 1.42, -1.82, -1.15), V(s * 1.42, -1.82, 1.12)], 0.08, woodDark));
    for (let i = 0; i < 6; i++) { const z = -0.85 + i * 0.34; cradle.add(tube([V(s * 1.44, -1.8, z), V(s * 1.72, -1, z), V(s * 1.93, -0.12 + 0.1 * (0.5 - i / 5), z)], (u) => 0.04 + 0.022 * Math.sin(u * Math.PI * 3) ** 2, wood, { rings: 24, sides: 9 })); }
    const ball = part(new THREE.SphereGeometry(0.13, 22, 16), woodDark, s * 1.93, -0.12, 1.12);
    cradle.add(ball);
  }
  // plump pillow with pinched corners
  const pillowF = (x, y, z) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    let d = ellipsoid(x, y, z, 0, 0, 0, 1.55, 1.02, 0.42);
    return smin(d, ellipsoid(ax, ay, z, 1.12, 0.68, 0, 0.52, 0.4, 0.17), 0.3);
  };
  const pillow = part(sculpt(pillowF, [-1.8, -1.25, -0.6, 1.8, 1.25, 0.6], 0.075), fabric(0xfdf6ee, { repeat: 6, scale: 0.4, fuzz: 0.3 }), 0, 0.42, -0.72);
  pillow.rotation.x = -0.2;
  cradle.add(pillow);

  /* baby, tucked in */
  const baby = makeBaby({ body: false, bib: false, hands: [V(-0.8, -0.38, 0.98), V(0.8, -0.38, 0.98)] });
  baby.group.position.set(0, 0.03, -0.18);
  baby.group.rotation.x = -0.1;
  baby.hands.forEach((h) => { h.userData.grip = GRIP; });
  cradle.add(baby.group);
  const { face, hands } = baby;

  /* quilt: padded patches over a soft body that breathes and kicks */
  const quiltTex = canvasTex(1024, (g, s) => {
    const n = 6, c = s / n, cols = ['#f3b9c4', '#a9c3f0', '#f8e3b4', '#b9ddc6'];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (x + y * 3) % 4;
      g.fillStyle = cols[k]; g.fillRect(x * c, y * c, c, c);
      g.save(); g.translate(x * c + c / 2, y * c + c / 2);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      if ((x + y) % 2) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 17 : 36; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      else { g.moveTo(0, 30); g.bezierCurveTo(-48, -8, -30, -44, 0, -16); g.bezierCurveTo(30, -44, 48, -8, 0, 30); }
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; g.setLineDash([9, 7]); g.strokeRect(-c / 2 + 9, -c / 2 + 9, c - 18, c - 18);
      g.restore();
    }
  });
  const QX = 54, QY = 36;
  const quiltGeo = new THREE.PlaneGeometry(1, 1, QX, QY);
  const quilt = part(quiltGeo, fabric(0xffffff, { map: quiltTex, repeat: 8, scale: 0.5, fuzz: 0.4 }));
  quilt.frustumCulled = false;
  const hem = new SoftTube(fabric(0xfffaf4, { repeat: 6 }), { rings: 40, sides: 12, radius: (u) => 0.085 + 0.012 * Math.sin(u * 60) });
  const hemPts = Array.from({ length: 13 }, () => V());
  cradle.add(quilt, hem.mesh);
  const kickL = new Spring(0, 2.6, 0.35), kickR = new Spring(0, 2.6, 0.35);
  const qp = V();
  function quiltPoint(u, v, br, out) {            // u in [-1, 1], v from chin (0) to feet (1)
    const au = Math.abs(u), mound = Math.pow(Math.max(0, 1 - Math.pow(au, 3.2)), 0.55);
    const body = Math.exp(-u * u * 3.2);
    let y = -0.66 + 0.32 * body * (1 - v * 0.6) - 0.3 * v + br * 0.055 * body * Math.exp(-(((v - 0.3) / 0.35) ** 2));
    for (const [c, k] of [[-0.24, kickL.x], [0.24, kickR.x]]) y += (0.13 + k * 0.3) * Math.exp(-(((u - c) / 0.17) ** 2) - (((v - 0.72) / 0.2) ** 2));
    return out.set(1.72 * u, lerp(-1.3, y, mound), lerp(0.42, 1.03, v) + 0.12 * body * (1 - v));
  }
  function updateQuilt(br) {
    const p = quiltGeo.attributes.position;
    for (let j = 0; j <= QY; j++) for (let i = 0; i <= QX; i++) {
      const a = i / QX, v = j / QY;
      quiltPoint(a * 2 - 1, v, br, qp);
      const puff = 0.055 * Math.pow(Math.abs(Math.sin(a * 6 * Math.PI) * Math.sin(v * 6 * Math.PI)), 0.45);
      p.setXYZ(j * (QX + 1) + i, qp.x, qp.y + puff * 0.8, qp.z + puff * 0.6);
    }
    p.needsUpdate = true;
    quiltGeo.computeVertexNormals();
    hemPts.forEach((h, i) => { quiltPoint((i / 12) * 1.9 - 0.95, 0, br, h); h.y += 0.035; });
    hem.update(hemPts);
  }

  /* mobile: stars, moon and clouds on threads, each one a small pendulum */
  const mobile = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd257, roughness: 0.32, metalness: 0.25, emissive: 0xc77a10, emissiveIntensity: 0.35 });
  const POLE = V(0, 3.22, 0.15);
  cradle.add(tube([V(1.55, 0.9, -1.2), V(1.62, 2.2, -1.2), V(1.35, 3.2, -0.95), V(0.6, 3.56, -0.3), V(0, 3.4, 0.15), V(0, 3.24, 0.15)], 0.045, woodDark, { rings: 50, sides: 10 }));
  mobile.position.copy(POLE);
  cradle.add(mobile);
  const ring = part(new THREE.TorusGeometry(0.85, 0.04, 10, 60), wood);
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.12;
  mobile.add(ring);
  const cloudGeo = sculpt((x, y, z) => smin(smin(ellipsoid(x, y, z, 0, 0, 0, 0.17, 0.13, 0.1), ellipsoid(x, y, z, -0.15, -0.03, 0, 0.1, 0.09, 0.08), 0.05), ellipsoid(x, y, z, 0.15, -0.04, 0, 0.11, 0.08, 0.08), 0.05), [-0.3, -0.2, -0.15, 0.32, 0.2, 0.15], 0.03);
  const moonShape = new THREE.Shape();
  moonShape.absarc(0, 0, 0.19, 0.9, Math.PI * 2 - 0.9, false);
  moonShape.absarc(0.115, 0, 0.15, Math.PI * 2 - 1.25, 1.25, true);
  const moonGeo = new THREE.ExtrudeGeometry(moonShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 24 });
  const toys = Array.from({ length: 6 }, (_, i) => {
    const arm = new THREE.Group(), a = (i / 6) * Math.PI * 2;
    arm.position.set(Math.cos(a) * 0.85, -0.12, Math.sin(a) * 0.85);
    const len = i % 2 ? 0.5 : 0.34;
    const thread = part(new THREE.CylinderGeometry(0.006, 0.006, len, 4), mat(0xffffff), 0, -len / 2, 0, { cast: false });
    const kind = i % 3;
    const toy = kind === 0 ? part(starGeo, gold) : kind === 1 ? part(cloudGeo, fabric(0xffffff)) : part(moonGeo, gold);
    if (kind === 0) toy.scale.setScalar(0.17);
    toy.position.y = -len - 0.13;
    toy.traverse((o) => { o.castShadow = false; });   // their shadows would crawl over the hat
    arm.add(thread, toy);
    mobile.add(arm);
    return { arm, toy, sx: new Spring(0, 0.95 / Math.sqrt(len * 1.6), 0.12), sz: new Spring(0, 0.95 / Math.sqrt(len * 1.6), 0.12), a };
  });
  let mobX = 0, mobV = 0;

  const shadow = contact(5, 2.6, 0.5);
  shadow.position.set(0, FLOOR + 0.075, 0.1);
  env.add(shadow);

  // HTML controls
  const box = $('#rock');
  const dot = $('#metro-dot');
  const btnL = $('#rock-left'), btnR = $('#rock-right'), btnTilt = $('#rock-tilt');

  let running = false, sleep = 0, lastSwingT = null, lastSide = 0, prevIv = null;
  let note = 0, fussT = 0, targetAngle = 0, yawned = 0, yawnT = 0, breath = 0, dim = 0, asleep = false;
  const rock = new Spring(0, 0.72, 0.42);
  const zzPos = () => baby.head.localToWorld(V(0.85, 1.0, 0.9));
  let tiltMode = false, tilt = 0, tiltZone = 0, tiltSeen = false;

  function feedback(text) { ui.setHint(text); }

  function good() {
    sleep = clamp(sleep + GOOD_GAIN);
    sfx.lullaby(note++);
    if (sleep > 0.3 && Math.random() < 0.5) zzz(zzPos());
    // a couple of yawns on the way to sleep
    if ((yawned === 0 && sleep > 0.36) || (yawned === 1 && sleep > 0.72)) { yawned++; yawnT = 2.1; }
    feedback(sleep > 0.7 ? 'Quasi… continua così 💤' : 'Brava, che bel ritmo! 🎶');
    if (sleep >= 1) fallAsleep();
  }
  function bad(msg) {
    sleep = clamp(sleep - BAD_LOSS);
    prevIv = null;
    yawnT = 0;
    fussT = 2.2;
    baby.setMouth('cry');
    baby.wiggle = 0.1;
    baby.squash.kick(1.8);
    sfx.cry();
    kickL.kick(9); setTimeout(() => kickR.kick(9), 160);
    for (const sd of [-1, 1]) tears(baby.head.localToWorld(V(sd * 0.62, -0.05, 1.15)), 4);
    toast(msg, 1100);
    feedback('Uèèè! Ricomincia piano piano… 😢');
  }

  function swing(side) {
    if (!running) return;
    const t = now();
    targetAngle = side * 0.22;
    rock.kick(side * 0.25);
    if (side === lastSide) { bad('Alterna destra e sinistra!'); return; }
    lastSide = side;
    if (lastSwingT === null || t - lastSwingT > MAX_IV + 0.6) {
      lastSwingT = t;
      prevIv = null;
      sfx.lullaby(note++);
      feedback('Ora dall\'altra parte… 🎶');
      return;
    }
    const iv = t - lastSwingT;
    lastSwingT = t;
    if (iv < MIN_IV) { bad('Troppo veloce! 😣'); return; }
    if (iv > MAX_IV) { prevIv = null; sleep = clamp(sleep - 0.03); feedback('Un po\' più di ritmo…'); sfx.lullaby(note++); return; }
    if (prevIv && Math.abs(iv - prevIv) > REG_TOL * prevIv) { bad('Ritmo irregolare! 😣'); return; }
    prevIv = iv;
    good();
  }

  async function fallAsleep() {
    running = false;
    asleep = true;
    box.classList.add('hidden');
    targetAngle = 0;
    ui.setProgress(1);
    feedback('Shhh… 🤫');
    sfx.lullabyRest(note);
    // one last big yawn, then the eyes give up
    cam.push(0.2, 0, 0.35);
    baby.setMouth('yawn');
    hands[0].userData.offset.set(0.3, 0.62, 0.42); hands[0].userData.rot.set(-2.05, 0.35, -0.75);
    await wait(1.25);
    hands[0].userData.offset.set(0, 0, 0); hands[0].userData.rot.set(0, 0, 0);
    baby.setMouth('sleepy');
    baby.lidTarget = 1;
    baby.tilt = 0.17; baby.nod = 0.06;
    tween(2.4, (k) => { dim = k; });
    await wait(0.8);
    toast('Dorme! 😴', 2000);
    feedback('Sogni d\'oro 🌙');
    for (let i = 0; i < 4; i++) {
      zzz(zzPos());
      await wait(0.6);
    }
    hearts(14, V(0, 0.6, 1.9));
    sparkle(baby.head.localToWorld(V(0, 0.5, 1.2)), 14);
    await wait(1.5);
    ctx.complete();
  }

  // inputs
  const press = (side) => (e) => { e.preventDefault(); swing(side); };
  btnL.addEventListener('pointerdown', press(-1));
  btnR.addEventListener('pointerdown', press(1));
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (e.key === 'ArrowLeft') swing(-1);
    if (e.key === 'ArrowRight') swing(1);
  });
  function onOrient(e) {
    if (e.gamma == null) return;
    tiltSeen = true;
    const o = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    tilt = o === 90 ? e.beta : (o === -90 || o === 270) ? -e.beta : e.gamma;
    if (!running) return;
    const zone = tilt > 12 ? 1 : tilt < -12 ? -1 : 0;
    if (zone !== 0 && zone !== tiltZone) swing(zone);
    if (zone !== 0) tiltZone = zone;
  }
  btnTilt.addEventListener('click', async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') { toast('Permesso negato: usa i pulsanti', 1800); return; }
      }
      window.addEventListener('deviceorientation', onOrient);
      tiltMode = true;
      btnTilt.textContent = '📱 Inclina il telefono!';
      lastSide = 0;
      setTimeout(() => {
        if (!tiltSeen) { tiltMode = false; toast('Sensore non disponibile: usa i pulsanti', 1800); btnTilt.classList.add('hidden'); }
      }, 1500);
    } catch {
      toast('Sensore non disponibile: usa i pulsanti', 1800);
    }
  });

  return {
    id: 'nanna',
    group: env,
    framing: { look: V(0, 0.05, 0.4), halfW: 2.95, halfH: 3.75, elev: 0.15 },
    card: {
      title: '🌙 La nanna',
      text: 'Dondola la culla con un <b>ritmo regolare</b>: sinistra, destra, sinistra… segui il pallino che oscilla.<br>Troppo veloce o a scatti e la bimba si sveglia! 😱<br><span class="small">Usa i pulsanti ⬅️ ➡️, le frecce della tastiera oppure inclina il telefono 📱</span>',
      brother: 'Se fa i capricci, <b>urla e sveglia</b> la sorellina! Dondola con una mano e coccolalo con l\'altra.',
    },
    canDisturb: () => running,
    disturb() {
      if (!running) return;
      sleep = clamp(sleep - 0.25);
      ui.setProgress(sleep);
      bad('Ha svegliato la bimba! 😱');
    },
    enter() {
      scene.add(env);
      lighting.set('night');
      warmUp(env, scene, camera);
      running = false;
      sleep = 0; lastSwingT = null; lastSide = 0; prevIv = null; note = 0; fussT = 0;
      targetAngle = 0; yawned = 0; yawnT = 0; dim = 0; asleep = false;
      rock.set(0); mobX = mobV = 0;
      baby.lidTarget = 0; baby.tilt = baby.nod = 0; baby.crying = 0;
      hands.forEach((h) => { const u = h.userData; u.offset.set(0, 0, 0); u.rot.set(0, 0, 0); u.curl = 0.42; });
      baby.snap('smile');
      ui.setTitle('🌙 Nanna');
      ui.setProgress(0);
      ui.setHint('');
      const canTilt = typeof DeviceOrientationEvent !== 'undefined' && ('ontouchstart' in window);
      btnTilt.classList.toggle('hidden', !canTilt);
    },
    start() {
      running = true;
      box.classList.remove('hidden');
      feedback('Premi ⬅️ e ➡️ a tempo con il pallino');
    },
    exit() {
      running = false;
      scene.remove(env);
      box.classList.add('hidden');
    },
    update(dt, t) {
      // metronome guide (one swing per BEAT seconds)
      const ph = Math.cos((Math.PI * t) / BEAT);
      dot.style.left = `${50 - ph * 42}%`;
      btnL.classList.toggle('beat', ph > 0.85);
      btnR.classList.toggle('beat', ph < -0.85);

      room.userData.update(dt, t); lights.userData.update(t); lamp.userData.update(t);
      if (running) {
        const idle = lastSwingT === null ? 9 : now() - lastSwingT;
        if (lastSwingT !== null && idle > 2.4) {
          sleep = clamp(sleep - 0.05 * dt);
          if (sleep > 0) feedback('Non smettere di dondolare! 🙂');
        }
        if (idle > 1.15) targetAngle *= Math.pow(0.25, dt);   // left alone, it slowly comes to rest
        fussT -= dt;
        yawnT -= dt;
        if (fussT > 0) {
          baby.lidTarget = 0;
          if (Math.random() < dt * 5) (Math.random() < 0.5 ? kickL : kickR).kick(rand(4, 9));
        } else if (yawnT > 0) {
          baby.setMouth(yawnT > 0.75 ? 'yawn' : 'sleepy');
        } else {
          baby.lidTarget = Math.min(0.72, sleep * 0.85) + drift(t * 0.5, 3) * 0.08 * sleep;
          baby.setMouth(sleep > 0.4 ? 'sleepy' : sleep > 0.15 ? 'calm' : 'smile');
          if (sleep > 0.55 && Math.random() < dt * 0.4) zzz(zzPos());
        }
        baby.crying = fussT > 0 ? 1 : 0;
        // fists up when she cries, back on the quilt when she calms down
        hands.forEach((h) => {
          const u = h.userData, c = fussT > 0.3;
          u.offset.set(c ? u.side * 0.55 : 0, c ? 0.7 + Math.sin(t * 9 + u.side) * 0.16 : 0, c ? 0.25 : 0);
          u.rot.set(c ? -GRIP : 0, 0, 0); u.curl = c ? 0.95 : 0.42;
        });
        ui.setProgress(sleep);
      }
      if (tiltMode && running) { rock.target = clamp(tilt / 40, -1, 1) * 0.3; rock.freq = 1.6; rock.zeta = 0.8; } else { rock.target = targetAngle; rock.freq = 0.72; rock.zeta = 0.42; }
      const w0 = rock.v;
      const angle = clamp(rock.update(dt), -0.36, 0.36);
      const acc = clamp((rock.v - w0) / dt, -6, 6);
      // roll without slipping on the rockers
      cradle.position.set(-R * angle, FLOOR + 0.07 + R, 0.1);
      cradle.rotation.z = angle;
      shadow.position.x = -R * angle;
      // the head is heavy: it lags behind the cradle
      const sleepy = asleep ? 0 : 1;
      baby.head.parent.position.x = clamp(rock.v * 0.05, -0.09, 0.09);
      if (!asleep) baby.tilt = clamp(rock.v * 0.1, -0.13, 0.13);
      // threads of the mobile react to the same motion
      mobX += dt * (0.22 + mobV); mobV += (Math.abs(rock.v) * 0.25 - mobV) * dt;
      mobile.rotation.y = mobX;
      mobile.rotation.z = -angle * 0.6;
      for (const o of toys) {
        const ca = Math.cos(mobX), sa = Math.sin(mobX);
        o.sz.target = -angle * 0.4 + drift(t * 0.3, o.a) * 0.06; o.sx.target = drift(t * 0.27, o.a + 9) * 0.06;
        o.sz.kick(acc * dt * 0.9 * ca); o.sx.kick(acc * dt * 0.9 * sa);
        o.arm.rotation.set(o.sx.update(dt), 0, o.sz.update(dt));
        o.toy.rotation.y = t * 0.5 + o.a - mobX;
      }
      breath += dt * lerp(2.4, 1.25, sleep);
      kickL.update(dt); kickR.update(dt);
      updateQuilt(Math.sin(breath));
      baby.idle = lerp(0.8, 0.12, asleep ? 1 : sleep);
      // she follows the mobile, then you
      if (Math.sin(t * 0.35) > 0.2 && sleepy) baby.lookTarget.lerp(qp.set(Math.sin(t * 0.8) * 0.8, 2.7, 3.2), 1 - Math.exp(-3 * dt));
      else baby.lookTarget.lerp(qp.set(0, 0.4, 9), 1 - Math.exp(-3 * dt));
      baby.follow = 0.3;
      baby.update(dt, t);
      scene.environmentIntensity = lerp(0.6, 0.42, dim);
    },
  };
}
