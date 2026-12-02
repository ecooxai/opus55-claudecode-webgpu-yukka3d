// Procedural geometry helpers (all geometry is generated from math, no external assets)
import * as THREE from 'three/webgpu';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { V };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e); // signed power

// interpolate keyed profile [[k, ...vals], ...] at k (smooth cubic between keys)
export function profile(keys, k) {
  if (k <= keys[0][0]) return keys[0].slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (k <= b[0]) {
      let t = (k - a[0]) / (b[0] - a[0]);
      t = t * t * (3 - 2 * t);
      return a.slice(1).map((v, j) => lerp(v, b[j + 1], t));
    }
  }
  return keys[keys.length - 1].slice(1);
}

/**
 * Parametric grid geometry. f(u,v,out) fills out (Vector3). u wraps if wrapU.
 * Normals computed from the mesh, seam + pole normals averaged. Orientation auto-fixed
 * using centerFn(u,v) (point that should lie "inside").
 */
export function paramGeo(nu, nv, f, opt = {}) {
  const { wrapU = false, centerFn = null, uvScale = [1, 1], flip = null } = opt;
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const p = V();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, k = j * (nu + 1) + i;
    f(u, v, p);
    pos.set([p.x, p.y, p.z], k * 3);
    uv.set([u * uvScale[0], v * uvScale[1]], k * 2);
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal.array;
  // decide orientation
  let doFlip = flip;
  if (doFlip === null) {
    let s = 0; const c = V(), q = V(), nn = V();
    let cen = null;
    if (!centerFn) { cen = V(); for (let k = 0; k < pos.length; k += 3) cen.add(V(pos[k], pos[k + 1], pos[k + 2])); cen.multiplyScalar(3 / pos.length); }
    for (let j = 1; j < nv; j += 2) for (let i = 0; i <= nu; i += 2) {
      const k = j * (nu + 1) + i;
      if (centerFn) centerFn(i / nu, j / nv, c); else c.copy(cen);
      q.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]).sub(c);
      nn.set(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]);
      s += q.dot(nn);
    }
    doFlip = s < 0;
  }
  if (doFlip) {
    for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
    g.setIndex(idx); g.computeVertexNormals();
  }
  const nr = g.attributes.normal.array;
  const avg = (ks) => {
    const a = V();
    ks.forEach(k => a.add(V(nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2])));
    a.normalize();
    ks.forEach(k => { nr[k * 3] = a.x; nr[k * 3 + 1] = a.y; nr[k * 3 + 2] = a.z; });
  };
  if (wrapU) for (let j = 0; j <= nv; j++) avg([j * (nu + 1), j * (nu + 1) + nu]);
  // poles: rows collapsed to a point
  for (const j of [0, nv]) {
    const k0 = j * (nu + 1), k1 = k0 + Math.floor(nu / 2);
    const d = Math.hypot(pos[k0 * 3] - pos[k1 * 3], pos[k0 * 3 + 1] - pos[k1 * 3 + 1], pos[k0 * 3 + 2] - pos[k1 * 3 + 2]);
    if (d < 1e-5) avg([...Array(nu + 1).keys()].map(i => k0 + i));
  }
  g.attributes.normal.needsUpdate = true;
  return g;
}

/**
 * Sweep an elliptical (or custom) cross-section along a smooth curve.
 * width(t), thick(t): half sizes. refFn(P,t) gives the direction the "thickness" axis faces.
 * shape(a,t) -> [cx, cy] optional custom cross-section multiplier.
 */
export function sweep(points, opt = {}) {
  const { segs = 40, radial = 12, width = () => 0.02, thick = null, refFn = null, shape = null, endOffset = null } = opt;
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const frames = refFn ? null : curve.computeFrenetFrames(segs, false);
  const P = [], N = [], B = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t), T = curve.getTangentAt(t);
    let n;
    if (refFn) { n = refFn(p, t).clone(); n.sub(T.clone().multiplyScalar(n.dot(T))).normalize(); }
    else n = frames.normals[i].clone();
    const b = V().crossVectors(T, n).normalize();
    P.push(p); N.push(n); B.push(b);
  }
  const th = thick || width;
  const g = paramGeo(radial, segs, (u, v, out) => {
    const i = Math.round(v * segs), a = u * Math.PI * 2;
    let cx = Math.cos(a), cy = Math.sin(a);
    if (shape) { const s = shape(a, v); cx *= s[0]; cy *= s[1]; }
    out.copy(P[i]).addScaledVector(N[i], cx * th(v, a)).addScaledVector(B[i], cy * width(v, a));
    if (endOffset) endOffset(out, u, v, P[i], N[i], B[i]);
  }, { wrapU: true, centerFn: (u, v, c) => c.copy(P[Math.round(v * segs)]) });
  g.userData.curve = curve; g.userData.P = P; g.userData.N = N; g.userData.B = B;
  return g;
}

// tube radius helper with rounded caps at both ends
export function capped(rFn, cap0 = 0.04, cap1 = 0.04) {
  return (t) => {
    let r = rFn(t);
    if (cap0 > 0 && t < cap0) r *= Math.sqrt(Math.max(0, 1 - Math.pow(1 - t / cap0, 2)));
    if (cap1 > 0 && t > 1 - cap1) r *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 1 + cap1) / cap1, 2)));
    return Math.max(r, 1e-4);
  };
}

// simple value noise (deterministic)
export function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
export function noise3(x, y, z) {
  return Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 0.5
    + Math.sin(x * 33.1 - y * 17.7 + z * 21.3) * 0.3 + Math.sin(-x * 51.7 + y * 43.1 + z * 63.9) * 0.2;
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
