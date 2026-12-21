import {
  THREE, scene, mat, rand, pick, tween, wait, easeIn, ui, toast, sfx, clothState, cloth,
  splash, sparkle, hearts,
} from './core.js';
import { makeBaby } from './baby.js';
import { FOODS, spawnDirt, clearDirt, wipeStep, dirt } from './dirt.js';

const MEALS = [
  { bites: 3, perBite: 3, slaps: 0, mischief: 0, intro: 'Prima pappa: carote! 🥕' },
  { bites: 3, perBite: 3, slaps: 2, mischief: 0, intro: 'Seconda pappa… con le manine! 🙌' },
  { bites: 4, perBite: 3, slaps: 2, mischief: 3, intro: 'Ultima pappa: il dolce! 🍫' },
];

export function createPappa(ctx) {
  const env = new THREE.Group();
  const baby = makeBaby({
    body: 'seated', bib: true,
    hands: [new THREE.Vector3(-1.78, -0.95, 1.05), new THREE.Vector3(1.78, -0.95, 1.05)],
  });
  env.add(baby.group);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 2.3), mat(0xf3e6d3, { roughness: 0.5 }));
  tray.position.set(0, -2.0, 0.85);
  const trayRim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.12), mat(0x2f7d4f));
  trayRim.position.set(0, -1.9, 1.98);
  env.add(tray, trayRim);

  const bowl = new THREE.Group();
  const bowlShell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    mat(0x3aa0d8, { side: THREE.DoubleSide, roughness: 0.3 }));
  const bowlFood = new THREE.Mesh(new THREE.CircleGeometry(0.44, 32), mat(0xf08a24, { roughness: 0.35 }));
  bowlFood.rotation.x = -Math.PI / 2;
  bowlFood.position.y = -0.1;
  bowl.add(bowlShell, bowlFood);
  bowl.scale.set(1, 0.7, 1);
  bowl.position.set(0.25, -1.55, 1.45);
  env.add(bowl);

  const spoon = new THREE.Group();
  const silver = mat(0xdfe5ec, { metalness: 0.9, roughness: 0.25 });
  const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12), silver);
  spoonBowl.scale.set(1, 0.35, 0.75);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 10), silver);
  handle.rotation.z = Math.PI / 2 - 0.25;
  handle.position.set(0.95, 0.22, 0);
  const spoonFood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat(0xf08a24, { roughness: 0.35 }));
  spoonFood.scale.set(1, 0.55, 0.8);
  spoonFood.position.y = 0.06;
  spoon.add(spoonBowl, handle, spoonFood);
  const SPOON_HOME = new THREE.Vector3(4.8, -0.6, 1.6);
  env.add(spoon);

  const { head, hands } = baby;
  let state = 'idle', mealIndex = 0, mealTotal = 0, mealCleaned = 0, mischiefLeft = 0, mischiefTimer = 0;

  const updateHud = () => {
    ui.setTitle(`🥄 Pappa ${Math.min(mealIndex + 1, MEALS.length)}/${MEALS.length}`);
    ui.setProgress(mealTotal ? mealCleaned / mealTotal : 0);
  };
  function addDirt(region, food) {
    const d = spawnDirt({
      targets: baby.targets, food,
      want: region === 'face' ? 'face' : 'hand',
      size: region === 'face' ? [0.24, 0.4] : [0.2, 0.3],
      aim: () => {
        if (region === 'face') {
          const p = Math.random() < 0.25 ? new THREE.Vector3(rand(-0.9, 0.9), rand(-0.3, 0.45), 1.2)
            : new THREE.Vector3(rand(-0.85, 0.85), rand(-0.85, 0.05), 1.2);
          return head.localToWorld(p);
        }
        const h = region === 'left' ? hands[0] : hands[1];
        return h.localToWorld(new THREE.Vector3(rand(-0.22, 0.22), rand(-0.25, 0.2), 0.3));
      },
    });
    if (d) { mealTotal++; updateHud(); }
  }
  const spoonPath = (from, to, k, lift) => {
    const p = from.clone().lerp(to, k);
    p.y += Math.sin(k * Math.PI) * lift;
    return p;
  };

  async function feedBite(food, perBite) {
    spoonFood.material.color.setHex(food.color);
    bowlFood.material.color.setHex(food.color);
    const bowlPos = new THREE.Vector3(0.45, -1.4, 1.45);
    const mouthPos = new THREE.Vector3(0.18, 0.15, 1.75);
    const from = spoon.position.clone();
    spoonFood.visible = false;
    await tween(0.55, (k) => spoon.position.copy(spoonPath(from, bowlPos, k, 0.3)));
    spoonFood.visible = true;
    await tween(0.2, (k) => { spoon.position.y = bowlPos.y - Math.sin(k * Math.PI) * 0.15; });
    baby.setMouth('open');
    await tween(0.7, (k) => spoon.position.copy(spoonPath(bowlPos, mouthPos, k, 0.4)));
    spoonFood.visible = false;
    baby.setMouth('frown');
    sfx.nom();
    sfx.splat();
    baby.wiggle = 0.12;
    head.updateMatrixWorld();
    splash(head.localToWorld(new THREE.Vector3(0, -0.45, 1.3)), food.color, 14);
    for (let i = 0; i < perBite; i++) addDirt('face', Math.random() < 0.75 ? food : pick(FOODS));
    await tween(0.45, (k) => spoon.position.copy(spoonPath(mouthPos, bowlPos, k, 0.3)));
  }

  async function slap() {
    await tween(0.22, (k) => hands.forEach((h) => h.userData.offset.set(0, k * 0.45, 0)));
    await tween(0.16, (k) => hands.forEach((h) => h.userData.offset.set(0, 0.45 - k * 0.95, 0.15 * k)), easeIn);
    sfx.splat();
    baby.wiggle = 0.1;
    hands.forEach((h, i) => {
      const food = pick(FOODS);
      splash(h.position.clone().add(new THREE.Vector3(0, -0.3, 0.3)), food.color, 12);
      addDirt(i ? 'right' : 'left', food);
      addDirt(i ? 'right' : 'left', food);
    });
    await tween(0.35, (k) => hands.forEach((h) => h.userData.offset.set(0, -0.5 * (1 - k), 0.15 * (1 - k))));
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
    await wait(0.9);
    const mainFood = mealIndex === 2 ? FOODS[2] : mealIndex === 0 ? FOODS[0] : pick(FOODS);
    for (let b = 0; b < meal.bites; b++) {
      await feedBite(b === meal.bites - 1 && mealIndex === 1 ? FOODS[1] : mainFood, meal.perBite);
    }
    const from = spoon.position.clone();
    tween(0.6, (k) => spoon.position.copy(spoonPath(from, SPOON_HOME, k, 0.2)));
    for (let s = 0; s < meal.slaps; s++) await slap();
    baby.setMouth('frown');
    mischiefLeft = meal.mischief;
    mischiefTimer = rand(4, 6);
    state = 'cleaning';
    clothState.enabled = true;
    ui.setHint('Strofina il panno sulle macchie! 🧽');
  }

  async function mealDone() {
    state = 'celebrate';
    clothState.enabled = false;
    baby.setMouth('smile');
    sfx.win();
    setTimeout(() => sfx.giggle(), 450);
    hearts(18);
    sparkle(head.localToWorld(new THREE.Vector3(0, 0, 1.3)), 16);
    toast(pick(['Pulitissima! ✨', 'Che profumino! 🌸', 'Bravissima! 💖']), 1600);
    ui.setHint('');
    baby.wiggle = 0.15;
    await wait(2.0);
    mealIndex++;
    if (mealIndex < MEALS.length) playMeal();
    else {
      state = 'done';
      ctx.complete();
    }
  }

  async function mischief() {
    baby.setMouth('open');
    sfx.raspberry();
    baby.wiggle = 0.14;
    head.updateMatrixWorld();
    splash(head.localToWorld(new THREE.Vector3(0, -0.45, 1.3)), FOODS[2].color, 16);
    addDirt('face', FOODS[2]);
    toast('Pfffff! 😝', 900);
    await wait(0.5);
    if (state === 'cleaning') baby.setMouth('frown');
  }

  return {
    id: 'pappa',
    framing: { look: new THREE.Vector3(0, -0.15, 0.4), halfW: 2.95, halfH: 2.75 },
    card: {
      title: '🥄 La pappa',
      text: 'La bimba mangia… e si sporca tutta! Strofina il panno sulle macchie di <b>faccina</b> e <b>manine</b>. Supera <b>3 pappe</b> per vincere questa porta.',
      brother: 'Se fa i capricci, <b>lancia la pappa</b> sulla sorellina!',
    },
    canDisturb: () => state === 'cleaning' || state === 'feeding',
    disturb() {
      sfx.splat();
      baby.wiggle = 0.14;
      baby.setMouth('open');
      toast('Ha lanciato la pappa! 🍝', 1300);
      head.updateMatrixWorld();
      const food = pick(FOODS);
      splash(head.localToWorld(new THREE.Vector3(0, -0.2, 1.3)), food.color, 18);
      addDirt('face', food);
      addDirt('face', food);
      addDirt(Math.random() < 0.5 ? 'left' : 'right', food);
    },
    enter() {
      scene.add(env);
      clearDirt();
      state = 'idle';
      mealIndex = 0;
      spoon.position.copy(SPOON_HOME);
      spoonFood.visible = false;
      hands.forEach((h) => h.userData.offset.set(0, 0, 0));
      baby.setMouth('smile');
      baby.lidTarget = 0;
      updateHud();
      ui.setHint('');
    },
    start() { playMeal(); },
    exit() {
      scene.remove(env);
      clearDirt();
      clothState.enabled = false;
      state = 'idle';
    },
    update(dt, t) {
      baby.lookTarget.copy(cloth.visible ? cloth.position : new THREE.Vector3(spoon.position.x, spoon.position.y, 3));
      baby.update(dt, t);
      if (state !== 'cleaning') return;
      wipeStep(dt, {
        onClean: () => { mealCleaned++; updateHud(); },
      }) && (baby.wiggle = Math.max(baby.wiggle, 0.05), Math.random() < 0.005 && sfx.giggle());
      if (dirt.length === 0) { mealDone(); return; }
      if (baby.mouth !== 'open') baby.setMouth(dirt.length / Math.max(1, mealTotal) < 0.5 ? 'smile' : 'frown');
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
