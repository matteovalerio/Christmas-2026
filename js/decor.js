import { THREE, V, mat, canvasTex, rand, starGeo, Spring } from './core.js';
import { sphere, ellipsoid, capsule, smin, sculpt } from './sdf.js';
import { fabric, fur, part, rbox, lathe, tube, metal, plastic, glow, snowfall, woodTex, contact, SoftTube, knitTex } from './shapes.js';

/** A gradient night sky with moon, stars, hills and little lit houses (painted once, used behind windows and outdoors) */
export function nightSky(w, h, { moon = [0.7, 0.28, 0.06], hills = true, res = 1024 } = {}) {
  const H = Math.round((res * h) / w);
  const tex = canvasTex(res, (g, W) => {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d1740'); sky.addColorStop(0.5, '#2a3f86'); sky.addColorStop(0.8, '#6d74b8'); sky.addColorStop(1, '#b99cc0');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 190; i++) {
      g.fillStyle = `rgba(255,${rand(235, 255)},${rand(210, 255)},${rand(0.25, 0.95)})`;
      g.beginPath(); g.arc(rand(0, W), Math.pow(Math.random(), 1.4) * H * 0.72, rand(0.5, 1.9) * res / 1024, 0, 7); g.fill();
    }
    const [mx, my, mr] = [moon[0] * W, moon[1] * H, moon[2] * W];
    const halo = g.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 5);
    halo.addColorStop(0, 'rgba(255,246,214,0.55)'); halo.addColorStop(0.3, 'rgba(255,240,210,0.16)'); halo.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
    const md = g.createRadialGradient(mx - mr * 0.35, my - mr * 0.35, mr * 0.1, mx, my, mr);
    md.addColorStop(0, '#fffdf0'); md.addColorStop(1, '#f6e4b2');
    g.fillStyle = md; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
    g.fillStyle = 'rgba(214,190,130,0.35)';
    for (const [x, y, r] of [[-0.3, 0.2, 0.2], [0.35, -0.2, 0.14], [0.2, 0.45, 0.17], [-0.1, -0.45, 0.1]]) { g.beginPath(); g.arc(mx + x * mr, my + y * mr, r * mr, 0, 7); g.fill(); }
    if (!hills) return;
    const u = W / 100;
    [['#7f8cc6', 0.8, 5, 0.5], ['#a9b6e2', 0.87, 4, 2.1], ['#dfe7fb', 0.94, 3, 4]].forEach(([c, y, amp, ph], layer) => {
      const yy = (x) => H * y + Math.sin(x / W * 6 + ph) * amp * u * 0.6 + Math.sin(x / W * 13 + ph * 2) * amp * u * 0.2;
      g.fillStyle = c;
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, yy(x));
      g.lineTo(W, H); g.fill();
      for (let i = 0; i < 9; i++) {
        const x = rand(0, W), b = yy(x) + u * 0.4, s = u * (0.8 + layer * 0.5) * rand(0.8, 1.3);
        if (i % 3 === 0 && layer > 0) {
          g.fillStyle = layer === 1 ? '#5b5f94' : '#6d5a78'; g.fillRect(x - s, b - s * 1.4, s * 2, s * 1.5);
          g.fillStyle = '#f4f7ff'; g.beginPath(); g.moveTo(x - s * 1.4, b - s * 1.3); g.lineTo(x, b - s * 2.6); g.lineTo(x + s * 1.4, b - s * 1.3); g.fill();
          g.fillStyle = '#ffd27a'; g.fillRect(x - s * 0.55, b - s * 0.95, s * 0.4, s * 0.5); g.fillRect(x + s * 0.15, b - s * 0.95, s * 0.4, s * 0.5);
        } else {
          g.fillStyle = ['#5a69a8', '#4c6296', '#4a6d8a'][layer];
          for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x - s * (1 - k * 0.25), b - k * s * 0.75); g.lineTo(x, b - s * 1.5 - k * s * 0.75); g.lineTo(x + s * (1 - k * 0.25), b - k * s * 0.75); g.fill(); }
        }
      }
    });
  }, H);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  m.raycast = () => {};
  return m;
}

/* ---------------- Fir tree ---------------- */
function firGeometry(tiers, seg = 84, rows = 6) {
  const P = [], I = [];
  for (let k = 0; k < tiers; k++) {
    const q = k / (tiers - 1), R = 1.12 - q * 0.78, y = 0.35 + q * 1.8, H = 0.82 - q * 0.12, o0 = P.length / 3, br = 12 - k;
    for (let r = 0; r <= rows; r++) for (let s = 0; s <= seg; s++) {
      const u = r / rows, a = (s / seg) * Math.PI * 2 + k * 0.7;
      const b = 0.5 + 0.5 * Math.cos(a * br), rad = 0.03 + R * Math.pow(u, 1.15) * (1 - 0.3 * u * (1 - b));
      P.push(Math.cos(a) * rad, y + H * (1 - u) - 0.13 * u * u * b + 0.05 * u * u * (1 - b), Math.sin(a) * rad);
      if (r < rows && s < seg) { const i = o0 + r * (seg + 1) + s; I.push(i, i + 1, i + seg + 1, i + 1, i + seg + 2, i + seg + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
let FIR = null;
export function makeTree({ scale = 1, decorated = true, snow = false, layers = 12 } = {}) {
  const t = new THREE.Group();
  FIR ??= firGeometry(6);
  const body = part(FIR, mat(0x174a2d, { roughness: 1, side: THREE.DoubleSide }));
  body.add(fur(FIR, { color: 0x2c6e44, length: 0.12, density: 21, layers, droop: 0.5 }));
  t.add(body, part(lathe([[0.17, 0], [0.13, 0.3], [0.11, 0.6]], 14), mat(0x6b4226, { roughness: 0.95 })));
  if (snow) {
    const cap = part(FIR, mat(0xf4f8ff, { roughness: 0.9 }), 0, 0.075, 0, { cast: false });
    // snow only settles on the upper half of every tier
    cap.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSn = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSn;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float a = atan(vSn.z, vSn.x); if (sin(a * 7.0) * 0.3 + sin(a * 3.0 + vSn.y * 5.0) * 0.45 + sin(vSn.y * 11.0) * 0.25 < 0.12) discard;`);
    };
    t.add(cap);
  }
  const lights = [], balls = [0xd3273e, 0xe9b949, 0x3f8fd6, 0xf3efe6];
  if (decorated) {
    const ballAt = [], coreAt = [];   // [position, colour], drawn in one go
    for (let k = 0; k < 6; k++) {
      const q = k / 5, R = 1.12 - q * 0.78, y = 0.35 + q * 1.8, n = 7 - k;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k * 1.1 + 0.4;
        const c = balls[(i + k) % 4];
        ballAt.push([V(Math.cos(a) * R * 0.93, y - 0.12, Math.sin(a) * R * 0.93), c]);
      }
      for (let i = 0; i < n + 2; i++) {
        const a = (i / (n + 2)) * Math.PI * 2 + k * 0.6, r = R * 0.74;
        const c = [0xffd27a, 0xffb05a, 0xffe2a8, 0xff9a6a][(i + k) % 4];
        const h = glow(c, 0.42, 0.7);
        h.position.set(Math.cos(a) * r, y + 0.27, Math.sin(a) * r);
        coreAt.push([h.position, c]);
        t.add(h);
        lights.push(h);
      }
    }
    const many = (geo, m, list) => {
      const im = new THREE.InstancedMesh(geo, m, list.length), mx = new THREE.Matrix4(), col = new THREE.Color();
      list.forEach(([p, c], i) => { im.setMatrixAt(i, mx.makeTranslation(p.x, p.y, p.z)); im.setColorAt(i, col.set(c)); });
      t.add(im);
      return im;
    };
    const im = many(new THREE.SphereGeometry(0.08, 18, 14), new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.18, envMapIntensity: 1.6 }), ballAt);
    im.castShadow = im.receiveShadow = true;
    many(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), coreAt);
    const star = part(starGeo, new THREE.MeshStandardMaterial({ color: 0xffcf4a, emissive: 0xffa800, emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.3 }), 0, 3.02, 0, { cast: false });
    star.scale.setScalar(0.2);
    const h = glow(0xffcf6a, 1.3, 0.6);
    h.position.y = 2.98;
    t.add(star, h);
  }
  t.scale.setScalar(scale);
  t.userData.update = (time) => lights.forEach((h, i) => { h.material.opacity = 0.32 + 0.5 * (0.5 + 0.5 * Math.sin(time * 1.4 + i * 2.1)) ** 2; });
  return t;
}

/* ---------------- Rooms ---------------- */
function curtain(w, h, color, side) {
  const nx = 48, ny = 24, g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i);           // v: 0 at the rod
    const tie = Math.exp(-(((v - 0.62) / 0.2) ** 2));
    const wid = w * (1 - 0.6 * tie) * (0.94 + 0.12 * v);
    p.setXYZ(i, side * (u * wid), -v * h, 0.09 * Math.cos(u * Math.PI * 9) * (1 - 0.45 * tie) + 0.03 * Math.sin(u * 23 + v * 4));
  }
  g.computeVertexNormals();
  const c = new THREE.Group();
  c.add(part(g, fabric(color, { side: THREE.DoubleSide, repeat: 4, scale: 0.5 })));
  const band = part(new THREE.TorusGeometry(w * 0.23, 0.045, 10, 30), metal(0xd8a53a), side * w * 0.21, -h * 0.62, 0);
  band.rotation.x = Math.PI / 2; band.scale.y = 0.55;
  c.add(band);
  return c;
}
/**
 * A cosy room: papered wall with a real window (snow falls outside), wainscot, floor.
 * win: { x, y, w, h }
 */
export function makeRoom({ paper, wallZ = -4.4, floorY = -5, win, dado = null, floor = ['#b98457', 'rgba(70,30,10,0.9)'], panel = 0xf4eadc, curtainColor = 0xb52b3b, moon }) {
  const room = new THREE.Group();
  const s = new THREE.Shape([[-16, -12], [16, -12], [16, 14], [-16, 14]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hw = win.w / 2, hh = win.h / 2;
  s.holes.push(new THREE.Path([[win.x - hw, win.y - hh], [win.x - hw, win.y + hh], [win.x + hw, win.y + hh], [win.x + hw, win.y - hh]].map(([x, y]) => new THREE.Vector2(x, y))));
  const wall = part(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ map: paper, roughness: 0.95, envMapIntensity: 0.6 }), 0, 0, wallZ, { cast: false });
  room.add(wall);

  // window: outside view, snow, glazing bars, sill
  const sky = nightSky(9, 9, { moon });
  sky.position.set(win.x, win.y, wallZ - 3.2);
  const flakes = snowfall(130, V(win.x - 3.2, win.y - 3.2, wallZ - 2.8), V(win.x + 3.2, win.y + 3.2, wallZ - 0.3), 0.17);
  const white = mat(0xfbf5ea, { roughness: 0.45 });
  const w3 = new THREE.Group();
  w3.position.set(win.x, win.y, wallZ);
  for (const x of [-1, 1]) w3.add(part(rbox(0.2, win.h + 0.4, 0.26, 0.05), white, x * (hw + 0.06), 0, 0.04));
  w3.add(part(rbox(win.w + 0.5, 0.24, 0.3, 0.05), white, 0, hh + 0.06, 0.05));
  w3.add(part(rbox(win.w + 0.7, 0.16, 0.6, 0.05), white, 0, -hh - 0.06, 0.18));
  w3.add(part(rbox(0.08, win.h, 0.08, 0.03), white), part(rbox(win.w, 0.08, 0.08, 0.03), white, 0, win.h * 0.12, 0));
  for (const x of [-1, 1]) for (const y of [-1, 1]) {      // snow gathered in the corners of the panes
    const m = part(new THREE.SphereGeometry(1, 20, 12), mat(0xf6faff, { roughness: 1 }), x * hw * 0.62, y < 0 ? -hh + 0.02 : win.h * 0.12 + 0.04, -0.05, { cast: false });
    m.scale.set(hw * 0.36, 0.09, 0.05);
    w3.add(m);
  }
  const rod = part(new THREE.CylinderGeometry(0.05, 0.05, win.w + 2, 12), metal(0xd8a53a), 0, hh + 0.42, 0.38);
  rod.rotation.z = Math.PI / 2;
  w3.add(rod);
  const curtains = [-1, 1].map((sd) => {
    const c = curtain(hw * 0.95, win.h + 1.3, curtainColor, -sd);
    c.position.set(sd * (hw + 0.65), hh + 0.4, 0.38);
    w3.add(c);
    return c;
  });
  room.add(sky, flakes, w3);

  if (dado != null) {
    const p = mat(panel, { roughness: 0.6 });
    const H = dado - floorY;
    room.add(part(new THREE.BoxGeometry(32, H, 0.1), p, 0, floorY + H / 2, wallZ + 0.03, { cast: false }), part(rbox(32, 0.16, 0.22, 0.06), p, 0, dado, wallZ + 0.1));
    for (let i = -7; i <= 7; i++) room.add(part(rbox(1.5, H - 0.7, 0.07, 0.03), p, i * 1.85, floorY + H / 2 - 0.05, wallZ + 0.1));
    room.add(part(rbox(32, 0.4, 0.2, 0.05), p, 0, floorY + 0.2, wallZ + 0.12));
  }
  const ft = woodTex(floor[0], floor[1], 6);
  ft.repeat.set(5, 4);
  const fl = part(new THREE.PlaneGeometry(32, 26), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.55, envMapIntensity: 0.7 }), 0, floorY, wallZ + 13, { cast: false });
  fl.rotation.x = -Math.PI / 2;
  room.add(fl);
  room.userData.update = (dt, t) => {
    flakes.userData.update(dt, t);
    curtains.forEach((c, i) => { c.rotation.z = Math.sin(t * 0.5 + i) * 0.006; });
  };
  return room;
}
export const wallpaper = (bg, stripe, motif, draw = null) => {
  const t = canvasTex(512, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    if (stripe) { g.fillStyle = stripe; for (let i = 0; i < 4; i++) g.fillRect(i * 128, 0, 64, s); }
    g.fillStyle = motif; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (draw) { draw(g, s); return; }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 128 + 32 + (y % 2) * 64, cy = y * 128 + 64;
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 5 : 11; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.32, 0.32);
  return t;
};

/* ---------------- Props ---------------- */
let BEAR = null;
export function makeTeddy(color = 0xb98350) {
  const f = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ellipsoid(x, y, z, 0, -0.42, 0, 0.42, 0.46, 0.36);
    d = smin(d, sphere(x, y, z, 0, 0.28, 0.04, 0.36), 0.1);
    d = smin(d, sphere(ax, y, z, 0.28, 0.56, 0, 0.14), 0.06);
    d = smin(d, capsule(ax, y, z, 0.34, -0.15, 0.08, 0.56, -0.48, 0.3, 0.13, 0.14), 0.08);
    return smin(d, capsule(ax, y, z, 0.24, -0.74, 0.12, 0.4, -0.78, 0.58, 0.17, 0.18), 0.08);
  };
  BEAR ??= sculpt(f, [-0.85, -1.05, -0.5, 0.85, 0.8, 0.85], 0.055);
  const g = new THREE.Group();
  const b = part(BEAR, mat(color, { roughness: 1 }));
  b.add(fur(BEAR, { color, length: 0.05, density: 28, layers: 8, droop: 0.3 }));
  g.add(b);
  const light = fabric(0xecd0a6), dark = plastic(0x2a1810, { roughness: 0.1 });
  const ell = (m, x, y, z, sx, sy, sz) => { const e = part(new THREE.SphereGeometry(1, 20, 14), m, x, y, z); e.scale.set(sx, sy, sz); g.add(e); };
  ell(light, 0, 0.18, 0.36, 0.17, 0.13, 0.12); ell(light, 0, -0.42, 0.24, 0.26, 0.3, 0.18);
  ell(dark, 0, 0.24, 0.47, 0.055, 0.04, 0.035);
  for (const s of [-1, 1]) { ell(dark, s * 0.13, 0.35, 0.37, 0.038, 0.042, 0.03); ell(light, s * 0.4, -0.78, 0.75, 0.1, 0.11, 0.05); }
  const bow = fabric(0xc42335);
  for (const s of [-1, 1]) { ell(bow, s * 0.13, -0.03, 0.36, 0.13, 0.08, 0.05); }
  ell(bow, 0, -0.03, 0.4, 0.05, 0.05, 0.04);
  return g;
}
export function makeLamp() {
  const g = new THREE.Group();
  g.add(part(lathe([[0, 0], [0.34, 0], [0.36, 0.05], [0.3, 0.1], [0.1, 0.16], [0.08, 0.3], [0.2, 0.46], [0.22, 0.62], [0.1, 0.8], [0.05, 0.9], [0.05, 1.1]]), mat(0xf0e2d2, { roughness: 0.3 })));
  const shade = part(lathe([[0.62, 0.95], [0.36, 1.65]], 48), new THREE.MeshStandardMaterial({ color: 0xffdfae, emissive: 0xffa04a, emissiveIntensity: 0.95, side: THREE.DoubleSide, roughness: 0.9 }), 0, 0, 0, { cast: false });
  const h = glow(0xffa858, 4.6, 0.5);
  h.position.y = 1.25;
  g.add(shade, h);
  g.userData.update = (t) => { h.material.opacity = 0.46 + 0.03 * Math.sin(t * 1.7) + 0.02 * Math.sin(t * 4.3); };
  return g;
}
export { rbox, lathe, tube, metal, plastic, glow, contact, fabric, SoftTube, knitTex, woodTex, part, Spring, ellipsoid };
