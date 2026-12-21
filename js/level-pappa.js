import {
  THREE, V, scene, camera, cam, mat, rand, pick, lerp, clamp, smooth, tween, wait, easeIn, easeOutCubic, easeInOutCubic,
  easeInBack, linear, ui, toast, sfx, clothState, cloth, splash, sparkle, hearts, lighting, landing, canvasTex, Spring,
} from './core.js';
import { makeBaby, SKIN } from './baby.js';
import { FOODS, spawnDirt, clearDirt, updateDirt, wipeStep, dirt } from './dirt.js';
import { ellipsoid, capsule, smin, sculpt } from './sdf.js';
import { fabric, skinMat, part, rbox, lathe, metal, plastic, glow, woodTex, SoftTube, tube, garland, warmUp, knitTex } from './shapes.js';
import { makeRoom, makeTree, wallpaper } from './decor.js';

const MEALS = [
  { bites: 3, perBite: 3, slaps: 1, mischief: 1, intro: 'È pronta la pappa! 🥕' },
];
const TRAY = -1.9;     // height of the tray surface

/** Mum's hand pinching the spoon, sculpted around the handle */
function makeSpoonHand() {
  const seg = (x, y, z, p, r0, r1, k = 0.05) => {
    let d = 1e3;
    for (let i = 0; i < p.length - 1; i++) {
      const a = i / (p.length - 1), b = (i + 1) / (p.length - 1);
      d = smin(d, capsule(x, y, z, ...p[i], ...p[i + 1], lerp(r0, r1, a), lerp(r0, r1, b)), k);
    }
    return d;
  };
  const f = (x, y, z) => {
    let d = ellipsoid(x, y, z, 2.12, 0.16, -0.04, 0.36, 0.27, 0.18);
    d = smin(d, seg(x, y, z, [[2.0, 0.3, -0.1], [1.72, 0.5, -0.06], [1.45, 0.4, 0.04]], 0.115, 0.078), 0.07);      // index
    d = smin(d, seg(x, y, z, [[2.0, 0.1, -0.12], [1.66, 0.14, -0.16], [1.56, 0.2, 0.0]], 0.115, 0.085), 0.05);     // middle
    d = smin(d, seg(x, y, z, [[2.04, -0.04, -0.1], [1.74, -0.05, -0.12], [1.68, 0.0, 0.05]], 0.108, 0.082), 0.045);
    d = smin(d, seg(x, y, z, [[2.12, -0.14, -0.06], [1.86, -0.18, -0.06], [1.8, -0.12, 0.07]], 0.095, 0.072), 0.045);
    d = smin(d, seg(x, y, z, [[2.12, 0.2, 0.12], [1.84, 0.32, 0.2], [1.56, 0.33, 0.13]], 0.12, 0.085), 0.06);      // thumb
    return smin(d, capsule(x, y, z, 2.3, 0.12, -0.03, 2.95, -0.02, -0.02, 0.2, 0.185), 0.14);
  };
  const g = new THREE.Group();
  g.add(part(sculpt(f, [1.25, -0.4, -0.45, 3.2, 0.75, 0.45], 0.034), skinMat(SKIN)));
  const nail = plastic(0xc42335, { roughness: 0.12 });
  for (const [x, y, z, rx, rz] of [[1.5, 0.375, 0.215, 0.5, 0.15], [1.4, 0.44, 0.09, 0.9, 0.5]]) {
    const n = part(new THREE.SphereGeometry(1, 14, 10), nail, x, y, z);
    n.scale.set(0.062, 0.042, 0.022);
    n.rotation.set(-rx, 0, rz);
    g.add(n);
  }
  return g;
}

export function createPappa(ctx) {
  const env = new THREE.Group();
  env.visible = true;

  /* the room */
  const room = makeRoom({
    paper: wallpaper('#e6cfa6', '#dcc094', 'rgba(255,250,235,0.75)'),
    win: { x: -3.5, y: 1.5, w: 2.7, h: 3.2 }, dado: -0.9, floorY: -5.2, panel: 0x8fae9c, curtainColor: 0xb3303f, moon: [0.42, 0.42, 0.05],
  });
  const tree = makeTree({ scale: 2.35 });
  tree.position.set(4.0, -5.2, -2.3);
  const lights = garland([V(-9, 4.3, -4.1), V(-4.6, 4.5, -4.1), V(0, 4.3, -4.1), V(4.6, 4.5, -4.1), V(9, 4.3, -4.1)], { sag: 0.65, size: 1.25 });
  env.add(room, tree, lights);

  /* high chair */
  const wt = woodTex('#c89058', 'rgba(110,55,20,0.9)', 1, false);
  const wood = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.45 });
  const padTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#f7efe2'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#4b8f68';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + 16 + (y % 2) * 32, cy = y * 64 + 36;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - 13 + k * 3, cy - k * 8); g.lineTo(cx, cy - 13 - k * 8); g.lineTo(cx + 13 - k * 3, cy - k * 8); g.fill(); }
    }
  });
  const chair = new THREE.Group();
  const back = part(rbox(3.0, 3.5, 0.5, 0.24, 6), fabric(0xffffff, { map: padTex, fuzz: 0.3 }), 0, -1.35, -1.25);
  chair.add(back, part(rbox(3.35, 3.8, 0.22, 0.1), wood, 0, -1.35, -1.5));
  for (const s of [-1, 1]) {
    chair.add(tube([V(s * 1.55, 0.7, -1.5), V(s * 1.6, -2.4, -1.5), V(s * 2.1, -5.2, -2.1)], 0.13, wood));
    chair.add(tube([V(s * 1.62, -2.1, -1.4), V(s * 1.9, -2.12, 0), V(s * 1.9, -2.15, 1.1)], 0.13, wood));
    chair.add(tube([V(s * 1.85, -2.15, 0.7), V(s * 2.05, -3.6, 1.0), V(s * 2.25, -5.2, 1.25)], 0.13, wood));
  }
  const foot = part(rbox(3.7, 0.16, 0.7, 0.07), wood, 0, -4.1, 0.95);
  chair.add(foot, part(rbox(3.1, 0.4, 2.4, 0.18), fabric(0xffffff, { map: padTex, fuzz: 0.3 }), 0, -2.95, -0.4));
  env.add(chair);
  // tray: rounded, with a raised lip and a scoop for the tummy
  const trayG = new THREE.Group();
  const outline = (inset) => {
    const w = 2.75 - inset, z0 = -0.55 + inset, z1 = 1.98 - inset, r = 0.55, s = new THREE.Shape();
    s.moveTo(-w + r * 0.6, z0);
    s.lineTo(-1.32 - inset, z0);
    s.absarc(0, z0 - 0.35, 1.36 + inset, Math.PI * 0.915, Math.PI * 0.085, true);
    s.lineTo(w - r * 0.6, z0);
    s.quadraticCurveTo(w, z0, w, z0 + r * 0.6);
    s.lineTo(w, z1 - r); s.quadraticCurveTo(w, z1, w - r, z1);
    s.lineTo(-w + r, z1); s.quadraticCurveTo(-w, z1, -w, z1 - r);
    s.lineTo(-w, z0 + r * 0.6); s.quadraticCurveTo(-w, z0, -w + r * 0.6, z0);
    return s;
  };
  const trayGeo = new THREE.ExtrudeGeometry(outline(0), { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 28 }).rotateX(Math.PI / 2);
  const cream = plastic(0xfaf3e6, { roughness: 0.32 });
  const top = part(trayGeo, cream, 0, TRAY - 0.05, 0);
  const lipPts = outline(0.07).getSpacedPoints(110).map((p) => V(p.x, TRAY + 0.05, p.y));
  trayG.add(top, tube(lipPts, 0.085, cream, { rings: 220, sides: 10 }));
  env.add(trayG);

  /* bowl */
  const bowl = new THREE.Group();
  const bowlM = plastic(0x4aa3d8, { roughness: 0.18 });
  bowlM.side = THREE.DoubleSide;
  bowl.add(part(lathe([[0, 0.02], [0.24, 0.02], [0.27, 0], [0.3, 0.03], [0.44, 0.14], [0.56, 0.32], [0.62, 0.5], [0.65, 0.52], [0.64, 0.55], [0.6, 0.54], [0.52, 0.34], [0.4, 0.18], [0.2, 0.1], [0, 0.09]], 56), bowlM));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, d = part(new THREE.SphereGeometry(0.05, 14, 10), plastic(0xffffff, { roughness: 0.2 }), Math.cos(a) * 0.5, 0.25, Math.sin(a) * 0.5);
    d.scale.set(1, 1, 0.35); d.rotation.y = Math.PI / 2 - a;
    bowl.add(d);
  }
  const pureeGeo = new THREE.CircleGeometry(0.575, 60, 0, Math.PI * 2);
  {   // concentric swirl left by the spoon
    const P = [], I = [], R = 16, S = 56;
    for (let r = 0; r <= R; r++) for (let s = 0; s < S; s++) {
      const k = r / R, a = (s / S) * Math.PI * 2;
      P.push(Math.cos(a) * 0.58 * k, 0.05 * Math.cos(k * 15 + a) * (1 - k * k) + 0.07 * Math.exp(-k * k * 9), Math.sin(a) * 0.58 * k);
      if (r < R) { const i = r * S + s, j = r * S + ((s + 1) % S); I.push(i, j, i + S, j, j + S, i + S); }
    }
    pureeGeo.deleteAttribute('uv'); pureeGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pureeGeo.setIndex(I); pureeGeo.computeVertexNormals();
  }
  const puree = (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xf07a1c, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, ...o });
  const bowlFood = part(pureeGeo, puree(), 0, 0.46, 0);
  bowl.add(bowlFood);
  const BOWL = V(0.05, TRAY + 0.01, 1.3);
  bowl.scale.setScalar(0.9);
  bowl.position.copy(BOWL);
  env.add(bowl);
  const steam = Array.from({ length: 5 }, (_, i) => { const s = glow(0xffffff, 0.5, 0); s.userData.p = i / 5; bowl.add(s); return s; });

  /* spoon, held by mum */
  const spoon = new THREE.Group();
  const silver = metal(0xe9edf2, { roughness: 0.16 });
  const dish = part(lathe([[0, -0.085], [0.09, -0.075], [0.16, -0.035], [0.2, 0.025], [0.205, 0.04], [0.19, 0.035], [0.145, -0.015], [0.08, -0.05], [0, -0.06]], 36), plastic(0xff7f6b, { roughness: 0.3, side: THREE.DoubleSide }));
  dish.scale.set(1.3, 1, 1);
  const handle = new SoftTube(silver, { rings: 24, sides: 12, flat: 0.55, radius: (u) => 0.04 + 0.035 * smooth(0.45, 1, u) });
  handle.update([V(0.22, 0.02, 0), V(0.5, 0.1, 0), V(1.1, 0.27, 0), V(2.1, 0.38, 0)], V(0, 1, 0));
  const spoonFood = new THREE.Group();
  const blob = part(new THREE.SphereGeometry(1, 28, 18), puree(), 0, 0.03, 0);
  blob.scale.set(0.23, 0.12, 0.17);
  const peak = part(new THREE.SphereGeometry(1, 18, 12), blob.material, -0.03, 0.13, 0.01);
  peak.scale.set(0.09, 0.06, 0.08);
  spoonFood.add(blob, peak);
  spoon.add(dish, handle.mesh, spoonFood, makeSpoonHand());
  env.add(spoon);
  const sleeve = new SoftTube(fabric(0x2f7d5a, { bump: knitTex, repeat: 4, scale: 1.4 }), { rings: 26, sides: 22, caps: false, uv: [2, 5], radius: (u) => 0.25 + 0.2 * u });
  const cuff = part(new THREE.TorusGeometry(0.235, 0.075, 12, 36), fabric(0xf6eee0, { bump: knitTex, repeat: 6 }));
  env.add(sleeve.mesh, cuff);
  const foodS = new Spring(0, 3.6, 0.4);

  /* baby */
  const baby = makeBaby({ body: 'seated', bib: true, hands: [V(-1.78, -0.95, 1.05), V(1.78, -0.95, 1.05)] });
  env.add(baby.group);
  const { head, hands, face } = baby;
  const mouthW = (dz = 0.05) => head.localToWorld(V(0, -0.5, face.Z(0, -0.5) + dz));

  /* spoon rig: position + orientation (yaw = where the handle points, dip = nose down) */
  const HOME = V(6.8, -1.6, 2.4);
  const pose = { p: HOME.clone(), yaw: -0.5, dip: 0, roll: 0 };
  const bowlHop = new Spring(0, 3.2, 0.3), bowlTilt = new Spring(0, 2.6, 0.22);

  let state = 'idle', mealIndex = 0, mealTotal = 0, mealCleaned = 0, mischiefLeft = 0, mischiefTimer = 0, react = 0, eyesOnSpoon = false;

  const updateHud = () => {
    ui.setTitle('🥄 Pappa');
    ui.setProgress(mealTotal ? mealCleaned / mealTotal : 0);
  };
  function addDirt(region, food) {
    const d = spawnDirt({
      targets: baby.targets, food,
      want: region === 'face' ? 'face' : 'hand',
      size: region === 'face' ? [0.3, 0.46] : [0.24, 0.34],
      aim: () => {
        if (region === 'face') {
          const p = Math.random() < 0.25 ? V(rand(-0.85, 0.85), rand(-0.25, 0.4), 1.15) : V(rand(-0.8, 0.8), rand(-0.8, 0.0), 1.15);
          // keep clear of the mouth, where the skin moves too much
          if (Math.abs(p.x) < 0.42 && p.y < -0.22 && p.y > -0.75) p.x = Math.sign(p.x || 1) * rand(0.45, 0.8);
          return head.localToWorld(p);
        }
        const h = region === 'left' ? hands[0] : hands[1];
        return h.localToWorld(V(rand(-0.18, 0.18), rand(-0.2, 0.18), 0.2));
      },
    });
    if (d) { mealTotal++; updateHud(); }
  }

  /** move the spoon to b through a raised arc, blending its attitude */
  const _p = V();
  function fly(b, { t = 0.6, lift = 0.3, yaw = pose.yaw, dip = 0, roll = 0, ease = easeInOutCubic, sway = 0, live = null } = {}) {
    const a = pose.p.clone(), y0 = pose.yaw, d0 = pose.dip, r0 = pose.roll;
    return tween(t, (k) => {
      _p.copy(live ? live() : b);
      pose.p.lerpVectors(a, _p, k);
      pose.p.y += Math.sin(k * Math.PI) * lift;
      pose.p.x += Math.sin(k * Math.PI * 3) * sway * (1 - k);
      pose.p.y += Math.sin(k * Math.PI * 4) * sway * 0.6 * (1 - k);
      pose.yaw = lerp(y0, yaw, k); pose.dip = lerp(d0, dip, k); pose.roll = lerp(r0, roll, k) + Math.cos(k * Math.PI * 3) * sway * 0.5 * Math.sin(k * Math.PI);
    }, ease);
  }

  async function feedBite(food, perBite, last) {
    const over = BOWL.clone().add(V(0.2, 0.95, 0.1)), inBowl = BOWL.clone().add(V(0.12, 0.5, 0.08));
    foodS.target = 0;
    eyesOnSpoon = true;
    // dip…
    await fly(over, { t: 0.55, lift: 0.25, yaw: -0.55, dip: 0.25 });
    blob.material.color.setHex(food.color); bowlFood.material.color.setHex(food.color);
    await fly(inBowl, { t: 0.26, lift: 0, dip: 0.55, ease: easeIn });
    sfx.clink();
    foodS.set(0.35); foodS.target = 1; bowlTilt.kick(1.2);
    await fly(over.clone().add(V(0.1, 0.25, 0.25)), { t: 0.42, lift: 0.05, dip: -0.05, ease: easeOutCubic });
    // …here comes the aeroplane: she sees it, leans in, opens wide
    baby.setMouth('calm');
    cam.push(0.09, 0, 0.12);
    const wide = wait(0.42).then(() => { baby.setMouth('open'); baby.lean.set(0, -0.02, 0.14); baby.nod = -0.1; });
    await fly(null, { live: () => mouthW(0.42), t: 1.05, lift: 0.35, yaw: -0.95, dip: -0.05, sway: 0.16, ease: easeInOutCubic });
    await wide;
    await fly(null, { live: () => mouthW(-0.05), t: 0.24, lift: 0, yaw: -1.0, dip: 0.04, ease: easeOutCubic });
    // lips close on the spoon, which slides out empty
    baby.setMouth('chew');
    sfx.nom();
    await wait(0.16);
    foodS.set(0);
    await fly(null, { live: () => mouthW(0.62).add(V(0.05, 0.12, 0)), t: 0.36, lift: 0.04, dip: -0.35, ease: easeOutCubic });
    baby.lean.set(0, 0, 0); baby.nod = 0;
    face.chewing = 1;
    const away = fly(over, { t: 0.75, lift: 0.3, yaw: -0.55, dip: 0 });
    await wait(0.42);
    // …and part of it comes back
    face.chewing = 0;
    baby.setMouth('blow'); face.tremble = 1;
    baby.squash.kick(-1.6);
    await wait(0.12);
    sfx.splat();
    splash(mouthW(0.05), food.color, 16);
    baby.squash.kick(2.4);
    for (let i = 0; i < perBite; i++) { addDirt('face', Math.random() < 0.75 ? food : pick(FOODS)); await wait(0.05); }
    face.tremble = 0;
    baby.setMouth(last ? 'joy' : 'smile');
    eyesOnSpoon = false;
    cam.push(0);
    await away;
    if (!last) { sfx.gulp(); await wait(0.12); }
  }

  /** both hands on the tray: wind up, hang, slam, bounce */
  async function slap() {
    baby.setMouth('joy');
    sfx.giggle();
    hands.forEach((h) => { const u = h.userData; u.pos.freq = 3.4; u.offset.set(u.side * -0.1, 0.75, -0.25); u.rot.set(-0.35, 0, 0); u.curl = 0; });
    baby.nod = -0.16; baby.squash.kick(1.4);
    await wait(0.5);
    hands.forEach((h) => { const u = h.userData; u.pos.freq = 7; u.offset.set(u.side * -0.25, -0.72, 0.1); u.rot.set(1.35, 0, 0); });
    baby.nod = 0.2;
    await wait(0.11);
    sfx.thud(); sfx.splat();
    cam.shake = 0.75;
    bowlHop.kick(6); bowlTilt.kick(3.2);
    baby.squash.kick(-2.6);
    const foods = hands.map(() => pick(FOODS));
    hands.forEach((h, i) => splash(h.position.clone().add(V(0, 0.05, 0.35)), foods[i].color, 14, 1.15));
    splash(BOWL.clone().add(V(0, 0.6, 0)), bowlFood.material.color.getHex(), 10, 0.9);
    await wait(0.34);
    // "look, mum!"
    hands.forEach((h) => { const u = h.userData; u.pos.freq = 2.6; u.offset.set(0, 0, 0); u.rot.set(0, 0, 0); u.curl = 0.12; });
    baby.nod = 0;
    await wait(0.5);
    hands.forEach((h, i) => { for (let k = 0; k < 2; k++) addDirt(i ? 'right' : 'left', foods[i]); });
    await wait(0.35);
    hands.forEach((h) => { h.userData.pos.freq = 4.2; });
  }

  async function playMeal() {
    state = 'feeding';
    clothState.enabled = false;
    const meal = MEALS[mealIndex];
    mealTotal = 0;
    mealCleaned = 0;
    updateHud();
    ui.setHint('È ora della pappa… 🥄');
    toast(meal.intro, 1600);
    baby.setMouth('joy');
    hands.forEach((h) => { h.userData.offset.set(0, 0.35, 0); });
    await wait(0.45);
    hands.forEach((h) => { h.userData.offset.set(0, 0, 0); });
    await wait(0.45);
    const mainFood = mealIndex === 2 ? FOODS[2] : mealIndex === 0 ? FOODS[0] : pick(FOODS);
    for (let b = 0; b < meal.bites; b++) {
      await feedBite(b === meal.bites - 1 && mealIndex === 1 ? FOODS[1] : mainFood, meal.perBite, b === meal.bites - 1);
    }
    fly(HOME, { t: 1.1, lift: 0.3, yaw: -0.4 });
    for (let s = 0; s < meal.slaps; s++) await slap();
    baby.setMouth('smile');
    mischiefLeft = meal.mischief;
    mischiefTimer = rand(4, 6);
    state = 'cleaning';
    clothState.enabled = true;
    ui.setHint('Strofina il panno sulle macchie! 🧽');
  }

  async function mealDone() {
    state = 'celebrate';
    clothState.enabled = false;
    baby.setMouth('joy');
    sfx.win();
    setTimeout(() => sfx.giggle(), 450);
    cam.push(0.1, 0, 0.15);
    toast(pick(['Pulitissima! ✨', 'Che profumino! 🌸', 'Bravissima! 💖']), 1600);
    ui.setHint('');
    // clap, clap, clap
    for (let i = 0; i < 4; i++) {
      hands.forEach((h) => { const u = h.userData; u.pos.freq = 5; u.offset.set(-u.side * 1.28, 0.05, 0.75); u.rot.set(0, -u.side * 1.15, 0); u.curl = 0; });
      baby.squash.kick(1.1);
      await wait(0.2);
      sparkle(V(0, -0.85, 2.0), 3);
      sfx.tap();
      if (i === 0) { hearts(18); }
      hands.forEach((h) => { const u = h.userData; u.offset.set(-u.side * 0.6, 0.1, 0.6); });
      await wait(0.2);
    }
    hands.forEach((h) => { const u = h.userData; u.pos.freq = 3; u.offset.set(0, 0.6, 0); u.rot.set(0, 0, 0); });
    await wait(1.1);
    cam.push(0);
    mealIndex++;
    if (mealIndex < MEALS.length) playMeal();
    else {
      state = 'done';
      ctx.complete();
    }
  }

  async function mischief() {
    baby.setMouth('chew');
    baby.squash.kick(-1.2);
    react = 1.4;
    await wait(0.35);
    baby.setMouth('blow'); face.tremble = 1;
    sfx.raspberry();
    toast('Pfffff! 😝', 900);
    for (let i = 0; i < 4; i++) { splash(mouthW(0.05), FOODS[2].color, 5, 0.8); await wait(0.07); }
    if (state === 'cleaning') addDirt('face', FOODS[2]);
    face.tremble = 0;
    if (state === 'cleaning') { baby.setMouth('joy'); sfx.giggle(); }
  }

  const _s = V(), _e = new THREE.Euler();
  function updateSpoon(dt) {
    const f = foodS.update(dt);
    spoonFood.visible = f > 0.02;
    spoonFood.scale.setScalar(Math.max(0.01, f));
    spoon.position.copy(pose.p);
    spoon.rotation.copy(_e.set(pose.roll, pose.yaw, pose.dip, 'YXZ'));
    spoon.visible = pose.p.x < 6.7;
    sleeve.mesh.visible = cuff.visible = spoon.visible;
    if (!spoon.visible) return;
    spoon.updateMatrixWorld();
    const w0 = spoon.localToWorld(V(2.72, 0.03, -0.02)), w1 = spoon.localToWorld(V(3.6, -0.15, -0.02));
    const end = _s.set(w1.x + 3.2, -3.6, w1.z + 1.8);
    sleeve.update([w0, w1, w1.clone().lerp(end, 0.5).add(V(0.2, 0.25, 0)), end.clone()]);
    cuff.position.copy(w0);
    cuff.quaternion.setFromUnitVectors(V(0, 0, 1), w1.sub(w0).normalize());
  }

  return {
    id: 'pappa',
    group: env,
    framing: { look: V(0, 0.02, 0.4), halfW: 2.85, halfH: 2.85, elev: 0.13 },
    card: {
      title: '🥄 La pappa',
      text: 'La bimba mangia… e si sporca tutta! Strofina il panno sulle macchie di <b>faccina</b> e <b>manine</b>. Pulisci tutto per vincere questa porta.',
      brother: 'Se fa i capricci, <b>lancia la pappa</b> sulla sorellina!',
    },
    brotherDelay: { first: [1.5, 2.5], next: [3, 5] },
    brotherSide: () => (state === 'feeding' ? -1 : 0),   // mum's arm comes from the right
    canDisturb: () => state === 'cleaning' || state === 'feeding',
    disturb() {
      sfx.splat();
      baby.wiggle = 0.12;
      baby.squash.kick(-2.4);
      cam.shake = 0.6;
      baby.setMouth('frown');
      react = 1.2;
      toast('Ha lanciato la pappa! 🍝', 1300);
      head.updateMatrixWorld();
      const food = pick(FOODS);
      splash(head.localToWorld(V(0, -0.2, 1.3)), food.color, 22, 1.2);
      addDirt('face', food);
      addDirt('face', food);
      addDirt(Math.random() < 0.5 ? 'left' : 'right', food);
    },
    enter() {
      scene.add(env);
      lighting.set('day');
      clothState.use('cloth');
      Object.assign(landing, { on: true, y: TRAY + 0.02, x: 2.65, z0: 0.2, z1: 1.9 });
      clearDirt();
      warmUp(env, scene, camera);
      state = 'idle';
      mealIndex = 0; react = 0; eyesOnSpoon = false;
      pose.p.copy(HOME); pose.yaw = -0.5; pose.dip = pose.roll = 0;
      foodS.set(0); bowlHop.set(0); bowlTilt.set(0);
      bowlFood.material.color.setHex(FOODS[0].color);
      hands.forEach((h) => { const u = h.userData; u.offset.set(0, 0, 0); u.rot.set(0, 0, 0); u.curl = 0.12; u.pos.freq = 4.2; });
      baby.lean.set(0, 0, 0); baby.nod = baby.tilt = 0; face.chewing = face.tremble = 0;
      baby.lidTarget = 0;
      baby.snap('smile');
      updateHud();
      ui.setHint('');
    },
    start() { playMeal(); },
    exit() {
      scene.remove(env);
      landing.on = false;
      clearDirt();
      clothState.enabled = false;
      state = 'idle';
    },
    update(dt, t) {
      room.userData.update(dt, t); tree.userData.update(t); lights.userData.update(t);
      updateSpoon(dt);
      bowl.position.y = BOWL.y + Math.max(0, bowlHop.update(dt)) * 0.28;
      bowl.rotation.z = bowlTilt.update(dt) * 0.08;
      for (const s of steam) {
        const k = (s.userData.p + t * 0.16) % 1;
        s.position.set(Math.sin(k * 5 + s.userData.p * 9) * 0.14, 0.6 + k * 1.3, 0.1);
        s.scale.setScalar(0.35 + k * 0.75);
        s.material.opacity = state === 'cleaning' ? 0 : 0.13 * Math.sin(k * Math.PI);
      }
      // what is she looking at?
      if (cloth.visible) baby.lookTarget.lerp(cloth.position, 1 - Math.exp(-9 * dt));
      else if (eyesOnSpoon) baby.lookTarget.lerp(pose.p, 1 - Math.exp(-12 * dt));
      else baby.lookTarget.lerp(_s.set(Math.sin(t * 0.4) * 1.2, 0.5, 8), 1 - Math.exp(-3 * dt));
      baby.follow = cloth.visible ? 0.3 : 0.42;
      baby.update(dt, t);
      updateDirt(dt);
      react -= dt;
      if (state !== 'cleaning') return;
      const rubbed = wipeStep(dt, { onClean: () => { mealCleaned++; updateHud(); } });
      const near = cloth.visible && Math.hypot(cloth.position.x, cloth.position.y - 0.4) < 1.25;
      if (rubbed) {
        // the face scrunches and the head is pushed by the hand that wipes it
        baby.tilt = near ? clamp(cloth.position.x * 0.12, -0.14, 0.14) : 0;
        baby.wiggle = Math.max(baby.wiggle, near ? 0.03 : 0.015);
        if (Math.random() < 0.005) sfx.giggle();
      } else baby.tilt *= Math.exp(-4 * dt);
      if (dirt.length === 0) { baby.tilt = 0; mealDone(); return; }
      if (react <= 0) {
        if (rubbed && near) { baby.setMouth('yuck'); react = 0.35; }
        else baby.setMouth(rubbed ? 'joy' : dirt.length / Math.max(1, mealTotal) < 0.5 ? 'smile' : 'calm');
      }
      if (mischiefLeft > 0) {
        mischiefTimer -= dt;
        if (mischiefTimer <= 0) {
          mischiefLeft--;
          mischiefTimer = rand(5, 8);
          mischief();
        }
      }
    },
  };
}
