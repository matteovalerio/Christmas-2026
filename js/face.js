import { THREE, V, Spring, canvasTex, rand, clamp, lerp, drift } from './core.js';
import { frontZ } from './sdf.js';
import { SoftTube, skinMat, plastic } from './shapes.js';

/*
 * Facial rig shared by the baby and her brother. Every expression is a pose of the same continuous controls
 * (mouth shape, jaw, cheeks, brows, lids): each control has its own spring, so features never switch,
 * they flow into each other slightly out of step, like real muscles.
 */
const CTRL = {
  //         w     up    down  curve  raise  tilt  lid  squint jaw  puff flush
  smile:   [0.30, 0.012, 0.022, 0.12, 0.03, 0.10, 1.0, 0.25, 0.0, 0.15, 0],
  joy:     [0.35, 0.05, 0.20, 0.13, 0.08, 0.15, 0.85, 0.75, 0.5, 0.35, 0.15],
  calm:    [0.20, 0.010, 0.016, 0.05, 0.0, 0.10, 1.0, 0.10, 0.0, 0.1, 0],
  frown:   [0.20, 0.010, 0.018, -0.09, 0.03, 0.75, 0.92, 0.25, 0.0, 0.1, 0.1],
  open:    [0.21, 0.11, 0.22, 0.02, 0.10, 0.25, 1.12, 0.0, 0.8, 0.0, 0],
  yuck:    [0.24, 0.012, 0.03, -0.07, -0.05, -0.45, 0.55, 0.8, 0.0, 0.3, 0.1],
  chew:    [0.17, 0.010, 0.014, 0.03, 0.02, 0.05, 1.0, 0.2, 0.15, 0.8, 0],
  blow:    [0.13, 0.015, 0.045, 0.0, -0.03, -0.2, 0.8, 0.6, 0.1, 1.4, 0.3],
  sleepy:  [0.12, 0.010, 0.022, 0.035, -0.01, 0.12, 1.0, 0.0, 0.0, 0.1, 0],
  yawn:    [0.20, 0.17, 0.30, -0.02, 0.10, 0.35, 0.12, 0.7, 1.2, 0.0, 0.1],
  cry:     [0.33, 0.07, 0.21, -0.085, 0.02, 1.15, 0.3, 0.9, 0.8, 0.2, 1],
  angry:   [0.22, 0.012, 0.02, -0.10, -0.07, -1.0, 0.75, 0.6, 0.0, 0.7, 0.8],
  shout:   [0.25, 0.10, 0.20, 0.03, 0.09, 0.2, 1.1, 0.1, 0.7, 0.0, 0],
};
const KEYS = ['w', 'up', 'down', 'curve', 'raise', 'tilt', 'lid', 'squint', 'jaw', 'puff', 'flush'];
const FREQ = { w: 3.4, up: 4.2, down: 3.8, curve: 3, raise: 2.4, tilt: 2.2, lid: 4, squint: 2.8, jaw: 3.4, puff: 3, flush: 0.7 };

function irisTexture(dark, mid, light) {
  return canvasTex(256, (g, w, h) => {
    const I = h * 0.232, Pp = h * 0.118;
    g.fillStyle = '#fffdfa';
    g.fillRect(0, 0, w, h);
    const wh = g.createLinearGradient(0, I, 0, h * 0.5);
    wh.addColorStop(0, '#e6dfe0'); wh.addColorStop(0.18, '#fffdfb'); wh.addColorStop(1, '#f6dcd6');
    g.fillStyle = wh; g.fillRect(0, I, w, h);
    const gr = g.createLinearGradient(0, Pp, 0, I);
    gr.addColorStop(0, light); gr.addColorStop(0.45, mid); gr.addColorStop(0.85, dark); gr.addColorStop(1, '#1c100b');
    g.fillStyle = gr; g.fillRect(0, 0, w, I);
    for (let i = 0; i < 170; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,220,170,0.22)' : 'rgba(20,8,4,0.25)';
      g.lineWidth = rand(0.6, 2);
      const x = rand(0, w);
      g.beginPath(); g.moveTo(x, Pp + rand(0, 6)); g.lineTo(x + rand(-4, 4), Pp + rand(0.4, 0.92) * (I - Pp)); g.stroke();
    }
    g.fillStyle = '#0d0706'; g.fillRect(0, 0, w, Pp);
    const pe = g.createLinearGradient(0, Pp, 0, Pp + 8);
    pe.addColorStop(0, '#0d0706'); pe.addColorStop(1, 'rgba(13,7,6,0)');
    g.fillStyle = pe; g.fillRect(0, Pp, w, 8);
  }, 512);
}

/** Height map of the front of the head: lets lips and brows slide over the skin */
const mapCache = new Map();
function heightMap(f) {
  if (mapCache.has(f)) return mapCache.get(f);
  const n = 60, S = 1.15, H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = frontZ(f, -S + (2 * S * i) / (n - 1), -S + (2 * S * j) / (n - 1), 2, -0.2) ?? -0.2;
  const at = (x, y) => {
    const u = clamp((x + S) / (2 * S)) * (n - 1.001), v = clamp((y + S) / (2 * S)) * (n - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + n] * (1 - a) + H[o + n + 1] * a) * b;
  };
  mapCache.set(f, at);
  return at;
}

function headMaterial(U) {
  const extra = Object.assign((sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uM; uniform vec4 uMC; uniform vec3 uF; uniform vec4 uCheek; varying vec3 vHead;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 jq = (position - vec3(0.0, uMC.y - 0.32, uMC.z - 0.2)) / vec3(0.62, 0.42, 0.6);
        float jw = exp(-dot(jq, jq));
        transformed += vec3(0.0, -0.13, -0.03) * jw * uF.x;
        vec3 cq = (position - vec3(sign(position.x) * uCheek.x, uCheek.y, uCheek.z)) / uCheek.w;
        transformed += normal * uF.y * 0.085 * exp(-dot(cq, cq));
        vHead = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uM; uniform vec4 uMC; uniform vec3 uF; varying vec3 vHead;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vHead.z > uMC.w) {
          vec2 mq = vHead.xy - uMC.xy; float mu = mq.x / uM.x;
          if (abs(mu) < 1.0) {
            float ms = sqrt(1.0 - mu * mu), my = mq.y - uM.w * (mu * mu - 0.4);
            if (my < uM.y * ms && my > -uM.z * ms) discard;
          }
        }
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.80, 0.76), uF.z);`);
  }, { key: 'head' });
  return skinMat(0xffffff, { vertexColors: true }, extra);
}

const eyeGeo = new THREE.SphereGeometry(1, 40, 32).rotateX(Math.PI / 2);
const lidUpGeo = new THREE.SphereGeometry(1.07, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
const lidLowGeo = new THREE.SphereGeometry(1.055, 36, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const lidEdgeGeo = new THREE.TorusGeometry(1.068, 0.03, 8, 48).rotateX(Math.PI / 2);
const lashGeo = new THREE.ConeGeometry(0.045, 0.34, 6).translate(0, 0.17, 0);
const shineGeo = new THREE.CircleGeometry(1, 20);
const ball = new THREE.SphereGeometry(1, 24, 18);

/**
 * geometry: the sculpted head (with vertex colours) ; f: its distance field
 */
export function makeFace({ head, geometry, f, skin, eye, mouth, brow, cheek, k = 1, teeth = 'baby', lashes = true, throatSize = [0.6, 0.42, 0.42, 0.06], userData = {} }) {
  const Z = heightMap(f);
  const mz = Z(0, mouth.y);
  const U = {
    uM: { value: new THREE.Vector4(0.3, 0.01, 0.01, 0.1) },
    uMC: { value: new THREE.Vector4(0, mouth.y, mz, mz - 0.45) },
    uF: { value: V() },
    uCheek: { value: new THREE.Vector4(cheek.x, cheek.y, cheek.z, cheek.r) },
  };
  const skull = new THREE.Mesh(geometry, headMaterial(U));
  skull.castShadow = skull.receiveShadow = true;
  Object.assign(skull.userData, userData);
  head.add(skull);

  /* eyes */
  const lidM = skinMat(skin, { roughness: 0.62 }), lowM = skinMat(skin, { roughness: 0.62 });
  const lashM = new THREE.MeshStandardMaterial({ color: 0x3a2018, roughness: 0.7 });
  const eyeM = new THREE.MeshPhysicalMaterial({ map: irisTexture(...eye.iris), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.9 });
  const shineM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const targets = [skull];
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * eye.x, eye.y, Z(s * eye.x, eye.y) - eye.r * eye.sink);
    g.scale.setScalar(eye.r);
    g.rotation.y = s * eye.toe;
    const globe = new THREE.Mesh(eyeGeo, eyeM);
    globe.receiveShadow = true;
    const shines = [[0.36, 0.42, 0.17], [-0.3, -0.3, 0.075]].map(([x, y, r]) => {
      const m = new THREE.Mesh(shineGeo, shineM);
      const d = V(x, y, 0.9).applyAxisAngle(V(0, 1, 0), -s * eye.toe).normalize();
      m.position.copy(d).multiplyScalar(1.035);
      m.lookAt(d.multiplyScalar(3));
      m.scale.setScalar(r);
      m.userData.r = r;
      return m;
    });
    const up = new THREE.Group(), low = new THREE.Mesh(lidLowGeo, lowM);
    const upMesh = new THREE.Mesh(lidUpGeo, lidM);
    upMesh.castShadow = true; upMesh.receiveShadow = true; low.receiveShadow = true;
    up.add(upMesh, new THREE.Mesh(lidEdgeGeo, lashM));
    if (lashes) for (let i = 0; i < 3; i++) {
      const a = s * (0.75 + i * 0.27), l = new THREE.Mesh(lashGeo, lashM);
      const d = V(Math.sin(a), 0, Math.cos(a));
      l.position.copy(d).multiplyScalar(1.05);
      l.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().multiplyScalar(0.8).add(V(s * 0.25, 0.75, 0)).normalize());
      up.add(l);
    }
    g.add(globe, ...shines, up, low);
    head.add(g);
    targets.push(globe, upMesh, low);
    return { g, globe, shines, up, low, s };
  });

  /* brows */
  const browM = new THREE.MeshStandardMaterial({ color: brow.color, roughness: 0.95 });
  const brows = [-1, 1].map((s) => {
    const t = new SoftTube(browM, { rings: 12, sides: 10, radius: (u) => brow.r * (0.45 + 0.75 * Math.sin(Math.PI * (0.12 + u * 0.8))) });
    t.mesh.castShadow = false;
    head.add(t.mesh);
    return { t, s, pts: Array.from({ length: 5 }, () => V()) };
  });

  /* mouth */
  // the head is hollow: a dark red lining inside it is what you see behind the lips
  const cavity = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x4d0f1b, side: THREE.BackSide }));
  cavity.raycast = () => {};
  const throat = new THREE.Mesh(ball, cavity.material);
  throat.scale.set(throatSize[0] * k, throatSize[1] * k, throatSize[2] * k);
  throat.position.set(0, mouth.y + 0.04 * k, Math.min(Z(0.6 * k, mouth.y), Z(0, mouth.y - 0.4 * k)) - throatSize[3]);
  throat.raycast = () => {};
  head.add(throat);
  const tongue = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color: 0xe86a78, roughness: 0.35 }));
  const enamel = plastic(0xfffaf0, { roughness: 0.2 });
  const teethG = new THREE.Group();
  if (teeth === 'baby') for (const s of [-1, 1]) {
    const m = new THREE.Mesh(ball, enamel);
    m.scale.set(0.04, 0.05, 0.022); m.position.x = s * 0.043; teethG.add(m);
  } else for (let i = -2; i <= 2; i++) {
    if (i === 1) continue; // he has just lost one
    const m = new THREE.Mesh(ball, enamel);
    m.scale.set(0.045, 0.055, 0.025); m.position.set(i * 0.078, -Math.abs(i) * -0.012, -Math.abs(i) * 0.012); teethG.add(m);
  }
  head.add(cavity, tongue, teethG);
  const lip = new SoftTube(new THREE.MeshStandardMaterial({ color: mouth.color, roughness: 0.38, envMapIntensity: 0.9 }), {
    rings: 57, sides: 10, caps: false,
    radius: (u) => mouth.r * (0.42 + 0.58 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2)), 0.7)) * (u > 0.5 ? 1.2 : 0.95),
  });
  lip.mesh.castShadow = false;
  const lipPts = Array.from({ length: 29 }, () => V());
  head.add(lip.mesh);

  /* state */
  const c = {};
  for (const [i, n] of KEYS.entries()) c[n] = new Spring(CTRL.smile[i], FREQ[n], n === 'flush' ? 1 : 0.62);
  const look = { yaw: new Spring(0, 5.5, 0.85), pitch: new Spring(0, 5.5, 0.85) };
  let blink = 0, blinkT = 1.5, sacc = 0, sx = 0, sy = 0;
  const _t = V();

  const api = {
    targets, skull, eyes, Z, expr: 'smile',
    lidDrop: 0,             // 0 awake … 1 eyes shut
    chewing: 0,             // amount of chewing motion
    tremble: 0,             // quivering lip (crying, raspberry)
    gaze: V(0, 0, 6),       // world position she looks at
    set(name) { api.expr = name; CTRL[name].forEach((v, i) => { c[KEYS[i]].target = v; }); },
    snap(name) { api.set(name); for (const n of KEYS) c[n].set(c[n].target); },
    blink() { blink = 0.0001; },
    /** same deformation as the shader, for things stuck on the skin */
    displace(p, out) {
      const jx = p.x / 0.62, jy = (p.y - mouth.y + 0.32) / 0.42, jz = (p.z - mz + 0.2) / 0.6;
      const j = Math.exp(-(jx * jx + jy * jy + jz * jz)) * U.uF.value.x;
      const cx = (p.x - Math.sign(p.x) * cheek.x) / cheek.r, cy = (p.y - cheek.y) / cheek.r, cz = (p.z - cheek.z) / cheek.r;
      const q = Math.exp(-(cx * cx + cy * cy + cz * cz)) * U.uF.value.y * 0.085, l = p.length() || 1;
      return out.set(p.x + (p.x / l) * q, p.y - 0.13 * j + (p.y / l) * q, p.z - 0.03 * j + (p.z / l) * q);
    },
    update(dt, t) {
      for (const n of KEYS) c[n].update(dt);
      const chew = Math.sin(t * 11) * api.chewing, tr = Math.sin(t * 47) * api.tremble;
      const w = Math.max(0.06, c.w.x + chew * 0.02) * k, up = Math.max(0.006, c.up.x + tr * 0.012) * k;
      const down = Math.max(0.008, c.down.x + Math.max(0, chew) * 0.012 + Math.abs(tr) * 0.02) * k, curve = c.curve.x * k;
      U.uM.value.set(w, up, down, curve);
      U.uF.value.set(clamp(c.jaw.x, -0.2, 1.4) + chew * 0.35, c.puff.x + Math.cos(t * 11) * api.chewing * 0.35 + tr * 0.25, clamp(c.flush.x));

      /* lips follow the outline of the opening */
      const n = lipPts.length - 1, r = mouth.r * 0.62, jawDrop = U.uF.value.x * 0.02;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
        const x = ca * (w + r * 0.2);
        const y = mouth.y + curve * (ca * ca - 0.4) + (sa > 0 ? sa * (up + r) : sa * (down + r));
        lipPts[i].set(x, y, Z(x, y) - mouth.r * 0.3 - (sa < 0 ? jawDrop * -sa : 0));
      }
      lip.update(lipPts, _t.set(0, 0, 1));
      const open = up + down;
      cavity.visible = tongue.visible = open > 0.015 * k;
      const ty = mouth.y - down * 0.8 - curve * 0.3;
      tongue.position.set(0, ty, Z(0, ty) - 0.24 * k);
      tongue.scale.set(w * 0.66, Math.max(0.02, open * 0.26), 0.15 * k);
      teethG.visible = open > 0.09 * k;
      const gy = teeth === 'baby' ? mouth.y - down - curve * 0.4 + 0.03 * k : mouth.y + up - curve * 0.4 - 0.028 * k;
      teethG.position.set(0, gy, Z(0, gy) - 0.06 * k);

      /* gaze: springy, with tiny saccades */
      sacc -= dt;
      if (sacc < 0) { sacc = rand(0.5, 1.8); sx = rand(-0.05, 0.05); sy = rand(-0.03, 0.03); }
      head.worldToLocal(_t.copy(api.gaze)).sub(_eyeMid.set(0, eye.y, 0.8));
      look.yaw.target = clamp(Math.atan2(_t.x, Math.max(0.4, _t.z)), -0.62, 0.62) + sx;
      look.pitch.target = clamp(-Math.atan2(_t.y, Math.max(0.4, Math.hypot(_t.x, _t.z))), -0.42, 0.48) + sy;
      look.yaw.update(dt); look.pitch.update(dt);

      /* lids: blink fast down, slower up; the upper lid rides on the eye when she looks down */
      blinkT -= dt;
      if (blinkT < 0) { blinkT = Math.random() < 0.18 ? 0.28 : rand(2, 4.8); if (api.lidDrop < 0.6) api.blink(); }
      let shut = 0;
      if (blink > 0) {
        blink += dt;
        shut = blink < 0.09 ? blink / 0.09 : 1 - (blink - 0.12) / 0.2;
        if (blink > 0.32) { blink = 0; shut = 0; }
        shut = clamp(shut); shut = shut * shut * (3 - 2 * shut);
      }
      const openK = Math.max(0, c.lid.x) * (1 - clamp(api.lidDrop)) * (1 - shut);
      const pit = look.pitch.x;
      for (const e of eyes) {
        e.globe.rotation.set(pit, look.yaw.x - e.s * eye.toe * 0.9, 0, 'YXZ');
        const sq = clamp(c.squint.x) * 0.55;
        e.up.rotation.x = lerp(0.36, -0.88 + pit * 0.7, Math.min(1.15, openK));
        e.low.rotation.x = lerp(0.36, 0.92 - sq + pit * 0.25, clamp(openK * 1.4));
        const vis = clamp((openK - 0.38) * 5);
        for (const h of e.shines) h.scale.setScalar(Math.max(0.0001, h.userData.r * vis));
      }

      /* brows */
      for (const b of brows) {
        for (let i = 0; i < 5; i++) {
          const u = i / 4 - 0.5;                        // -0.5 inner end, 0.5 outer end
          const x = b.s * (eye.x + brow.dx + u * brow.w);
          const y = brow.y + (c.raise.x + drift(t * 0.35, 4 + b.s) * 0.012) * k + brow.arch * (0.25 - u * u) - c.tilt.x * u * 0.16 * k - (shut > 0 ? shut * 0.015 : 0);
          b.pts[i].set(x, y, Z(x, y) - brow.r * 0.1);
        }
        b.t.update(b.pts);
      }
    },
  };
  const _eyeMid = V();
  api.snap('smile');
  return api;
}
