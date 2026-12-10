import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GraphMemoryScene } from "../sim3d/GraphMemoryScene.js";
import { MATERIAL_PRESETS } from "../sim3d/BlenderKernel.js";
import { UnityPhysicsWorld } from "../sim3d/UnityPhysicsWorld.js";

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
  objects,
  clashReport,
  graphData,
  scultaGlbUrl,
  selectedId,
  transformMode, // "select" | "translate" | "rotate" | "scale"
  xray,
  sliceY,
  paused,
  theme,
  // Unity Physics & Environment controls
  physicsPlaying,
  physicsStepTrigger,
  physicsResetTrigger,
  cameraResetTrigger,
  envConfig,
  onSelectObject,
  onTransformObject,
  onPhysicsMetrics,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  const physicsWorldRef = useRef(new UnityPhysicsWorld(envConfig));

  const stateRef = useRef({
    renderer: null,
    scene: null,
    camera: null,
    orbit: null,
    gizmo: null,
    grid: null,
    blenderGroup: null,
    glbGroup: null,
    graphGroup: null,
    envGroup: null,
    graphSim: null,
    meshById: new Map(),
    pickables: [],
    clashMarkers: [],
    clock: new THREE.Clock(),
    needsRender: true,
    paused: false,
    physicsPlaying: false,
    envConfig,
    onSelectObject,
    onTransformObject,
    onPhysicsMetrics,
  });

  stateRef.current.paused = paused;
  stateRef.current.physicsPlaying = physicsPlaying;
  stateRef.current.envConfig = envConfig;
  stateRef.current.onSelectObject = onSelectObject;
  stateRef.current.onTransformObject = onTransformObject;
  stateRef.current.onPhysicsMetrics = onPhysicsMetrics;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "default" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === "light" ? 0xf8fafc : 0x0b101b);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 250);
    camera.position.set(14.0, 8.2, 12.2);

    const orbit = new OrbitControls(camera, canvas);
    orbit.target.set(5.5, 2.0, 3.0);
    orbit.enableDamping = true;

    const gizmo = new TransformControls(camera, canvas);
    gizmo.setSize(0.85);
    scene.add(gizmo.getHelper());

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(14, 22, 12);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-10, 6, -8);
    scene.add(fillLight);

    const grid = new THREE.GridHelper(24, 24, 0x334155, 0x1e293b);
    grid.position.set(5.5, 0, 3.0);
    scene.add(grid);

    const blenderGroup = new THREE.Group();
    const glbGroup = new THREE.Group();
    const graphGroup = new THREE.Group();
    const envGroup = new THREE.Group();
    scene.add(blenderGroup);
    scene.add(glbGroup);
    scene.add(graphGroup);
    scene.add(envGroup);

    const graphSim = new GraphMemoryScene(graphGroup);

    stateRef.current = {
      ...stateRef.current,
      renderer,
      scene,
      camera,
      orbit,
      gizmo,
      grid,
      blenderGroup,
      glbGroup,
      graphGroup,
      envGroup,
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
      renderer.setSize(w, h, false);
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
      if (hits.length > 0 && stateRef.current.onSelectObject) {
        stateRef.current.onSelectObject(hits[0].object.userData);
      }
    };
    canvas.addEventListener("pointerdown", onPointerDown);

    let rafId;
    let lastRender = 0;
    let lastMetricsPush = 0;
    let prevNow = performance.now();

    const syncMeshesFromPhysics = () => {
      const world = physicsWorldRef.current;
      const st = stateRef.current;
      for (const b of world.bodies) {
        const mesh = st.meshById.get(b.id);
        if (mesh) {
          mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
          mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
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

    const animate = (now = 0) => {
      rafId = requestAnimationFrame(animate);
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      orbit.update();

      const st = stateRef.current;
      if (st.physicsPlaying && st.blenderGroup.visible) {
        physicsWorldRef.current.setEnvironment(st.envConfig);
        const stepped = physicsWorldRef.current.stepFrame(dtSec);
        if (stepped) {
          syncMeshesFromPhysics();
          st.needsRender = true;
          if (now - lastMetricsPush >= 90 && st.onPhysicsMetrics) {
            lastMetricsPush = now;
            st.onPhysicsMetrics({ ...physicsWorldRef.current.metrics });
          }
        }
      }

      const hasAnim =
        !st.paused &&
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
        renderer.render(scene, camera);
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
      graphSim.clear();
      gizmo.dispose();
      orbit.dispose();
      renderer.dispose();
    };
  }, []);

  // Camera reset
  useEffect(() => {
    if (!cameraResetTrigger) return;
    const st = stateRef.current;
    if (!st.camera || !st.orbit) return;
    st.camera.position.set(14.0, 8.2, 12.2);
    st.orbit.target.set(5.5, 2.0, 3.0);
    st.orbit.update();
    st.needsRender = true;
  }, [cameraResetTrigger]);

  // Theme sync
  useEffect(() => {
    const st = stateRef.current;
    if (!st.scene) return;
    st.scene.background = new THREE.Color(theme === "light" ? 0xf8fafc : 0x0b101b);
    st.needsRender = true;
  }, [theme]);

  // Environment overlays (Hydrostatic Flood Basin Water Plane & Wind Tunnel Arrows)
  useEffect(() => {
    const st = stateRef.current;
    if (!st.envGroup) return;
    clearThreeGroup(st.envGroup);
    physicsWorldRef.current.setEnvironment(envConfig);

    const waterY = Number(envConfig?.waterLevel ?? -100);
    if (waterY > -5) {
      const waterGeo = new THREE.BoxGeometry(24, Math.max(0.1, waterY), 16);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.24,
        roughness: 0.12,
        metalness: 0.1,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(5.5, waterY * 0.5, 3.0);
      st.envGroup.add(waterMesh);

      const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 16),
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

  // Blender Interactive Scene & Physics RigidBody Initialization
  useEffect(() => {
    const st = stateRef.current;
    if (!st.blenderGroup) return;

    st.gizmo.detach();
    clearThreeGroup(st.blenderGroup);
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

      let geo;
      if (el.shape === "sphere") {
        geo = new THREE.SphereGeometry(Math.max(sx, sy, sz) * 0.5, 22, 22);
      } else if (el.shape === "cone") {
        geo = new THREE.ConeGeometry(Math.max(sx, sz) * 0.5, sy, 24);
      } else if (el.shape === "torus") {
        const major = Math.max(0.14, Math.max(sx, sz) * 0.36);
        const tube = Math.max(0.04, Math.min(sx, sy, sz) * 0.18);
        geo = new THREE.TorusGeometry(major, tube, 14, 28);
        geo.rotateX(Math.PI / 2);
      } else if (el.shape === "cylinder" || el.category === "sprinkler") {
        geo = new THREE.CylinderGeometry(Math.max(sx, sz) * 0.5, Math.max(sx, sz) * 0.5, sy, 20);
      } else if (el.shape === "pipe" || el.category === "chw_pipe") {
        const radius = Math.max(0.04, Math.min(sy, sz) * 0.5);
        geo = new THREE.CylinderGeometry(radius, radius, sx, 16);
        geo.rotateZ(Math.PI / 2);
      } else {
        geo = new THREE.BoxGeometry(sx, sy, sz);
      }

      const isCut = el.op === "cut";
      const isSelected = el.id === selectedId || el.sourceId === selectedId;
      const matPreset = MATERIAL_PRESETS[el.material_type] || {};
      const baseColor = el.color || matPreset.color || (el.category === "chw_pipe" ? "#22c55e" : DISCIPLINE_HEX[el.discipline] || "#94a3b8");

      const mat = new THREE.MeshStandardMaterial({
        color: isCut ? "#f59e0b" : baseColor,
        metalness: isCut ? 0.1 : matPreset.metalness ?? 0.35,
        roughness: matPreset.roughness ?? 0.42,
        transparent: xray || isCut,
        opacity: isCut ? 0.48 : xray ? 0.35 : 0.94,
        wireframe: xray || isCut,
      });

      const mesh = new THREE.Mesh(geo, mat);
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

      const edges = new THREE.EdgesGeometry(geo);
      const lineMat = new THREE.LineBasicMaterial({
        color: isSelected ? 0x00d4ff : isCut ? 0xf59e0b : 0x1e293b,
        transparent: true,
        opacity: isSelected ? 1.0 : 0.65,
      });
      const wire = new THREE.LineSegments(edges, lineMat);
      mesh.add(wire);

      st.blenderGroup.add(mesh);
      st.meshById.set(el.id, mesh);
      st.pickables.push(mesh);
    }

    for (const clash of clashReport?.hard_clashes || []) {
      const [cx, cy, cz] = clash.clash_center_xyz || [0, 3, 0];
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 20, 20),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xdc2626,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.82,
        })
      );
      marker.position.set(cx, cy, cz);
      marker.userData = { kind: "clash", payload: clash };
      st.blenderGroup.add(marker);
      st.pickables.push(marker);
      st.clashMarkers.push(marker);
    }

    physicsWorldRef.current.loadFromObjects(objects);
    if (st.onPhysicsMetrics) {
      st.onPhysicsMetrics({ ...physicsWorldRef.current.metrics });
    }
    st.needsRender = true;
  }, [objects, clashReport, selectedId, xray, sliceY, physicsResetTrigger]);

  // Single-step fixed physics trigger
  useEffect(() => {
    if (!physicsStepTrigger) return;
    const st = stateRef.current;
    const world = physicsWorldRef.current;
    world.setEnvironment(st.envConfig);
    world.fixedUpdate();
    for (const b of world.bodies) {
      const mesh = st.meshById.get(b.id);
      if (mesh) {
        mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
        mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
      }
    }
    if (st.onPhysicsMetrics) {
      st.onPhysicsMetrics({ ...world.metrics });
    }
    st.needsRender = true;
  }, [physicsStepTrigger]);

  // Attach Blender TransformControls Gizmo to selected mesh when physics is paused
  useEffect(() => {
    const st = stateRef.current;
    if (!st.gizmo) return;
    if (physicsPlaying || viewMode !== "blender" || transformMode === "select" || !selectedId) {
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
        aria-label="Interactive Blender CAD and Unity Physics 3D Simulation Viewport"
      />
    </div>
  );
}
