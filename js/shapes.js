import { THREE, V, canvasTex, rand, clamp, glowTex, renderer } from './core.js';

/* ---------------- Procedural surface textures ---------------- */
const grey = (size, fn, repeat) => canvasTex(size, (g, s) => {
  const d = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = clamp(fn(x / s, y / s)) * 255;
    d.data.set([v, v, v, 255], (y * s + x) * 4);
  }
  g.putImageData(d, 0, 0);
}, size, { srgb: false, repeat });
const TAU = Math.PI * 2;
/** stockinette stitches: columns of little V shapes */
export const knitTex = grey(128, (u, v) => {
  const n = 4;
  const x = (u * n) % 1, side = x < 0.5 ? x * 2 : (1 - x) * 2;       // 0 at the column edge, 1 in the middle
  const y = (v * n + (1 - side) * 0.45) % 1;
  return Math.pow(Math.sin(side * Math.PI), 0.5) * Math.pow(Math.sin(y * Math.PI), 0.6);
}, [1, 1]);
/** soft jersey / fleece grain */
export const fleeceTex = (() => {
  const n = Array.from({ length: 64 * 64 }, () => Math.random());
  return grey(128, (u, v) => {
    const s = (f) => { const x = Math.floor(u * f) % 64, y = Math.floor(v * f) % 64; return n[y * 64 + x]; };
    return s(64) * 0.6 + s(32) * 0.4;
  }, [1, 1]);
})();
/** wood planks; base and grain are css colours */
export function woodTex(base, grain, planks = 1, seam = true) {
  return canvasTex(512, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    const h = s / planks;
    for (let p = 0; p < planks; p++) {
      g.save();
      g.beginPath(); g.rect(0, p * h, s, h); g.clip();
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,15,0' : '255,225,180'},${rand(0.02, 0.1)})`;
      g.fillRect(0, p * h, s, h);
      g.strokeStyle = grain;
      const off = rand(0, 9), kx = rand(0.2, 0.8) * s, ky = p * h + rand(0.3, 0.7) * h;
      for (let i = 0; i < h / 5; i++) {
        g.globalAlpha = rand(0.08, 0.32);
        g.lineWidth = rand(0.6, 2.2);
        g.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const y0 = p * h + i * 5 + Math.sin(x * TAU / s + off) * 3;
          const d = Math.exp(-(((x - kx) / 60) ** 2)) * 12 * Math.sign(y0 - ky) * Math.exp(-Math.abs(y0 - ky) / 26);
          g[x ? 'lineTo' : 'moveTo'](x, y0 + d);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      if (seam && planks > 1) { g.fillStyle = 'rgba(30,10,0,0.5)'; g.fillRect(0, p * h, s, 2.5); g.fillStyle = 'rgba(255,235,200,0.25)'; g.fillRect(0, p * h + 2.5, s, 2); }
      g.restore();
    }
  }, 512, { repeat: [1, 1] });
}

/* ---------------- Materials ---------------- */
/**
 * Adds a soft halo at grazing angles that follows the light received:
 * reads as peach fuzz on skin (light bleeding through) and as nap on fabrics.
 */
function rimmed(material, color, strength, power, extra) {
  const c = new THREE.Color(color);
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: c };
    sh.uniforms.uRimP = { value: new THREE.Vector2(strength, power) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform vec2 uRimP;')
      .replace('#include <opaque_fragment>', `
        float rimK = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRimP.y) * uRimP.x;
        outgoingLight += rimK * uRim * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 2.0;
        #include <opaque_fragment>`);
    extra?.(sh);
  };
  material.customProgramCacheKey = () => `rim-${extra ? extra.key : ''}`;
  return material;
}
export const SKIN = 0xf7c4a3;
export const skinMat = (color = SKIN, o = {}, extra = null) => rimmed(
  new THREE.MeshStandardMaterial({ color, roughness: 0.58, envMapIntensity: 0.85, ...o }), 0xff6a4a, 0.5, 2.2, extra);
export const fabric = (color, { bump = fleeceTex, scale = 0.8, repeat = 3, fuzz = 0.7, ...o } = {}) => {
  const b = bump.clone();
  b.repeat.set(repeat, repeat);
  return rimmed(new THREE.MeshStandardMaterial({ color, roughness: 0.95, envMapIntensity: 0.6, bumpMap: b, bumpScale: scale, ...o }), 0xffe2d8, fuzz, 2.4);
};
export const plastic = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.28, ...o });
export const metal = (color = 0xdfe5ec, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.2, envMapIntensity: 1.5, ...o });

/* ---------------- Geometry helpers ---------------- */
/** Box with rounded edges */
export function rbox(w, h, d, r = 0.05, seg = 4) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  r = Math.min(r, w / 2, h / 2, d / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r], v = V(), q = V();
  const k = 2 * seg + 1;
  for (let i = 0; i < p.count; i++) {
    const c = [p.getX(i), p.getY(i), p.getZ(i)].map((a) => Math.round((a + 0.5) * k));
    // the first seg cuts round the edge, the middle one spans the flat part
    const e = c.map((a) => (a <= seg ? -1 + a / seg : (a - seg - 1) / seg));
    v.set(...e.map((a) => Math.tan(a * Math.PI / 4)));
    const s = c.map((a) => (a <= seg ? -1 : 1));
    // the coordinate lying on the face is always ±1
    q.copy(v).normalize();
    p.setXYZ(i, s[0] * half[0] + q.x * r, s[1] * half[1] + q.y * r, s[2] * half[2] + q.z * r);
    const nx = n.getX(i), ny = n.getY(i);
    n.setXYZ(i, q.x, q.y, q.z);
    const X = p.getX(i) / w + 0.5, Y = p.getY(i) / h + 0.5, Z = p.getZ(i) / d + 0.5;
    if (Math.abs(nx) > 0.5) uv.setXY(i, Z, Y); else if (Math.abs(ny) > 0.5) uv.setXY(i, X, Z); else uv.setXY(i, X, Y);
  }
  return g;
}
/** Turned object from a list of [radius, y] */
export const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

export function part(geo, material, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
export function shadows(o, cast = true, receive = true) {
  o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = receive; } });
  return o;
}

/**
 * A bendable tube with a radius profile and rounded ends, rebuilt on the CPU when its control points move.
 * Used for arms, legs, hats, scarves, lips, antlers…
 */
const CAP = 5;
export class SoftTube {
  constructor(material, { rings = 18, sides = 16, radius = () => 0.1, caps = true, flat = 1, uv = [1, 1] } = {}) {
    this.rings = rings; this.sides = sides; this.radius = radius; this.flat = flat;
    this.cap = caps ? CAP : 0;
    const total = rings + this.cap * 2, n = total * (sides + 1);
    const g = this.geometry = new THREE.BufferGeometry();
    this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3);
    const U = new Float32Array(n * 2), I = [];
    for (let r = 0; r < total; r++) for (let s = 0; s <= sides; s++) {
      const o = r * (sides + 1) + s;
      U[o * 2] = (s / sides) * uv[0];
      U[o * 2 + 1] = clamp((r - this.cap) / (rings - 1)) * uv[1];
      if (r < total - 1 && s < sides) { const b = o + sides + 1; I.push(o, o + 1, b, b, o + 1, b + 1); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setIndex(I);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.C = Array.from({ length: rings }, () => V());
    this.T = Array.from({ length: rings }, () => V());
    this._r = new Float32Array(rings);
  }
  /** pts: control points of a Catmull-Rom curve. ref: a direction roughly normal to the curve */
  update(pts, ref = V(0, 0, 1)) {
    const { rings, sides, cap, C, T, P, N, flat } = this;
    const m = pts.length - 1;
    for (let i = 0; i < rings; i++) {
      const u = (i / (rings - 1)) * m, k = Math.min(m - 1, Math.floor(u)), f = u - k;
      const b = pts[k], c = pts[k + 1], a = pts[k - 1] || _a.copy(b).multiplyScalar(2).sub(c), d = pts[k + 2] || _b.copy(c).multiplyScalar(2).sub(b);
      const f2 = f * f, f3 = f2 * f;
      const w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1, w2 = -1.5 * f3 + 2 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2;
      C[i].set(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3);
      this._r[i] = this.radius(i / (rings - 1));
    }
    for (let i = 0; i < rings; i++) {
      T[i].subVectors(C[Math.min(rings - 1, i + 1)], C[Math.max(0, i - 1)]);
      if (T[i].lengthSq() < 1e-10) T[i].set(0, 1, 0); else T[i].normalize();
    }
    _n.copy(ref);
    let o = 0;
    const ring = (c, t, r, slope) => {
      _n.addScaledVector(t, -_n.dot(t));
      if (_n.lengthSq() < 1e-8) _n.set(t.y, -t.x, 0.01);
      _n.normalize();
      _bn.crossVectors(t, _n);
      const l = 1 / Math.sqrt(1 + slope * slope);
      for (let s = 0; s <= sides; s++, o += 3) {
        const a = (s / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const x = _n.x * ca * flat + _bn.x * sa, y = _n.y * ca * flat + _bn.y * sa, z = _n.z * ca * flat + _bn.z * sa;
        P[o] = c.x + x * r; P[o + 1] = c.y + y * r; P[o + 2] = c.z + z * r;
        const nx = _n.x * ca + _bn.x * sa * flat, ny = _n.y * ca + _bn.y * sa * flat, nz = _n.z * ca + _bn.z * sa * flat;
        const q = l / Math.sqrt(nx * nx + ny * ny + nz * nz);
        N[o] = nx * q - t.x * slope * l; N[o + 1] = ny * q - t.y * slope * l; N[o + 2] = nz * q - t.z * slope * l;
      }
    };
    for (let i = 0; i < cap; i++) {
      const a = (1 - i / cap) * Math.PI / 2, r = this._r[0];
      ring(_c.copy(C[0]).addScaledVector(T[0], -Math.sin(a) * r), T[0], Math.max(0.0001, Math.cos(a) * r), Math.min(8, Math.tan(Math.min(1.5, a))));
    }
    for (let i = 0; i < rings; i++) {
      const p = Math.max(0, i - 1), q = Math.min(rings - 1, i + 1);
      ring(C[i], T[i], this._r[i], (this._r[q] - this._r[p]) / (C[q].distanceTo(C[p]) + 1e-5));
    }
    for (let i = 1; i <= cap; i++) {
      const a = (i / cap) * Math.PI / 2, r = this._r[rings - 1];
      ring(_c.copy(C[rings - 1]).addScaledVector(T[rings - 1], Math.sin(a) * r), T[rings - 1], Math.max(0.0001, Math.cos(a) * r), -Math.min(8, Math.tan(Math.min(1.5, a))));
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    return this;
  }
}
const _a = V(), _b = V(), _c = V(), _n = V(), _bn = V();

/** Static tube through points; radius may be a number or a function of t */
export function tube(points, radius, material, o = {}) {
  const r = typeof radius === 'function' ? radius : () => radius;
  const t = new SoftTube(material, { radius: r, ...o });
  t.update(points, o.ref);
  t.mesh.frustumCulled = true;
  t.geometry.computeBoundingSphere();
  return t.mesh;
}

/**
 * Real fur: the surface is drawn several times, each shell a little further out,
 * keeping only the strands long enough to reach it.
 */
export function fur(geometry, { color = 0xffffff, length = 0.12, layers = 12, density = 20, droop = 0.25 } = {}) {
  const m = rimmed(new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0.7 }), 0xffffff, 0.35, 2, Object.assign((sh) => {
    sh.uniforms.uFur = { value: new THREE.Vector4(length, layers, density, droop) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uFur; varying vec3 vRoot; varying float vH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoot = position; vH = float(gl_InstanceID) / (uFur.y - 1.0);
        transformed += normalize(normal + vec3(0.0, -uFur.w * vH, 0.0)) * uFur.x * vH;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uFur; varying vec3 vRoot; varying float vH;
        float furHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vH > 0.0) {
          vec3 fp = vRoot * uFur.z, fc = floor(fp);
          float strand = 0.35 + 0.65 * furHash(fc);
          vec3 fo = fract(fp) - 0.5 + (vec3(furHash(fc + 3.1), furHash(fc + 7.7), furHash(fc + 5.3)) - 0.5) * 0.4;
          if (length(fo) > 0.72 * (1.0 - vH / strand)) discard;
        }
        diffuseColor.rgb *= mix(0.7, 1.06, vH);`);
  }, { key: 'fur' }));
  const im = new THREE.InstancedMesh(geometry, m, layers);
  const id = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) im.setMatrixAt(i, id);
  im.frustumCulled = false;
  im.raycast = () => {};
  im.receiveShadow = true;
  return im;
}

/* ---------------- Lights to look at ---------------- */
export function glow(color, size, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  s.raycast = () => {};
  return s;
}
const BULBS = [0xff4b4b, 0xffc93c, 0x49c6ff, 0x62e07a, 0xff86d6];
const bulbGeo = lathe([[0, -0.13], [0.03, -0.12], [0.062, -0.08], [0.075, -0.03], [0.066, 0.03], [0.04, 0.07], [0.035, 0.08]], 16);
const sockGeo = lathe([[0.036, 0.07], [0.04, 0.075], [0.04, 0.13], [0.02, 0.14]], 12);
/** String of Christmas lights hanging between points. update(t) makes the glow travel along it. */
export function garland(points, { spacing = 0.62, sag = 0.5, size = 1, colors = BULBS } = {}) {
  const g = new THREE.Group(), bulbs = [];
  const wire = new THREE.MeshStandardMaterial({ color: 0x1f4a30, roughness: 0.7 });
  let count = 0;
  for (let s = 0; s < points.length - 1; s++) {
    const a = points[s], b = points[s + 1], len = a.distanceTo(b), at = (k) => a.clone().lerp(b, k).add(V(0, -sag * 4 * k * (1 - k), 0));
    g.add(tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.014 * size, wire, { rings: 40, sides: 5, caps: false }));
    const n = Math.round(len / spacing);
    for (let i = 0; i < n; i++) {
      const c = colors[count % colors.length];
      const b1 = new THREE.Group();
      b1.position.copy(at((i + 0.5) / n));
      b1.scale.setScalar(size * 1.25);
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1, roughness: 0.25 });
      const halo = glow(c, 0.8, 0.5);
      halo.position.set(0, -0.12, 0.05);
      const bulb = new THREE.Mesh(bulbGeo, m);
      bulb.position.y = -0.09; 
      const sock = new THREE.Mesh(sockGeo, wire);
      sock.position.y = -0.09;
      b1.add(bulb, sock, halo);
      b1.rotation.z = rand(-0.2, 0.2);
      g.add(b1);
      bulbs.push({ m, halo, i: count++ });
    }
  }
  g.traverse((o) => { o.raycast = () => {}; });
  g.userData.update = (t) => {
    for (const b of bulbs) {
      const k = 0.5 + 0.5 * Math.sin(t * 1.5 - b.i * 1.26);
      const e = k * k * (3 - 2 * k);
      b.m.emissiveIntensity = 0.25 + 1.1 * e;
      b.halo.material.opacity = 0.12 + 0.5 * e;
    }
  };
  return g;
}

/** Falling snow inside a box. Flakes have their own size, speed and flutter. */
export function snowfall(n, min, max, size = 0.14) {
  const P = new Float32Array(n * 3), S = new Float32Array(n), F = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    P[i * 3] = rand(min.x, max.x); P[i * 3 + 1] = rand(min.y, max.y); P[i * 3 + 2] = rand(min.z, max.z);
    S[i] = rand(0.4, 1.3); F[i] = rand(0, 6.28);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
  const m = new THREE.PointsMaterial({ size, map: glowTex, transparent: true, depthWrite: false, opacity: 0.95, color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('uniform float size;', 'uniform float size; attribute float aS;').replace('gl_PointSize = size;', 'gl_PointSize = size * aS;');
  };
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.raycast = () => {};
  pts.userData.update = (dt, t) => {
    const H = max.y - min.y;
    for (let i = 0; i < n; i++) {
      P[i * 3 + 1] -= dt * (0.28 + 0.38 * S[i]);
      P[i * 3] += (Math.sin(t * 0.7 + F[i]) * 0.22 + 0.06) * dt;
      if (P[i * 3 + 1] < min.y) P[i * 3 + 1] += H;
      if (P[i * 3] > max.x) P[i * 3] -= max.x - min.x;
    }
    g.attributes.position.needsUpdate = true;
  };
  return pts;
}
/** Soft contact shadow on the floor */
export function contact(w, d, opacity = 0.4) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.raycast = () => {};
  return m;
}
/** Compile the shaders of a group ahead of time so that entering a level never stutters */
export const warmUp = (group, scene, camera) => { try { renderer.compile(group, camera, scene); } catch { /* optional */ } };
