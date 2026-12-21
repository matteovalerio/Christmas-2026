import * as THREE from 'three';

/*
 * A tiny sculpting kit. Characters are described as signed distance fields (spheres, ellipsoids and
 * tapered capsules melted together with smooth unions) and meshed once at load time with "surface nets".
 * The result is one continuous, organic skin instead of a pile of intersecting primitives.
 */
const { sqrt, abs, min, max } = Math;

export const sphere = (x, y, z, cx, cy, cz, r) => {
  const a = x - cx, b = y - cy, c = z - cz;
  return sqrt(a * a + b * b + c * c) - r;
};
export const ellipsoid = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = x - cx, b = y - cy, c = z - cz;
  const ax = a / rx, by = b / ry, cz1 = c / rz;
  const k0 = sqrt(ax * ax + by * by + cz1 * cz1);
  if (k0 < 1e-6) return -min(rx, ry, rz);
  const k1x = ax / rx, k1y = by / ry, k1z = cz1 / rz;
  return (k0 * (k0 - 1)) / sqrt(k1x * k1x + k1y * k1y + k1z * k1z);
};
/** capsule from a to b whose radius goes from r1 to r2 */
export const capsule = (x, y, z, ax, ay, az, bx, by, bz, r1, r2 = r1) => {
  const px = x - ax, py = y - ay, pz = z - az;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = min(1, max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  const a = px - dx * h, b = py - dy * h, c = pz - dz * h;
  return sqrt(a * a + b * b + c * c) - (r1 + (r2 - r1) * h);
};
/** smooth union / subtraction: k is the size of the blend */
export const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export function gradient(f, x, y, z, out, e = 0.004) {
  const gx = f(x + e, y, z) - f(x - e, y, z);
  const gy = f(x, y + e, z) - f(x, y - e, z);
  const gz = f(x, y, z + e) - f(x, y, z - e);
  const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
  return out.set(gx / l, gy / l, gz / l);
}

/** z of the surface seen from the front at (x, y), or null */
export function frontZ(f, x, y, from = 3, to = -1) {
  let z = from;
  for (let i = 0; i < 64; i++) {
    const d = f(x, y, z);
    if (d < 0.0015) return z;
    z -= d * 0.85;
    if (z < to) return null;
  }
  return z;
}

/**
 * Mesh the zero level of f.
 * box: [minX, minY, minZ, maxX, maxY, maxZ], cell: grid step.
 * color(x, y, z, nx, ny, nz, THREE.Color) optionally paints the vertices.
 */
export function sculpt(f, box, cell, { color = null, uvScale = 1 } = {}) {
  const [x0, y0, z0, x1, y1, z1] = box;
  const nx = Math.ceil((x1 - x0) / cell) + 1;
  const ny = Math.ceil((y1 - y0) / cell) + 1;
  const nz = Math.ceil((z1 - z0) / cell) + 1;
  const nxy = nx * ny;
  const D = new Float32Array(nxy * nz).fill(NaN);
  // evaluate only the blocks close to the surface
  const B = 5, reach = B * cell * 0.87 * 1.35;
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const d = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell);
    const near = abs(d) < reach;
    const ie = min(i + B, nx - 1), je = min(j + B, ny - 1), ke = min(k + B, nz - 1);
    for (let c = k; c <= ke; c++) for (let b = j; b <= je; b++) {
      let o = i + b * nx + c * nxy;
      for (let a = i; a <= ie; a++, o++) {
        if (near) { if (!(abs(D[o]) < 1e3)) D[o] = f(x0 + a * cell, y0 + b * cell, z0 + c * cell); }
        else if (D[o] !== D[o]) D[o] = d > 0 ? 1e4 : -1e4;
      }
    }
  }
  const index = new Int32Array(nxy * nz).fill(-1);
  const pos = [], tri = [];
  const corner = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * nx + k * nxy;
    let mask = 0;
    for (let c = 0; c < 8; c++) if (D[o + corner[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const da = D[o + corner[a]], db = D[o + corner[b]];
      const t = da / (da - db);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t);
      sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t);
      sz += (a >> 2) + (((b >> 2) - (a >> 2)) * t);
      n++;
    }
    index[o] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * nx + k * nxy;
    const s = D[o] < 0;
    if (s !== D[o + 1] < 0) quad(index[o - nx - nxy], index[o - nxy], index[o], index[o - nx], !s);
    if (s !== D[o + nx] < 0) quad(index[o - 1 - nxy], index[o - 1], index[o], index[o - nxy], !s);
    if (s !== D[o + nxy] < 0) quad(index[o - 1 - nx], index[o - nx], index[o], index[o - 1], !s);
  }
  const count = pos.length / 3;
  const P = new Float32Array(pos), Nn = new Float32Array(count * 3), UV = new Float32Array(count * 2);
  const C = color ? new Float32Array(count * 3) : null;
  const n = new THREE.Vector3(), col = new THREE.Color();
  for (let v = 0; v < count; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    gradient(f, x, y, z, n);
    const d = max(-cell * 0.5, min(cell * 0.5, f(x, y, z)));   // pull the vertex exactly on the surface
    x -= n.x * d; y -= n.y * d; z -= n.z * d;
    gradient(f, x, y, z, n, cell * 0.35);
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
    Nn[v * 3] = n.x; Nn[v * 3 + 1] = n.y; Nn[v * 3 + 2] = n.z;
    UV[v * 2] = Math.atan2(x, z) * uvScale;
    UV[v * 2 + 1] = y * uvScale;
    if (C) { color(x, y, z, n.x, n.y, n.z, col); C[v * 3] = col.r; C[v * 3 + 1] = col.g; C[v * 3 + 2] = col.b; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(count > 65535 ? new THREE.BufferAttribute(new Uint32Array(tri), 1) : new THREE.BufferAttribute(new Uint16Array(tri), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
