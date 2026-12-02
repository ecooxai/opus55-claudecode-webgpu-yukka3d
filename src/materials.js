// Toon materials, outlines and canvas-painted textures (all generated at runtime)
import * as THREE from 'three/webgpu';
import { positionLocal, normalLocal, normalView, positionViewDirection, dot, float, pow, color, vec3, mix, uniform } from 'three/tsl';

export const PAL = {
  skin: '#ffe9e0', skinShade: '#f3b9b2', hair: '#4b46a8', hairDark: '#2b2675', hairHi: '#7a77d6',
  shirt: '#c9e9f2', white: '#fbfdff', pink: '#e98aa6', line: '#3a2f5c',
};

let gradientMap;
function getGradient() {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([120, 120, 120, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

// global rim strength uniform
export const rimU = uniform(0.22);

export function toon(c, opt = {}) {
  const m = new THREE.MeshToonNodeMaterial({ color: c, gradientMap: getGradient(), ...opt.params });
  if (opt.map) m.map = opt.map;
  if (opt.vertexColors) m.vertexColors = true;
  if (opt.side) m.side = opt.side;
  const rimCol = color(opt.rim || '#ffffff');
  const fres = pow(float(1).sub(dot(normalView, positionViewDirection).clamp(0, 1)), float(3.0));
  m.emissiveNode = rimCol.mul(fres).mul(rimU).mul(opt.rimK ?? 1);
  if (opt.emissive) m.emissiveNode = m.emissiveNode.add(color(opt.emissive).mul(opt.emissiveK ?? 1));
  return m;
}

const outlineCache = new Map();
export function outlineMat(c, w) {
  const key = c + w;
  if (outlineCache.has(key)) return outlineCache.get(key);
  const m = new THREE.MeshBasicNodeMaterial({ color: c, side: THREE.BackSide });
  m.positionNode = positionLocal.add(normalLocal.mul(w));
  outlineCache.set(key, m);
  return m;
}

export function mesh(geo, mat, outline = null) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMat(outline[0], outline[1]));
    o.castShadow = false; o.receiveShadow = false;
    o.userData.isOutline = true;
    m.add(o);
  }
  return m;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// ---- cat-face pajama motif ----
function drawCat(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-34, -4);
  g.lineTo(-30, -36); g.lineTo(-12, -20);
  g.quadraticCurveTo(0, -24, 12, -20);
  g.lineTo(30, -36); g.lineTo(34, -4);
  g.bezierCurveTo(40, 22, 22, 30, 0, 30);
  g.bezierCurveTo(-22, 30, -40, 22, -34, -4);
  g.closePath();
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fill(); g.stroke();
  g.fillStyle = '#f2a9c4';
  g.beginPath(); g.moveTo(-28, -27); g.lineTo(-17, -19); g.lineTo(-27, -12); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(28, -27); g.lineTo(17, -19); g.lineTo(27, -12); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath(); g.arc(-11, 6, 4.2, 0, 7); g.fill();
  g.beginPath(); g.arc(11, 6, 4.2, 0, 7); g.fill();
  g.restore();
}

export function patternCanvas(w, h, base, density = 1, seed = 1) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // soft fabric tone variation
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(255,255,255,0.05)'); grd.addColorStop(1, 'rgba(120,170,200,0.06)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  const step = 150 / density;
  let r = seed;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let row = -1, yy = 0; yy < h + step; row++, yy += step * 0.85) {
    for (let xx = (row % 2) * step * 0.5; xx < w + step; xx += step) {
      const s = 0.95 + rnd() * 0.15;
      for (const dx of [0, -w, w]) drawCat(g, xx + dx + (rnd() - 0.5) * 10, yy + (rnd() - 0.5) * 10, s, (rnd() - 0.5) * 0.3);
    }
  }
  return c;
}

export function patternTex(repeat = [1, 1], base = PAL.shirt) {
  return tex(patternCanvas(512, 512, base, 0.8, 7), repeat);
}

// ---- Face texture (planar front projection, 0.26m square) ----
export const FACE_SPAN = 0.22;
export function faceTex() {
  const S = 1024, c = canvas(S, S), g = c.getContext('2d');
  const px = (m) => m / FACE_SPAN * S;
  const X = (x) => S / 2 + px(x), Y = (y) => S / 2 - px(y);
  g.fillStyle = PAL.skin; g.fillRect(0, 0, S, S);
  // soft shadow under bangs
  { const sg = g.createLinearGradient(0, Y(0.06), 0, Y(0.025)); sg.addColorStop(0, 'rgba(225,160,170,0.55)'); sg.addColorStop(1, 'rgba(225,160,170,0)'); g.fillStyle = sg; g.fillRect(0, 0, S, Y(0.025)); }
  // blush with hatching
  for (const sx of [-1, 1]) {
    const cx = X(sx * 0.048), cy = Y(-0.042);
    const rg = g.createRadialGradient(cx, cy, 5, cx, cy, px(0.03));
    rg.addColorStop(0, 'rgba(255,140,160,0.55)'); rg.addColorStop(1, 'rgba(255,150,170,0)');
    g.fillStyle = rg; g.beginPath(); g.ellipse(cx, cy, px(0.034), px(0.018), 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(225,95,120,0.55)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * 15 - 6, cy + 10); g.lineTo(cx + k * 15 + 6, cy - 10); g.stroke(); }
  }
  // eyes
  for (const sx of [-1, 1]) {
    const cx = X(sx * 0.037), cy = Y(-0.006);
    const ew = px(0.0235), eh = px(0.027);
    g.save();
    // eye white shape
    g.beginPath();
    g.moveTo(cx - ew * 1.05 * sx, cy - eh * 0.25);
    g.quadraticCurveTo(cx, cy - eh * 0.62, cx + ew * 1.1 * sx, cy - eh * 0.45);
    g.quadraticCurveTo(cx + ew * 1.05 * sx, cy + eh * 0.9, cx, cy + eh * 0.95);
    g.quadraticCurveTo(cx - ew * 1.05 * sx, cy + eh * 0.8, cx - ew * 1.05 * sx, cy - eh * 0.25);
    g.closePath();
    g.fillStyle = '#fbfbff'; g.fill();
    g.clip();
    // iris
    const ig = g.createLinearGradient(0, cy - eh, 0, cy + eh);
    ig.addColorStop(0, '#2a2470'); ig.addColorStop(0.45, '#5752c9'); ig.addColorStop(1, '#a9a2ff');
    g.fillStyle = ig; g.beginPath(); g.ellipse(cx, cy + eh * 0.12, ew * 0.72, eh * 0.95, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(25,18,70,0.9)'; g.beginPath(); g.ellipse(cx, cy + eh * 0.05, ew * 0.32, eh * 0.45, 0, 0, 7); g.fill();
    g.strokeStyle = '#2b2366'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, cy + eh * 0.12, ew * 0.72, eh * 0.95, 0, 0, 7); g.stroke();
    // lid shadow
    const sg = g.createLinearGradient(0, cy - eh * 0.6, 0, cy - eh * 0.05);
    sg.addColorStop(0, 'rgba(60,40,120,0.55)'); sg.addColorStop(1, 'rgba(60,40,120,0)');
    g.fillStyle = sg; g.fillRect(cx - ew * 1.3, cy - eh, ew * 2.6, eh);
    // highlights
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(cx - ew * 0.28 * sx, cy - eh * 0.02, ew * 0.17, eh * 0.13, -0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(cx + ew * 0.28 * sx, cy + eh * 0.55, ew * 0.1, eh * 0.06, 0, 0, 7); g.fill();
    g.restore();
    // upper lash line (thick, sleepy half lid)
    g.strokeStyle = '#231a45'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(cx - ew * 1.08 * sx, cy - eh * 0.2);
    g.quadraticCurveTo(cx, cy - eh * 0.66, cx + ew * 1.15 * sx, cy - eh * 0.45);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx + ew * 1.1 * sx, cy - eh * 0.45); g.lineTo(cx + ew * 1.32 * sx, cy - eh * 0.28); g.stroke();
    // double eyelid crease
    g.strokeStyle = 'rgba(190,120,130,0.7)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx - ew * 0.7 * sx, cy - eh * 0.75); g.quadraticCurveTo(cx, cy - eh * 0.98, cx + ew * 0.95 * sx, cy - eh * 0.72); g.stroke();
    // lower lash
    g.strokeStyle = 'rgba(70,45,90,0.65)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx - ew * 0.6 * sx, cy + eh * 0.92); g.quadraticCurveTo(cx + ew * 0.2 * sx, cy + eh * 1.02, cx + ew * 0.85 * sx, cy + eh * 0.7); g.stroke();
    // eyebrow
    g.strokeStyle = 'rgba(70,60,150,0.85)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx - ew * 0.9 * sx, cy - eh * 1.55); g.quadraticCurveTo(cx, cy - eh * 1.85, cx + ew * 1.1 * sx, cy - eh * 1.6); g.stroke();
  }
  // nose
  g.fillStyle = 'rgba(220,140,140,0.6)'; g.beginPath(); g.ellipse(X(0.002), Y(-0.036), 4, 3, 0, 0, 7); g.fill();
  // mouth: small slightly pouty line
  g.strokeStyle = '#a0545e'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(X(-0.0065), Y(-0.0605)); g.quadraticCurveTo(X(0), Y(-0.0595), X(0.0065), Y(-0.0608)); g.stroke();
  return tex(c);
}

export function bgTex() {
  const c = canvas(16, 512), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#9fd2f5'); grd.addColorStop(0.55, '#cfeafb'); grd.addColorStop(1, '#eaf6ff');
  g.fillStyle = grd; g.fillRect(0, 0, 16, 512);
  const t = tex(c); return t;
}

export function shadowDiscTex() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const rg = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, 'rgba(60,100,150,0.35)'); rg.addColorStop(0.6, 'rgba(60,100,150,0.12)'); rg.addColorStop(1, 'rgba(60,100,150,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  return tex(c);
}

export function labelTex(text, sub) {
  const c = canvas(1024, 256), g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 1024, 256);
  g.font = '700 108px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = 'rgba(20,30,70,0.85)'; g.strokeText(text, 512, 110);
  g.fillStyle = '#ffffff'; g.fillText(text, 512, 110);
  if (sub) { g.font = '600 44px Arial, sans-serif'; g.lineWidth = 8; g.strokeText(sub, 512, 205); g.fillStyle = '#dff1ff'; g.fillText(sub, 512, 205); }
  return tex(c);
}
