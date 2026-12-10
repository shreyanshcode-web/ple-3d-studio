import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Box,
  Building2,
  Camera,
  CheckCircle2,
  Copy,
  Cpu,
  Cylinder,
  Download,
  Flame,
  Layers,
  Lock,
  Maximize2,
  Moon,
  MousePointer,
  Move,
  Network,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Waves,
  Wrench,
} from "lucide-react";

import { FALLBACK_SCENE, localDetectClashes } from "../api/telemetryClient.js";
import { ThreeViewport } from "../components/ThreeViewport.jsx";
import { DecryptedText } from "../components/reactbits/DecryptedText.jsx";
import { StarBorder } from "../components/reactbits/MotionPrimitives.jsx";
import {
  MATERIAL_PRESETS,
  PRIMITIVE_CATALOG,
  createBlenderPrimitive,
  createPhysicsTestBenchScene,
  expandBlenderScene,
  normalizeBlenderObject,
} from "../sim3d/BlenderKernel.js";
import { PHYSICS_ENVIRONMENTS } from "../sim3d/UnityPhysicsWorld.js";
import { DISCIPLINE_SANDBOX_OBJECTS, objectsToScultaPipe } from "../sim3d/scultaCodegen.js";

export function SimulationPlane({
  client,
  snapshot,
  initialDiscipline = "mechanical",
  initialPreset = "",
  paused,
  onTogglePaused,
  theme,
  onToggleTheme,
  onBackToLanding,
  onSyncTelemetry,
}) {
  const [discipline, setDiscipline] = useState(
    initialDiscipline === "graph" ? "mechanical" : initialDiscipline || "mechanical"
  );
  const [viewMode, setViewMode] = useState(initialDiscipline === "graph" ? "graph" : "blender");
  const [inspectorTab, setInspectorTab] = useState(
    initialDiscipline === "graph" ? "memory" : initialPreset === "testbench" ? "physics" : "outliner"
  );
  const [transformMode, setTransformMode] = useState("translate");
  const [xray, setXray] = useState(false);
  const [sliceY, setSliceY] = useState(5.6);

  // Unity Physics & Custom Environment State
  const [envKey, setEnvKey] = useState(initialPreset === "testbench" ? "flood" : "earth");
  const [customEnv, setCustomEnv] = useState({
    gravityY: -9.81,
    windX: 0,
    windZ: 0,
    waterLevel: -100,
    seismicG: 0,
    airDensity: 1.225,
  });
  const [physicsPlaying, setPhysicsPlaying] = useState(initialPreset === "testbench");
  const [physicsStepTrigger, setPhysicsStepTrigger] = useState(0);
  const [physicsResetTrigger, setPhysicsResetTrigger] = useState(0);
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0);
  const [physicsMetrics, setPhysicsMetrics] = useState({
    simTime: 0,
    ke: 0,
    pe: 0,
    maxBearingKpa: 0,
    peakImpactKn: 0,
    contacts: 0,
    submergedCount: 0,
  });
  const [serverPhysicsReport, setServerPhysicsReport] = useState(null);
  const [serverPhysicsBusy, setServerPhysicsBusy] = useState(false);

  // Blender Base Data-blocks + Expanded Modifier Instances
  const [baseObjects, setBaseObjects] = useState(() => {
    if (initialPreset === "testbench") return createPhysicsTestBenchScene();
    const d = initialDiscipline === "graph" ? "mechanical" : initialDiscipline;
    const raw =
      d === "mechanical"
        ? snapshot?.scene?.elements || FALLBACK_SCENE.elements
        : DISCIPLINE_SANDBOX_OBJECTS[d] || FALLBACK_SCENE.elements;
    return raw.map(normalizeBlenderObject);
  });

  const expandedObjects = useMemo(() => expandBlenderScene(baseObjects), [baseObjects]);
  const [selectedId, setSelectedId] = useState(() => baseObjects[baseObjects.length - 1]?.id || null);
  const [selectedMeta, setSelectedMeta] = useState(null);
  const [clashReport, setClashReport] = useState(() => localDetectClashes(expandedObjects));

  // Sculta Compiler State
  const [scultaTemplates, setScultaTemplates] = useState({});
  const [scultaVersion, setScultaVersion] = useState("sculta 0.4.6");
  const [scultaCode, setScultaCode] = useState(() => objectsToScultaPipe(expandedObjects, "PLE Studio Scene"));
  const [scultaResult, setScultaResult] = useState(null);
  const [scultaBusy, setScultaBusy] = useState(false);
  const [scultaError, setScultaError] = useState("");

  // AI 3D Co-Pilot Agent State
  const [agentPrompt, setAgentPrompt] = useState("");
  const [agentMode, setAgentMode] = useState("append");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentBanner, setAgentBanner] = useState("");
  const [agentLog, setAgentLog] = useState([]);

  // Graph Memory Search
  const [queryText, setQueryText] = useState("");
  const [queryOutput, setQueryOutput] = useState(
    "Query InsightForge MCP graph memory to inspect active & superseded engineering parameters."
  );

  useEffect(() => {
    client.fetchScultaTemplates().then((tplRes) => {
      if (tplRes?.version) setScultaVersion(tplRes.version);
      if (tplRes?.templates) setScultaTemplates(tplRes.templates);
    });
  }, [client]);

  const activeEnvConfig = useMemo(() => {
    if (envKey !== "custom") {
      return PHYSICS_ENVIRONMENTS[envKey] || PHYSICS_ENVIRONMENTS.earth;
    }
    return {
      key: "custom",
      label: "Custom Environment",
      gravity: [0, Number(customEnv.gravityY), 0],
      airDensity: Number(customEnv.airDensity),
      wind: [Number(customEnv.windX), 0, Number(customEnv.windZ)],
      waterLevel: Number(customEnv.waterLevel),
      fluidDensity: 1000,
      seismicG: Number(customEnv.seismicG),
      seismicHz: 2.2,
    };
  }, [envKey, customEnv]);

  // Blender G/R/S/Esc keyboard shortcuts when not typing
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (k === "g") setTransformMode("translate");
      else if (k === "r") setTransformMode("rotate");
      else if (k === "s") setTransformMode("scale");
      else if (e.key === "Escape") setTransformMode("select");
      else if (k === " ") {
        e.preventDefault();
        setPhysicsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const syncAfterModelChange = useCallback(
    async (nextBase, label = `PLE ${discipline.toUpperCase()} Plane`) => {
      const expanded = expandBlenderScene(nextBase);
      const report = await client.checkClashes(expanded, `studio-${discipline}`);
      setClashReport(report);
      setScultaCode(objectsToScultaPipe(expanded, label));
    },
    [client, discipline]
  );

  const loadDisciplineScene = (id) => {
    setPhysicsPlaying(false);
    setPhysicsResetTrigger((n) => n + 1);
    if (id === "graph") {
      setViewMode("graph");
      setInspectorTab("memory");
      return;
    }
    if (id === "testbench") {
      setViewMode("blender");
      setDiscipline("mechanical");
      const bench = createPhysicsTestBenchScene();
      setBaseObjects(bench);
      setSelectedId("DROP_STEEL");
      setInspectorTab("physics");
      syncAfterModelChange(bench, "Multi-Env Unity Physics Bench");
      return;
    }
    setViewMode("blender");
    setDiscipline(id);
    const raw =
      id === "mechanical"
        ? structuredClone(snapshot?.scene?.elements || FALLBACK_SCENE.elements)
        : structuredClone(DISCIPLINE_SANDBOX_OBJECTS[id] || []);
    const next = raw.map(normalizeBlenderObject);
    setBaseObjects(next);
    setSelectedId(next[next.length - 1]?.id || null);
    setSelectedMeta(null);
    if (scultaTemplates[id]?.code) {
      setScultaCode(scultaTemplates[id].code);
      client.checkClashes(expandBlenderScene(next), `studio-${id}`).then(setClashReport);
    } else {
      syncAfterModelChange(next, `PLE ${id.toUpperCase()} Sandbox`);
    }
  };

  const handleSelectEnvPreset = (nextKey) => {
    setEnvKey(nextKey);
    const preset = PHYSICS_ENVIRONMENTS[nextKey];
    if (preset && nextKey !== "custom") {
      setCustomEnv({
        gravityY: preset.gravity[1],
        windX: preset.wind[0],
        windZ: preset.wind[2],
        waterLevel: preset.waterLevel,
        seismicG: preset.seismicG,
        airDensity: preset.airDensity,
      });
    }
  };

  const handleTransformObject = useCallback(
    (id, bounds) => {
      setBaseObjects((prev) => {
        const next = prev.map((el) => (el.id === id ? { ...el, ...bounds } : el));
        syncAfterModelChange(next);
        return next;
      });
    },
    [syncAfterModelChange]
  );

  const handleAddPrimitive = (preset) => {
    const newEl = createBlenderPrimitive(preset, discipline);
    const next = [...baseObjects, newEl];
    setBaseObjects(next);
    setSelectedId(newEl.id);
    setViewMode("blender");
    syncAfterModelChange(next);
  };

  const handleDuplicateSelected = () => {
    const src = baseObjects.find((o) => o.id === selectedId);
    if (!src) return;
    const uid = `${src.id}_COPY_${Math.floor(Math.random() * 90 + 10)}`;
    const nextEl = normalizeBlenderObject({
      ...structuredClone(src),
      id: uid,
      name: `${src.name} Copy`,
      min_xyz: [src.min_xyz[0] + 0.45, src.min_xyz[1], src.min_xyz[2] + 0.45],
      max_xyz: [src.max_xyz[0] + 0.45, src.max_xyz[1], src.max_xyz[2] + 0.45],
    });
    const next = [...baseObjects, nextEl];
    setBaseObjects(next);
    setSelectedId(uid);
    syncAfterModelChange(next);
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    const next = baseObjects.filter((o) => o.id !== selectedId);
    setBaseObjects(next);
    setSelectedId(next[0]?.id || null);
    syncAfterModelChange(next);
  };

  const updateSelectedProp = (patchFn) => {
    if (!selectedId) return;
    setBaseObjects((prev) => {
      const next = prev.map((el) => (el.id === selectedId ? normalizeBlenderObject(patchFn(el)) : el));
      syncAfterModelChange(next);
      return next;
    });
  };

  const handleUpdateNumericBound = (axisIdx, which, value) => {
    const num = Number(value);
    if (Number.isNaN(num)) return;
    const el = baseObjects.find((o) => o.id === selectedId);
    if (!el) return;
    const min = [...el.min_xyz];
    const max = [...el.max_xyz];
    const curSize = max[axisIdx] - min[axisIdx];
    const curCenter = (min[axisIdx] + max[axisIdx]) * 0.5;
    if (which === "center") {
      min[axisIdx] = Number((num - curSize * 0.5).toFixed(3));
      max[axisIdx] = Number((num + curSize * 0.5).toFixed(3));
    } else if (which === "size" && num >= 0.05) {
      min[axisIdx] = Number((curCenter - num * 0.5).toFixed(3));
      max[axisIdx] = Number((curCenter + num * 0.5).toFixed(3));
    }
    handleTransformObject(el.id, { min_xyz: min, max_xyz: max });
  };

  const handleResolveClash = async () => {
    setDiscipline("mechanical");
    setViewMode("blender");
    setPhysicsPlaying(false);
    const resolved = await client.resolveDemoClash({ elements: expandedObjects });
    const next = (resolved.scene?.elements || baseObjects).map(normalizeBlenderObject);
    setBaseObjects(next);
    setClashReport(resolved.clashReport);
    setScultaCode(objectsToScultaPipe(expandBlenderScene(next), "Mechanical Clash-Free Reroute"));
  };

  const handleVerifyPhysicsServer = async () => {
    setServerPhysicsBusy(true);
    setInspectorTab("physics");
    try {
      const overrides =
        envKey === "custom"
          ? {
              gravity: [0, Number(customEnv.gravityY), 0],
              wind: [Number(customEnv.windX), 0, Number(customEnv.windZ)],
              water_level: Number(customEnv.waterLevel),
              seismic_g: Number(customEnv.seismicG),
              air_density: Number(customEnv.airDensity),
            }
          : null;
      const res = await client.simulatePhysics({
        elements: expandedObjects,
        environment: envKey === "custom" ? "earth" : envKey,
        steps: 120,
        envOverrides: overrides,
      });
      setServerPhysicsReport(res);
    } finally {
      setServerPhysicsBusy(false);
    }
  };

  const handleRunScultaCompile = async () => {
    setScultaBusy(true);
    setScultaError("");
    setInspectorTab("sculta");
    try {
      const res = await client.evalSculta(scultaCode, { strict: true, critique: true, unit: "m" });
      setScultaResult(res);
      if (res.ok && res.urls?.glb) {
        setViewMode("sculta_glb");
      }
      if (res.clash_report && Object.keys(res.clash_report).length > 0) {
        setClashReport(res.clash_report);
      }
      if (onSyncTelemetry) await onSyncTelemetry();
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setScultaBusy(false);
    }
  };

  const handleRunCadAgent = async (overridePrompt = null, overrideMode = null) => {
    const prompt = (typeof overridePrompt === "string" ? overridePrompt : agentPrompt).trim();
    if (!prompt) return;
    const useMode = overrideMode || agentMode;
    setAgentBusy(true);
    setScultaError("");
    setPhysicsPlaying(false);
    try {
      const res = await client.runCadAgent({
        prompt,
        discipline,
        mode: useMode,
        objects: expandedObjects,
      });
      if (Array.isArray(res.objects)) {
        const next = res.objects.map(normalizeBlenderObject);
        setBaseObjects(next);
      }
      if (res.added_objects?.length) {
        setSelectedId(res.added_objects[0].id);
      }
      if (res.sculta_code) setScultaCode(res.sculta_code);
      if (res.sculta_result) setScultaResult(res.sculta_result);
      if (res.clash_report) setClashReport(res.clash_report);
      setViewMode("blender");
      setTransformMode("translate");
      setAgentBanner(res.agent_message || "AI agent built and verified 3D geometry.");
      setAgentLog((prev) => [
        {
          prompt,
          message: res.agent_message,
          added: (res.added_objects || []).map((o) => o.name),
          watertight: res.sculta_result?.diagnostics?.all_watertight,
          clashFree: res.clash_report?.clash_free,
        },
        ...prev.slice(0, 7),
      ]);
      if (typeof overridePrompt !== "string") setAgentPrompt("");
      if (onSyncTelemetry) await onSyncTelemetry();
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };

  const handleGraphSearch = async (e) => {
    e.preventDefault();
    if (!snapshot) return;
    const q = queryText.trim() || "chilled_water_flow";
    const res = await client.queryGraph(q, snapshot.graph);
    setQueryOutput(JSON.stringify(res, null, 2));
  };

  const selectedObj = useMemo(
    () => baseObjects.find((o) => o.id === selectedId) || null,
    [baseObjects, selectedId]
  );

  const st = snapshot?.state || {};
  const cacheStats = st.cache_stats || {};
  const auditStats = st.audit_status || { valid: true, verified_count: 0 };

  return (
    <div className={`plane-root theme-${theme}`}>
      {/* Slim Top Navigation & Simulation Transport Bar */}
      <header className="plane-topbar">
        <div className="plane-brand-row">
          <button type="button" className="btn-ghost" onClick={onBackToLanding}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Overview</span>
          </button>

          <div className="scene-switch-pills">
            {[
              { id: "mechanical", label: "Mechanical" },
              { id: "structural", label: "Structural" },
              { id: "civil", label: "Civil" },
              { id: "electrical", label: "Electrical" },
              { id: "testbench", label: "Physics Testbench" },
              { id: "graph", label: "3D Graph" },
            ].map((item) => {
              const active =
                item.id === "graph"
                  ? viewMode === "graph"
                  : item.id === discipline && viewMode !== "graph";
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`tab-btn compact ${active ? "active" : ""}`}
                  onClick={() => loadDisciplineScene(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Unity Physics Transport + Environment Selector */}
        <div className="physics-transport">
          <label className="env-select-wrap">
            <Activity size={13} aria-hidden="true" />
            <select
              aria-label="Simulation Environment"
              value={envKey}
              onChange={(e) => handleSelectEnvPreset(e.target.value)}
            >
              {Object.values(PHYSICS_ENVIRONMENTS).map((env) => (
                <option key={env.key} value={env.key}>
                  {env.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={`tab-btn compact ${physicsPlaying ? "active" : ""}`}
            onClick={() => setPhysicsPlaying((p) => !p)}
            title="Play/Pause 60Hz FixedUpdate Physics (Space)"
          >
            {physicsPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{physicsPlaying ? "Pause Sim" : "Simulate"}</span>
          </button>

          <button
            type="button"
            className="tab-btn compact"
            disabled={physicsPlaying}
            onClick={() => setPhysicsStepTrigger((n) => n + 1)}
            title="Step 1 FixedUpdate frame (1/60s)"
          >
            <SkipForward size={13} />
          </button>

          <button
            type="button"
            className="tab-btn compact"
            onClick={() => {
              setPhysicsPlaying(false);
              setPhysicsResetTrigger((n) => n + 1);
            }}
            title="Reset Rigid-Body Positions"
          >
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            className="tab-btn compact"
            onClick={() => setCameraResetTrigger((n) => n + 1)}
            title="Reset Viewport Camera"
          >
            <Camera size={13} />
          </button>

          <button
            type="button"
            className="tab-btn compact"
            onClick={onTogglePaused}
            title="Pause/Resume Background Animations"
          >
            {paused ? <Play size={12} /> : <Pause size={12} />}
          </button>

          <button
            type="button"
            className="tab-btn compact"
            onClick={onToggleTheme}
            title="Toggle Light / Dark Theme"
          >
            {theme === "light" ? <Moon size={13} /> : <Sun size={13} />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Plane: Blender Tool Shelf | Center 3D Plane | 4-Tab Inspector */}
      <main className="plane-workspace">
        {/* Left Blender Modeling Shelf */}
        <aside className="blender-shelf" aria-label="Blender Modeling Tools">
          <div className="shelf-section">
            <span className="shelf-label">Gizmo</span>
            {[
              { id: "select", title: "Select (Esc)", icon: MousePointer },
              { id: "translate", title: "Move (G)", icon: Move },
              { id: "rotate", title: "Rotate (R)", icon: RotateCw },
              { id: "scale", title: "Scale (S)", icon: Maximize2 },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  className={`shelf-btn ${transformMode === tool.id ? "active" : ""}`}
                  onClick={() => setTransformMode(tool.id)}
                  title={tool.title}
                >
                  <Icon size={14} />
                  <span>{tool.id === "translate" ? "Move" : tool.id.charAt(0).toUpperCase() + tool.id.slice(1)}</span>
                </button>
              );
            })}
          </div>

          <div className="shelf-section">
            <span className="shelf-label">Add Mesh</span>
            {PRIMITIVE_CATALOG.map((p) => (
              <button
                key={p.key}
                type="button"
                className="shelf-btn"
                onClick={() => handleAddPrimitive(p)}
                title={`Add ${p.label}`}
              >
                {p.key === "cut" ? <Scissors size={14} /> : p.key === "cylinder" ? <Cylinder size={14} /> : <Plus size={14} />}
                <span>{p.key.charAt(0).toUpperCase() + p.key.slice(1)}</span>
              </button>
            ))}
          </div>

          <div className="shelf-section">
            <span className="shelf-label">Render</span>
            <button
              type="button"
              className={`shelf-btn ${viewMode === "blender" ? "active" : ""}`}
              onClick={() => setViewMode("blender")}
            >
              <Box size={14} />
              <span>Plane</span>
            </button>
            <button
              type="button"
              className={`shelf-btn ${viewMode === "sculta_glb" ? "active" : ""}`}
              disabled={!scultaResult?.urls?.glb}
              onClick={() => setViewMode("sculta_glb")}
            >
              <Sparkles size={14} />
              <span>Sculta</span>
            </button>
            <button
              type="button"
              className={`shelf-btn ${viewMode === "graph" ? "active" : ""}`}
              onClick={() => setViewMode("graph")}
            >
              <Network size={14} />
              <span>Graph</span>
            </button>
            <button
              type="button"
              className={`shelf-btn ${xray ? "active" : ""}`}
              onClick={() => setXray((x) => !x)}
            >
              <Layers size={14} />
              <span>X-Ray</span>
            </button>
          </div>
        </aside>

        {/* Center Viewport + AI Co-Pilot + Physics HUD */}
        <section className="plane-center" aria-label="Interactive 3D Simulation Plane">
          {/* AI 3D Co-Pilot Bar */}
          <div className="agent-copilot-bar">
            <form
              className="agent-prompt-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleRunCadAgent();
              }}
            >
              <Sparkles size={15} className="agent-spark" aria-hidden="true" />
              <input
                type="text"
                value={agentPrompt}
                onChange={(e) => setAgentPrompt(e.target.value)}
                placeholder="Ask 3D AI Co-Pilot (e.g. 'Create steel W14x90 bay, 4 sprinkler heads, and CHW manifold')..."
                aria-label="AI 3D Co-Pilot instruction"
                disabled={agentBusy}
              />
              <select
                value={agentMode}
                onChange={(e) => setAgentMode(e.target.value)}
                className="agent-mode-select"
                aria-label="Object creation mode"
              >
                <option value="append">Append</option>
                <option value="replace">Replace</option>
              </select>
              <button type="submit" className="btn-primary" disabled={agentBusy}>
                {agentBusy ? "Building..." : "Create & Compile"}
              </button>
            </form>

            <div className="agent-presets">
              <button
                type="button"
                className="preset-chip"
                onClick={() => handleRunCadAgent("Create structural frame bay with 2 girders and 2 steel columns", "replace")}
                disabled={agentBusy}
              >
                + Structural Bay
              </button>
              <button
                type="button"
                className="preset-chip"
                onClick={() => handleRunCadAgent("Add a chilled water supply pipe and 4 NFPA 13 sprinkler heads", "append")}
                disabled={agentBusy}
              >
                + CHW &amp; Sprinklers
              </button>
              <button
                type="button"
                className="preset-chip"
                onClick={() => loadDisciplineScene("testbench")}
              >
                + Physics Drop/Flood Bench
              </button>
              <label className="control-inline" style={{ marginLeft: "auto" }}>
                <span>Slice Y: {sliceY.toFixed(1)}m</span>
                <input
                  type="range"
                  min="1.0"
                  max="6.5"
                  step="0.2"
                  value={sliceY}
                  onChange={(e) => setSliceY(parseFloat(e.target.value))}
                />
              </label>
              {clashReport && !clashReport.clash_free && (
                <button type="button" className="btn-primary" onClick={handleResolveClash}>
                  <Wrench size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                  Resolve Clash
                </button>
              )}
            </div>

            {agentBanner && (
              <div className="agent-status-banner">
                <strong>AI 3D Agent:</strong> {agentBanner}
              </div>
            )}
          </div>

          {/* Full-Height Three.js Canvas */}
          <div className="plane-viewport-wrap">
            <ThreeViewport
              viewMode={viewMode}
              objects={expandedObjects}
              clashReport={clashReport}
              graphData={snapshot?.graph}
              scultaGlbUrl={scultaResult?.urls?.glb || ""}
              selectedId={selectedId}
              transformMode={transformMode}
              xray={xray}
              sliceY={sliceY}
              paused={paused}
              theme={theme}
              physicsPlaying={physicsPlaying}
              physicsStepTrigger={physicsStepTrigger}
              physicsResetTrigger={physicsResetTrigger}
              cameraResetTrigger={cameraResetTrigger}
              envConfig={activeEnvConfig}
              onSelectObject={(meta) => {
                setSelectedMeta(meta);
                if (meta?.kind === "blender_object" && (meta.sourceId || meta.id)) {
                  setSelectedId(meta.sourceId || meta.id);
                }
              }}
              onTransformObject={handleTransformObject}
              onPhysicsMetrics={setPhysicsMetrics}
            />

            {/* Status Badges inside Viewport */}
            {viewMode === "blender" && clashReport && (
              <div className={`clash-banner ${clashReport.clash_free ? "ok" : "err"}`}>
                {clashReport.clash_free ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                <span>
                  {clashReport.clash_free
                    ? `CLASH-FREE (${expandedObjects.length} instances)`
                    : `${clashReport.hard_clash_count} HARD CLASH`}
                </span>
              </div>
            )}

            <div className="env-hud-pill">
              <DecryptedText
                text={`${activeEnvConfig.shortLabel} | t=${physicsMetrics.simTime}s | KE=${physicsMetrics.ke}J`}
              />
            </div>
          </div>

          {/* Bottom Unity Physics & Harness Telemetry Strip */}
          <footer className="plane-hud-bar">
            <span><strong>Time:</strong> {physicsMetrics.simTime} s</span>
            <span><strong>KE:</strong> {physicsMetrics.ke} J</span>
            <span><strong>PE:</strong> {physicsMetrics.pe} J</span>
            <span><strong>Max Bearing:</strong> {physicsMetrics.maxBearingKpa} kPa</span>
            <span><strong>Peak Impact:</strong> {physicsMetrics.peakImpactKn} kN</span>
            <span><strong>Contacts:</strong> {physicsMetrics.contacts}</span>
            <span><strong>Submerged:</strong> {physicsMetrics.submergedCount}</span>
            <span style={{ marginLeft: "auto" }}>
              <strong>Cache:</strong> L1 {cacheStats.l1_hits || 0} / L2 {cacheStats.l2_hits || 0} ·{" "}
              <strong>Audit:</strong> {auditStats.valid ? "Merkle OK" : "ERR"}
            </span>
          </footer>
        </section>

        {/* Right 4-Tab Engineering Inspector */}
        <aside className="plane-inspector" aria-label="Object, Physics, Sculta & Memory Inspector">
          <div className="inspector-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "outliner"}
              className={inspectorTab === "outliner" ? "active" : ""}
              onClick={() => setInspectorTab("outliner")}
            >
              Outliner
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "physics"}
              className={inspectorTab === "physics" ? "active" : ""}
              onClick={() => setInspectorTab("physics")}
            >
              Physics
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "sculta"}
              className={inspectorTab === "sculta" ? "active" : ""}
              onClick={() => setInspectorTab("sculta")}
            >
              Sculta
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "memory"}
              className={inspectorTab === "memory" ? "active" : ""}
              onClick={() => setInspectorTab("memory")}
            >
              Memory
            </button>
          </div>

          {inspectorTab === "outliner" && (
            <div className="tab-content" role="tabpanel">
              <div className="outliner-toolbar">
                <strong>Scene Objects ({baseObjects.length})</strong>
                <div className="outliner-btns">
                  <button type="button" className="mini-btn" onClick={handleDuplicateSelected} title="Duplicate Selected">
                    <Copy size={13} />
                  </button>
                  <button type="button" className="mini-btn danger" onClick={handleDeleteSelected} title="Delete Selected">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div className="outliner-list">
                {baseObjects.map((o) => (
                  <div
                    key={o.id}
                    className={`outliner-item ${o.id === selectedId ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedId(o.id);
                      setViewMode("blender");
                    }}
                  >
                    <div className="outliner-left">
                      <span className="swatch" style={{ background: o.op === "cut" ? "#f59e0b" : o.color || "#64748b" }} />
                      <span className="outliner-name">{o.name}</span>
                    </div>
                    <div className="outliner-ops">
                      {o.modifiers?.arrayCount > 1 && <span className="badge-mini">x{o.modifiers.arrayCount}</span>}
                      <button
                        type="button"
                        className="mini-chip"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSelectedProp((el) => ({
                            ...el,
                            body_type: el.body_type === "static" ? "dynamic" : "static",
                            is_static: el.body_type !== "static",
                          }));
                          setSelectedId(o.id);
                        }}
                        title="Toggle Static Anchor vs Dynamic RigidBody"
                      >
                        {o.body_type === "static" ? <Lock size={11} /> : <Unlock size={11} />}
                      </button>
                      <button
                        type="button"
                        className={`op-badge ${o.op === "cut" ? "cut" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = baseObjects.map((item) =>
                            item.id === o.id ? { ...item, op: item.op === "cut" ? "solid" : "cut" } : item
                          );
                          setBaseObjects(next);
                          syncAfterModelChange(next);
                        }}
                      >
                        {o.op === "cut" ? "CUT" : "SOL"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {selectedObj && (
                <div className="prop-editor">
                  <h4>{selectedObj.name} — Data-Block</h4>
                  <div className="prop-grid">
                    {["X", "Y", "Z"].map((axis, idx) => {
                      const center = ((selectedObj.min_xyz[idx] + selectedObj.max_xyz[idx]) * 0.5).toFixed(2);
                      const size = (selectedObj.max_xyz[idx] - selectedObj.min_xyz[idx]).toFixed(2);
                      return (
                        <div key={axis} className="prop-row">
                          <span className="axis-tag">{axis}</span>
                          <label>
                            Pos
                            <input
                              type="number"
                              step="0.1"
                              value={center}
                              onChange={(e) => handleUpdateNumericBound(idx, "center", e.target.value)}
                            />
                          </label>
                          <label>
                            Size
                            <input
                              type="number"
                              step="0.1"
                              min="0.05"
                              value={size}
                              onChange={(e) => handleUpdateNumericBound(idx, "size", e.target.value)}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>

                  {/* Material & RigidBody Controls */}
                  <div className="mod-card">
                    <h5>Material &amp; Blender Modifiers</h5>
                    <div className="mod-row">
                      <label>
                        Material
                        <select
                          value={selectedObj.material_type || "steel"}
                          onChange={(e) => {
                            const mat = MATERIAL_PRESETS[e.target.value];
                            updateSelectedProp((el) => ({
                              ...el,
                              material_type: e.target.value,
                              density_kg_m3: mat.density,
                              color: mat.color,
                              restitution: mat.restitution,
                              friction: mat.friction,
                            }));
                          }}
                        >
                          {Object.entries(MATERIAL_PRESETS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label} ({v.density} kg/m³)
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="mod-two-col">
                      <label>
                        Array Count
                        <input
                          type="number"
                          min="1"
                          max="6"
                          value={selectedObj.modifiers?.arrayCount || 1}
                          onChange={(e) =>
                            updateSelectedProp((el) => ({
                              ...el,
                              modifiers: { ...el.modifiers, arrayCount: Number(e.target.value) || 1 },
                            }))
                          }
                        />
                      </label>
                      <label>
                        Mirror Axis
                        <select
                          value={selectedObj.modifiers?.mirrorAxis || ""}
                          onChange={(e) =>
                            updateSelectedProp((el) => ({
                              ...el,
                              modifiers: { ...el.modifiers, mirrorAxis: e.target.value },
                            }))
                          }
                        >
                          <option value="">None</option>
                          <option value="x">Mirror X</option>
                          <option value="z">Mirror Z</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {inspectorTab === "physics" && (
            <div className="tab-content" role="tabpanel">
              <div className="sculta-header">
                <h3>Unity FixedUpdate Environment</h3>
                <span className="pill">60 Hz · 4 Substeps</span>
              </div>
              <p className="subtitle" style={{ marginBottom: 8 }}>
                {activeEnvConfig.desc || "Configure gravity, wind velocity, flood stage, or ASCE 7 seismic table."}
              </p>

              <div className="env-preset-grid">
                {Object.values(PHYSICS_ENVIRONMENTS).map((env) => (
                  <button
                    key={env.key}
                    type="button"
                    className={`env-chip ${envKey === env.key ? "active" : ""}`}
                    onClick={() => handleSelectEnvPreset(env.key)}
                  >
                    {env.shortLabel}
                  </button>
                ))}
              </div>

              <div className="mod-card" style={{ marginTop: 10 }}>
                <h5>Custom Environmental Force Field</h5>
                <div className="slider-row">
                  <span>Gravity Y ({customEnv.gravityY} m/s²)</span>
                  <input
                    type="range"
                    min="-20"
                    max="2"
                    step="0.2"
                    value={customEnv.gravityY}
                    onChange={(e) => {
                      setEnvKey("custom");
                      setCustomEnv((p) => ({ ...p, gravityY: parseFloat(e.target.value) }));
                    }}
                  />
                </div>
                <div className="slider-row">
                  <span>Wind X ({customEnv.windX} m/s)</span>
                  <input
                    type="range"
                    min="-35"
                    max="35"
                    step="1"
                    value={customEnv.windX}
                    onChange={(e) => {
                      setEnvKey("custom");
                      setCustomEnv((p) => ({ ...p, windX: parseFloat(e.target.value) }));
                    }}
                  />
                </div>
                <div className="slider-row">
                  <span>Flood Water Y ({customEnv.waterLevel <= -5 ? "Dry" : `${customEnv.waterLevel} m`})</span>
                  <input
                    type="range"
                    min="-5"
                    max="4.5"
                    step="0.2"
                    value={Math.max(-5, customEnv.waterLevel)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setEnvKey("custom");
                      setCustomEnv((p) => ({ ...p, waterLevel: val <= -4.5 ? -100 : val }));
                    }}
                  />
                </div>
                <div className="slider-row">
                  <span>Seismic ASCE 7 ({customEnv.seismicG} g)</span>
                  <input
                    type="range"
                    min="0"
                    max="1.2"
                    step="0.05"
                    value={customEnv.seismicG}
                    onChange={(e) => {
                      setEnvKey("custom");
                      setCustomEnv((p) => ({ ...p, seismicG: parseFloat(e.target.value) }));
                    }}
                  />
                </div>
              </div>

              <div className="sculta-actions">
                <button type="button" className="btn-primary" onClick={handleVerifyPhysicsServer} disabled={serverPhysicsBusy}>
                  <Waves size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
                  {serverPhysicsBusy ? "Simulating..." : "Verify 120-Step Physics on Harness"}
                </button>
                <button type="button" className="btn-secondary" onClick={() => loadDisciplineScene("testbench")}>
                  Load Drop/Buoyancy Bench
                </button>
              </div>

              {serverPhysicsReport && (
                <div className="detail-card">
                  <h4>Deterministic Harness Physics Verification ({serverPhysicsReport.environment})</h4>
                  <p style={{ margin: "4px 0", fontSize: 12 }}>
                    Sim Time: <strong>{serverPhysicsReport.sim_time_sec}s</strong> · KE:{" "}
                    <strong>{serverPhysicsReport.total_kinetic_energy_j} J</strong> · Max Bearing:{" "}
                    <strong>{serverPhysicsReport.max_bearing_pressure_kpa} kPa</strong>
                  </p>
                  <pre className="json-pre">{JSON.stringify(serverPhysicsReport.bodies?.slice(0, 5), null, 2)}</pre>
                </div>
              )}
            </div>
          )}

          {inspectorTab === "sculta" && (
            <div className="tab-content" role="tabpanel">
              <div className="sculta-header">
                <h3>Sculta-Pipe Z-Up Code</h3>
                <span className="pill">{scultaVersion}</span>
              </div>

              <textarea
                className="sculta-textarea"
                value={scultaCode}
                onChange={(e) => setScultaCode(e.target.value)}
                rows={11}
                spellCheck={false}
                aria-label="Sculta-Pipe Z-up script editor"
              />

              <div className="sculta-actions">
                <button type="button" className="btn-primary" onClick={handleRunScultaCompile} disabled={scultaBusy}>
                  {scultaBusy ? "Compiling..." : "Compile & Verify (--strict)"}
                </button>
                {scultaResult?.urls && (
                  <div className="export-links">
                    {scultaResult.urls.glb && (
                      <a className="export-chip" href={scultaResult.urls.glb} download>
                        <Download size={12} /> .GLB
                      </a>
                    )}
                    {scultaResult.urls.step && (
                      <a className="export-chip" href={scultaResult.urls.step} download>
                        <Download size={12} /> .STEP
                      </a>
                    )}
                    {scultaResult.urls.svg && (
                      <a className="export-chip" href={scultaResult.urls.svg} download>
                        <Download size={12} /> .SVG
                      </a>
                    )}
                  </div>
                )}
              </div>

              {scultaError && <div className="error-box">{scultaError}</div>}

              {scultaResult && (
                <div className="detail-card">
                  <h4>Sculta Diagnostics</h4>
                  {scultaResult.urls?.preview_png && (
                    <img
                      src={scultaResult.urls.preview_png}
                      alt="Sculta 4-view orthographic engineering blueprint preview"
                      className="sculta-preview-img"
                    />
                  )}
                  <pre className="json-pre">
                    {JSON.stringify(
                      {
                        ok: scultaResult.ok,
                        watertight: scultaResult.diagnostics?.all_watertight,
                        parts: scultaResult.diagnostics?.parts?.length || 0,
                        artifacts: scultaResult.artifacts,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          )}

          {inspectorTab === "memory" && (
            <div className="tab-content" role="tabpanel">
              <form className="search-bar" onSubmit={handleGraphSearch}>
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Query Graph Memory (e.g. duct clearance, ASHRAE, 145 GPM)"
                />
                <button type="submit">
                  <Search size={14} /> Query
                </button>
              </form>

              {selectedMeta && (
                <div className="detail-card">
                  <h4>Picked Scene Object</h4>
                  <pre className="json-pre">{JSON.stringify(selectedMeta.payload || selectedMeta, null, 2)}</pre>
                </div>
              )}

              <div className="detail-card">
                <h4>InsightForge &amp; Bitemporal Graph Output</h4>
                <pre className="json-pre">{queryOutput}</pre>
              </div>

              {agentLog.length > 0 && (
                <div className="detail-card">
                  <h4>AI Co-Pilot Build Log</h4>
                  <ul className="clash-list">
                    {agentLog.map((entry, idx) => (
                      <li key={idx} className="agent-log-item">
                        <strong>{entry.prompt}</strong>
                        <span className="agent-log-meta">
                          Added: {entry.added.join(", ") || "updated scene"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
