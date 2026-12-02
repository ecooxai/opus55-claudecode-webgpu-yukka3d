// Procedural anime girl in cat pajamas holding a pillow. Facing +Z, feet at y=0, units ~ meters.
import * as THREE from 'three/webgpu';
import { V, lerp, clamp, smooth, sp, profile, paramGeo, sweep, capped, noise3, rng } from './geo.js';
import { PAL, toon, mesh, faceTex, FACE_SPAN, patternTex, patternCanvas } from './materials.js';

const LINE = '#3d2d55', HLINE = '#221c55', SLINE = '#6b8aa6', WLINE = '#8fa3bf';
const HEAD = V(0, 1.452, 0.008);
const HR = { x: 0.088, y: 0.095, z: 0.092 };

export function buildCharacter() {
  const root = new THREE.Group(); root.name = 'character';
  const M = {
    skin: toon(PAL.skin, { rim: '#ffd7cf' }),
    face: toon('#ffffff', { map: faceTex(), rim: '#ffd7cf', rimK: 0.5 }),
    hair: toon('#ffffff', { vertexColors: true, rim: '#a8a4ff', rimK: 1.3 }),
    shirt: toon('#ffffff', { map: patternTex([1.2, 1.2]), rim: '#ffffff' }),
    shirtTorso: null,
    shorts: toon('#d6ecf4', { map: patternTex([2.2, 0.8]), side: THREE.DoubleSide }),
    sleeve: toon('#ffffff', { map: patternTex([1.6, 0.6]), side: THREE.DoubleSide }),
    white: toon(PAL.white, { rim: '#ffffff', rimK: 0.6 }),
    fluff: toon('#fbfbff', { rim: '#ffffff', rimK: 1.4 }),
    pink: toon(PAL.pink),
    pillow: toon('#ffffff', { rim: '#ffffff', rimK: 1.6, emissive: '#1c2230', emissiveK: 1 }),
    piping: toon('#a6b4cf'),
    haloDark: toon('#2a2c38', { params: {} }),
    haloGlow: new THREE.MeshBasicNodeMaterial({ color: '#56c8ff' }),
  };

  // ---------- HEAD ----------
  const headDeform = (x, y, z) => {
    // x,y,z on unit sphere -> head local
    let px = x * HR.x, py = y * HR.y, pz = z * HR.z;
    if (y < 0) {
      const t = -y;
      const jaw = Math.pow(t, 1.6);
      px *= 1 - 0.6 * jaw * (0.6 + 0.4 * Math.max(0, z));
      py *= 1 + 0.28 * Math.pow(t, 2) * Math.max(0.2, z);
      if (z < 0) pz *= 1 - 0.35 * t;
      else pz *= 1 - 0.1 * t;
    }
    if (z > 0) pz *= 0.94 + 0.06 * (1 - Math.abs(x));
    if (y > 0) py *= 1.0;
    return V(px, py, pz);
  };
  const headGeo = paramGeo(64, 48, (u, v, o) => {
    const th = v * Math.PI, ph = u * Math.PI * 2 - Math.PI;
    o.copy(headDeform(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th)));
  }, { wrapU: true, centerFn: (u, v, c) => c.set(0, 0, 0) });
  // planar face UVs
  { const p = headGeo.attributes.position, uv = headGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / FACE_SPAN, 0.5 + p.getY(i) / FACE_SPAN);
    uv.needsUpdate = true; }
  const head = new THREE.Group(); head.position.copy(HEAD); head.name = 'head';
  { const hm = mesh(headGeo, M.face, [LINE, 0.0016]); hm.receiveShadow = false; head.add(hm); }
  // ears (small, mostly hidden)
  for (const s of [-1, 1]) {
    const eg = new THREE.SphereGeometry(1, 16, 12); eg.scale(0.012, 0.022, 0.01);
    const e = mesh(eg, M.skin, [LINE, 0.0012]); e.position.set(s * 0.085, -0.012, -0.005); e.rotation.y = s * 0.4; head.add(e);
  }
  root.add(head);
  // neck
  root.add(mesh(sweep([V(0, 1.27, -0.012), V(0, 1.34, -0.012), V(0, 1.41, -0.012)], { segs: 8, radial: 16, width: () => 0.03 }), M.skin, [LINE, 0.0015]));

  // ---------- TORSO / SHIRT ----------
  // keys: y, halfW, halfD, zOff
  const TK = [[0.64, 0.18, 0.136, 0.012], [0.74, 0.163, 0.126, 0.008], [0.85, 0.156, 0.118, 0.004], [0.94, 0.152, 0.112, 0.0], [1.05, 0.162, 0.118, 0.008],
    [1.15, 0.168, 0.112, 0.006], [1.23, 0.168, 0.098, -0.002], [1.285, 0.14, 0.078, -0.008], [1.315, 0.085, 0.055, -0.01], [1.335, 0.042, 0.04, -0.012]];
  const SE = 2.6; // superellipse exponent
  const torsoPt = (ph, y, o, extra = 0) => {
    const [w, d, zo] = profile(TK, y);
    const s = Math.sin(ph), c = Math.cos(ph);
    o.set(sp(s, 2 / SE) * (w + extra), y, sp(c, 2 / SE) * (d + extra) + zo);
    return o;
  };
  // front surface z at (x,y)
  const frontZ = (x, y) => {
    const [w, d, zo] = profile(TK, y);
    const xs = clamp(Math.abs(x) / w, 0, 0.999);
    // invert superellipse: |s|^(2/SE)=xs -> |c| = (1-s^2)^0.5
    const s = Math.pow(xs, SE / 2), c = Math.sqrt(1 - s * s);
    return Math.pow(c, 2 / SE) * d + zo;
  };
  // shirt texture: big canvas with skin V-neck
  const shirtCanvas = (() => {
    const W = 2048, H = 1280;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const tile = patternCanvas(512, 640, PAL.shirt, 0.8, 3);
    for (let x = 0; x < W; x += 512) for (let y = 0; y < H; y += 640) g.drawImage(tile, x, y);
    return c;
  })();
  const shirtTex = new THREE.CanvasTexture(shirtCanvas); shirtTex.colorSpace = THREE.SRGBColorSpace; shirtTex.anisotropy = 8;
  M.shirtTorso = toon('#ffffff', { map: shirtTex });
  const y0 = 0.64, y1 = 1.335;
  const shirtGeo = paramGeo(72, 40, (u, v, o) => {
    const ph = u * Math.PI * 2 - Math.PI;
    const y = lerp(y0, y1, v);
    torsoPt(ph, y, o);
    // fabric folds near hem
    const fold = Math.sin(ph * 9 + 1.3) * 0.004 * smooth(0.9, 0.64, y);
    o.x += Math.sin(ph) * fold; o.z += Math.cos(ph) * fold;
  }, { wrapU: true, centerFn: (u, v, c) => c.set(0, lerp(y0, y1, v), 0) });
  // UV scaled to physical size for even pattern
  { // arc-length UVs so the pattern is not stretched
    const uv = shirtGeo.attributes.uv, p = shirtGeo.attributes.position, nu = 72;
    for (let j = 0; j <= 40; j++) {
      let acc = [0];
      for (let i = 1; i <= nu; i++) { const a = j * (nu + 1) + i, b = a - 1; acc.push(acc[i - 1] + Math.hypot(p.getX(a) - p.getX(b), p.getZ(a) - p.getZ(b))); }
      for (let i = 0; i <= nu; i++) { const k = j * (nu + 1) + i; uv.setXY(k, (acc[i] - acc[nu / 2]) / 1.0 + 0.5, (p.getY(k) - y0) * 2048 / 1280); }
    }
  }
  const shirt = mesh(shirtGeo, M.shirtTorso, [SLINE, 0.002]);
  root.add(shirt);
  { const hem = []; for (let k = 0; k <= 96; k++) { const ph = k / 96 * Math.PI * 2 - Math.PI; const q = torsoPt(ph, y0 + 0.002, V(), 0.003);
      const fold = Math.sin(ph * 9 + 1.3) * 0.004; q.x += Math.sin(ph) * fold; q.z += Math.cos(ph) * fold; hem.push(q); }
    root.add(mesh(sweep(hem, { segs: 192, radial: 6, width: () => 0.0024 }), toon('#7fa6c2'))); }
  // V-neck skin patch (chest) lying just above shirt surface
  const vGeo = paramGeo(20, 16, (u, v, o) => {
    const y = lerp(1.175, 1.33, v);
    const hw = lerp(0.004, 0.05, smooth(0, 1, v));
    const x = (u * 2 - 1) * hw;
    o.set(x, y, frontZ(x, y) + 0.0045);
  }, { flip: null, centerFn: (u, v, c) => c.set(0, lerp(1.175, 1.33, v), -0.1) });
  { const vm = mesh(vGeo, toon('#ffe2d6')); vm.receiveShadow = false; vm.castShadow = false; root.add(vm); }
  // collar lapels: projected shapes
  const projShape = (pts2d, mat, lift, outline, thick = 0.004) => {
    const shape = new THREE.Shape(pts2d.map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 24 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, frontZ(x, y) + lift + p.getZ(i)); }
    g.computeVertexNormals();
    return mesh(g, mat, outline);
  };
  const collarPts = (s) => {
    const pts = [];
    const ctrl = [[0.004, 1.17], [0.03, 1.215], [0.05, 1.26], [0.075, 1.25], [0.11, 1.255], [0.125, 1.28], [0.10, 1.315], [0.06, 1.333], [0.035, 1.33]];
    const cv = new THREE.CatmullRomCurve3(ctrl.map(c => V(c[0], c[1], 0)), true, 'centripetal');
    cv.getPoints(40).forEach(q => pts.push([q.x * s, q.y]));
    if (s < 0) pts.reverse();
    return pts;
  };
  for (const s of [-1, 1]) {
    root.add(projShape(collarPts(s), M.white, 0.004, [WLINE, 0.0012], 0.003));
    // inner blue lapel (smaller) to leave white piping edge
    const inner = collarPts(s).map(([x, y]) => [x * 0.9 + s * 0.006, (y - 1.255) * 0.86 + 1.257]);
    root.add(projShape(inner, M.shirt, 0.0085, null, 0.0015));
  }
  // back collar band
  root.add(mesh(sweep([V(-0.06, 1.315, -0.02), V(-0.05, 1.335, -0.05), V(0, 1.345, -0.065), V(0.05, 1.335, -0.05), V(0.06, 1.315, -0.02)],
    { segs: 24, radial: 10, width: () => 0.006, thick: () => 0.018 }), M.white, [WLINE, 0.0012]));
  // placket line + buttons
  const placket = [];
  for (let y = 1.17; y >= 0.65; y -= 0.02) placket.push(V(0.006, y, frontZ(0.006, y) + 0.002));
  root.add(mesh(sweep(placket, { segs: 40, radial: 6, width: () => 0.0022 }), M.white));
  const btnGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 20); btnGeo.rotateX(Math.PI / 2);
  for (const y of [1.12, 1.0, 0.88, 0.76]) {
    const b = mesh(btnGeo, M.white, [WLINE, 0.0012]); b.position.set(0.006, y, frontZ(0.006, y) + 0.004);
    const nrm = V(0, 0, 1); b.lookAt(b.position.clone().add(nrm)); root.add(b);
  }
  // chest pocket on character's left (+x)
  {
    const px0 = 0.035, px1 = 0.115, py0 = 1.02, py1 = 1.105;
    const pocket = paramGeo(12, 10, (u, v, o) => { const x = lerp(px0, px1, u), y = lerp(py0, py1, v); o.set(x, y, frontZ(x, y) + 0.003); },
      { centerFn: (u, v, c) => c.set(0.07, 1.06, -0.2) });
    root.add(mesh(pocket, M.shirt));
    const edge = [];
    [[px0, py1], [px0, py0], [px1, py0], [px1, py1]].forEach(([x, y]) => edge.push(V(x, y, frontZ(x, y) + 0.0045)));
    root.add(mesh(sweep(edge, { segs: 30, radial: 6, width: () => 0.0018 }), M.white));
    const top = [];
    for (let k = 0; k <= 6; k++) { const x = lerp(px0, px1, k / 6), y = py1 - 0.012; top.push(V(x, y, frontZ(x, y) + 0.0045)); }
    root.add(mesh(sweep(top, { segs: 12, radial: 6, width: () => 0.0018 }), M.white));
  }

  // ---------- SHORTS ----------
  const SK = [[0.57, 0.19, 0.14], [0.62, 0.18, 0.136], [0.70, 0.15, 0.112], [0.95, 0.138, 0.104]];
  const pelvis = paramGeo(56, 16, (u, v, o) => {
    const ph = u * Math.PI * 2 - Math.PI, y = lerp(0.57, 0.95, v);
    const [w, d] = profile(SK, y);
    o.set(sp(Math.sin(ph), 0.85) * w, y, sp(Math.cos(ph), 0.85) * d + 0.004);
  }, { wrapU: true, centerFn: (u, v, c) => c.set(0, lerp(0.7, 0.95, v), 0) });
  root.add(mesh(pelvis, M.shorts, [SLINE, 0.002]));

  // ---------- LEGS ----------
  const legs = [
    // character right (-x): back leg, knee slightly bent, foot planted behind on toes
    { hip: V(-0.085, 0.80, 0.0), knee: V(-0.115, 0.43, 0.035), ankle: V(-0.11, 0.115, -0.2), foot: 'back', s: -1 },
    // character left (+x): forward weight leg, crossing toward midline
    { hip: V(0.085, 0.80, 0.0), knee: V(0.03, 0.43, 0.06), ankle: V(0.0, 0.085, 0.05), foot: 'front', s: 1 },
  ];
  for (const L of legs) {
    const mid1 = L.hip.clone().lerp(L.knee, 0.5).add(V(L.s * 0.006, 0, 0.012));
    const mid2 = L.knee.clone().lerp(L.ankle, 0.42).add(V(0, 0, -0.012));
    const pts = [L.hip.clone().add(V(0, 0.06, 0)), L.hip, mid1, L.knee, mid2, L.ankle, L.ankle.clone().add(L.ankle.clone().sub(mid2).setLength(0.03))];
    const legR = capped((t) => {
      // thigh -> knee -> calf -> ankle
      return profile([[0, 0.078], [0.12, 0.074], [0.3, 0.062], [0.48, 0.044], [0.6, 0.046], [0.7, 0.042], [0.9, 0.028], [1, 0.026]], t)[0];
    }, 0, 0.05);
    root.add(mesh(sweep(pts, { segs: 48, radial: 18, width: legR }), M.skin, [LINE, 0.0018]));
    // short leg puff (bloomer) with scalloped frill
    const legDir = L.knee.clone().sub(L.hip).normalize();
    const atY = (y) => L.hip.clone().lerp(L.knee, (L.hip.y - y) / (L.hip.y - L.knee.y));
    const p0 = atY(0.73), p1 = atY(0.555);
    const puff = sweep([p0, p0.clone().lerp(p1, 0.5), p1], {
      segs: 16, radial: 32, width: (t) => lerp(0.078, 0.15, smooth(0.3, 0.8, t)),
    });
    root.add(mesh(puff, M.shorts, [SLINE, 0.002]));
    const fr0 = p1.clone().addScaledVector(legDir, -0.012), fr1 = p1.clone().addScaledVector(legDir, 0.035);
    const frill = sweep([fr0, fr0.clone().lerp(fr1, 0.5), fr1], {
      segs: 8, radial: 64, width: (t) => lerp(0.125, 0.15, t),
      endOffset: (o, u, v, P, N, B) => { if (v > 0.99) o.addScaledVector(legDir, -Math.abs(Math.sin(u * Math.PI * 10)) * 0.018 + 0.006); },
    });
    root.add(mesh(frill, M.shorts, [WLINE, 0.0015]));
    // white edge piping following scallops
    const ring = [];
    const fP = frill.userData.P[8], fN = frill.userData.N[8], fB = frill.userData.B[8];
    for (let k = 0; k <= 80; k++) {
      const a = k / 80 * Math.PI * 2;
      const q = fP.clone().addScaledVector(fN, Math.cos(a) * 0.1505).addScaledVector(fB, Math.sin(a) * 0.1505)
        .addScaledVector(legDir, -Math.abs(Math.sin(k / 80 * Math.PI * 10)) * 0.018 + 0.006);
      ring.push(q);
    }
    root.add(mesh(sweep(ring, { segs: 160, radial: 5, width: () => 0.0022 }), M.white));
    // slipper
    root.add(buildSlipper(L, M));
  }

  // ---------- ARMS ----------
  const arms = [
    // character right (-x): raised, hand at side of head
    { sh: V(-0.15, 1.255, -0.01), el: V(-0.29, 1.215, 0.09), wr: V(-0.205, 1.4, 0.065), s: -1, pose: 'raised' },
    // character left (+x): hanging down holding pillow
    { sh: V(0.15, 1.255, -0.01), el: V(0.215, 0.91, -0.035), wr: V(0.24, 0.575, 0.03), s: 1, pose: 'grip' },
  ];
  for (const A of arms) {
    const m1 = A.sh.clone().lerp(A.el, 0.5), m2 = A.el.clone().lerp(A.wr, 0.5);
    const pts = [A.sh.clone().add(A.sh.clone().sub(A.el).setLength(0.03)), A.sh, m1, A.el, m2, A.wr, A.wr.clone().add(A.wr.clone().sub(A.el).setLength(0.025))];
    const armR = capped(t => profile([[0, 0.044], [0.2, 0.038], [0.45, 0.031], [0.55, 0.031], [0.7, 0.029], [0.92, 0.021], [1, 0.02]], t)[0], 0.05, 0.05);
    root.add(mesh(sweep(pts, { segs: 40, radial: 16, width: armR }), M.skin, [LINE, 0.0016]));
    // puffy sleeve with scalloped hem
    const dir = A.el.clone().sub(A.sh).normalize();
    const s0 = A.sh.clone().addScaledVector(dir, -0.04).add(V(-A.s * 0.03, 0.01, 0)), s1 = A.sh.clone().addScaledVector(dir, 0.13);
    const SC = 7;
    const sleeve = sweep([s0, s0.clone().lerp(s1, 0.5), s1], {
      segs: 16, radial: 56, width: (t) => lerp(0.062, 0.072, Math.sin(clamp(t * 1.2) * Math.PI * 0.6)),
      endOffset: (o, u, v) => { if (v > 0.99) o.addScaledVector(dir, -Math.abs(Math.sin(u * Math.PI * SC)) * 0.02); },
    });
    root.add(mesh(sleeve, M.sleeve, [SLINE, 0.0018]));
    const sP = sleeve.userData.P[16], sN = sleeve.userData.N[16], sB = sleeve.userData.B[16];
    const ring = [];
    for (let k = 0; k <= 84; k++) {
      const a = k / 84 * Math.PI * 2;
      ring.push(sP.clone().addScaledVector(sN, Math.cos(a) * 0.0725).addScaledVector(sB, Math.sin(a) * 0.0725).addScaledVector(dir, -Math.abs(Math.sin(k / 84 * Math.PI * SC)) * 0.02));
    }
    root.add(mesh(sweep(ring, { segs: 168, radial: 5, width: () => 0.0022 }), M.white));
    root.add(buildHand(A, M));
  }

  // ---------- HAIR ----------
  root.add(buildHair(M));
  // ---------- HEADBAND + BOW ----------
  root.add(buildHeadband(M));
  // ---------- HALO ----------
  const halo = new THREE.Group(); halo.name = 'halo';
  const ringGeo = new THREE.TorusGeometry(0.2, 0.006, 12, 128);
  halo.add(mesh(ringGeo, M.haloDark));
  const glowGeo = new THREE.TorusGeometry(0.2, 0.0068, 8, 160, Math.PI * 1.3);
  const glow = new THREE.Mesh(glowGeo, M.haloGlow); glow.position.z = -0.003; glow.rotation.z = 2.4; halo.add(glow);
  halo.position.set(0.0, 1.70, -0.01); halo.rotation.set(Math.PI / 2 - 0.12, 0, -0.04);
  root.add(halo);

  // ---------- PILLOW ----------
  root.add(buildPillow(M, arms[1]));
  return { root, halo, head };
}

// ----------------------------------------------------------------------------
function buildHand(A, M) {
  const g = new THREE.Group();
  const s = A.s;
  const fingers = [];
  // local frame: wrist at origin, +Y fingers, +Z back of hand, +X towards thumb side for right hand (mirrored with s)
  const palm = new THREE.SphereGeometry(1, 20, 16); palm.scale(0.034, 0.042, 0.014); palm.translate(0, 0.036, 0);
  g.add(mesh(palm, M.skin, [LINE, 0.0012]));
  const curl = A.pose === 'grip' ? [0.9, 1.1, 0.8] : [0.25, 0.35, 0.25];
  const spread = A.pose === 'grip' ? 0.05 : 0.18;
  const fx = [-0.022, -0.0075, 0.0075, 0.021], fl = [0.042, 0.05, 0.048, 0.038];
  for (let i = 0; i < 4; i++) {
    const pts = []; let p = V(fx[i] * -s, 0.07, 0.002); let ang = 0; const yaw = (i - 1.5) * spread * -s;
    pts.push(p.clone().add(V(0, -0.012, 0)));
    pts.push(p.clone());
    const seg = [fl[i] * 0.42, fl[i] * 0.33, fl[i] * 0.25];
    for (let k = 0; k < 3; k++) {
      ang += curl[k] * (A.pose === 'raised' ? (0.7 + i * 0.25) : 1);
      p = p.clone().add(V(Math.sin(yaw) * seg[k], Math.cos(ang) * Math.cos(yaw) * seg[k], -Math.sin(ang) * seg[k]));
      pts.push(p);
    }
    const r = capped(t => lerp(0.0078, 0.0062, t), 0, 0.12);
    g.add(mesh(sweep(pts, { segs: 16, radial: 10, width: r }), M.skin, [LINE, 0.0011]));
  }
  // thumb
  const tb = A.pose === 'grip'
    ? [V(-0.02 * s, 0.02, -0.006), V(-0.035 * s, 0.04, -0.016), V(-0.032 * s, 0.062, -0.028), V(-0.022 * s, 0.075, -0.034)]
    : [V(-0.02 * s, 0.02, -0.006), V(-0.038 * s, 0.04, -0.012), V(-0.045 * s, 0.062, -0.016), V(-0.046 * s, 0.08, -0.016)];
  g.add(mesh(sweep(tb, { segs: 14, radial: 10, width: capped(t => lerp(0.0095, 0.0068, t), 0, 0.12) }), M.skin, [LINE, 0.0011]));
  // orient: up = direction from elbow to wrist (continued), back of hand facing
  const up = A.wr.clone().sub(A.el).normalize();
  let back;
  if (A.pose === 'raised') { up.lerp(V(0.25, 1, -0.2), 0.5).normalize(); back = V(-0.85, 0.0, 0.55).normalize(); }
  else { back = V(1, 0, 0.25).normalize(); }
  const X = V().crossVectors(up, back).normalize(); const Z = V().crossVectors(X, up).normalize();
  const m = new THREE.Matrix4().makeBasis(X, up, Z);
  g.quaternion.setFromRotationMatrix(m);
  g.position.copy(A.wr).addScaledVector(up, -0.008);
  return g;
}

function buildSlipper(L, M) {
  const g = new THREE.Group();
  const fur = (o, x, y, z, k) => { const n = noise3(x * 9, y * 9, z * 9) * 0.5 + noise3(x * 31, y * 31, z * 31) * 0.5; return n * k; };
  const geo = paramGeo(48, 32, (u, v, o) => {
    const th = v * Math.PI, ph = u * Math.PI * 2 - Math.PI;
    let x = Math.sin(ph) * Math.sin(th), y = Math.cos(th), z = Math.cos(ph) * Math.sin(th);
    // shape: rounded fluffy shoe
    let px = x * 0.052, py = y * 0.04, pz = z * 0.105;
    if (y < -0.3) py = -0.04 * (0.3 + 0.7 * Math.pow(-y, 3)); // flatter sole
    const f = 1 + fur(o, x, y, z, 0.12) * (y > -0.5 ? 1 : 0.2);
    o.set(px * f, py * f + 0.035, pz * f + 0.03);
  }, { wrapU: true, centerFn: (u, v, c) => c.set(0, 0.035, 0.03) });
  const shoe = mesh(geo, M.fluff, [WLINE, 0.0016]);
  g.add(shoe);
  // ankle opening ring (darker)
  // bow on top
  const bow = new THREE.Group();
  for (const s of [-1, 1]) {
    const lg = new THREE.SphereGeometry(1, 12, 10); lg.scale(0.016, 0.009, 0.006);
    const l = mesh(lg, M.pink, [LINE, 0.001]); l.position.set(s * 0.014, 0, 0); l.rotation.z = s * 0.25; bow.add(l);
  }
  const k = mesh(new THREE.SphereGeometry(0.006, 10, 8), M.pink, [LINE, 0.001]); bow.add(k);
  bow.position.set(0, 0.078, 0.085); bow.rotation.x = -0.5; g.add(bow);
  // place under ankle
  if (L.foot === 'front') { g.position.set(L.ankle.x, 0.0, L.ankle.z - 0.03); g.rotation.y = -0.08; }
  else { g.position.set(L.ankle.x, 0.0, L.ankle.z - 0.03); g.rotation.set(0.55, 0.12, 0); g.position.y = 0.035; g.position.z -= 0.0; }
  return g;
}

// ----------------------------------------------------------------------------
function hairColorsFor(geo, tipFade = 0.6, base = 0) {
  const c0 = new THREE.Color('#201c4c'), c1 = new THREE.Color('#38366f'), c2 = new THREE.Color('#5f5ea0');
  const n = geo.attributes.position.count, cols = new Float32Array(n * 3), uv = geo.attributes.uv;
  const nr = geo.attributes.normal;
  for (let i = 0; i < n; i++) {
    const v = uv.getY(i);
    const c = c0.clone().lerp(c1, smooth(0, 0.35, v)).lerp(c2, smooth(0.5, 1.0, v) * tipFade);
    // darker on underside (inner) facing
    const inward = uv.getX(i); const under = Math.cos(inward * Math.PI * 2);
    c.multiplyScalar(under < -0.2 ? 0.82 : 1);
    c.multiplyScalar(1 + base);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function buildHair(M) {
  const g = new THREE.Group(); g.name = 'hair';
  const C = HEAD;
  const R = { x: HR.x + 0.012, y: HR.y + 0.012, z: HR.z + 0.012 };
  const onHead = (az, pol, extra = 0) => V(C.x + Math.sin(az) * Math.sin(pol) * (R.x + extra), C.y + Math.cos(pol) * (R.y + extra), C.z + Math.cos(az) * Math.sin(pol) * (R.z + extra));
  const out = (p) => p.clone().sub(C).normalize();
  // --- cap
  const cap = paramGeo(64, 32, (u, v, o) => {
    const az = u * Math.PI * 2 - Math.PI;
    const front = Math.max(0, Math.cos(az));
    const polMax = lerp(Math.PI * 0.82, Math.PI * 0.36, Math.pow(front, 0.7));
    const pol = v * polMax;
    o.copy(onHead(az, pol, -0.002 + 0.004 * Math.sin(az * 14) * v));
    o.y += -0.002;
  }, { wrapU: true, centerFn: (u, v, c) => c.copy(C) });
  hairColorsFor(cap, 0.2);
  // angel-ring highlight band
  { const col = cap.attributes.color, uv = cap.attributes.uv;
    for (let i = 0; i < col.count; i++) { const v = uv.getY(i), u = uv.getX(i); const band = smooth(0.25, 0.32, v) * smooth(0.45, 0.38, v);
      const n = 0.5 + 0.5 * Math.sin(u * 140); const k = band * (0.55 + 0.45 * n) * 0.55;
      col.setXYZ(i, lerp(col.getX(i), 0.62, k), lerp(col.getY(i), 0.6, k), lerp(col.getZ(i), 0.95, k)); } }
  g.add(mesh(cap, M.hair, [HLINE, 0.0016]));

  const strand = (pts, w0, opt = {}) => {
    const t0 = opt.thick ?? 0.006;
    const wf = (t) => w0 * Math.pow(1 - t, opt.taper ?? 0.7) * (t < 0.08 ? lerp(0.7, 1, t / 0.08) : 1) * (t > 0.9 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.9) / 0.1, 2))) * 0.8 + 0.2 : 1) + 0.0006;
    const geo = sweep(pts, {
      segs: opt.segs ?? 40, radial: 10, width: wf, thick: (t) => Math.max(0.0012, t0 * (1 - t * 0.7)),
      refFn: opt.ref || ((p) => out(p)),
      shape: (a) => [1, 1 + 0.25 * Math.cos(a)],
    });
    hairColorsFor(geo, opt.tip ?? 0.6, opt.bright ?? 0);
    const m = mesh(geo, M.hair, [HLINE, opt.ow ?? 0.0014]);
    g.add(m); return m;
  };
  const r = rng(42);
  // --- bangs: from crown over forehead
  const bangs = [
    // az, endY (relative head center), width, tipX
    [-0.95, -0.03, 0.03, -0.012], [-0.7, -0.01, 0.034, -0.01], [-0.45, 0.0, 0.034, -0.012], [-0.25, -0.005, 0.03, 0.0],
    [-0.08, -0.04, 0.026, 0.01], [0.06, -0.055, 0.02, 0.006], [0.2, -0.01, 0.032, 0.012], [0.42, 0.005, 0.034, 0.014],
    [0.65, -0.01, 0.034, 0.014], [0.9, -0.035, 0.03, 0.012],
  ];
  for (const [az, ey, w, tx] of bangs) {
    const pts = [];
    const root = onHead(az * 0.3, 0.12, 0.0);
    pts.push(root);
    for (let k = 1; k <= 5; k++) pts.push(onHead(az * (0.3 + k * 0.14), 0.12 + k * 0.2, 0.003 + k * 0.001));
    const last = pts[pts.length - 1];
    const fwd = out(last).multiplyScalar(0.006);
    const tip = V(last.x + tx, C.y + ey, last.z + 0.004).add(fwd);
    pts.push(last.clone().lerp(tip, 0.5).add(fwd)); pts.push(tip);
    strand(pts, w, { thick: 0.007, taper: 0.9, tip: 0.5 });
  }
  // long strand between the eyes
  strand([onHead(0.05, 0.15), onHead(0.08, 0.55, 0.004), onHead(0.1, 1.0, 0.006), V(C.x + 0.003, C.y + 0.0, C.z + R.z + 0.008), V(C.x - 0.003, C.y - 0.045, C.z + R.z + 0.0)], 0.018, { thick: 0.005, taper: 1.1 });
  // --- side locks framing face
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const az = s * (1.05 + k * 0.22);
      const p0 = onHead(az, 0.35), p1 = onHead(az, 1.0, 0.004), p2 = onHead(az, 1.55, 0.008 + k * 0.004);
      const p3 = V(C.x + s * (0.09 + k * 0.012), C.y - 0.12, C.z + 0.035 - k * 0.02);
      const p4 = V(C.x + s * (0.1 + k * 0.016), C.y - 0.22 - k * 0.02, C.z + 0.03 - k * 0.025);
      const p5 = V(C.x + s * (0.11 + k * 0.02), C.y - 0.32 - k * 0.04, C.z + 0.04 - k * 0.03);
      strand([p0, p1, p2, p3, p4, p5], 0.036 - k * 0.003, { thick: 0.007, taper: 0.6 });
    }
  }
  // --- long back hair: two layers
  for (let layer = 0; layer < 2; layer++) {
    const N = layer ? 13 : 16;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const az = lerp(1.55, Math.PI * 2 - 1.55, f) + (r() - 0.5) * 0.08; // around back
      const side = Math.sin(az); // + for char left (+x)
      const backness = -Math.cos(az);
      const pol0 = 0.45 + r() * 0.2;
      const p0 = onHead(az, pol0, -0.004), p1 = onHead(az, 1.2, 0.006 + layer * 0.006), p2 = onHead(az, 1.75, 0.014 + layer * 0.01);
      const len = 0.62 + r() * 0.14 - layer * 0.06 - (1 - backness) * 0.05;
      const flow = side > 0 ? 0.11 * side : 0.03 * side; // wind flows to +x (image right)
      const spreadOut = 0.04 + layer * 0.02;
      const dir = V(side, 0, -backness).normalize();
      const pts = [p0, p1, p2];
      for (let k = 1; k <= 5; k++) {
        const t = k / 5;
        const base = p2.clone();
        base.y -= len * t;
        base.addScaledVector(dir, spreadOut * Math.sin(t * Math.PI * 0.5) + 0.03 * t);
        base.x += flow * t * t + Math.sin(t * 5 + i) * 0.008;
        base.z -= 0.035 * t * backness + (side > 0 ? 0.02 : 0) * t;
        // keep hair outside shoulders/torso
        if (Math.abs(side) > 0.6) { base.z = Math.min(base.z, -0.04 + 0.03 * (1 - t)); base.x += side * 0.06 * Math.min(1, t * 2.5); }
        else { base.z = Math.min(base.z, -0.15 - 0.03 * t); }
        pts.push(base);
      }
      strand(pts, (layer ? 0.085 : 0.095) + r() * 0.015, { thick: 0.012, taper: 0.45, segs: 56, tip: 0.85, bright: layer ? 0.06 : 0 });
    }
  }
  // --- front-shoulder long locks (falling over chest), char right side behind raised hand
  for (const s of [-1]) {
    for (let k = 0; k < 2; k++) {
      const az = s * (1.35 + k * 0.15);
      const p0 = onHead(az, 0.5), p1 = onHead(az, 1.3, 0.01), p2 = onHead(az, 1.8, 0.02);
      const pts = [p0, p1, p2];
      for (let j = 1; j <= 4; j++) {
        const t = j / 4;
        pts.push(V(C.x + s * (0.115 + 0.05 * t + k * 0.02) + (s > 0 ? 0.05 * t * t : 0), C.y - 0.15 - 0.42 * t, 0.0 - 0.02 * k - 0.01 * t + 0.03 * (1 - t)));
      }
      strand(pts, 0.05, { thick: 0.009, taper: 0.55, segs: 48 });
    }
  }
  // --- ahoge
  strand([onHead(-0.25, 0.05, 0.0), onHead(-0.3, 0.02, 0.03), V(C.x - 0.05, C.y + R.y + 0.05, C.z + 0.01), V(C.x - 0.075, C.y + R.y + 0.035, C.z + 0.02)], 0.009, { thick: 0.003, taper: 1.0, ref: () => V(0, 0, 1) });
  strand([onHead(-0.1, 0.05, 0.0), V(C.x - 0.02, C.y + R.y + 0.045, C.z - 0.0), V(C.x - 0.045, C.y + R.y + 0.06, C.z + 0.005)], 0.007, { thick: 0.003, taper: 1.0, ref: () => V(0, 0, 1) });
  return g;
}

function buildHeadband(M) {
  const g = new THREE.Group(); g.name = 'headband';
  const C = HEAD;
  const pts = [];
  for (let k = 0; k <= 24; k++) {
    const a = lerp(-2.05, 2.05, k / 24); // -x .. +x over the top, down to the ears
    const tilt = 0.12; // lean forward slightly
    const ry = HR.y + 0.03, rx = HR.x + 0.03;
    const y = Math.cos(a) * ry, x = Math.sin(a) * rx;
    pts.push(V(C.x + x, C.y + y * Math.cos(tilt) - 0.006, C.z + 0.022 + y * Math.sin(tilt) * 0.6 + 0.012 * Math.cos(a)));
  }
  const geo = sweep(pts, { segs: 96, radial: 20, width: (t) => 0.02 * (0.75 + 0.25 * Math.sin(t * Math.PI)), thick: () => 0.017 });
  // fluffy towel displacement
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = noise3(x * 40, y * 40, z * 40) * 0.0018 + noise3(x * 90, y * 90, z * 90) * 0.0004;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, M.fluff, [WLINE, 0.0016]));
  // bow at upper char-left (+x)
  const bow = new THREE.Group();
  const loopGeo = (s) => {
    const lp = [];
    for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2; lp.push(V(s * (0.03 + 0.03 * Math.cos(a - Math.PI)) * 1.0, 0.022 * Math.sin(a) + s * 0.012 * (1 - Math.cos(a)) * 0.4, 0.004 * Math.sin(a * 2))); }
    return sweep(lp, { segs: 60, radial: 12, width: () => 0.0125, thick: () => 0.0045, refFn: () => V(0, 0, 1) });
  };
  for (const s of [-1, 1]) {
    const lg = paramGeo(32, 20, (u, v, o) => {
      const th = v * Math.PI, ph = u * Math.PI * 2;
      let x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
      const tx = (x + 1) * 0.5; // 0 at knot, 1 at outer
      const w = 0.012 + 0.016 * Math.sin(tx * Math.PI * 0.85);
      o.set(s * tx * 0.05, y * w * 1.1 + s * 0.006 * tx, z * 0.008 * (0.6 + tx) + noise3(x * 5, y * 5, z * 5) * 0.0015);
    }, { wrapU: true, centerFn: (u, v, c) => c.set(s * 0.025, 0, 0) });
    bow.add(mesh(lg, M.fluff, [WLINE, 0.0013]));
  }
  const knot = new THREE.SphereGeometry(1, 16, 12); knot.scale(0.014, 0.015, 0.011);
  bow.add(mesh(knot, M.fluff, [WLINE, 0.0013]));
  for (const s of [-1, 1]) {
    const tail = sweep([V(0, 0, 0), V(s * 0.012, -0.018, 0.003), V(s * 0.022, -0.035, 0.0)], { segs: 12, radial: 10, width: (t) => 0.009 + t * 0.004, thick: () => 0.0035, refFn: () => V(0, 0, 1) });
    bow.add(mesh(tail, M.fluff, [WLINE, 0.0012]));
  }
  const bp = pts[15];
  bow.position.copy(bp).add(V(0.006, 0.02, 0.012));
  bow.rotation.set(-0.35, 0.25, -0.6);
  g.add(bow);
  return g;
}

function buildPillow(M, arm) {
  const g = new THREE.Group(); g.name = 'pillow';
  const a = 0.262, b = 0.19, c = 0.115;
  const e1 = 0.95, e2 = 0.3;
  const ptAt = (th, ph, o) => {
    const ct = Math.cos(th), st = Math.sin(th);
    let x = a * sp(ct, e1) * sp(Math.cos(ph), e2);
    let y = b * sp(ct, e1) * sp(Math.sin(ph), e2);
    let z = c * sp(st, e1 * 0.7);
    // corner "ears": pull corners outward a bit
    const corner = Math.pow(Math.abs(Math.sin(2 * ph)), 6) * Math.pow(Math.abs(ct), 2);
    x *= 1 + 0.06 * corner; y *= 1 + 0.06 * corner; z *= 1 - 0.55 * Math.pow(Math.abs(Math.sin(2 * ph)), 3) * Math.pow(Math.abs(ct), 3);
    // wrinkles from held corner (+a,+b)
    const dx = x - a, dy = y - b, dist = Math.hypot(dx, dy);
    z *= 1 - 0.45 * Math.exp(-dist * 9);
    z += Math.sign(st) * 0.006 * Math.sin(Math.atan2(dy, dx) * 9) * Math.exp(-dist * 5) * Math.abs(st);
    z += Math.sign(st) * 0.004 * Math.sin(x * 30 + y * 20) * Math.abs(st);
    return o.set(x, y, z);
  };
  const geo = paramGeo(96, 48, (u, v, o) => ptAt(lerp(-Math.PI / 2, Math.PI / 2, v), u * Math.PI * 2 - Math.PI, o), { wrapU: true, centerFn: (u, v, cc) => cc.set(0, 0, 0) });
  g.add(mesh(geo, M.pillow, [WLINE, 0.002]));
  const seam = [];
  for (let k = 0; k <= 200; k++) seam.push(ptAt(0, k / 200 * Math.PI * 2 - Math.PI, V()));
  g.add(mesh(sweep(seam, { segs: 400, radial: 6, width: () => 0.0032 }), M.piping));
  // place: held corner near left hand grip, hanging diagonally down-left behind legs
  const hold = arm.wr.clone().add(V(0.0, -0.075, -0.01));
  const ang = Math.atan2(-0.9, -0.43); // direction from corner to center (down, slightly left)
  const cornerDir = Math.atan2(b, a);
  g.rotation.set(0.42, 0.32, 0);
  g.rotateZ(ang - (cornerDir + Math.PI));
  g.updateMatrixWorld();
  const cornerWorld = V(a * 0.98, b * 0.98, 0).applyQuaternion(g.quaternion);
  g.position.copy(hold).sub(cornerWorld).add(V(-0.01, 0, -0.1));
  return g;
}
