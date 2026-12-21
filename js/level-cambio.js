import {
  THREE, scene, mat, canvasTex, rand, tween, wait, easeOutBack, ui, toast, sfx, onTap, pickAt,
  clothState, cloth, pointerOnPlane, sparkle, hearts, fountain, toScreen,
} from './core.js';
import { makeBaby } from './baby.js';
import { spawnDirt, clearDirt, wipeStep, dirt } from './dirt.js';

const BASE_TIME = 14;      // seconds before the baby pees again
const EXTRA_PER_FAIL = 3;  // a little extra time after each accident
const MAX_TIME = 22;
const PEE = 0xffe14a;
const POO = 0x8a5a2b;

const starPattern = (bg, fg) => canvasTex(256, (g, s) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, s, s);
  g.fillStyle = fg;
  g.font = '40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillText('★', x * 64 + 32 + (y % 2) * 32, y * 64 + 32);
});

function makeDiaper(bg, fg, tabsOpen) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 40, 28), new THREE.MeshStandardMaterial({ map: starPattern(bg, fg), roughness: 0.9 }));
  shell.scale.set(1.08, 0.82, 0.76);
  g.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 8, 48), mat(0x8cc4f2, { roughness: 0.8 }));
  band.rotation.x = Math.PI / 2 - 0.25;
  band.scale.set(1.08, 0.76, 1);
  band.position.y = 0.42;
  g.add(band);
  const tabs = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.6, 0.28, 0.45);
    pivot.rotation.z = s * 0.25;
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.06), mat(0x3aa0d8, { roughness: 0.5 }));
    tab.position.x = -s * 0.14;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    dot.position.set(-s * 0.16, 0, 0.032);
    pivot.add(tab, dot);
    pivot.userData = { side: s, open: tabsOpen };
    pivot.rotation.y = tabsOpen ? s * 2.6 : 0;
    g.add(pivot);
    tabs.push(pivot);
  }
  return { group: g, tabs };
}

export function createCambio(ctx) {
  const env = new THREE.Group();

  // changing pad
  const padTex = canvasTex(512, (g, s) => {
    g.fillStyle = '#cfe8ff';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 18; i++) {
      const x = rand(0, s), y = rand(0, s);
      g.beginPath(); g.arc(x, y, 22, 0, 7); g.arc(x + 24, y - 8, 26, 0, 7); g.arc(x + 50, y, 20, 0, 7); g.fill();
    }
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 8.4, 0.3), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.9 }));
  pad.position.set(0, -0.9, -1.15);
  env.add(pad);
  for (const s of [-1, 1]) {
    const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 7.6, 8, 16), mat(0x8cc4f2, { roughness: 0.9 }));
    roll.position.set(s * 3.3, -0.9, -0.8);
    env.add(roll);
  }
  // props (decorative)
  const tube = new THREE.Group();
  const tubeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 20), mat(0xffffff, { roughness: 0.4 }));
  const tubeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 16), mat(0xff6fa0, { roughness: 0.4 }));
  tubeCap.position.y = 0.53;
  tube.add(tubeBody, tubeCap);
  tube.position.set(-2.55, -2.9, 0.4);
  tube.rotation.z = -0.5;
  const wipes = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.3), mat(0x7cc7f2, { roughness: 0.6 }));
  wipes.position.set(-2.5, -1.9, 0.3);
  env.add(tube, wipes);

  // baby
  const baby = makeBaby({
    body: 'lying', bib: false, legs: true,
    hands: [new THREE.Vector3(-1.75, -0.35, 0.7), new THREE.Vector3(1.75, -0.35, 0.7)],
  });
  env.add(baby.group);
  const { rig } = baby;
  const HIPS = new THREE.Vector3(0, -2.35, 0.05);

  let oldD = null, newD = null;
  const rings = [], creams = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4f8f });
  const creamMat = mat(0xffffff, { roughness: 0.15 });

  let step = 'idle', timeLeft = 0, timerOn = false, fails = 0, busy = false;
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
      spawnDirt({
        targets: baby.targets, want: 'bottom', size: [0.22, 0.34],
        food: { color: colors[i % colors.length] },
        aim: () => rig.localToWorld(new THREE.Vector3(rand(-0.6, 0.6), HIPS.y + rand(-0.38, 0.32), 1.2)),
      });
    }
  }
  function placeRings() {
    for (const r of rings) rig.remove(r);
    for (const c of creams) rig.remove(c);
    rings.length = 0;
    creams.length = 0;
    for (const [x, y] of [[-0.32, -0.12], [0.32, -0.12], [0, 0.2]]) {
      const z = HIPS.z + 0.546 * Math.sqrt(Math.max(0, 1 - (x / 0.819) ** 2 - (y / 0.624) ** 2)) + 0.04;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 28), ringMat);
      ring.position.set(x, HIPS.y + y, z);
      rig.add(ring);
      rings.push(ring);
    }
  }

  async function accident() {
    busy = true;
    timerOn = false;
    showTimer();
    clothState.enabled = false;
    setTappables([]);
    baby.setMouth('open');
    sfx.pee();
    toast('Oh no… pipì! 💦', 1600);
    rig.updateMatrixWorld();
    const src = rig.localToWorld(HIPS.clone().add(new THREE.Vector3(0, 0.1, 0.6)));
    for (let i = 0; i < 4; i++) { fountain(src, PEE, 14); await wait(0.22); }
    baby.setMouth('smile');
    sfx.giggle();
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
    baby.setMouth('smile');
    baby.wiggle = 0.15;
    hearts(18, new THREE.Vector3(0, -1.2, 1.6));
    await wait(2.2);
    ctx.complete();
  }

  async function handleTap(o) {
    sfx.tap();
    if (step === 'open') {
      o.userData.open = true;
      setTappables(oldD.tabs.filter((t) => !t.userData.open));
      const s = o.userData.side;
      await tween(0.25, (k) => { o.rotation.y = s * 2.6 * k; }, easeOutBack);
      if (oldD.tabs.every((t) => t.userData.open)) setStep('remove');
    } else if (step === 'remove') {
      busy = true;
      setTappables([]);
      sfx.whoosh();
      const g = oldD.group;
      env.attach(g);
      const p0 = g.position.clone();
      const p1 = new THREE.Vector3(-4.8, -4.6, 0.8);
      messUp(5, [POO, POO, PEE, POO, PEE]);
      timeLeft = BASE_TIME;
      timerOn = true;
      showTimer();
      setStep('clean');
      busy = false;
      await tween(0.6, (k) => { g.position.lerpVectors(p0, p1, k); g.position.y += Math.sin(k * Math.PI) * 0.8; g.rotation.z = k * 2; });
      g.visible = false;
    } else if (step === 'cream') {
      o.visible = false;
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), creamMat);
      c.scale.set(1, 0.8, 0.35);
      c.position.copy(o.position);
      rig.add(c);
      creams.push(c);
      sparkle(o.getWorldPosition(new THREE.Vector3()), 5);
      setTappables(rings.filter((r) => r.visible));
      if (!rings.some((r) => r.visible)) setStep('diaper');
    } else if (step === 'diaper') {
      busy = true;
      setTappables([]);
      timerOn = false;
      showTimer();
      sfx.whoosh();
      const g = newD.group;
      rig.attach(g);
      const p0 = g.position.clone(), s0 = g.scale.x, r0 = g.rotation.z;
      await tween(0.55, (k) => {
        g.position.lerpVectors(p0, HIPS, k);
        g.position.z += Math.sin(k * Math.PI) * 0.8;
        g.scale.setScalar(s0 + (1.02 - s0) * k);
        g.rotation.z = r0 * (1 - k);
      });
      for (const c of creams) c.visible = false;
      busy = false;
      setStep('close');
    } else if (step === 'close') {
      o.userData.open = false;
      setTappables(newD.tabs.filter((t) => t.userData.open));
      const s = o.userData.side;
      await tween(0.25, (k) => { o.rotation.y = s * 2.6 * (1 - k); }, easeOutBack);
      if (newD.tabs.every((t) => !t.userData.open)) success();
    }
  }

  let active = false;
  onTap(() => {
    if (!active || busy || !tappables.length) return;
    const o = pickAt(tappables);
    if (o) handleTap(o);
  });

  function reset() {
    clearDirt();
    if (oldD) { oldD.group.parent?.remove(oldD.group); }
    if (newD) { newD.group.parent?.remove(newD.group); }
    oldD = makeDiaper('#f3e8c4', '#e2cf96', false);
    oldD.group.position.copy(HIPS);
    rig.add(oldD.group);
    newD = makeDiaper('#ffffff', '#ffc9d6', true);
    newD.group.position.set(2.5, -3.0, 0.7);
    newD.group.scale.setScalar(0.55);
    newD.group.rotation.z = 0.35;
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
    debugTargets: () => tappables.map((o) => toScreen(o)),
    get step() { return step; },
    framing: { look: new THREE.Vector3(0, -0.95, 0.4), halfW: 3.0, halfH: 3.35 },
    card: {
      title: '🧷 Il cambio',
      text: 'Cambia il pannolino seguendo i passaggi: <b>apri</b>, <b>togli</b>, <b>pulisci</b>, <b>cremina</b>, <b>pannolino nuovo</b>, <b>chiudi</b>.<br>Fai in fretta: quando il sederino è scoperto parte il tempo… e se finisce, <b>pipì!</b> 💦',
      brother: 'Se fa i capricci, ti fa <b>perdere 6 secondi</b> preziosi!',
    },
    brotherDelay: { first: [1.5, 2.5], next: [3, 5] },
    canDisturb: () => active && !busy && step !== 'success',
    disturb() {
      baby.setMouth('open');
      baby.wiggle = 0.14;
      setTimeout(() => { if (step !== 'success') baby.setMouth('smile'); }, 900);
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
      reset();
      baby.setMouth('smile');
      baby.lidTarget = 0;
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
      for (const o of tappables) o.scale.setScalar(o.userData.baseScale * (1 + 0.12 * Math.sin(t * 7)));
      baby.lookTarget.copy(cloth.visible ? cloth.position : pointerOnPlane(3));
      baby.update(dt, t);
      if (!active || busy) return;
      if (timerOn) {
        timeLeft -= dt;
        showTimer();
        if (timeLeft <= 0) { accident(); return; }
      }
      if (step === 'clean') {
        if (wipeStep(dt)) baby.wiggle = Math.max(baby.wiggle, 0.04);
        if (dirt.length === 0) setStep('cream');
      }
    },
  };
}
