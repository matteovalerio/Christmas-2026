import {
  THREE, V, Spring, $, scene, camera, cam, rand, pick, clamp, lerp, smooth, tween, linear, easeInOut, toScreen, onTap, pickAt,
  framing, hearts, tone, sfx,
} from './core.js';
import { makeBrother } from './kid.js';
import { warmUp } from './shapes.js';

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
// each request has its own gesture
const GESTURE = [[/guarda/i, 'look'], [/ragù|fame/i, 'yum'], [/botti/i, 'boom'], [/via/i, 'nope'], [/mammaaa|braccio/i, 'reach']];
const gestureFor = (text) => (GESTURE.find(([re]) => re.test(text)) || [0, 'wave'])[1];
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
let phraseBag = [];
function nextPhrase() {
  if (!phraseBag.length) phraseBag = shuffle(MUST_SAY).concat(shuffle(MUST_SAY.concat(EXTRA)));
  return phraseBag.shift();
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
  let state = 'off', timer = 0, side = 1, taps = 0, patience = PATIENCE, slide = 0, anim = 0, gesture = 'wave';
  const lean = new Spring(0.5, 1.3, 0.55), size = new Spring(1, 3.2, 0.35);
  // he is staged in front of the camera, whatever the camera is looking at
  const stage = new THREE.Group();
  stage.add(b.group);
  const headAt = V();

  function placeBubble(text, showBar) {
    bubbleText.textContent = text;
    bubble.classList.toggle('no-bar', !showBar);
    bubble.classList.remove('hidden');
  }
  function speak(dur) { b.talk = dur; voice.mamma(); }
  function attention() {
    if (state !== 'asking') return;
    taps++;
    sfx.tap();
    b.head.getWorldPosition(headAt);
    hearts(2, headAt.add(V(-side * 0.5, 0.4, 0.5)));
    bubbleCount.textContent = `👆 ${taps}/${TAPS_NEEDED}`;
    // every touch is felt: he squashes, springs back and lights up
    b.crouch.kick(2.6);
    size.kick(1.1);
    b.talk = 0;
    b.setMouth('joy');
    if (taps >= TAPS_NEEDED) {
      state = 'happy';
      anim = 1.9;
      b.act('happy');
      lean.target = 0.16;
      voice.thanks();
      hearts(6, headAt);
      placeBubble(pick(['Grazie mamma! ❤️', 'Ti voglio bene! 💕', 'Evviva! 🎉']), false);
    }
  }
  bubble.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); attention(); });
  onTap(() => {
    if (state === 'asking' && pickAt([b.group], 0)) attention();
  });

  /** first the antlers and half a face, a beat to look around, then the whole of him */
  const entrance = (k) => 0.42 * smooth(0, 0.3, k) + 0.58 * smooth(0.48, 1, k);
  function appear() {
    side = level.brotherSide?.() || (Math.random() < 0.5 ? -1 : 1);
    b.inner = -side;
    taps = 0;
    patience = PATIENCE;
    state = 'enter';
    slide = 0;
    lean.set(0.62);
    size.set(1);
    b.act('rest');
    b.snap('calm');
    scene.add(stage);
    const text = nextPhrase();
    gesture = gestureFor(text);
    bubbleCount.textContent = `👆 0/${TAPS_NEEDED}`;
    bubbleBar.style.width = '100%';
    bubble.classList.remove('urgent');
    let called = false;
    tween(1.25, (k) => {
      slide = entrance(k);
      if (!called && k > 0.5) {
        called = true;
        b.setMouth('smile');
        b.act('call');
        lean.target = 0.3;
        speak(0.9);
        placeBubble(text, true);
      }
    }, linear).then(() => { if (state === 'enter') state = 'asking'; });
  }
  function leave(next = rand(...(level?.brotherDelay?.next || NEXT_DELAY))) {
    state = 'leave';
    bubble.classList.add('hidden');
    const s0 = slide;
    lean.target = 0.6;
    b.act(b.mood === 'joy' ? 'wave' : 'rest');
    // a small step in before turning away
    tween(0.95, (k) => { slide = s0 + 0.07 * Math.sin(clamp(k / 0.3) * Math.PI) - (s0 + 0.12) * easeInOut(clamp((k - 0.25) / 0.75)); }, linear).then(() => {
      if (state !== 'leave') return;
      scene.remove(stage);
      state = 'away';
      timer = next;
    });
  }

  function layout(dt, t) {
    const full = camera.position.distanceTo(framing.look), dist = Math.max(full * 0.6, full - 3);
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect;
    const s = Math.min(halfH, halfW * 1.02) / 2.7;
    camera.updateMatrixWorld();
    stage.position.copy(camera.position);
    stage.quaternion.copy(camera.quaternion);
    size.update(dt);
    b.group.scale.setScalar(s * size.x);
    const a = lean.update(dt), reach = 2.76 * s;                      // he leans in from beyond the edge, feet out of the picture
    const headX = side * lerp(halfW + 1.25 * s, halfW - (camera.aspect < 0.8 ? 0.66 : 0.86) * s, slide);
    b.group.position.set(headX + side * Math.sin(a) * reach, -Math.cos(a) * reach - 0.06 * s, -dist);
    b.group.rotation.set(0, -side * 0.38, side * a, 'ZYX');
    // he looks at mum, with a glance now and then at what his little sister is up to
    const glance = smooth(0.55, 0.75, Math.sin(t * 0.9 + 1)) * (state === 'asking' ? 1 : 0);
    if (state === 'enter' && slide < 0.45) b.lookTarget.copy(framing.look);
    else b.lookTarget.copy(camera.position).lerp(framing.look, glance * 0.9);
    stage.updateMatrixWorld(true);
    b.update(dt, t);
    // speech bubble next to his head, pulled towards the screen centre
    b.head.updateWorldMatrix(true, false);
    const hp = toScreen(b.head), px = window.innerHeight / (2 * halfH) * s;
    const w = bubble.offsetWidth, h = bubble.offsetHeight;
    const x = clamp(hp.x - side * (px * 0.6) - w / 2 - side * w * 0.2, 8, window.innerWidth - w - 8);
    const y = clamp(hp.y - px * 1.45 - h, 70, window.innerHeight - h - 8);
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    bubble.classList.toggle('from-right', side > 0);
  }
  b.onStomp = () => { cam.shake = Math.max(cam.shake, 0.42); sfx.thud(); };

  return {
    actor: b,
    warmUp() { scene.add(stage); warmUp(stage, scene, camera); scene.remove(stage); },
    /** start disturbing the given level (which exposes canDisturb() and disturb()) */
    start(lvl) {
      level = lvl;
      state = 'away';
      timer = rand(...(lvl.brotherDelay?.first || FIRST_DELAY));
    },
    stop() {
      level = null;
      state = 'off';
      scene.remove(stage);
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
        if (b.talk <= 0) b.act(gesture);
        if (b.talk <= 0 && Math.random() < dt * 0.8) speak(0.7);
        if (patience < 2 && b.mood === 'smile') b.setMouth('frown');
        if (patience <= 0) {
          state = 'tantrum';
          anim = 2;
          b.talk = 0;
          b.setMouth(Math.random() < 0.5 ? 'angry' : 'cry');
          b.act('tantrum');
          lean.target = 0.22;
          voice.tantrum();
          placeBubble(pick(['Uffaaa! 😤', 'Non mi ascolti mai! 😭', 'Bwaaah! 😫']), false);
          level.disturb();
        }
      } else if (state === 'happy' || state === 'tantrum') {
        anim -= dt;
        if (anim <= 0) leave();
      }
      if (stage.parent) layout(dt, t);
    },
  };
}
