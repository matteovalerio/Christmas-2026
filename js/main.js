import {
  THREE, $, scene, ui, toast, sfx, audio, initAudio, onTap, onFrame, setFraming, wait,
  clearTweens, clearParticles, hearts, confetti, toScreen, lighting,
} from './core.js';
import { createHub } from './hub.js';
import { createBrother } from './brother.js';
import { createPappa } from './level-pappa.js';
import { createNanna } from './level-nanna.js';
import { createCambio } from './level-cambio.js';

/*
 * Round 1: the three doors as they are -> gift n°1.
 * Round 2: the same three doors with the big brother asking for attention -> gift n°2.
 */
const KEY = 'natale-2026-porte-v2';
const fresh = () => ({ round: 1, done: [false, false, false] });
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && (v.round === 1 || v.round === 2) && Array.isArray(v.done) && v.done.length === 3) return v;
  } catch {}
  return fresh();
};
let progress = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch {} };

let mode = 'intro';
let current = null, currentIdx = -1;

const ctx = { complete: () => onLevelComplete() };
const levels = [createPappa(ctx), createNanna(ctx), createCambio(ctx)];
const hub = createHub();
const brother = createBrother();
scene.add(hub.group);
brother.warmUp();
hub.show(progress.done);
setFraming(hub.framing);

const el = {
  intro: $('#intro'), hubUi: $('#hub-ui'), hubTitle: $('#hub-title'), hubCount: $('#hub-count'),
  card: $('#level-card'), cardTitle: $('#lc-title'), cardText: $('#lc-text'),
  brotherIntro: $('#brother-intro'),
  prize: $('#prize'), prizeTitle: $('#prize-title'), prizeText: $('#prize-text'),
  fade: $('#fade'), lightbox: $('#lightbox'),
};

function fade(on) {
  el.fade.classList.toggle('on', on);
  return new Promise((r) => setTimeout(r, 450));
}

function showHub() {
  mode = 'hub';
  lighting.set('outdoor');
  hub.show(progress.done);
  setFraming(hub.framing);
  ui.hud.classList.add('hidden');
  ui.timer.classList.add('hidden');
  const n = progress.done.filter(Boolean).length;
  const hard = progress.round === 2;
  el.hubTitle.textContent = hard ? 'Con il fratellone 👦' : 'Scegli una porta 🚪';
  el.hubCount.textContent = `${hard ? 'Regalo n°2' : 'Regalo n°1'} · prove superate: ${n}/3`;
  el.hubUi.classList.remove('hidden');
}

async function enterLevel(i) {
  if (mode !== 'hub') return;
  mode = 'transition';
  el.hubUi.classList.add('hidden');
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
  el.cardText.innerHTML = current.card.text + (progress.round === 2
    ? `<span class="brother-note">👦 <b>Il fratellone</b> ti chiamerà: toccalo <b>3 volte</b> per dargli attenzione. ${current.card.brother}</span>`
    : '');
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
  if (progress.round === 2) brother.start(current);
}

async function leaveLevel() {
  const lvl = current;
  if (!lvl || mode === 'transition') return;
  mode = 'transition';
  brother.stop();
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
  progress.done[currentIdx] = true;
  save();
  await leaveLevel();
  const n = progress.done.filter(Boolean).length;
  sfx.win();
  if (n === 3) celebrateAll();
  else toast(`Porta superata! ✅ ${n}/3`, 1800);
}

async function celebrateAll() {
  mode = 'celebrate';
  el.hubUi.classList.add('hidden');
  sfx.jingle();
  toast(progress.round === 1 ? 'Tutte e 3! 🎉' : 'Anche col fratellone! 🏆', 2200);
  hearts(30, new THREE.Vector3(0, 0, 1));
  await wait(2.4);
  showPrize();
}

/* ---------------- Prize ---------------- */
const slots = [...document.querySelectorAll('.slot')];
const giftButton = (i) => `<button class="gift"><span class="box">🎁</span><span>Apri il regalo n°${i + 1}</span></button>`;
function showVoucher(slot, animate = true) {
  const img = document.createElement('img');
  img.className = 'voucher' + (animate ? '' : ' still');
  img.src = slot.dataset.src;
  img.alt = slot.dataset.alt;
  const dl = document.createElement('a');
  dl.className = 'download';
  dl.href = slot.dataset.src;
  dl.download = slot.dataset.file;
  dl.textContent = '⬇️ Scarica il buono';
  slot.innerHTML = '';
  slot.append(img, dl);
}
function showPrize() {
  mode = 'prize';
  const r1 = progress.round === 1;
  el.prizeTitle.textContent = r1 ? 'Primo regalo sbloccato! 🎉' : 'Bravissima mamma! 🏆';
  el.prizeText.innerHTML = r1
    ? 'Pappa, nanna e cambio: superati! ✨<br>Ecco il tuo primo regalo di Natale da parte di <b>Matteo</b> ❤️'
    : 'Ce l\'hai fatta anche con il fratellone che chiedeva attenzioni! 💪<br>Ecco il tuo secondo regalo da parte di <b>Matteo</b> ❤️';
  if (r1) {
    slots[0].innerHTML = giftButton(0);
    slots[1].innerHTML = '<div class="locked"><span class="box">🔒</span><span>Regalo n°2<br><small>si sblocca rifacendo le 3 prove… con il fratellone 👦</small></span></div>';
  } else {
    showVoucher(slots[0], false);
    slots[1].innerHTML = giftButton(1);
  }
  $('#prize-note').classList.add('hidden');
  $('#next').classList.add('hidden');
  $('#again').classList.add('hidden');
  el.prize.classList.remove('hidden');
}
document.querySelector('.gifts').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot');
  if (!slot) return;
  if (e.target.closest('.gift')) {
    initAudio();
    sfx.win();
    showVoucher(slot);
    $('#prize-note').classList.remove('hidden');
    if (progress.round === 1) {
      $('#next').classList.remove('hidden');
    } else {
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

/* ---------------- Buttons ---------------- */
$('#start').addEventListener('click', () => {
  initAudio();
  el.intro.classList.add('hidden');
  showHub();
  if (progress.done.every(Boolean)) celebrateAll();
});
$('#lc-go').addEventListener('click', () => { initAudio(); startLevel(); });
$('#lc-back').addEventListener('click', () => leaveLevel());
$('#back').addEventListener('click', (e) => { e.stopPropagation(); if (mode === 'level') leaveLevel(); });
$('#mute').addEventListener('click', (e) => {
  e.stopPropagation();
  audio.muted = !audio.muted;
  $('#mute').textContent = audio.muted ? '🔇' : '🔊';
});
$('#next').addEventListener('click', () => {
  progress = { round: 2, done: [false, false, false] };
  save();
  el.prize.classList.add('hidden');
  clearParticles();
  el.brotherIntro.classList.remove('hidden');
  mode = 'brother-intro';
});
$('#brother-go').addEventListener('click', () => {
  el.brotherIntro.classList.add('hidden');
  showHub();
});
$('#again').addEventListener('click', () => {
  progress = fresh();
  save();
  el.prize.classList.add('hidden');
  clearParticles();
  showHub();
});
onTap(() => {
  if (mode !== 'hub') return;
  const i = hub.doorUnderPointer();
  if (i >= 0) { initAudio(); enterLevel(i); }
});
window.addEventListener('resize', () => {
  if (mode === 'hub') { hub.layout(); setFraming(hub.framing); }
});

/* ---------------- Frame ---------------- */
onFrame((dt, t) => {
  if (hub.group.visible) hub.update(dt, t);
  if (current) current.update(dt, t);
  if (mode === 'level') brother.update(dt, t);
  if (mode === 'prize' && Math.random() < 0.5) confetti(1);
});

// Hooks for automated checks
window.__game = {
  get mode() { return mode; },
  get level() { return currentIdx; },
  get progress() { return JSON.parse(JSON.stringify(progress)); },
  doorScreen: (i) => { const o = new THREE.Object3D(); o.position.set(hub.doorX(i), -1.0, 0.1); o.updateMatrixWorld(); return toScreen(o); },
  levels,
};
