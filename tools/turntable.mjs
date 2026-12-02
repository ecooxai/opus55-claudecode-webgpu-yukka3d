// usage: node tools/turntable.mjs <outdir> <frames> <w> <h>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out = 'shots/tt', N = '240', w = '1000', h = '1200'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now();
process.env.__EGL_VENDOR_LIBRARY_FILENAMES = '/usr/share/glvnd/egl_vendor.d/10_nvidia.json';
const browser = await chromium.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: true,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--use-angle=gl-egl', '--enable-gpu', '--use-angle=vulkan', '--use-vulkan'] });
const page = await browser.newPage({ viewport: { width: +w + 40, height: +h + 40 } });
page.on('pageerror', e => console.log('pageerror', e.message)); page.on('console', m => m.type() === 'error' && console.log(m.text()));
await page.goto(`http://localhost:5181/?backend=webgl&anim=0&w=${w}&h=${h}`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('hud').style.display = 'none'; });
const bb = await page.locator('#c').boundingBox();
for (let i = 0; i < +N; i++) {
  const a = i / +N * Math.PI * 2;
  await page.evaluate((a) => window.__orbit(a, 4.65, 1.4 + 0.15 * Math.sin(a)), a);
  await page.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.png`, clip: bb });
}
await browser.close();
console.log('frames', N, 'in', ((Date.now() - t0) / 1000).toFixed(1), 's');
