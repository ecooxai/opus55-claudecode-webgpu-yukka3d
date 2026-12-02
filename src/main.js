import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCharacter } from './character.js';
import { bgTex, shadowDiscTex, labelTex } from './materials.js';

export const ITERATION = 10;
export const SCORE = 86;
const MODEL_NAME = 'Claude Opus 5.5';

const q = new URLSearchParams(location.search);
const backend = q.get('backend') || localStorage.getItem('backend') || 'webgpu';
const RES = { '480': [480, 854], '1280': [720, 1280], '1080': [1080, 1920], '2k': [1440, 2560], '4k': [2160, 3840], '900x1200': [900, 1200] };
const resKey = q.get('res') || localStorage.getItem('res') || '900x1200';
const orient = q.get('orient') || localStorage.getItem('orient') || 'v';
let [W, H] = RES[resKey] || RES['900x1200'];
if (orient === 'h') [W, H] = [H, W];
if (q.get('w')) { W = +q.get('w'); H = +q.get('h'); }

document.getElementById('badge').textContent = `Iteration ${ITERATION} · Score ${SCORE}/100 · ${backend.toUpperCase()}`;
const $ = (id) => document.getElementById(id);
$('backend').value = backend; $('res').value = resKey; $('orient').value = orient;
$('gear').onclick = () => $('panel').classList.toggle('hidden');
const reloadWith = (k, v) => { localStorage.setItem(k, v); const u = new URL(location.href); u.searchParams.set(k, v); location.href = u.toString(); };
$('backend').onchange = (e) => reloadWith('backend', e.target.value);
$('res').onchange = (e) => reloadWith('res', e.target.value);
$('orient').onchange = (e) => reloadWith('orient', e.target.value);

function showMsg(html, btn, fn) {
  const m = $('msg'); m.classList.remove('hidden');
  m.innerHTML = `<div class="box">${html}${btn ? `<br><button id="msgbtn">${btn}</button>` : ''}</div>`;
  if (btn) $('msgbtn').onclick = fn;
}

async function start() {
  if (backend === 'webgpu' && !(navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null))) {
    showMsg('<b>WebGPU is not available</b><p>Your browser or GPU does not support WebGPU. You can switch to the WebGL 2 backend.</p>', 'Use WebGL 2', () => reloadWith('backend', 'webgl'));
    return;
  }
  const canvas = $('c');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: backend === 'webgl' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  const fitCss = () => {
    const half = window.innerWidth < 900;
    canvas.style.width = (half ? W / 2 : W) + 'px';
    canvas.style.height = (half ? H / 2 : H) + 'px';
  };
  fitCss(); window.addEventListener('resize', fitCss);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  await renderer.init();

  const scene = new THREE.Scene();
  scene.background = bgTex();
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 50);
  const target = new THREE.Vector3(0, 0.95, 0);

  // lights: anime key from front-left, cool fill, back rim
  scene.add(new THREE.HemisphereLight('#fff4f0', '#b7cbe4', 1.0));
  const key = new THREE.DirectionalLight('#fffaf4', 2.6);
  key.position.set(-1.6, 3.0, 2.6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2.2, bottom: -1.2, near: 0.5, far: 8 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#d6e6ff', 1.3); rim.position.set(1.5, 2.0, -2.5); scene.add(rim);

  const { root, halo } = buildCharacter();
  scene.add(root);

  // ground: soft disc + received shadow
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicNodeMaterial({ map: shadowDiscTex(), transparent: true, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.001; scene.add(disc);
  const shadowPlane = new THREE.Mesh(new THREE.CircleGeometry(1.0, 64), new THREE.ShadowMaterial({ opacity: 0.18, color: '#2a4c78' }));
  shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = 0.002; shadowPlane.receiveShadow = true; scene.add(shadowPlane);

  // model name above the 3D model
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(MODEL_NAME, 'Claude Code · WebGPU'), transparent: true, depthWrite: false }));
  label.scale.set(0.8, 0.2, 1); label.position.set(0, 1.84, 0); scene.add(label);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target); controls.enableDamping = true; controls.minDistance = 1.0; controls.maxDistance = 8;
  const DIST = 4.65;
  const setView = (v) => {
    if (v === 'face') { camera.position.set(0, 1.5, 1.25); controls.target.set(0, 1.45, 0); controls.update(); return; }
    if (v === 'upper') { camera.position.set(0, 1.4, 2.6); controls.target.set(0, 1.15, 0); controls.update(); return; }
    const ang = { front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2, q34: 0.6 }[v] ?? 0;
    // 'left' = viewing the character's left side
    camera.position.set(Math.sin(ang) * DIST, 1.4, Math.cos(ang) * DIST);
    controls.target.copy(target); controls.update();
  };
  setView(q.get('view') || 'front');
  document.querySelectorAll('.views button').forEach(b => b.onclick = () => setView(b.dataset.v));
  window.__orbit = (a, dist = DIST, y = 1.4) => { camera.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist); controls.target.copy(target); controls.update(); renderer.render(scene, camera); };
  window.__setView = (v) => { setView(v); renderer.render(scene, camera); };

  const anim = q.get('anim') !== '0';
  $('idle').checked = anim;
  const timer = new THREE.Timer();
  const haloY = halo.position.y;
  let frames = 0;
  renderer.setAnimationLoop(() => {
    timer.update(); const t = timer.getElapsed();
    if ($('idle').checked) {
      halo.position.y = haloY + Math.sin(t * 1.6) * 0.008;
      halo.rotation.z = -0.04 + Math.sin(t * 0.7) * 0.03;
      root.rotation.z = Math.sin(t * 1.1) * 0.004;
      root.position.y = Math.sin(t * 2.2) * 0.002;
    }
    if ($('spin').checked) { const a = 0.004; const p = camera.position.clone().sub(controls.target); p.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); camera.position.copy(controls.target).add(p); }
    controls.update();
    renderer.render(scene, camera);
    if (++frames === 3) { window.__ready = true; if (!anim) renderer.setAnimationLoop(null); }
  });
}
start().catch(e => { console.error(e); showMsg('<b>Renderer error</b><p>' + e.message + '</p>', 'Try WebGL 2', () => reloadWith('backend', 'webgl')); });
