import {
  THREE, $, scene, ui, toast, sfx, audio, initAudio, onTap, onFrame, setFraming, wait,
  clearTweens, clearParticles, hearts, confetti, toScreen,
} from './core.js';
import { createHub } from './hub.js';
import { createPappa } from './level-pappa.js';
import { createNanna } from './level-nanna.js';
import { createCambio } from './level-cambio.js';

const KEY = 'natale-2026-porte';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v) && v.length === 3) return v; } catch {} return [false, false, false]; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch {} };

let done = load();
let mode = 'intro';
let current = null, currentIdx = -1;

const ctx = { complete: () => onLevelComplete() };
const levels = [createPappa(ctx), createNanna(ctx), createCambio(ctx)];
const hub = createHub();
scene.add(hub.group);
hub.show(done);
setFraming(hub.framing);

const el = {
  intro: $('#intro'), hubUi: $('#hub-ui'), hubCount: $('#hub-count'), card: $('#level-card'),
  cardTitle: $('#lc-title'), cardText: $('#lc-text'), prize: $('#prize'), fade: $('#fade'),
  lightbox: $('#lightbox'),
};

function fade(on) {
  el.fade.classList.toggle('on', on);
  return new Promise((r) => setTimeout(r, 450));
}

function showHub() {
  mode = 'hub';
  hub.show(done);
  setFraming(hub.framing);
  ui.hud.classList.add('hidden');
  ui.timer.classList.add('hidden');
  const n = done.filter(Boolean).length;
  el.hubCount.textContent = `Prove superate: ${n}/3`;
  el.hubUi.classList.remove('hidden');
}

async function enterLevel(i) {
  if (mode !== 'hub') return;
  mode = 'transition';
  el.hubUi.classList.add('hidden');
  sfx.creak();
  await hub.openDoor(i);
  await fade(true);
  hub.hide();
  clearTweens();
  clearParticles();
  current = levels[i];
  currentIdx = i;
  current.enter();
  setFraming(current.framing);
  el.cardTitle.innerHTML = current.card.title;
  el.cardText.innerHTML = current.card.text;
  el.card.classList.remove('hidden');
  mode = 'card';
  await fade(false);
}

function startLevel() {
  if (mode !== 'card') return;
  el.card.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  mode = 'level';
  current.start();
}

async function leaveLevel() {
  const lvl = current;
  if (!lvl || mode === 'transition') return;
  mode = 'transition';
  await fade(true);
  el.card.classList.add('hidden');
  lvl.exit();
  current = null;
  clearTweens();
  clearParticles();
  showHub();
  await fade(false);
}

async function onLevelComplete() {
  if (mode !== 'level') return;
  done[currentIdx] = true;
  save();
  await leaveLevel();
  const n = done.filter(Boolean).length;
  sfx.win();
  if (n === 3) celebrateAll();
  else toast(`Porta superata! ✅ ${n}/3`, 1800);
}

async function celebrateAll() {
  mode = 'celebrate';
  el.hubUi.classList.add('hidden');
  sfx.jingle();
  toast('Tutte e 3! Buon Natale! 🎄', 2200);
  hearts(30, new THREE.Vector3(0, 0, 1));
  await wait(2.4);
  el.prize.classList.remove('hidden');
  mode = 'prize';
}

/* ---------------- Buttons ---------------- */
$('#start').addEventListener('click', () => {
  initAudio();
  el.intro.classList.add('hidden');
  showHub();
  if (done.every(Boolean)) celebrateAll();
});
$('#lc-go').addEventListener('click', () => { initAudio(); startLevel(); });
$('#lc-back').addEventListener('click', () => leaveLevel());
$('#back').addEventListener('click', (e) => { e.stopPropagation(); if (mode === 'level') leaveLevel(); });
$('#mute').addEventListener('click', (e) => {
  e.stopPropagation();
  audio.muted = !audio.muted;
  $('#mute').textContent = audio.muted ? '🔇' : '🔊';
});
$('#again').addEventListener('click', () => {
  done = [false, false, false];
  save();
  el.prize.classList.add('hidden');
  resetPrize();
  clearParticles();
  showHub();
});
onTap(() => {
  if (mode !== 'hub') return;
  const i = hub.doorUnderPointer();
  if (i >= 0) { initAudio(); enterLevel(i); }
});

/* ---------------- Prize reveal ---------------- */
function resetPrize() {
  document.querySelectorAll('.slot').forEach((slot, i) => {
    slot.innerHTML = `<button class="gift"><span class="box">🎁</span><span>Apri il regalo n°${i + 1}</span></button>`;
  });
  $('#prize-note').classList.add('hidden');
  $('#again').classList.add('hidden');
}
document.querySelector('.gifts').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot');
  if (!slot) return;
  if (e.target.closest('.gift')) {
    initAudio();
    sfx.win();
    const img = document.createElement('img');
    img.className = 'voucher';
    img.src = slot.dataset.src;
    img.alt = slot.dataset.alt;
    slot.innerHTML = '';
    slot.appendChild(img);
    if (!document.querySelector('.gift')) {
      $('#prize-note').classList.remove('hidden');
      $('#again').classList.remove('hidden');
      sfx.jingle();
    }
    return;
  }
  const img = e.target.closest('.voucher');
  if (img) {
    el.lightbox.querySelector('img').src = img.src;
    el.lightbox.querySelector('img').alt = img.alt;
    el.lightbox.classList.remove('hidden');
  }
});
el.lightbox.addEventListener('click', () => el.lightbox.classList.add('hidden'));

window.addEventListener('resize', () => {
  if (mode === 'hub') { hub.layout(); setFraming(hub.framing); }
});

/* ---------------- Frame ---------------- */
onFrame((dt, t) => {
  if (mode === 'hub') hub.update(dt, t);
  if (current) current.update(dt, t);
  if (mode === 'prize' && Math.random() < 0.5) confetti(1);
});

// Hooks for automated checks
window.__game = {
  get mode() { return mode; },
  get level() { return currentIdx; },
  get done() { return done.slice(); },
  doorScreen: (i) => { const o = new THREE.Object3D(); o.position.set(hub.doorX(i), -1.0, 0.1); o.updateMatrixWorld(); return toScreen(o); },
  levels,
};
