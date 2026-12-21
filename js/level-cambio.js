import {
  THREE, V, scene, camera, cam, mat, canvasTex, rand, lerp, clamp, smooth, tween, wait, easeOutBack, easeInOutCubic, easeOutCubic, easeIn,
  ui, toast, sfx, onTap, pickAt, clothState, cloth, pointerOnPlane, sparkle, hearts, jet, toScreen, lighting, drift,
} from './core.js';
import { makeBaby } from './baby.js';
import { spawnDirt, clearDirt, updateDirt, wipeStep, dirt } from './dirt.js';
import { fabric, part, rbox, lathe, plastic, woodTex, warmUp, knitTex, garland } from './shapes.js';
import { makeTeddy } from './decor.js';

const BASE_TIME = 14;      // seconds before the baby pees again
const EXTRA_PER_FAIL = 3;  // a little extra time after each accident
const MAX_TIME = 22;
const PEE = 0xffe14a;
const POO = 0x8a5a2b;
const HIPS = V(0, -2.35, 0.05);
const PAD_Z = -0.75;       // surface of the changing mat

/* ---------------- The diaper: one sheet that wraps, opens, folds and crumples ---------------- */
const NU = 30, NV = 44;
const diaperTex = (bg, motif, stain) => canvasTex(512, (g, s) => {
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.fillStyle = motif;
  for (let y = 0; y < 9; y++) for (let x = 0; x < 7; x++) {
    const cx = x * 76 + (y % 2) * 38 + 10, cy = y * 60 + 26;
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 6 : 13; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.fill();
  }
  if (stain) {
    const q = g.createRadialGradient(s / 2, s * 0.55, 10, s / 2, s * 0.55, s * 0.3);
    q.addColorStop(0, 'rgba(214,170,40,0.55)'); q.addColorStop(1, 'rgba(214,170,40,0)');
    g.fillStyle = q; g.fillRect(0, 0, s, s);
  }
  g.fillStyle = '#8cc4f2'; g.fillRect(0, 0, s, 16); g.fillRect(0, s - 16, s, 16);
});
/**
 * v runs from the back waist (0) through the crotch (0.5) to the front waist (1), u across.
 * Pose: open 0 = worn, 1 = front panel folded down on the mat; ball = crumpled; wing = back wings spread.
 */
function makeDiaper(bg, motif, stain) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1, NU, NV);
  const m = fabric(0xffffff, { map: diaperTex(bg, motif, stain), side: THREE.DoubleSide, repeat: 5, scale: 0.35, fuzz: 0.35 });
  const mesh = part(geo, m);
  mesh.frustumCulled = false;
  group.add(mesh);
  const P = geo.attributes.position;
  const pose = { open: 0, wing: 0, ball: 0, puff: 1 };
  const p = V(), q = V();
  /** half width of the sheet, hourglass shaped */
  const half = (v) => { const c = Math.exp(-(((v - 0.5) / 0.17) ** 2)); return lerp(v < 0.5 ? 1.12 : 0.95, 0.4, c); };
  function worn(u, v, out) {
    // wrapped on the hips ellipsoid, slightly inflated
    const pad = 0.055 + 0.075 * Math.exp(-(((v - 0.62) / 0.24) ** 2)) * (1 - u * u);
    const ruffle = Math.pow(Math.abs(u), 6) * 0.03 * Math.sin(v * 70) * Math.exp(-(((v - 0.5) / 0.25) ** 2));
    const w = half(v);
    const lat = lerp(-Math.PI - 0.52, 0.52, v);                  // angle around the x axis: back waist -> bottom -> front waist
    const lon = u * w * (1.32 + (v < 0.5 ? 0.28 : 0));
    const cy = Math.sin(lat), cz = Math.cos(lat), s = Math.sin(lon), c = Math.cos(lon);
    return out.set(s * (0.86 + pad), cy * (0.68 + pad) * lerp(1, c, 0.12) + ruffle, cz * c * (0.57 + pad));
  }
  function flat(u, v, out) {
    // spread on the mat: the front panel lies towards the feet
    const y = lerp(0.62, -1.95, v) , z = PAD_Z - HIPS.z + 0.05 + 0.03 * Math.sin(u * 9 + v * 5) * Math.abs(u) + 0.1 * smooth(0.75, 1, v) * (1 - u * u * 0.4);
    return out.set(u * half(v) * 1.12, y, z + 0.09 * u * u);
  }
  const api = {
    group, mesh, pose, tabs: [],
    update() {
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const u = (i / NU) * 2 - 1, v = 1 - j / NV;               // texture top = front waist
        worn(u, v, p);
        flat(u, v, q);
        // the front peels from the waist down; the back stays under her
        const k = v > 0.42 ? smooth(0, 1, clamp(pose.open * 1.75 - (1 - v) * 1.25)) : pose.wing;
        const arcUp = Math.sin(k * Math.PI) * (v > 0.42 ? (v - 0.42) * 1.25 : 0.12);
        p.lerp(q, k); p.z += arcUp;
        if (pose.ball > 0) {
          const a = u * 2.6 + v * 1.3, b = v * 5.4 + u * 0.7, r = 0.46 + 0.045 * Math.sin(u * 11 + v * 8) + 0.035 * Math.sin(v * 19 - u * 5);
          p.lerp(q.set(Math.sin(a) * Math.sin(b * 0.58) * r * 1.12, Math.cos(b * 0.58) * r * 0.9, Math.cos(a) * Math.sin(b * 0.58) * r), pose.ball);
        }
        P.setXYZ(j * (NU + 1) + i, p.x, p.y, p.z);
      }
      P.needsUpdate = true;
      geo.computeVertexNormals();
      for (const t of api.tabs) t.userData.place();
    },
  };

  /* adhesive tabs: elastic strips anchored on the back wings, sticking on the front */
  const tabM = [plastic(0x4ea8e0, { roughness: 0.45, side: THREE.DoubleSide }), plastic(0xffffff, { roughness: 0.5 })];
  const anchor = V(), front = V();
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const N = 14, tg = new THREE.PlaneGeometry(1, 1, N, 4), strip = part(tg, tabM[0]);
    strip.frustumCulled = false;
    const dot = part(new THREE.SphereGeometry(0.055, 18, 12), tabM[1]);
    dot.scale.z = 0.4;
    g.add(strip, dot);
    g.userData = {
      side: s, open: false, k: 0,                               // k: 0 stuck … 1 peeled
      place() {
        worn(s * 0.93, 0.955, front); worn(s * 0.62, 0.95, q);
        anchor.set(s * 0.9, 0.31, 0.26);
        g.position.copy(anchor);
        const k = g.userData.k, tp = tg.attributes.position;
        let x = 0, y = 0, z = 0;
        const L = 0.62 / N;
        let ang = 0;
        for (let i = 0; i <= N; i++) {
          const a = i / N;
          // closed: hugs the tummy; open: curls outwards, tip first
          const kk = smooth(0, 1, clamp(k * 1.9 - (1 - a) * 0.9));
          const shut = lerp(1.28, 0.42, a), away = -1.05 - a * 1.5;
          ang = lerp(shut, away, kk);
          if (i) { x -= s * Math.cos(ang) * L; z += Math.sin(ang) * L; y -= L * 0.1; }
          const h = 0.15 * (1 - 0.25 * smooth(0.75, 1, a) * 1.2), nx = -s * Math.sin(ang), nz = -Math.cos(ang);
          for (let j = 0; j <= 4; j++) {
            const t = j / 2 - 1, th = 0.012 * (1 - t * t);
            tp.setXYZ(j * (N + 1) + i, x - nx * th, y - t * h, z - nz * th);
          }
          if (i === N - 3) { dot.position.set(x - nx * 0.025, y, z - nz * 0.025); dot.rotation.y = s * (Math.PI / 2 - ang) + (s < 0 ? 0 : 0); }
        }
        tp.needsUpdate = true;
        tg.computeVertexNormals();
        tg.computeBoundingSphere(); tg.computeBoundingBox();
        g.visible = pose.ball < 0.5;
      },
    };
    group.add(g);
    api.tabs.push(g);
  }
  api.update();
  return api;
}

export function createCambio(ctx) {
  const env = new THREE.Group();

  /* wooden dresser seen from above, with a crocheted runner */
  const tableTex = woodTex('#c08e5e', 'rgba(100,50,20,0.85)', 5);
  tableTex.repeat.set(1.6, 1.6);
  const tableTop = part(new THREE.PlaneGeometry(44, 44), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.5 }), 0, 0, -1.55, { cast: false });
  env.add(tableTop);
  const runner = part(rbox(7.9, 30, 0.08, 0.04), fabric(0xefe3cf, { bump: knitTex, repeat: 16, scale: 2.2 }), 0, 0, -1.52);
  env.add(runner);
  for (const s of [-1, 1]) for (const [dx, c] of [[3.72, 0xc42335], [3.5, 0x2f8a55]]) env.add(part(rbox(0.09, 30, 0.1, 0.03), fabric(c), s * dx, 0, -1.5, { cast: false }));

  /* padded mat with raised sides */
  const padTex = canvasTex(1024, (g, s) => {
    g.fillStyle = '#bfe0f2'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 20; i++) {
      const x = (i % 4) * 256 + (Math.floor(i / 4) % 2) * 128 + 20, y = Math.floor(i / 4) * 205 + 70;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath(); g.arc(x, y, 24, 0, 7); g.arc(x + 28, y - 14, 30, 0, 7); g.arc(x + 62, y - 2, 25, 0, 7); g.arc(x + 32, y + 8, 26, 0, 7); g.fill();
      g.fillStyle = '#ffd98a';
      g.beginPath();
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 7 : 15; g[k ? 'lineTo' : 'moveTo'](x + 130 + Math.cos(a) * r, y + 62 + Math.sin(a) * r); }
      g.fill();
    }
  });
  {
    const W = 3.15, H = 4.3, n = 90, g = new THREE.PlaneGeometry(1, 1, n, n), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2, v = P.getY(i) * 2, ax = Math.abs(u), ay = Math.abs(v);
      const rr = Math.pow(Math.pow(ax, 9) + Math.pow(ay, 9), 1 / 9), edge = Math.pow(clamp((1 - rr) / 0.13), 0.55);
      const rim = Math.exp(-(((ax - 0.87) / 0.085) ** 2)) * 0.52 + Math.exp(-(((ay - 0.93) / 0.055) ** 2)) * 0.2;
      const quilt = 0.035 * Math.pow(Math.abs(Math.sin(u * 7.8) * Math.sin(v * 10.6)), 0.4);
      P.setXYZ(i, u * W, v * H - 0.75, lerp(-1.5, PAD_Z - 0.05 + rim + quilt, edge));
    }
    g.computeVertexNormals();
    env.add(part(g, fabric(0xffffff, { map: padTex, repeat: 8, scale: 0.35, fuzz: 0.3 })));
  }

  /* things on the dresser */
  const tubeG = new THREE.Group();
  const creamTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#fffaf4'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#ff8fae'; g.fillRect(0, s * 0.72, s, s * 0.1);
    g.fillStyle = '#e0527c'; g.font = 'bold 44px Fredoka, sans-serif'; g.textAlign = 'center';
    for (const x of [0, 0.5, 1]) { g.fillText('crema', s * x, s * 0.45); g.fillText('♥', s * x, s * 0.65); }
  });
  {   // squeezed tube: round at the neck, flat at the crimped end
    const g = new THREE.CylinderGeometry(0.24, 0.24, 1.15, 36, 14, true), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = P.getY(i) / 1.15 + 0.5, f = Math.pow(k, 0.7); P.setXYZ(i, P.getX(i) * lerp(1.3, 1, f), P.getY(i), P.getZ(i) * lerp(0.08, 1, f)); }
    g.computeVertexNormals();
    tubeG.add(part(g, new THREE.MeshPhysicalMaterial({ map: creamTex, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide })));
    tubeG.add(part(lathe([[0.24, 0.57], [0.23, 0.62], [0.12, 0.68], [0.12, 0.72]], 32), plastic(0xfffaf4)), part(lathe([[0, 0.68], [0.17, 0.68], [0.175, 0.72], [0.155, 0.96], [0.14, 0.99], [0, 0.99]], 24), plastic(0xff6fa0)), part(rbox(0.66, 0.12, 0.04, 0.015), plastic(0xff8fae), 0, -0.6, 0));
  }
  const TUBE_HOME = V(-3.98, -2.75, -1.05);
  tubeG.position.copy(TUBE_HOME);
  tubeG.rotation.set(0.05, -0.3, -0.35);
  const wipes = new THREE.Group();
  const boxTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#5fb4e6'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#ffffff'; g.font = 'bold 40px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillText('salviette', s / 2, s * 0.9);
  });
  wipes.add(part(rbox(1.5, 1.05, 0.6, 0.14, 5), [new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.35 })][0]), part(rbox(0.95, 0.5, 0.1, 0.05), plastic(0xeaf6ff), 0, 0.1, 0.3));
  {
    const g = new THREE.PlaneGeometry(0.62, 0.62, 16, 16), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) + 0.31; P.setXYZ(i, x * (0.4 + y * 1.2) + 0.03 * Math.sin(y * 9), 0.05 + y * 0.32 + 0.05 * Math.sin(x * 14), 0.32 + y * 0.75 + 0.04 * Math.cos(x * 16 + y * 5)); }
    g.computeVertexNormals();
    wipes.add(part(g, mat(0xffffff, { side: THREE.DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.35 })));
  }
  wipes.position.set(-4.15, -0.75, -1.15);
  wipes.rotation.z = 0.12;
  const duck = makeTeddy(0xd9b48a);
  duck.scale.setScalar(0.95); duck.position.set(4.35, 0.9, -1.0); duck.rotation.set(-0.45, -0.25, -0.2);
  const lights = garland([V(-7, 2.9, -1.35), V(-4.3, 2.2, -1.35), V(-3.9, 4.6, -1.35)], { sag: 0.2, size: 1.1 });
  const lights2 = garland([V(7, 3.4, -1.35), V(4.5, 2.6, -1.35), V(3.9, 4.8, -1.35)], { sag: 0.2, size: 1.1 });
  env.add(tubeG, wipes, duck, lights, lights2);
  // a stack of clean diapers
  const stack = new THREE.Group();
  const stackTex = [diaperTex('#ffffff', '#ffb9ca'), diaperTex('#ffffff', '#a9d4f5')];
  for (let i = 0; i < 3; i++) stack.add(part(rbox(1.15, 0.8, 0.2, 0.1, 5), fabric(0xffffff, { map: stackTex[i % 2], repeat: 4, scale: 0.3 }), rand(-0.04, 0.04), rand(-0.03, 0.03), -1.4 + i * 0.19));
  stack.position.set(4.3, -1.3, 0);
  env.add(stack);

  /* baby */
  const baby = makeBaby({ body: 'lying', bib: false, legs: true, hands: [V(-1.75, -0.35, 0.7), V(1.75, -0.35, 0.7)] });
  env.add(baby.group);
  const { rig, hands, face } = baby;

  let oldD = null, newD = null;
  const rings = [], creams = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4f8f, toneMapped: false });
  const creamMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 0.6 });
  // a dollop with a swirl on top
  const dollopGeo = lathe([[0.12, -0.02], [0.13, 0.03], [0.115, 0.06], [0.08, 0.08], [0.075, 0.1], [0.03, 0.13], [0.018, 0.16], [0, 0.18]], 28).rotateX(Math.PI / 2);

  let step = 'idle', timeLeft = 0, timerOn = false, fails = 0, busy = false, react = 0;
  let tappables = [];
  const STEPS = ['open', 'remove', 'clean', 'cream', 'diaper', 'close'];
  const HINTS = {
    open: 'Apri le alette del pannolino 👆',
    remove: 'Togli il pannolino sporco 👆',
    clean: 'Veloce! Pulisci il sederino con la salvietta 🧽',
    cream: 'Metti la cremina: tocca i cerchietti 👆',
    diaper: 'Prendi il pannolino pulito 👆',
    close: 'Chiudi le alette! 👆',
  };

  function setTappables(list) {
    for (const o of tappables) if (o.userData.baseScale) o.scale.setScalar(o.userData.baseScale);
    tappables = list;
    for (const o of tappables) o.userData.baseScale = o.scale.x;
  }
  function setStep(s) {
    step = s;
    ui.setHint(HINTS[s] || '');
    ui.setProgress(STEPS.indexOf(s) / STEPS.length);
    clothState.enabled = s === 'clean';
    if (s === 'open') setTappables(oldD.tabs.filter((t) => !t.userData.open));
    else if (s === 'remove') setTappables([oldD.group]);
    else if (s === 'clean') setTappables([]);
    else if (s === 'cream') {
      for (const r of rings) r.visible = true;
      setTappables(rings.slice());
    }
    else if (s === 'diaper') setTappables([newD.group]);
    else if (s === 'close') setTappables(newD.tabs.filter((t) => t.userData.open));
    else setTappables([]);
  }
  function showTimer() {
    ui.timer.classList.toggle('hidden', !timerOn);
    ui.timer.textContent = `💦 ${Math.ceil(timeLeft)}s`;
    ui.timer.classList.toggle('urgent', timeLeft < 5);
  }

  function messUp(n, colors) {
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length];
      spawnDirt({
        targets: baby.targets, want: 'bottom', size: [0.26, 0.38], thick: c === PEE ? 0.022 : 0.04,
        food: { color: c, opacity: c === PEE ? 0.72 : 1 },
        aim: () => rig.localToWorld(V(rand(-0.55, 0.55), HIPS.y + rand(-0.36, 0.24), 1.2)),
      });
    }
  }
  function placeRings() {
    for (const r of rings) rig.remove(r);
    for (const c of creams) rig.remove(c);
    rings.length = 0;
    creams.length = 0;
    for (const [x, y] of [[-0.32, -0.12], [0.32, -0.12], [0, 0.2]]) {
      const z = baby.hipsZ(x, HIPS.y + y);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.026, 10, 36), ringMat);
      ring.position.set(x, HIPS.y + y, z + 0.05);
      ring.lookAt(ring.position.clone().add(V(x * 0.8, y * 0.8, 1)));
      ring.userData.skin = z;
      rig.add(ring);
      rings.push(ring);
    }
  }
  const animate = (d, key, to, t, ease = easeInOutCubic) => { const a = d.pose[key]; return tween(t, (k) => { d.pose[key] = lerp(a, to, k); d.update(); }, ease); };
  const animateTab = (d, tab, to, t, ease) => { const a = tab.userData.k; return tween(t, (k) => { tab.userData.k = lerp(a, to, k); tab.userData.place(); }, ease); };

  async function accident() {
    busy = true;
    timerOn = false;
    showTimer();
    clothState.enabled = false;
    setTappables([]);
    // she feels it coming…
    baby.setMouth('open');
    baby.kicking = 0;
    cam.push(0.06, 0, 0);
    await wait(0.4);
    sfx.pee();
    toast('Oh no… pipì! 💦', 1600);
    baby.setMouth('joy');
    rig.updateMatrixWorld();
    const src = rig.localToWorld(HIPS.clone().add(V(0, 0.12, 0.62)));
    await tween(1.35, (k) => {
      const p = smooth(0, 0.12, k) * (1 - smooth(0.7, 1, k));
      if (p > 0.05) jet(src, V(Math.sin(k * 9) * 0.45, 2.2 + 3.1 * p, 1.4), PEE, 2);
    }, (k) => k);
    sfx.giggle();
    baby.kicking = 1;
    cam.push(0);
    for (const r of rings) r.visible = false;
    for (const c of creams) rig.remove(c);
    creams.length = 0;
    messUp(fails > 1 ? 3 : 4, [PEE, PEE, POO]);
    fails++;
    timeLeft = Math.min(MAX_TIME, BASE_TIME + fails * EXTRA_PER_FAIL);
    timerOn = true;
    busy = false;
    setStep('clean');
  }

  async function success() {
    if (step === 'success') return;
    step = 'success';
    busy = true;
    timerOn = false;
    showTimer();
    setTappables([]);
    ui.setProgress(1);
    sfx.win();
    setTimeout(() => sfx.giggle(), 400);
    toast('Pannolino perfetto! ⭐', 1800);
    ui.setHint('Che bimba felice! 💕');
    baby.setMouth('joy');
    baby.kicking = 1.6;
    hands.forEach((h) => { const u = h.userData; u.pos.freq = 3; u.offset.set(u.side * 0.1, 0.85, 0.1); u.curl = 0; });
    baby.squash.kick(1.6);
    sparkle(rig.localToWorld(V(0, -2.2, 1)), 16);
    hearts(18, V(0, -1.2, 1.6));
    await wait(0.8);
    hands.forEach((h) => { const u = h.userData; u.offset.set(-u.side * 0.85, 0.3, 0.75); u.curl = 0.4; });
    await wait(1.7);
    ctx.complete();
  }

  async function handleTap(o) {
    sfx.tap();
    if (step === 'open') {
      o.userData.open = true;
      sfx.velcro();
      setTappables(oldD.tabs.filter((t) => !t.userData.open));
      baby.squash.kick(0.5);
      await animateTab(oldD, o, 1, 0.5, easeOutCubic);
      if (step === 'open' && oldD.tabs.every((t) => t.userData.open && t.userData.k > 0.99)) setStep('remove');
    } else if (step === 'remove') {
      busy = true;
      setTappables([]);
      const d = oldD, g = d.group;
      // the front panel folds down…
      await animate(d, 'open', 1, 0.7);
      baby.setMouth('open');
      setTimeout(() => { if (step === 'clean') baby.setMouth('smile'); }, 700);
      messUp(5, [POO, POO, PEE, POO, PEE]);
      timeLeft = BASE_TIME;
      timerOn = true;
      showTimer();
      setStep('clean');
      busy = false;
      // …it slips out from under her, crumples into a ball and leaves the scene
      sfx.whoosh();
      env.attach(g);
      const p0 = g.position.clone(), p1 = p0.clone().add(V(0, -1.55, 0.5));
      animate(d, 'wing', 1, 0.3);
      await tween(0.5, (k) => { g.position.lerpVectors(p0, p1, k); }, easeInOutCubic);
      animate(d, 'ball', 1, 0.45, easeInOutCubic);
      await tween(0.4, (k) => { g.position.y = p1.y + 0.15 * Math.sin(k * Math.PI); g.rotation.z = k * 0.5; });
      const p2 = g.position.clone(), p3 = V(-6.6, -6.5, 1.2);
      await tween(0.7, (k) => { g.position.lerpVectors(p2, p3, k); g.position.y += Math.sin(k * Math.PI) * 1.9; g.rotation.z = 0.5 + k * 5; }, (k) => k * (0.6 + 0.4 * k));
      g.visible = false;
    } else if (step === 'cream') {
      o.visible = false;
      const c = new THREE.Mesh(dollopGeo, creamMat);
      c.position.copy(o.position); c.position.z = o.userData.skin;
      c.quaternion.copy(o.quaternion);
      c.castShadow = c.receiveShadow = true;
      c.scale.setScalar(0.01);
      rig.add(c);
      creams.push(c);
      // the tube hops and squeezes
      const n = creams.length;
      tween(0.55, (k) => { const s = Math.sin(k * Math.PI); tubeG.scale.set(1 + s * 0.12, 1 - s * 0.1, 1 - s * 0.3); tubeG.position.z = TUBE_HOME.z + s * 0.4; });
      tween(0.55, (k) => { const s = Math.max(0.01, k); c.scale.set(s, s, s * (1 + 0.5 * Math.sin(k * Math.PI))); }, easeOutBack).then(() => {
        // …then it is spread flat
        tween(0.5, (k) => { c.scale.set(1 + 0.45 * k, 1 + 0.45 * k, 1 - 0.55 * k); c.rotation.z += 0.05; });
      });
      baby.squash.kick(0.9);
      if (n === 1) { baby.setMouth('joy'); react = 1; sfx.giggle(); }
      sparkle(o.getWorldPosition(V()), 5);
      setTappables(rings.filter((r) => r.visible));
      if (!rings.some((r) => r.visible)) setStep('diaper');
    } else if (step === 'diaper') {
      busy = true;
      setTappables([]);
      timerOn = false;
      showTimer();
      sfx.whoosh();
      const d = newD, g = d.group;
      rig.attach(g);
      const p0 = g.position.clone(), s0 = g.scale.x, r0 = g.rotation.clone();
      const below = HIPS.clone().add(V(0, -1.75, 0.55));
      // legs up, please!
      baby.legsUp = 1; baby.kicking = 0.1;
      baby.setMouth('open');
      animate(d, 'open', 1, 0.7);
      await tween(0.75, (k) => {
        g.position.lerpVectors(p0, below, k);
        g.position.z += Math.sin(k * Math.PI) * 1.1;
        g.scale.setScalar(lerp(s0, 1, k));
        g.rotation.set(lerp(r0.x, 0, k), lerp(r0.y, 0, k), lerp(r0.z, 0, k));
      }, easeInOutCubic);
      await tween(0.5, (k) => { g.position.lerpVectors(below, HIPS, k); }, easeInOutCubic);
      baby.legsUp = 0; baby.squash.kick(-0.8);
      animate(d, 'wing', 0, 0.6);
      await wait(0.22);
      await animate(d, 'open', 0, 0.8);
      for (const c of creams) c.visible = false;
      baby.setMouth('smile');
      baby.kicking = 0.5;
      busy = false;
      setStep('close');
    } else if (step === 'close') {
      o.userData.open = false;
      setTappables(newD.tabs.filter((t) => t.userData.open));
      await animateTab(newD, o, 0, 0.42, easeIn);
      sfx.thud();
      baby.squash.kick(0.8);
      sparkle(o.getWorldPosition(V()).add(V(-o.userData.side * 0.3, 0, 0.3)), 5);
      if (step === 'close' && newD.tabs.every((t) => !t.userData.open && t.userData.k < 0.01)) success();
    }
  }

  let active = false;
  onTap(() => {
    if (!active || busy || !tappables.length) return;
    const o = pickAt(tappables);
    if (o) handleTap(o);
  });

  const free = (d) => { if (!d) return; d.group.parent?.remove(d.group); d.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); };
  function reset() {
    clearDirt();
    free(oldD); free(newD);
    oldD = makeDiaper('#f7edd0', '#e6cf92', true);
    oldD.group.position.copy(HIPS);
    rig.add(oldD.group);
    newD = makeDiaper('#ffffff', '#ffb9ca', false);
    for (const t of newD.tabs) { t.userData.open = true; t.userData.k = 1; }
    newD.update();
    newD.group.position.set(2.42, -3.05, 0.25);
    newD.group.scale.setScalar(0.55);
    newD.group.rotation.set(0.1, -0.2, 0.3);
    env.add(newD.group);
    placeRings();
    for (const r of rings) r.visible = false;
    fails = 0;
    timerOn = false;
    busy = false;
    step = 'idle';
    setTappables([]);
  }

  return {
    id: 'cambio',
    group: env,
    debugTargets: () => tappables.map((o) => toScreen(o)),
    get step() { return step; },
    framing: { look: V(0, -0.82, 0.4), halfW: 2.95, halfH: 3.45 },
    card: {
      title: '🧷 Il cambio',
      text: 'Cambia il pannolino seguendo i passaggi: <b>apri</b>, <b>togli</b>, <b>pulisci</b>, <b>cremina</b>, <b>pannolino nuovo</b>, <b>chiudi</b>.<br>Fai in fretta: quando il sederino è scoperto parte il tempo… e se finisce, <b>pipì!</b> 💦',
      brother: 'Se fa i capricci, ti fa <b>perdere 6 secondi</b> preziosi!',
    },
    brotherDelay: { first: [1.5, 2.5], next: [3, 5] },
    canDisturb: () => active && !busy && step !== 'success',
    disturb() {
      baby.setMouth('frown');
      react = 1.2;
      baby.wiggle = 0.12;
      cam.shake = 0.5;
      baby.kicking = 1.4;
      if (timerOn) {
        timeLeft = Math.max(1, timeLeft - 6);
        showTimer();
        toast('Che confusione! −6s ⏱️', 1300);
      } else {
        toast('La bimba si è spaventata! 😣', 1300);
      }
    },
    enter() {
      scene.add(env);
      lighting.set('table');
      clothState.use('wipe');
      reset();
      warmUp(env, scene, camera);
      baby.lidTarget = 0; baby.legsUp = 0; baby.kicking = 0.45; react = 0;
      hands.forEach((h) => { const u = h.userData; u.offset.set(0, 0, 0); u.curl = 0.25; u.pos.freq = 3.4; });
      tubeG.position.copy(TUBE_HOME); tubeG.scale.setScalar(1);
      baby.snap('smile');
      ui.setTitle('🧷 Cambio');
      ui.setProgress(0);
      ui.setHint('');
    },
    start() {
      active = true;
      setStep('open');
    },
    exit() {
      active = false;
      timerOn = false;
      showTimer();
      clothState.enabled = false;
      clearDirt();
      scene.remove(env);
    },
    update(dt, t) {
      lights.userData.update(t); lights2.userData.update(t);
      for (const o of tappables) o.scale.setScalar(o.userData.baseScale * (1.05 + 0.07 * Math.sin(t * 5)));
      if (tappables.length && oldD) ringMat.color.setHSL(0.94, 1, 0.62 + 0.08 * Math.sin(t * 5));
      baby.lookTarget.lerp(cloth.visible ? cloth.position : pointerOnPlane(3), 1 - Math.exp(-7 * dt));
      baby.follow = 0.3;
      baby.tilt = drift(t * 0.3, 4) * 0.09;
      baby.update(dt, t);
      updateDirt(dt);
      react -= dt;
      if (react <= 0 && react > -0.1 && step !== 'success' && !busy) { baby.setMouth('smile'); baby.kicking = 0.45; react = -1; }
      if (!active || busy) return;
      if (timerOn) {
        timeLeft -= dt;
        showTimer();
        if (timeLeft <= 0) { accident(); return; }
      }
      if (step === 'clean') {
        if (wipeStep(dt)) {
          baby.wiggle = Math.max(baby.wiggle, 0.015);
          if (react < 0) { baby.setMouth('joy'); react = 0.5; }
          if (Math.random() < 0.004) sfx.giggle();
        }
        if (dirt.length === 0) setStep('cream');
      }
    },
  };
}
