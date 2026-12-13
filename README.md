# PLE 3D Studio — Blender BMesh CAD, Unreal Chaos & NVIDIA/AMD Simulation Plane

Decoupled React + React Bits + Three.js engineering studio companion frontend for **[PLE Graph Harness (`ple-graph-harness`)](https://github.com/shreyanshcode-web/ple-graph-harness)** (built for **Google - Agent Harness on Physical-Engineering's Last Exam**).

## Separated Pages
- **`/` — Platform Overview Landing Page**: Hero KPIs, 4 interactive PLE Engineering Discipline cards (`(A) Structural`, `(B) Civil`, `(C) Electrical`, `(D) Mechanical`), architecture pillars, and light/dark/motion controls.
- **`/#/studio` — Interactive Blender + Unreal Chaos + NVIDIA/AMD 3D Simulation Plane**:
  - **Clean-Room Blender BMesh Modeling Kernel (`src/sim3d/BlenderKernel.js`)**: Wide-flange `W-Shape` I-Beams, involute spur gears, helical coil springs, hyperboloid cooling towers, 3D space trusses, flanged pipes, spheres, cylinders, cones, toruses, CSG boolean cutters, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), `0.25m` grid snapping, Linear/Radial arrays, Mirror, Bevel, Taper, Twist, Material presets, and 5 shading modes (`Rendered`, `Material`, `Clay Solid`, `Wireframe`, `Stress CAE Heatmap`).
  - **Real 6-DOF Physics Engine (`cannon-es 0.20` + `UnrealChaosEngine.js`, `RenderPipelineFX.js`)**: True rigid-body quaternion tumbling, `SAPBroadphase` culling, `GSSolver` convergence, `Box`/`Sphere`/`Cylinder`/`Pipe` colliders, `Spring`/`DistanceConstraint`/`LockConstraint`/`HingeConstraint` joints, Chaos impact sparks/water splashes/wind tracers, interactive raycast **Impulse Poke Tool (`P`)**, Per-Object RigidBody Inspector (`Mass`, `Restitution`, `Friction`, `Drop +2.8m`, `Impulse Kick`), Pendulum Wrecking & Seismic Stack Collapse demos, NVIDIA PhysX/DLSS scale, and GLSL AMD FidelityFX RCAS sharpening.
  - **Any-Environment Simulation & Offline AI Co-Pilot**: Supports Earth (`9.81 m/s²`), Seismic Shake Table (`ASCE 7 0.45g`), Flood Basin (`Archimedes buoyancy`), HVAC Wind Tunnel (`22 m/s`), Moon, Zero-G, and Custom force sliders, plus both connected harness (`/api/*`) and standalone Vercel execution.

## Vercel Production Deployment
- Live URL: https://ple-3d-studio.vercel.app
- Includes [`vercel.json`](./vercel.json) (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`).
