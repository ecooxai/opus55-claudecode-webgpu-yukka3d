# AGENTS.md — yukka3d

Procedural 3D anime girl in cat pajamas (three.js `three/webgpu`, TSL toon shading). Everything is generated in code: no external models or textures.

## Layout
- `src/main.js`: renderer (WebGPU default, WebGL2 only by user choice, never automatic), settings UI, camera views, `ITERATION`/`SCORE` badge
- `src/character.js`: all body, clothing, hair and prop geometry (`buildCharacter`)
- `src/geo.js`: `paramGeo`, `sweep`, `profile` and noise helpers
- `src/materials.js`: toon materials, inverted-hull outlines, canvas-painted textures (face, cat pattern, label)
- `tools/shot.mjs <tag> [views] [backend] [url]`: headless screenshots to `shots/` (logs CPU load and free RAM)
- `tools/turntable.mjs <dir> <frames> <w> <h>`, `tools/video.sh <W> <H> <out.mp4>`: 60 s showcase video
- `ref/` (git-ignored): reference image. Do not commit it.

## Commands
- dev: `npx vite` (port 5181). Build: `npx vite build` writes `dist/web`.
- Shots: `node tools/shot.mjs iN front,left,back,right` (WebGL on NVIDIA EGL, about 0.4 s/view). Pass `webgpu` for SwiftShader (5–10 s/view).
- Deploy: `git subtree split --prefix dist/web -b gh-pages && git push -f origin gh-pages` (delete the local gh-pages branch first).

## Rules
- Inspect the reference by eye only; no image-analysis code.
- Check all 4 side views each iteration and log time and score in `agent/timelog.md`.
- Keep `dist/iterations/iterN.png` for the video. Bump `ITERATION`/`SCORE` in `src/main.js`.
- Headless WebGPU must not get `--use-vulkan` (causes "Instance dropped"); shot.mjs handles this.
