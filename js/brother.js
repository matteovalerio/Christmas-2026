import {
  THREE, $, scene, camera, mat, rand, pick, clamp, tween, easeOutBack, toScreen, onTap, pickAt,
  framing, hearts, tone, sfx,
} from './core.js';
import { limb } from './baby.js';

/*
 * The big brother: every few seconds he peeks in from the side of the screen asking for attention.
 * Tap him (or his speech bubble) 3 times before his patience runs out, or he throws a tantrum
 * and the current level gets disturbed.
 */
const TAPS_NEEDED = 3;
const PATIENCE = 5;          // seconds before the tantrum
const FIRST_DELAY = [3, 5];
const NEXT_DELAY = [6, 10];

// the five catchphrases come first (in random order), then the others
const MUST_SAY = ['Mamma guarda! 👀', 'Pasta al ragù! 🍝', 'Latte e botti! 🥛', 'Papà via! 🙅', 'Mia mammaaaaa! 🤗'];
const EXTRA = ['Mamma, ho fame! 🍪', 'Giochi con me? 🧸', 'Mi prendi in braccio? 🤗', 'Guarda che disegno! 🖍️'];
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
let phraseBag = [];
function nextPhrase() {
  if (!phraseBag.length) phraseBag = shuffle(MUST_SAY).concat(shuffle(MUST_SAY.concat(EXTRA)));
  return phraseBag.shift();
}

function makeBrother() {
  const g = new THREE.Group();
  const skin = mat(0xf3c09b, { roughness: 0.75 });
  const sweater = mat(0x2f7d4f, { roughness: 0.9 });
  const jeans = mat(0x3d5f9a, { roughness: 0.8 });
  const hairMat = mat(0x6b3e1f, { roughness: 0.9 });
  const white = mat(0xffffff, { roughness: 0.3 });
  const dark = mat(0x2a1a14, { roughness: 0.2 });
  const lip = mat(0xb8404f, { roughness: 0.5 });
  const antlerMat = mat(0x8a5a2b, { roughness: 0.8 });

  // legs + body
  for (const s of [-1, 1]) {
    g.add(limb(new THREE.Vector3(s * 0.28, 0.1, 0), new THREE.Vector3(s * 0.3, 0.95, 0), 0.2, jeans));
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10), mat(0xc62f3a));
    shoe.scale.set(1, 0.6, 1.4);
    shoe.position.set(s * 0.3, -0.05, 0.12);
    g.add(shoe);
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.55, 8, 20), sweater);
  body.position.y = 1.45;
  g.add(body);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.06, 8, 40), white);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 1.35;
  g.add(stripe);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 12, 32), mat(0xd42a37, { roughness: 0.9 }));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 2.0;
  g.add(scarf);

  // arms: one rests, one waves
  const armL = new THREE.Group();
  armL.position.set(-0.62, 1.8, 0);
  armL.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.2, -0.75, 0.1), 0.15, sweater));
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), skin);
  handL.position.set(-0.22, -0.9, 0.12);
  armL.add(handL);
  const armR = new THREE.Group();
  armR.position.set(0.62, 1.8, 0);
  armR.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.25, 0.7, 0.1), 0.15, sweater));
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), skin);
  handR.position.set(0.27, 0.85, 0.12);
  armR.add(handR);
  g.add(armL, armR);

  // head
  const head = new THREE.Group();
  head.position.y = 2.75;
  g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.75, 40, 30), skin);
  skull.scale.set(1, 0.98, 0.92);
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.79, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.45), hairMat);
  hair.rotation.x = -0.25;
  head.add(hair);
  for (let i = 0; i < 5; i++) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), hairMat);
    tuft.position.set((i - 2) * 0.22, 0.5 - Math.abs(i - 2) * 0.05, 0.5 - Math.abs(i - 2) * 0.08);
    head.add(tuft);
  }
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), skin);
    ear.scale.set(0.6, 1, 0.8);
    ear.position.set(s * 0.74, 0, 0);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), white);
    eye.position.set(s * 0.25, 0.08, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), dark);
    pupil.position.set(s * 0.25, 0.08, 0.69);
    head.add(eye, pupil);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(s * 0.25, 0.27, 0.62);
    brow.userData.side = s;
    head.add(brow);
    head.userData[s < 0 ? 'browL' : 'browR'] = brow;
    // reindeer antler headband
    const a0 = new THREE.Vector3(s * 0.45, 0.55, 0);
    const a1 = new THREE.Vector3(s * 0.75, 1.15, 0);
    head.add(limb(a0, a1, 0.06, antlerMat), limb(new THREE.Vector3(s * 0.62, 0.88, 0), new THREE.Vector3(s * 0.4, 1.12, 0), 0.05, antlerMat),
      limb(new THREE.Vector3(s * 0.7, 1.05, 0), new THREE.Vector3(s * 0.95, 1.25, 0), 0.05, antlerMat));
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat(0xe8a383));
  nose.position.set(0, -0.08, 0.7);
  head.add(nose);
  const freckles = new THREE.MeshBasicMaterial({ color: 0xc98a6a });
  for (const [x, y] of [[-0.35, -0.12], [-0.42, -0.06], [0.35, -0.12], [0.42, -0.06]]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), freckles);
    f.position.set(x, y, 0.62);
    head.add(f);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 24, Math.PI), lip);
  smile.rotation.set(0.3, 0, Math.PI);
  smile.position.set(0, -0.22, 0.66);
  const frown = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 24, Math.PI), lip);
  frown.rotation.set(0.3, 0, 0);
  frown.position.set(0, -0.38, 0.63);
  const shout = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat(0x7a2030));
  shout.scale.set(1, 1.1, 0.4);
  shout.position.set(0, -0.3, 0.64);
  head.add(smile, frown, shout);

  const api = {
    group: g, head, armR,
    setFace(kind) {
      smile.visible = kind === 'happy';
      frown.visible = kind === 'grumpy';
      shout.visible = kind === 'shout';
      const ang = kind === 'grumpy' || kind === 'shout' ? 0.35 : 0;
      head.userData.browL.rotation.z = Math.PI / 2 - ang;
      head.userData.browR.rotation.z = Math.PI / 2 + ang;
    },
  };
  api.setFace('shout');
  return api;
}

const voice = {
  mamma: () => { tone(620, 0.16, { type: 'triangle', vol: 0.1, slide: 1.1 }); tone(520, 0.24, { type: 'triangle', vol: 0.1, delay: 0.18, slide: 0.85 }); },
  thanks: () => [660, 880, 990].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.08, delay: i * 0.08 })),
  tantrum: () => {
    tone(300, 0.6, { type: 'sawtooth', vol: 0.05, slide: 0.6 });
    tone(120, 0.15, { type: 'square', vol: 0.06, delay: 0.1 });
    tone(110, 0.15, { type: 'square', vol: 0.06, delay: 0.35 });
  },
};

export function createBrother() {
  const b = makeBrother();
  const bubble = $('#bubble');
  const bubbleText = $('#bubble-text');
  const bubbleBar = $('#bubble-bar');
  const bubbleCount = $('#bubble-count');

  let level = null;
  let state = 'off', timer = 0, side = 1, taps = 0, patience = PATIENCE, slide = 0, anim = 0;
  const visible = { halfW: 1, halfH: 1 };

  function placeBubble(text, showBar) {
    bubbleText.textContent = text;
    bubble.classList.toggle('no-bar', !showBar);
    bubble.classList.remove('hidden');
  }
  function attention() {
    if (state !== 'asking') return;
    taps++;
    sfx.tap();
    b.group.updateMatrixWorld();
    hearts(2, b.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-side * 0.5, 0.4, 0.5)));
    bubbleCount.textContent = `👆 ${taps}/${TAPS_NEEDED}`;
    b.setFace('happy');
    if (taps >= TAPS_NEEDED) {
      state = 'happy';
      anim = 1.1;
      voice.thanks();
      placeBubble(pick(['Grazie mamma! ❤️', 'Ti voglio bene! 💕', 'Evviva! 🎉']), false);
    }
  }
  bubble.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); attention(); });
  onTap(() => {
    if (state === 'asking' && pickAt([b.group], 0)) attention();
  });

  function appear() {
    side = Math.random() < 0.5 ? -1 : 1;
    taps = 0;
    patience = PATIENCE;
    state = 'enter';
    slide = 0;
    b.setFace('shout');
    scene.add(b.group);
    voice.mamma();
    placeBubble(nextPhrase(), true);
    bubbleCount.textContent = `👆 0/${TAPS_NEEDED}`;
    tween(0.45, (k) => { slide = k; }, easeOutBack).then(() => { if (state === 'enter') state = 'asking'; });
  }
  function leave(next = rand(...(level?.brotherDelay?.next || NEXT_DELAY))) {
    state = 'leave';
    bubble.classList.add('hidden');
    const s0 = slide;
    tween(0.4, (k) => { slide = s0 * (1 - k); }).then(() => {
      if (state !== 'leave') return;
      scene.remove(b.group);
      state = 'away';
      timer = next;
    });
  }

  function layout(t) {
    const dz = camera.position.z - 1.4;
    visible.halfH = dz * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    visible.halfW = visible.halfH * camera.aspect;
    const s = Math.min(visible.halfH, visible.halfW * 1.25) / 2.7;
    b.group.scale.setScalar(s);
    const hidden = side * (visible.halfW + 1.3 * s);
    const shown = side * (visible.halfW - 0.75 * s);
    b.group.position.set(framing.look.x + hidden + (shown - hidden) * slide, camera.position.y - 2.75 * s, 1.4);
    b.group.rotation.set(0, -side * 0.45, side * 0.12);
    // waving / stomping
    if (state === 'tantrum') {
      b.group.position.y += Math.abs(Math.sin(t * 18)) * 0.15 * s;
      b.armR.rotation.z = Math.sin(t * 20) * 0.6;
    } else {
      b.armR.rotation.z = Math.sin(t * 8) * 0.35;
    }
    b.head.rotation.z = Math.sin(t * 3) * 0.08;
    // speech bubble next to his head, pulled towards the screen centre
    b.group.updateMatrixWorld();
    const hp = toScreen(b.head);
    const w = bubble.offsetWidth, h = bubble.offsetHeight;
    let x = hp.x - side * (s * 120) - w / 2;
    let y = hp.y - h - 30;
    x = clamp(x, 8, window.innerWidth - w - 8);
    y = clamp(y, 70, window.innerHeight - h - 8);
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    bubble.classList.toggle('from-right', side > 0);
  }

  return {
    /** start disturbing the given level (which exposes canDisturb() and disturb()) */
    start(lvl) {
      level = lvl;
      state = 'away';
      timer = rand(...(lvl.brotherDelay?.first || FIRST_DELAY));
    },
    stop() {
      level = null;
      state = 'off';
      scene.remove(b.group);
      bubble.classList.add('hidden');
    },
    update(dt, t) {
      if (state === 'off' || !level) return;
      const allowed = level.canDisturb();
      if (state === 'away') {
        if (allowed) timer -= dt;
        if (timer <= 0 && allowed) appear();
        return;
      }
      if (!allowed && state !== 'leave') { leave(rand(3, 5)); }
      if (state === 'asking') {
        patience -= dt;
        bubbleBar.style.width = `${clamp(patience / PATIENCE) * 100}%`;
        bubble.classList.toggle('urgent', patience < 2);
        if (Math.random() < dt * 0.8) voice.mamma();
        if (patience <= 0) {
          state = 'tantrum';
          anim = 1.3;
          b.setFace('grumpy');
          voice.tantrum();
          placeBubble(pick(['Uffaaa! 😤', 'Non mi ascolti mai! 😭', 'Bwaaah! 😫']), false);
          level.disturb();
        }
      } else if (state === 'happy' || state === 'tantrum') {
        anim -= dt;
        if (anim <= 0) leave();
      }
      if (b.group.parent) layout(t);
    },
  };
}
