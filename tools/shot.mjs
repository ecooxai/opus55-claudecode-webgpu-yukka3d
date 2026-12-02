// usage: node tools/shot.mjs <tag> [views=front,left,back,right] [backend=webgpu]
import { chromium } from 'playwright-core';
import os from 'node:os';
import fs from 'node:fs';
const [tag = 'test', viewsArg = 'front,left,back,right', backend = 'webgl', url0 = 'http://localhost:5181/'] = process.argv.slice(2);
const t0 = Date.now();
fs.mkdirSync('shots', { recursive: true });
let maxLoad = 0, minFree = Infinity;
const mon = setInterval(() => { maxLoad = Math.max(maxLoad, os.loadavg()[0]); minFree = Math.min(minFree, os.freemem()); }, 1000);
process.env.__EGL_VENDOR_LIBRARY_FILENAMES = '/usr/share/glvnd/egl_vendor.d/10_nvidia.json';
const browser = await chromium.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: true,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--use-angle=gl-egl', '--enable-gpu', ...(backend === 'webgl' ? ['--use-angle=vulkan', '--use-vulkan'] : [])] });
const page = await browser.newPage({ viewport: { width: 1000, height: 1250 } });
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
const views = viewsArg.split(',');
await page.goto(`${url0}?backend=${backend}&view=${views[0]}&anim=0`);
try { await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 }); } catch { logs.push('timeout'); }
for (const v of views) {
  const tv = Date.now();
  await page.evaluate((v) => window.__setView(v), v);
  await page.waitForTimeout(200);
  const bb = await page.locator('#c').boundingBox();
  console.log('bb', JSON.stringify(bb), logs.slice(-3).join(' | '));
  await page.screenshot({ path: `shots/${tag}_${v}.png`, clip: bb && bb.width > 10 ? bb : undefined });
  console.log(`${v}: ${Date.now() - tv}ms`);
}
const gpu = await page.evaluate(async () => { const a = navigator.gpu && await navigator.gpu.requestAdapter(); return a ? (a.info?.vendor + ' ' + a.info?.architecture) : 'no webgpu'; });
await browser.close(); clearInterval(mon);
console.log('gpu:', gpu, '| total', Date.now() - t0, 'ms | maxLoad', maxLoad.toFixed(2), '| minFreeMB', (minFree / 1e6).toFixed(0));
console.log([...new Set(logs)].slice(0, 15).join('\n'));
