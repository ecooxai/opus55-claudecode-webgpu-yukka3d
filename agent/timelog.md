# Time log (PST, 2026-12-02)
task start: 05:35

| iter | time  | score | notes |
|------|-------|-------|-------|
| 1  | 05:44 | 55 | first full figure; SwiftShader 7 s/view |
| 2  | 05:46 | 65 | 4 views checked (13 s) |
| 3  | 05:48 | 72 | |
| 4  | 05:50 | 76 | |
| 5  | 05:52 | 78 | headless WebGL switched to NVIDIA EGL: 0.4 s/view |
| 6  | 05:54 | 79 | arc-length UVs for pajama pattern |
| 7  | 05:56 | 82 | |
| 8  | 05:58 | 83 | longer shirt, lower grip arm |
| 9  | 06:01 | 85 | |
| 10 | 06:04 | 86 | |
| 11 | 06:11 | 88 | shirt shortened to hip, visible bloomer shorts, grip hand raised (matches ref proportions) |

Build/test timings: vite build 1.2 s; screenshot 0.4 s/view (WebGL GPU), 5–10 s/view (WebGPU SwiftShader);
turntable 240 frames 41 s; each 60 s video ≈ 30 s. Nothing exceeded 5 min.
Note: WebGPU in headless needs no Vulkan flags (`--use-vulkan` causes "Instance dropped"); tools/shot.mjs sets flags per backend.
