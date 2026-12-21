import { THREE, mat, canvasTex, tween, setFraming, easeOutBack, pickAt, pointer, starGeo, rand, camera } from './core.js';

const DOORS = [
  { color: 0xc62f3a, emoji: '🥄', label: 'Pappa', glow: '#ffd9a0' },
  { color: 0x2f5d9f, emoji: '🌙', label: 'Nanna', glow: '#cfe0ff' },
  { color: 0x2f7d4f, emoji: '🧷', label: 'Cambio', glow: '#ffe1ec' },
];
const SPACING = 2.45;
const FLOOR = -2.4;

function signTexture(i, d, done) {
  return canvasTex(512, (g, w, h) => {
    const r = 40;
    g.fillStyle = done ? '#e9f8ec' : '#fff8ee';
    g.strokeStyle = done ? '#2f9d5a' : '#d9a441';
    g.lineWidth = 14;
    g.beginPath();
    g.roundRect(10, 10, w - 20, h - 20, r);
    g.fill();
    g.stroke();
    g.fillStyle = '#c62f3a';
    g.font = 'bold 92px Fredoka, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${done ? '✅' : i + 1 + '.'} ${d.label}`, w / 2, h / 2 + 6);
  }, 200);
}
function glowTexture(d) {
  return canvasTex(256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, h * 0.6);
    gr.addColorStop(0, '#fffdf2');
    gr.addColorStop(1, d.glow);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.font = '120px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(d.emoji, w / 2, h * 0.45);
  }, 460);
}

function makeTree(x, z, s) {
  const t = new THREE.Group();
  const green = mat(0x1f6b3a, { roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.9 - i * 0.22, 1.1, 24), green);
    c.position.y = 0.7 + i * 0.6;
    t.add(c);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.4, 10), mat(0x7a4a2a));
  trunk.position.y = 0.1;
  const star = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffc400, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
  star.scale.setScalar(0.22);
  star.position.y = 2.35;
  t.add(trunk, star);
  for (let i = 0; i < 7; i++) {
    const a = rand(0, Math.PI * 2), y = rand(0.5, 1.9);
    const rr = (0.9 - (y - 0.5) * 0.4) * 0.8;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat([0xff4455, 0xffd23f, 0x3fd2ff][i % 3], { emissive: [0xff4455, 0xffd23f, 0x3fd2ff][i % 3], emissiveIntensity: 0.4 }));
    b.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
    t.add(b);
  }
  t.position.set(x, FLOOR, z);
  t.scale.setScalar(s);
  return t;
}

export function createHub() {
  const env = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), mat(0xeef4ff, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, FLOOR, 0);
  env.add(ground);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), mat(0xffffff, { roughness: 1 }));
    m.scale.set(rand(0.6, 1.2), rand(0.15, 0.3), rand(0.4, 0.7));
    m.position.set(rand(-6, 6), FLOOR, rand(-1.5, 1.5));
    env.add(m);
  }
  env.add(makeTree(-4.6, -0.8, 1.1), makeTree(4.7, -0.6, 1.0), makeTree(-6.5, -2, 1.3), makeTree(6.6, -2.2, 1.2));

  const white = mat(0xfaf6ef, { roughness: 0.5 });
  const gold = mat(0xe3b341, { metalness: 0.7, roughness: 0.3 });
  const wreathMat = mat(0x1f6b3a, { roughness: 0.8 });
  const bowMat = mat(0xd42a37, { roughness: 0.5 });

  const doors = DOORS.map((d, i) => {
    const g = new THREE.Group();
    g.position.set((i - 1) * SPACING, FLOOR, 0);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.95, 0.32), white);
      post.position.set(s * 0.86, 1.47, 0);
      g.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.18, 0.34), white);
    lintel.position.set(0, 3.0, 0);
    g.add(lintel);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 2.86), new THREE.MeshBasicMaterial({ map: glowTexture(d) }));
    inside.position.set(0, 1.43, -0.06);
    g.add(inside);
    const pivot = new THREE.Group();
    pivot.position.set(-0.78, 0, 0.02);
    const panelMat = mat(d.color, { roughness: 0.55 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.86, 0.1), panelMat);
    panel.position.set(0.78, 1.43, 0);
    pivot.add(panel);
    const inset = mat(new THREE.Color(d.color).multiplyScalar(0.8), { roughness: 0.6 });
    for (const [y, h] of [[0.75, 0.9], [2.05, 0.9]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 0.04), inset);
      p.position.set(0.78, y, 0.06);
      pivot.add(p);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), gold);
    knob.position.set(1.36, 1.35, 0.1);
    pivot.add(knob);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 12, 30), wreathMat);
    wreath.position.set(0.78, 2.05, 0.14);
    pivot.add(wreath);
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), bowMat);
      bow.scale.set(1.4, 0.8, 0.6);
      bow.position.set(0.78 + s * 0.09, 1.77, 0.2);
      pivot.add(bow);
    }
    const emojiSign = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshBasicMaterial({ map: canvasTex(128, (c, s) => {
      c.fillStyle = '#fff8ee'; c.beginPath(); c.arc(s / 2, s / 2, s / 2, 0, 7); c.fill();
      c.font = '78px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d.emoji, s / 2, s / 2 + 4);
    }) }));
    emojiSign.position.set(0.78, 0.85, 0.09);
    pivot.add(emojiSign);
    g.add(pivot);

    const signTex = [signTexture(i, d, false), signTexture(i, d, true)];
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshBasicMaterial({ map: signTex[0], transparent: true }));
    sign.position.set(0, 3.55, 0.12);
    g.add(sign);
    const star = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffb300, emissiveIntensity: 0.7, side: THREE.DoubleSide }));
    star.scale.setScalar(0.32);
    star.position.set(0, 4.25, 0.12);
    star.visible = false;
    g.add(star);
    env.add(g);
    return { g, pivot, sign, signTex, star, done: false };
  });

  let hovered = -1;
  return {
    group: env,
    framing: { look: new THREE.Vector3(0, -0.2, 0), halfW: 3.7, halfH: 2.75 },
    /** Doors closer together on portrait screens */
    layout() {
      const portrait = camera.aspect < 0.8;
      const sp = portrait ? 2.0 : SPACING;
      doors.forEach((d, i) => { d.g.position.x = (i - 1) * sp; });
      this.framing.halfW = portrait ? 3.05 : 3.7;
    },
    doorX(i) { return doors[i].g.position.x; },
    show(done) {
      this.layout();
      env.visible = true;
      doors.forEach((d, i) => {
        d.done = !!done[i];
        d.pivot.rotation.y = d.done ? -1.25 : 0;
        d.sign.material.map = d.signTex[d.done ? 1 : 0];
        d.star.visible = false;
      });
    },
    hide() { env.visible = false; },
    doorUnderPointer() {
      const g = pickAt(doors.map((d) => d.g), 0);
      return doors.findIndex((d) => d.g === g);
    },
    async openDoor(i) {
      const d = doors[i];
      const from = d.pivot.rotation.y;
      const look = new THREE.Vector3(d.g.position.x, -0.9, 0);
      await Promise.all([
        tween(0.7, (k) => { d.pivot.rotation.y = from + (-1.35 - from) * k; }, easeOutBack),
        setFraming({ look, halfW: 1.0, halfH: 1.25 }, 0.9),
      ]);
    },
    update(dt, t) {
      if (pointer.type === 'mouse') hovered = this.doorUnderPointer();
      doors.forEach((d, i) => {
        const target = i === hovered ? 1.08 : 1;
        const s = d.sign.scale.x + (target - d.sign.scale.x) * Math.min(1, dt * 10);
        d.sign.scale.setScalar(s);
        d.sign.position.y = 3.55 + Math.sin(t * 2 + i) * 0.04;
        if (d.star.visible) d.star.rotation.y = t * 2;
        if (!d.done) d.pivot.rotation.y = i === hovered ? -0.12 - Math.sin(t * 5) * 0.03 : d.pivot.rotation.y * 0.9;
      });
    },
  };
}
