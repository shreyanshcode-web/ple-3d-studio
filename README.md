# PLE 3D Studio — Blender CAD & Unity Physics Simulation Plane

Decoupled React + React Bits + Three.js engineering studio companion frontend for **[PLE Graph Harness (`ple-graph-harness`)](https://github.com/shreyanshcode-web/ple-graph-harness)** (built for **Google - Agent Harness on Physical-Engineering's Last Exam**).

## Separated Pages
- **`/` — Platform Overview Landing Page**: Hero KPIs, 4 interactive PLE Engineering Discipline cards (`(A) Structural`, `(B) Civil`, `(C) Electrical`, `(D) Mechanical`), Graph Memory + Redis/SQLite + AES-256-GCM security architecture cards, and light/dark/motion controls.
- **`/#/studio` — Interactive 3D Model & Any-Environment Physics Plane**:
  - **Clean-room Blender Object Kernel (`src/sim3d/BlenderKernel.js`)**: Data-blocks (`box`, `sphere`, `cylinder`, `cone`, `torus`, `pipe`), CSG boolean `cut`/`solid` toggles, `TransformControls` (`G` Move, `R` Rotate, `S` Scale), non-destructive `Array` & `Mirror` modifiers, material density presets, and bidirectional Sculta-Pipe Z-up code generation.
  - **Clean-room Unity-Architecture Physics (`src/sim3d/UnityPhysicsWorld.js`)**: Deterministic `60 Hz` `FixedUpdate` (`4` substeps) semi-implicit Euler, exact solid inertia tensors, sequential impulse contact + Coulomb friction + Baumgarte stabilization across **Earth (`9.81 m/s²`)**, **Seismic Shake Table (`ASCE 7 0.45g`)**, **Flood Basin (`Archimedes Buoyancy + Water Drag`)**, **HVAC / Gale Wind Tunnel (`22 m/s`)**, **Moon**, **Zero-G**, and **Custom** environment sliders.
  - **AI 3D Co-Pilot & Sculta Diagnostics**: Calls `/api/sculta/agent`, `/api/sculta/eval`, and `/api/physics/simulate` when connected to `ple-graph-harness`, with full client-side offline simulation fallback when hosted statically on Vercel.

## Local Development
```bash
npm install
npm run dev
```
By default Vite proxies `/api/*` requests to `http://127.0.0.1:8080` (`VITE_API_TARGET`).

## Vercel Deployment
This repository includes [`vercel.json`](./vercel.json) (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, SPA rewrites).

Deploy via Vercel CLI or connect this GitHub repository in the Vercel Dashboard:
```bash
vercel login
vercel --prod
```
