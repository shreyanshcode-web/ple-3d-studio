# PLE 3D Studio — Blender BMesh CAD, Unreal Chaos & NVIDIA/AMD Simulation Plane

Decoupled React + React Bits + Three.js engineering studio companion frontend for **[PLE Graph Harness (`ple-graph-harness`)](https://github.com/shreyanshcode-web/ple-graph-harness)** (built for **Google - Agent Harness on Physical-Engineering's Last Exam**).

## Separated Pages
- **`/` — Platform Overview Landing Page**: Hero KPIs, 4 interactive PLE Engineering Discipline cards (`(A) Structural`, `(B) Civil`, `(C) Electrical`, `(D) Mechanical`), architecture pillars, and light/dark/motion controls.
- **`/#/studio` — Interactive Blender + Unreal Chaos + NVIDIA/AMD 3D Simulation Plane**:
  - **Clean-Room Blender BMesh Modeling Kernel (`src/sim3d/BlenderKernel.js`)**: Wide-flange `W-Shape` I-Beams, involute spur gears, helical coil springs, hyperboloid cooling towers, 3D space trusses, flanged pipes, spheres, cylinders, cones, toruses, CSG boolean cutters, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), `0.25m` grid snapping, Linear/Radial arrays, Mirror, Bevel, Taper, Twist, Material presets, and 5 shading modes (`Rendered`, `Material`, `Clay Solid`, `Wireframe`, `Stress CAE Heatmap`).
  - **Clean-Room Unreal Chaos + NVIDIA PhysX + AMD FidelityFX Engine (`src/sim3d/UnrealChaosEngine.js`, `src/sim3d/RenderPipelineFX.js`)**: AMD O(N) Spatial Hash broadphase culling, NVIDIA 8-iteration Temporal Gauss-Seidel / XPBD constraint solver, Unreal Chaos breakable spring/weld joints, GPU collision sparks/water splash/wind streamline particles, Lumen PMREM studio lighting + soft shadows, NVIDIA DLSS dynamic render scale, and GLSL AMD FidelityFX RCAS contrast-adaptive sharpening.
  - **Any-Environment Simulation & Offline AI Co-Pilot**: Supports Earth (`9.81 m/s²`), Seismic Shake Table (`ASCE 7 0.45g`), Flood Basin (`Archimedes buoyancy`), HVAC Wind Tunnel (`22 m/s`), Moon, Zero-G, and Custom force sliders, plus both connected harness (`/api/*`) and standalone Vercel execution.

## Vercel Production Deployment
- Live URL: https://ple-3d-studio.vercel.app
- Includes [`vercel.json`](./vercel.json) (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`).
