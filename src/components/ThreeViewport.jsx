import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { GraphMemoryScene } from "../sim3d/GraphMemoryScene.js";
import { MATERIAL_PRESETS, buildBlenderBufferGeometry } from "../sim3d/BlenderKernel.js";
import { SOLVER_PROFILES, UnrealChaosWorld } from "../sim3d/UnrealChaosEngine.js";
import { AMDRCASShader, stressKpaToColorHex } from "../sim3d/RenderPipelineFX.js";

const DISCIPLINE_HEX = {
  structural: "#64748b",
  civil: "#6366f1",
  mechanical: "#0ea5e9",
  fire_protection: "#f97316",
  electrical: "#eab308",
  general: "#94a3b8",
};

function clearThreeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child.traverse) {
      child.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
          else node.material.dispose();
        }
      });
    }
  }
}

export function ThreeViewport({
  viewMode, // "blender" | "sculta_glb" | "graph"
  shadingMode = "rendered", // "rendered" | "material" | "solid" | "wireframe" | "stress"
  solverProfile = "unreal_chaos",
  dlssScale = 1.0,
  amdCasSharpness = 0.45,
  showForceVectors = true,
  snapGrid = false,
  objects,
  joints = [],
  clashReport,
  graphData,
  scultaGlbUrl,
  selectedId,
  transformMode, // "select" | "translate" | "rotate" | "scale" | "impulse"
  xray,
  sliceY,
  paused,
  theme,
  // Physics & Environment controls
  physicsPlaying,
  physicsStepTrigger,
  physicsResetTrigger,
  physicsActionSignal, // { type: "poke", id, impulse, nonce }
  cameraResetTrigger,
  cameraFitTrigger = 0,
  envConfig,
  onSelectObject,
  onTransformObject,
  onPhysicsMetrics,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  const physicsWorldRef = useRef(new UnrealChaosWorld(envConfig, solverProfile));

  const stateRef = useRef({
    renderer: null,
    composer: null,
    bloomPass: null,
    casPass: null,
    scene: null,
    camera: null,
    orbit: null,
    gizmo: null,
    grid: null,
    groundPlane: null,
    blenderGroup: null,
    glbGroup: null,
    graphGroup: null,
    envGroup: null,
    fxGroup: null,
    particlePoints: null,
    jointLines: [],
    forceArrows: [],
    graphSim: null,
    meshById: new Map(),
    pickables: [],
    clashMarkers: [],
    clock: new THREE.Clock(),
    needsRender: true,
    paused: false,
    physicsPlaying: false,
    shadingMode,
    solverProfile,
    dlssScale,
    amdCasSharpness,
    showForceVectors,
    envConfig,
    onSelectObject,
    onTransformObject,
    onPhysicsMetrics,
  });

  stateRef.current.paused = paused;
  stateRef.current.physicsPlaying = physicsPlaying;
  stateRef.current.transformMode = transformMode;
  stateRef.current.shadingMode = shadingMode;
  stateRef.current.solverProfile = solverProfile;
  stateRef.current.dlssScale = dlssScale;
  stateRef.current.amdCasSharpness = amdCasSharpness;
  stateRef.current.showForceVectors = showForceVectors;
  stateRef.current.envConfig = envConfig;
  stateRef.current.onSelectObject = onSelectObject;
  stateRef.current.onTransformObject = onTransformObject;
  stateRef.current.onPhysicsMetrics = onPhysicsMetrics;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * (stateRef.current.dlssScale || 1.0));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === "light" ? 0xf1f5f9 : 0x070b14);
    scene.fog = new THREE.FogExp2(theme === "light" ? 0xf1f5f9 : 0x070b14, 0.012);

    // Procedural Unreal Lumen Studio PMREM Environment Map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.65;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 250);
    camera.position.set(14.5, 8.6, 12.6);

    const orbit = new OrbitControls(camera, canvas);
    orbit.target.set(5.5, 2.0, 3.0);
    orbit.enableDamping = true;

    const gizmo = new TransformControls(camera, canvas);
    gizmo.setSize(0.85);
    scene.add(gizmo.getHelper());

    // Studio 3-Point Key + Rim + Hemisphere Lighting with Cascaded-style Soft Shadow
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.55));
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.6);
    sunLight.position.set(16, 24, 14);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 65;
    sunLight.shadow.camera.left = -18;
    sunLight.shadow.camera.right = 18;
    sunLight.shadow.camera.top = 18;
    sunLight.shadow.camera.bottom = -18;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.5);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    // Shadow-receiving Studio Floor Plane + Architectural Metric Grid
    const groundGeo = new THREE.PlaneGeometry(60, 60);
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.22 });
    const groundPlane = new THREE.Mesh(groundGeo, groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.set(5.5, -0.002, 3.0);
    groundPlane.receiveShadow = true;
    scene.add(groundPlane);

    const grid = new THREE.GridHelper(28, 28, 0x475569, 0x1e293b);
    grid.position.set(5.5, 0, 3.0);
    scene.add(grid);

    const blenderGroup = new THREE.Group();
    const glbGroup = new THREE.Group();
    const graphGroup = new THREE.Group();
    const envGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(blenderGroup);
    scene.add(glbGroup);
    scene.add(graphGroup);
    scene.add(envGroup);
    scene.add(fxGroup);

    // GPU Particle Buffer for Chaos Impact Sparks / Water Splash / Wind Streamlines
    const maxPts = 360;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(maxPts * 3);
    const pCol = new Float32Array(maxPts * 3);
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
    pGeo.setDrawRange(0, 0);
    const pMat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const particlePoints = new THREE.Points(pGeo, pMat);
    fxGroup.add(particlePoints);

    // Post-Processing Composer (Bloom + AMD FidelityFX RCAS + ACES Output)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.16, 0.35, 0.92);
    const casPass = new ShaderPass(AMDRCASShader);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(casPass);
    composer.addPass(outputPass);

    const graphSim = new GraphMemoryScene(graphGroup);

    stateRef.current = {
      ...stateRef.current,
      renderer,
      composer,
      bloomPass,
      casPass,
      scene,
      camera,
      orbit,
      gizmo,
      grid,
      groundPlane,
      blenderGroup,
      glbGroup,
      graphGroup,
      envGroup,
      fxGroup,
      particlePoints,
      graphSim,
    };

    const requestDraw = () => {
      stateRef.current.needsRender = true;
    };
    orbit.addEventListener("change", requestDraw);
    gizmo.addEventListener("objectChange", requestDraw);
    gizmo.addEventListener("dragging-changed", (ev) => {
      orbit.enabled = !ev.value;
      requestDraw();
      if (!ev.value && gizmo.object && stateRef.current.onTransformObject) {
        const mesh = gizmo.object;
        const orig = mesh.userData?.origBounds;
        const id = mesh.userData?.sourceId || mesh.userData?.id;
        if (orig && id) {
          const sx = Math.max(0.05, (orig.max[0] - orig.min[0]) * mesh.scale.x);
          const sy = Math.max(0.05, (orig.max[1] - orig.min[1]) * mesh.scale.y);
          const sz = Math.max(0.05, (orig.max[2] - orig.min[2]) * mesh.scale.z);
          const cx = mesh.position.x;
          const cy = mesh.position.y;
          const cz = mesh.position.z;
          stateRef.current.onTransformObject(id, {
            min_xyz: [
              Number((cx - sx * 0.5).toFixed(3)),
              Number((cy - sy * 0.5).toFixed(3)),
              Number((cz - sz * 0.5).toFixed(3)),
            ],
            max_xyz: [
              Number((cx + sx * 0.5).toFixed(3)),
              Number((cy + sy * 0.5).toFixed(3)),
              Number((cz + sz * 0.5).toFixed(3)),
            ],
            rotation: [
              Number(mesh.rotation.x.toFixed(3)),
              Number(mesh.rotation.y.toFixed(3)),
              Number(mesh.rotation.z.toFixed(3)),
            ],
          });
        }
      }
    });

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(300, rect.width);
      const h = Math.max(320, rect.height);
      const dpr = Math.min(window.devicePixelRatio, 1.5) * (stateRef.current.dlssScale || 1.0);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
      casPass.uniforms.uTexelSize.value.set(1 / (w * dpr), 1 / (h * dpr));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      requestDraw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev) => {
      if (gizmo.dragging) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const targets = graphGroup.visible
        ? graphSim.pickables
        : blenderGroup.visible
        ? stateRef.current.pickables
        : [];
      if (!targets.length) return;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hit = hits[0];
        if (
          stateRef.current.transformMode === "impulse" &&
          blenderGroup.visible &&
          hit.object.userData?.kind === "blender_object"
        ) {
          const targetId = hit.object.userData.id;
          const body = physicsWorldRef.current.bodyMap.get(targetId);
          if (body && !body.isStatic) {
            const camDir = new THREE.Vector3();
            camera.getWorldDirection(camDir);
            const impMag = Math.max(80, body.mass * 6.5);
            physicsWorldRef.current.applyImpulseAtPoint(
              targetId,
              [camDir.x * impMag, Math.max(15, camDir.y * impMag + body.mass * 2.2), camDir.z * impMag],
              hit.point
            );
            stateRef.current.needsRender = true;
          }
        }
        if (stateRef.current.onSelectObject) {
          stateRef.current.onSelectObject(hit.object.userData);
        }
      }
    };
    canvas.addEventListener("pointerdown", onPointerDown);

    const syncVisualsFromPhysics = () => {
      const world = physicsWorldRef.current;
      const st = stateRef.current;

      for (const b of world.bodies) {
        const mesh = st.meshById.get(b.id);
        if (mesh) {
          mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
          if (b.quat) {
            mesh.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
          } else {
            mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
          }
          if (st.shadingMode === "stress" && mesh.material) {
            mesh.material.color.setHex(stressKpaToColorHex(b.stressKpa));
          }
        }
      }

      // Sync Particles GPU Buffer
      const pts = world.particles;
      const count = Math.min(maxPts, pts.length);
      const posAttr = st.particlePoints.geometry.attributes.position;
      const colAttr = st.particlePoints.geometry.attributes.color;
      for (let i = 0; i < count; i++) {
        const pt = pts[i];
        posAttr.setXYZ(i, pt.x, pt.y, pt.z);
        if (pt.kind === "splash") colAttr.setXYZ(i, 0.22, 0.78, 0.98);
        else if (pt.kind === "wind") colAttr.setXYZ(i, 0.75, 0.92, 1.0);
        else colAttr.setXYZ(i, 1.0, 0.55, 0.12);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      st.particlePoints.geometry.setDrawRange(0, count);

      // Update Chaos Joint Connector Lines & Force Arrows cleanly
      for (const line of st.jointLines) {
        const jnt = world.joints.find((j) => j.id === line.userData.jointId);
        const bodyA = world.bodyMap.get(line.userData.bodyA);
        const bodyB = world.bodyMap.get(line.userData.bodyB);
        if (!jnt || jnt.broken || !bodyA || !bodyB) {
          line.visible = false;
        } else {
          line.visible = true;
          const attr = line.geometry.attributes.position;
          attr.setXYZ(0, bodyA.pos[0], bodyA.pos[1], bodyA.pos[2]);
          attr.setXYZ(1, bodyB.pos[0], bodyB.pos[1], bodyB.pos[2]);
          attr.needsUpdate = true;
          line.material.color.setHex(jnt.currentForceKn > 180 ? 0xf59e0b : 0x10b981);
        }
      }

      for (const arrowObj of st.forceArrows) {
        const b = world.bodyMap.get(arrowObj.userData.bodyId);
        if (!b || !st.showForceVectors || b.isStatic) {
          arrowObj.visible = false;
        } else {
          const mag = Math.hypot(b.netForce[0], b.netForce[1], b.netForce[2]);
          if (mag < 10) {
            arrowObj.visible = false;
          } else {
            arrowObj.visible = true;
            arrowObj.position.set(b.pos[0], b.pos[1], b.pos[2]);
            arrowObj.setDirection(new THREE.Vector3(b.netForce[0] / mag, b.netForce[1] / mag, b.netForce[2] / mag));
            arrowObj.setLength(Math.min(2.8, Math.max(0.5, Math.log10(mag) * 0.45)), 0.28, 0.14);
          }
        }
      }

      const seisG = Number(st.envConfig?.seismicG ?? 0);
      if (st.grid && seisG > 0 && st.physicsPlaying) {
        const hz = Number(st.envConfig?.seismicHz ?? 2.2);
        const offsetX = Math.sin(2 * Math.PI * hz * world.simTime) * 0.14 * seisG;
        st.grid.position.set(5.5 + offsetX, 0, 3.0);
      } else if (st.grid) {
        st.grid.position.set(5.5, 0, 3.0);
      }
    };

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    let rafId;
    let lastRender = 0;
    let lastMetricsPush = 0;
    let prevNow = performance.now();

    const animate = (now = 0) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      orbit.update();

      const st = stateRef.current;
      if (st.physicsPlaying && st.blenderGroup.visible) {
        physicsWorldRef.current.setEnvironment(st.envConfig);
        physicsWorldRef.current.setSolverProfile(st.solverProfile);
        const stepped = physicsWorldRef.current.stepFrame(dtSec);
        if (stepped) {
          syncVisualsFromPhysics();
          st.needsRender = true;
          if (now - lastMetricsPush >= 85 && st.onPhysicsMetrics) {
            lastMetricsPush = now;
            st.onPhysicsMetrics({ ...physicsWorldRef.current.metrics });
          }
        }
      }

      const hasAnim =
        !st.paused &&
        !reducedMotion &&
        ((st.blenderGroup.visible && st.clashMarkers.length > 0) || st.graphGroup.visible);
      if (hasAnim && now - lastRender >= 45) {
        const t = st.clock.getElapsedTime();
        const pulse = 1 + 0.16 * Math.sin(t * 4.2);
        for (const m of st.clashMarkers) m.scale.setScalar(pulse);
        st.graphSim.animate(t);
        st.needsRender = true;
      }

      if (st.needsRender) {
        lastRender = now;
        st.needsRender = false;
        if (st.shadingMode === "rendered" && st.composer) {
          const prof = SOLVER_PROFILES[st.solverProfile] || SOLVER_PROFILES.unreal_chaos;
          st.bloomPass.strength = prof.bloomStrength ?? 0.16;
          st.casPass.uniforms.uSharpness.value = Number(st.amdCasSharpness ?? prof.amdCasSharpness ?? 0.4);
          st.composer.render();
        } else {
          renderer.render(scene, camera);
        }
      }
    };
    animate(performance.now());

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      clearThreeGroup(blenderGroup);
      clearThreeGroup(glbGroup);
      clearThreeGroup(envGroup);
      clearThreeGroup(fxGroup);
      graphSim.clear();
      gizmo.dispose();
      orbit.dispose();
      composer.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  // Live NVIDIA DLSS Resolution Scale & AMD RCAS sync
  useEffect(() => {
    const st = stateRef.current;
    if (!st.renderer || !st.composer || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const w = Math.max(300, rect.width);
    const h = Math.max(320, rect.height);
    const dpr = Math.min(window.devicePixelRatio, 1.5) * Math.max(0.5, Number(dlssScale || 1.0));
    st.renderer.setPixelRatio(dpr);
    st.composer.setPixelRatio(dpr);
    st.casPass.uniforms.uTexelSize.value.set(1 / (w * dpr), 1 / (h * dpr));
    st.casPass.uniforms.uSharpness.value = Number(amdCasSharpness ?? 0.4);
    st.needsRender = true;
  }, [dlssScale, amdCasSharpness, solverProfile, shadingMode]);

  // Camera reset & Auto-fit bounding volume
  useEffect(() => {
    if (!cameraResetTrigger) return;
    const st = stateRef.current;
    if (!st.camera || !st.orbit) return;
    st.camera.position.set(14.5, 8.6, 12.6);
    st.orbit.target.set(5.5, 2.0, 3.0);
    st.orbit.update();
    st.needsRender = true;
  }, [cameraResetTrigger]);

  useEffect(() => {
    if (!cameraFitTrigger || !objects || !objects.length) return;
    const st = stateRef.current;
    if (!st.camera || !st.orbit) return;
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
    for (const el of objects) {
      if (!el?.min_xyz || !el?.max_xyz) continue;
      minX = Math.min(minX, Number(el.min_xyz[0]));
      minY = Math.min(minY, Number(el.min_xyz[1]));
      minZ = Math.min(minZ, Number(el.min_xyz[2]));
      maxX = Math.max(maxX, Number(el.max_xyz[0]));
      maxY = Math.max(maxY, Number(el.max_xyz[1]));
      maxZ = Math.max(maxZ, Number(el.max_xyz[2]));
    }
    if (minX > 1e8) return;
    const cx = 0.5 * (minX + maxX);
    const cy = 0.5 * (minY + maxY);
    const cz = 0.5 * (minZ + maxZ);
    const radius = Math.max(3.5, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.55);
    const dist = radius * 2.15;
    st.camera.far = Math.max(300, dist * 8);
    st.camera.updateProjectionMatrix();
    st.orbit.maxDistance = Math.max(120, dist * 4.5);
    st.camera.position.set(cx + dist * 0.78, cy + dist * 0.52, cz + dist * 0.78);
    st.orbit.target.set(cx, cy, cz);
    st.orbit.update();
    st.needsRender = true;
  }, [cameraFitTrigger]);

  // Blender Transform snapping
  useEffect(() => {
    const st = stateRef.current;
    if (!st.gizmo) return;
    st.gizmo.setTranslationSnap(snapGrid ? 0.25 : null);
    st.gizmo.setRotationSnap(snapGrid ? THREE.MathUtils.degToRad(15) : null);
  }, [snapGrid]);

  // Theme sync
  useEffect(() => {
    const st = stateRef.current;
    if (!st.scene) return;
    const col = new THREE.Color(theme === "light" ? 0xf1f5f9 : 0x070b14);
    st.scene.background = col;
    if (st.scene.fog) st.scene.fog.color = col;
    st.scene.environmentIntensity = theme === "light" ? 0.72 : 0.95;
    st.needsRender = true;
  }, [theme]);

  // Environment overlays (Hydrostatic Flood Basin Water Volume & Wind Streamline Arrows)
  useEffect(() => {
    const st = stateRef.current;
    if (!st.envGroup) return;
    clearThreeGroup(st.envGroup);
    physicsWorldRef.current.setEnvironment(envConfig);

    const waterY = Number(envConfig?.waterLevel ?? -100);
    if (waterY > -5) {
      const waterGeo = new THREE.BoxGeometry(26, Math.max(0.1, waterY), 18);
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.26,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 0.9,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(5.5, waterY * 0.5, 3.0);
      st.envGroup.add(waterMesh);

      const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 18),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
      );
      surface.rotation.x = -Math.PI / 2;
      surface.position.set(5.5, waterY, 3.0);
      st.envGroup.add(surface);
    }

    const wind = envConfig?.wind || [0, 0, 0];
    const windSpeed = Math.hypot(wind[0], wind[1], wind[2]);
    if (windSpeed > 1.5) {
      const dir = new THREE.Vector3(wind[0], wind[1], wind[2]).normalize();
      for (const z of [0.5, 3.0, 5.5]) {
        for (const y of [1.2, 2.8]) {
          const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(-2.5, y, z), 2.2, 0x38bdf8, 0.45, 0.25);
          st.envGroup.add(arrow);
        }
      }
    }

    st.needsRender = true;
  }, [envConfig]);

  // Blender BMesh Scene Rebuild + Chaos Physics World Initialization
  useEffect(() => {
    const st = stateRef.current;
    if (!st.blenderGroup || !st.fxGroup) return;

    st.gizmo.detach();
    clearThreeGroup(st.blenderGroup);
    // Preserve particlePoints while clearing old joint lines & force arrows
    for (const old of [...st.jointLines, ...st.forceArrows]) {
      st.fxGroup.remove(old);
      if (old.geometry) old.geometry.dispose();
      if (old.material) old.material.dispose();
    }
    st.jointLines = [];
    st.forceArrows = [];
    st.meshById = new Map();
    st.pickables = [];
    st.clashMarkers = [];

    for (const el of objects || []) {
      const [minX, minY, minZ] = el.min_xyz;
      const [maxX, maxY, maxZ] = el.max_xyz;
      if (minY > sliceY) continue;

      const sx = Math.max(0.05, maxX - minX);
      const sy = Math.max(0.05, Math.min(maxY, sliceY) - minY);
      const sz = Math.max(0.05, maxZ - minZ);
      const cx = (minX + maxX) * 0.5;
      const cy = minY + sy * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      const geo = buildBlenderBufferGeometry(el, sx, sy, sz);

      const isCut = el.op === "cut";
      const isSelected = el.id === selectedId || el.sourceId === selectedId;
      const matPreset = MATERIAL_PRESETS[el.material_type] || MATERIAL_PRESETS.steel;
      const baseColor = el.color || matPreset.color || (el.category === "chw_pipe" ? "#22c55e" : DISCIPLINE_HEX[el.discipline] || "#94a3b8");

      const isWire = xray || isCut || shadingMode === "wireframe";
      const isClay = shadingMode === "solid";

      const mat = new THREE.MeshPhysicalMaterial({
        color: isCut ? "#f59e0b" : isClay ? "#cbd5e1" : baseColor,
        metalness: isCut || isClay ? 0.08 : matPreset.metalness ?? 0.45,
        roughness: isClay ? 0.65 : matPreset.roughness ?? 0.35,
        clearcoat: isCut || isClay ? 0 : matPreset.clearcoat ?? 0.25,
        clearcoatRoughness: 0.2,
        transparent: isWire || (matPreset.transmission > 0.1),
        opacity: isCut ? 0.48 : isWire ? 0.32 : matPreset.transmission ? 0.65 : 1.0,
        wireframe: isWire,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !isCut && !isWire;
      mesh.receiveShadow = !isCut;
      mesh.position.set(cx, cy, cz);
      if (Array.isArray(el.rotation)) {
        mesh.rotation.set(el.rotation[0] || 0, el.rotation[1] || 0, el.rotation[2] || 0);
      }
      mesh.userData = {
        kind: "blender_object",
        id: el.id,
        sourceId: el.sourceId || el.id,
        origBounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
        payload: el,
      };

      if (shadingMode !== "wireframe") {
        const edges = new THREE.EdgesGeometry(geo, 22);
        const lineMat = new THREE.LineBasicMaterial({
          color: isSelected ? 0x00d4ff : isCut ? 0xf59e0b : 0x0f172a,
          transparent: true,
          opacity: isSelected ? 1.0 : 0.42,
        });
        const wire = new THREE.LineSegments(edges, lineMat);
        mesh.add(wire);
      }

      st.blenderGroup.add(mesh);
      st.meshById.set(el.id, mesh);
      st.pickables.push(mesh);

      if (!el.is_static && !isCut) {
        const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(cx, cy, cz), 1.0, 0xf43f5e, 0.26, 0.14);
        arrow.visible = false;
        arrow.userData = { bodyId: el.id };
        st.fxGroup.add(arrow);
        st.forceArrows.push(arrow);
      }
    }

    // Add visual line representations for Unreal Chaos Joints (Spring Isolators, Welds)
    for (const jnt of joints || []) {
      const lGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]);
      const lMat = new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 });
      const line = new THREE.Line(lGeo, lMat);
      line.userData = { jointId: jnt.id, bodyA: jnt.bodyA, bodyB: jnt.bodyB };
      st.fxGroup.add(line);
      st.jointLines.push(line);
    }

    for (const clash of clashReport?.hard_clashes || []) {
      const [cx, cy, cz] = clash.clash_center_xyz || [0, 3, 0];
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 20, 20),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xdc2626,
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 0.85,
        })
      );
      marker.position.set(cx, cy, cz);
      marker.userData = { kind: "clash", payload: clash };
      st.blenderGroup.add(marker);
      st.pickables.push(marker);
      st.clashMarkers.push(marker);
    }

    physicsWorldRef.current.setSolverProfile(solverProfile);
    physicsWorldRef.current.loadFromObjects(objects, joints);
    if (st.onPhysicsMetrics) {
      st.onPhysicsMetrics({ ...physicsWorldRef.current.metrics });
    }
    st.needsRender = true;
  }, [objects, joints, clashReport, selectedId, xray, sliceY, shadingMode, solverProfile, physicsResetTrigger]);

  // External Physics Action Signals (e.g. Impulse Kick button or Wake)
  useEffect(() => {
    if (!physicsActionSignal) return;
    const world = physicsWorldRef.current;
    if (physicsActionSignal.type === "poke" && physicsActionSignal.id) {
      const body = world.bodyMap.get(physicsActionSignal.id);
      const mass = body?.mass || 100;
      const imp = physicsActionSignal.velocityKick
        ? [
            physicsActionSignal.velocityKick[0] * mass,
            physicsActionSignal.velocityKick[1] * mass,
            physicsActionSignal.velocityKick[2] * mass,
          ]
        : physicsActionSignal.impulse || [0, 6 * mass, 0];
      world.applyImpulseAtPoint(physicsActionSignal.id, imp);
      stateRef.current.needsRender = true;
    } else if (physicsActionSignal.type === "wake") {
      world.wakeAll();
    }
  }, [physicsActionSignal]);

  // Single-step FixedUpdate trigger
  useEffect(() => {
    if (!physicsStepTrigger) return;
    const st = stateRef.current;
    const world = physicsWorldRef.current;
    world.setEnvironment(st.envConfig);
    world.setSolverProfile(st.solverProfile);
    world.wakeAll();
    world.fixedUpdate();
    for (const b of world.bodies) {
      const mesh = st.meshById.get(b.id);
      if (mesh) {
        mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
        if (b.quat) {
          mesh.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
        } else {
          mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
        }
      }
    }
    if (st.onPhysicsMetrics) {
      st.onPhysicsMetrics({ ...world.metrics });
    }
    st.needsRender = true;
  }, [physicsStepTrigger]);

  // Attach Blender TransformControls Gizmo when physics is paused and not in Impulse mode
  useEffect(() => {
    const st = stateRef.current;
    if (!st.gizmo) return;
    if (
      physicsPlaying ||
      viewMode !== "blender" ||
      transformMode === "select" ||
      transformMode === "impulse" ||
      !selectedId
    ) {
      st.gizmo.detach();
      st.gizmo.enabled = false;
      st.needsRender = true;
      return;
    }
    const target = st.meshById.get(selectedId);
    if (target) {
      st.gizmo.enabled = true;
      st.gizmo.setMode(transformMode);
      st.gizmo.attach(target);
    } else {
      st.gizmo.detach();
      st.gizmo.enabled = false;
    }
    st.needsRender = true;
  }, [viewMode, selectedId, transformMode, objects, physicsPlaying]);

  // Sculta GLB loader
  useEffect(() => {
    const st = stateRef.current;
    if (!st.glbGroup || !scultaGlbUrl) return;
    clearThreeGroup(st.glbGroup);
    const loader = new GLTFLoader();
    loader.load(
      scultaGlbUrl,
      (gltf) => {
        st.glbGroup.add(gltf.scene);
        st.needsRender = true;
      },
      undefined,
      () => {
        st.needsRender = true;
      }
    );
  }, [scultaGlbUrl]);

  // Mode visibility & Graph rebuild
  useEffect(() => {
    const st = stateRef.current;
    if (!st.blenderGroup || !st.glbGroup || !st.graphGroup) return;
    st.blenderGroup.visible = viewMode === "blender";
    st.glbGroup.visible = viewMode === "sculta_glb";
    st.graphGroup.visible = viewMode === "graph";
    if (st.fxGroup) st.fxGroup.visible = viewMode === "blender";
    if (viewMode !== "blender") {
      st.gizmo.detach();
      st.gizmo.enabled = false;
    }
    st.graphSim.render(graphData);
    st.needsRender = true;
  }, [viewMode, graphData]);

  return (
    <div ref={containerRef} className="canvas-stage">
      <canvas
        ref={canvasRef}
        id="three-canvas"
        role="img"
        aria-label="Interactive Blender BMesh, Sculta CAD, Unreal Chaos and NVIDIA/AMD 3D Simulation Viewport"
      />
    </div>
  );
}
