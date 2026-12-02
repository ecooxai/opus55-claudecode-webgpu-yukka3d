// Probe which headless Chromium flags give a real GPU adapter
import { chromium } from 'playwright-core';
const sets = {
  egl: ['--use-angle=gl-egl'],
  vulkan: ['--use-angle=vulkan', '--use-vulkan'],
  eglVkAngle: ['--use-gl=angle', '--use-angle=gl-egl', '--enable-features=Vulkan,VulkanFromANGLE'],
};
for (const [name, extra] of Object.entries(sets)) {
  const b = await chromium.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: true,
    args: ['--headless=new', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--enable-gpu', ...extra] });
  const p = await b.newPage(); await p.goto('about:blank');
  const r = await p.evaluate(async () => {
    const a = navigator.gpu && await navigator.gpu.requestAdapter();
    const c = document.createElement('canvas').getContext('webgl2'); const d = c && c.getExtension('WEBGL_debug_renderer_info');
    return (a ? a.info.vendor + '/' + a.info.architecture : 'none') + ' | gl: ' + (d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'n/a');
  });
  console.log(name, r); await b.close();
}
