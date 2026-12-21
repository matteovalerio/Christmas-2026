import {
  THREE, $, scene, mat, canvasTex, rand, clamp, now, tween, wait, ui, toast, sfx, lighting,
  hearts, tears, zzz, sparkle,
} from './core.js';
import { makeBaby } from './baby.js';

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

export function createNanna(ctx) {
  const env = new THREE.Group();

  // night sky: moon + stars
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 24), new THREE.MeshStandardMaterial({ color: 0xfff6c8, emissive: 0xfff1a8, emissiveIntensity: 0.8 }));
  moon.position.set(3.6, 2.2, -3.5);
  env.add(moon);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.04, 0.09)), starMat);
    s.position.set(rand(-6, 6), rand(0.5, 3.5), rand(-5, -3));
    env.add(s);
  }

  // cradle (pivot at the bottom of the rockers)
  const cradle = new THREE.Group();
  cradle.position.set(0, -2.45, 0.2);
  env.add(cradle);
  const wood = mat(0xc98c5a, { roughness: 0.55 });
  const woodDark = mat(0x9c6538, { roughness: 0.6 });
  for (const z of [-0.95, 0.95]) {
    const rocker = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.11, 12, 64, Math.PI * 0.55), woodDark);
    rocker.rotation.z = Math.PI + Math.PI * 0.225;
    rocker.position.set(0, 2.3, z);
    cradle.add(rocker);
  }
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 1.9, 48, 1, true, -Math.PI / 2, Math.PI), wood);
  basket.rotation.x = Math.PI / 2;
  basket.material.side = THREE.DoubleSide;
  basket.position.set(0, 2.05, 0);
  cradle.add(basket);
  const capTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#d99a66';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#ffffff';
    g.font = 'bold 46px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('★   ☾   ★', s / 2, s * 0.62);
    g.fillStyle = '#e0435a';
    g.font = 'bold 60px sans-serif';
    g.fillText('❤', s / 2, s * 0.84);
  });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(1.95, 48, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.6 }));
  cap.position.set(0, 2.05, 0.95);
  cradle.add(cap);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.08, 10, 48, Math.PI), woodDark);
  rim.rotation.z = Math.PI;
  rim.position.set(0, 2.05, 0.97);
  cradle.add(rim);

  // pillow, baby and blanket
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat(0xffffff, { roughness: 1 }));
  pillow.scale.set(1.8, 1.0, 0.35);
  pillow.position.set(0, 2.85, -0.75);
  cradle.add(pillow);
  const baby = makeBaby({ body: false, bib: false, hands: null });
  baby.group.position.set(0, 2.45, -0.1);
  cradle.add(baby.group);
  const quiltTex = canvasTex(256, (g, s) => {
    const n = 4, c = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#ffc9d6' : '#cfe8ff';
      g.fillRect(x * c, y * c, c, c);
      g.fillStyle = (x + y) % 2 ? '#ff8fa8' : '#8cc4f2';
      g.font = '34px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText((x + y) % 2 ? '♥' : '★', x * c + c / 2, y * c + c / 2);
    }
  });
  quiltTex.wrapS = quiltTex.wrapT = THREE.RepeatWrapping;
  quiltTex.repeat.set(2, 1);
  const blanket = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshStandardMaterial({ map: quiltTex, roughness: 0.95 }));
  blanket.scale.set(1.9, 0.5, 0.95);
  blanket.position.set(0, 1.97, 0.35);
  cradle.add(blanket);

  // HTML controls
  const box = $('#rock');
  const dot = $('#metro-dot');
  const btnL = $('#rock-left'), btnR = $('#rock-right'), btnTilt = $('#rock-tilt');

  let running = false, sleep = 0, lastSwingT = null, lastSide = 0, prevIv = null;
  let note = 0, fussT = 0, angle = 0, targetAngle = 0;
  let tiltMode = false, tilt = 0, tiltZone = 0, tiltSeen = false;

  function feedback(text) { ui.setHint(text); }

  function good() {
    sleep = clamp(sleep + GOOD_GAIN);
    sfx.lullaby(note++);
    if (Math.random() < 0.6) zzz(baby.head.localToWorld(new THREE.Vector3(0.9, 0.9, 0.5)));
    feedback(sleep > 0.7 ? 'Quasi… continua così 💤' : 'Brava, che bel ritmo! 🎶');
    if (sleep >= 1) fallAsleep();
  }
  function bad(msg) {
    sleep = clamp(sleep - BAD_LOSS);
    prevIv = null;
    fussT = 1.4;
    baby.setMouth('open');
    baby.wiggle = 0.14;
    sfx.cry();
    const hw = baby.head.localToWorld(new THREE.Vector3(-0.45, 0.05, 1.1));
    tears(hw, 3);
    tears(baby.head.localToWorld(new THREE.Vector3(0.45, 0.05, 1.1)), 3);
    toast(msg, 1100);
    feedback('Uèèè! Ricomincia piano piano… 😢');
  }

  function swing(side) {
    if (!running) return;
    const t = now();
    targetAngle = side * 0.24;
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
    box.classList.add('hidden');
    targetAngle = 0;
    baby.lidTarget = 1;
    baby.setMouth('sleepy');
    sfx.lullabyRest(note);
    toast('Dorme! 😴', 2000);
    feedback('Shhh… sogni d\'oro 🌙');
    ui.setProgress(1);
    for (let i = 0; i < 5; i++) {
      zzz(baby.head.localToWorld(new THREE.Vector3(0.9, 0.9, 0.5)));
      await wait(0.45);
    }
    hearts(14, new THREE.Vector3(0, 0.6, 1.6));
    sparkle(baby.head.localToWorld(new THREE.Vector3(0, 0.5, 1.2)), 14);
    await wait(1.2);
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
    framing: { look: new THREE.Vector3(0, -0.45, 0.4), halfW: 3.0, halfH: 3.8 },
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
      lighting.setNight(true);
      running = false;
      sleep = 0; lastSwingT = null; lastSide = 0; prevIv = null; note = 0; fussT = 0;
      angle = targetAngle = 0;
      baby.lidTarget = 0;
      baby.setMouth('smile');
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
      lighting.setNight(false);
    },
    update(dt, t) {
      // metronome guide (one swing per BEAT seconds)
      const ph = Math.cos((Math.PI * t) / BEAT);
      dot.style.left = `${50 - ph * 42}%`;
      btnL.classList.toggle('beat', ph > 0.85);
      btnR.classList.toggle('beat', ph < -0.85);

      if (running) {
        if (lastSwingT !== null && now() - lastSwingT > 2.4) {
          sleep = clamp(sleep - 0.05 * dt);
          targetAngle *= Math.pow(0.3, dt);
          if (sleep > 0) feedback('Non smettere di dondolare! 🙂');
        }
        fussT -= dt;
        if (fussT > 0) {
          baby.lidTarget = 0;
          if (Math.random() < dt * 4) tears(baby.head.localToWorld(new THREE.Vector3(rand(-1, 1) > 0 ? 0.45 : -0.45, 0.05, 1.1)), 1);
        } else {
          baby.lidTarget = Math.min(0.8, sleep * 0.9);
          if (baby.mouth === 'open') baby.setMouth(sleep > 0.4 ? 'sleepy' : 'smile');
          if (sleep > 0.5 && Math.random() < dt * 0.6) zzz(baby.head.localToWorld(new THREE.Vector3(0.9, 0.9, 0.5)));
        }
        ui.setProgress(sleep);
      }
      const want = tiltMode && running ? clamp(tilt / 40, -1, 1) * 0.3 : targetAngle;
      angle += (want - angle) * Math.min(1, dt * (tiltMode ? 10 : 3.2));
      cradle.rotation.z = angle;
      baby.idle = 0.4;
      baby.lookTarget.set(0, 0, 6);
      baby.update(dt, t);
    },
  };
}
