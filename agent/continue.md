# Continuation prompt (for the next agent)

Continue the task in `task.md` (full original brief; read it, follow every rule there) in
`project/demo3d/ccopus55/yukka3d`, branch `opus55-claudecode-web-yukka3d`.
Current state: iteration 11, self-score 88/100; goal 98/100. Read `AGENTS.md`, `agent/status.md` (gap list) and `agent/timelog.md`.

Dev env (same as before):
- Node + Vite (`npx vite`, port 5181), three.js r0.187 `three/webgpu` + TSL, playwright-core with system Chromium
  `/home/a/.local/archpkg/pacman/usr/bin/chromium`, ffmpeg, Noto fonts in `/usr/share/fonts/noto/`.
- Headless GPU: WebGL uses NVIDIA via `__EGL_VENDOR_LIBRARY_FILENAMES` (see tools/shot.mjs). WebGPU headless is SwiftShader only.
- Reference image: `ref/yuukapa.png` (git-ignored). If missing, re-download it from the URL in task.md.

Rules (summary; task.md is authoritative):
- Build from scratch: no external assets. Inspect the reference by eye, not with code.
- Each iteration: check front/left/back/right, score n/100, log the time, save `dist/iterations/iterN.png`, bump ITERATION/SCORE in src/main.js.
- WebGPU default; on failure prompt the user to switch to WebGL, never fall back automatically. Keep the settings UI (backend, resolution presets, orientation), default 900x1200, and the CSS-size rules.
- Monitor CPU/RAM during tests. Investigate any step longer than 5 min.
- Don't print large base64 to stdout. Don't save to or deploy on ChatGPT sites.
- At the end: update the docs, rebuild the videos (`tools/turntable.mjs` + `tools/video.sh`, after updating its ITM/SC arrays) and the showcase images, commit, push, and redeploy gh-pages.

Suggested next steps: work through the gap list in agent/status.md in order (face, hair, collar, pillow, hands).
