import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  Bot,
  Box,
  Camera,
  CheckCircle2,
  Copy,
  Cylinder,
  Database,
  Download,
  Gauge,
  KeyRound,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Moon,
  MousePointer,
  Move,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Waves,
  X,
  Zap,
} from "lucide-react";

import { FALLBACK_SCENE, localDetectClashes } from "../api/telemetryClient.js";
import { ThreeViewport } from "../components/ThreeViewport.jsx";
import { DecryptedText } from "../components/reactbits/DecryptedText.jsx";
import {
  MATERIAL_PRESETS,
  PRIMITIVE_CATALOG,
  createBlenderPrimitive,
  createPendulumWreckingScene,
  createPhysicsTestBenchScene,
  createStackCollapseScene,
  expandBlenderScene,
  normalizeBlenderObject,
} from "../sim3d/BlenderKernel.js";
import { PHYSICS_ENVIRONMENTS, SOLVER_PROFILES } from "../sim3d/UnrealChaosEngine.js";
import {
  KAGGLE_RL_CHECKPOINT_META,
  computeCadRlRewardJS,
} from "../sim3d/cadUnderstanding.js";
import { GEMINI_AGENT_MODELS } from "../sim3d/geminiAgentEngine.js";
import { DISCIPLINE_SANDBOX_OBJECTS, objectsToScultaPipe } from "../sim3d/scultaCodegen.js";

const SHADING_MODES = [
  { id: "rendered", label: "Rendered" },
  { id: "material", label: "Material" },
  { id: "solid", label: "Clay" },
  { id: "wireframe", label: "Wire" },
  { id: "stress", label: "Stress CAE" },
];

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
  const [activeSceneKey, setActiveSceneKey] = useState(
    initialPreset || (initialDiscipline === "graph" ? "graph" : initialDiscipline || "mechanical")
  );
  const [viewMode, setViewMode] = useState(initialDiscipline === "graph" ? "graph" : "blender");
  const [shadingMode, setShadingMode] = useState("rendered");
  const [inspectorTab, setInspectorTab] = useState(
    initialDiscipline === "graph" ? "memory" : initialPreset === "testbench" ? "physics" : "outliner"
  );
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const [transformMode, setTransformMode] = useState("translate");
  const [xray, setXray] = useState(false);
  const [snapGrid, setSnapGrid] = useState(false);
  const [showForceVectors, setShowForceVectors] = useState(true);
  const [sliceY, setSliceY] = useState(5.6);

  // Unreal Chaos + NVIDIA PhysX/DLSS + AMD FidelityFX State
  const [solverProfile, setSolverProfile] = useState("unreal_chaos");
  const [dlssScale, setDlssScale] = useState(1.0);
  const [amdCasSharpness, setAmdCasSharpness] = useState(0.42);
  const [envKey, setEnvKey] = useState(initialPreset === "testbench" ? "flood" : "earth");
  const [customEnv, setCustomEnv] = useState(() =>
    initialPreset === "testbench"
      ? { gravityY: -9.81, windX: 0.4, windZ: 0, waterLevel: 1.8, seismicG: 0, airDensity: 1.225 }
      : { gravityY: -9.81, windX: 0, windZ: 0, waterLevel: -100, seismicG: 0, airDensity: 1.225 }
  );
  const [physicsPlaying, setPhysicsPlaying] = useState(initialPreset === "testbench");
  const [physicsStepTrigger, setPhysicsStepTrigger] = useState(0);
  const [physicsResetTrigger, setPhysicsResetTrigger] = useState(0);
  const [physicsActionSignal, setPhysicsActionSignal] = useState(null);
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0);
  const [physicsMetrics, setPhysicsMetrics] = useState({
    simTime: 0,
    ke: 0,
    pe: 0,
    maxBearingKpa: 0,
    maxStressKpa: 0,
    peakImpactKn: 0,
    contacts: 0,
    submergedCount: 0,
    culledPairs: 0,
    testedPairs: 0,
    activeJoints: 0,
    brokenJoints: 0,
    particleCount: 0,
    engineBackend: "cannon-es 0.20 (6-DOF)",
  });
  const [serverPhysicsReport, setServerPhysicsReport] = useState(null);
  const [serverPhysicsBusy, setServerPhysicsBusy] = useState(false);

  // Initial Objects & Joints + Undo/Redo History
  const initialData = useMemo(() => {
    if (initialPreset === "testbench") {
      return createPhysicsTestBenchScene();
    }
    if (initialPreset === "pendulum") {
      return createPendulumWreckingScene();
    }
    if (initialPreset === "stack") {
      return createStackCollapseScene();
    }
    const d = initialDiscipline === "graph" ? "mechanical" : initialDiscipline;
    const raw =
      d === "mechanical"
        ? snapshot?.scene?.elements || FALLBACK_SCENE.elements
        : DISCIPLINE_SANDBOX_OBJECTS[d] || FALLBACK_SCENE.elements;
    return { objects: raw.map(normalizeBlenderObject), joints: [] };
  }, []);

  const [baseObjects, setBaseObjects] = useState(initialData.objects);
  const [joints, setJoints] = useState(initialData.joints);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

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

  // Autonomous Gemini 3D Engineering Agent State
  const [geminiModel, setGeminiModel] = useState("gemini-4-hydrogen");
  const [geminiApiKey, setGeminiApiKey] = useState(() => {
    try {
      return typeof window !== "undefined" ? window.sessionStorage.getItem("ple_gemini_key") || "" : "";
    } catch {
      return "";
    }
  });
  const [geminiKeyDraft, setGeminiKeyDraft] = useState("");
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(false);
  const [agentAutoSimulate, setAgentAutoSimulate] = useState(true);
  const [agentPrompt, setAgentPrompt] = useState("");
  const [agentMode, setAgentMode] = useState("append");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentBanner, setAgentBanner] = useState("");
  const [agentTrace, setAgentTrace] = useState([]);
  const [agentUsage, setAgentUsage] = useState(null);
  const [agentLog, setAgentLog] = useState([]);

  // Graph + Vector DB + Redis API Cache State
  const [queryText, setQueryText] = useState("");
  const [memoryModelFilter, setMemoryModelFilter] = useState("");
  const [queryOutput, setQueryOutput] = useState(
    "Query InsightForge MCP graph & Vector DB memory to inspect per-model parameters."
  );
  const [vectorSearchHits, setVectorSearchHits] = useState([]);
  const [apiCacheStats, setApiCacheStats] = useState(() => client.getApiCacheSnapshot());
  const [lastCacheMeta, setLastCacheMeta] = useState(null);
  const [modelMemoryStats, setModelMemoryStats] = useState(() => client.getModelMemorySnapshot());
  const [vectorRecallHits, setVectorRecallHits] = useState([]);
  const [lastAgentRequest, setLastAgentRequest] = useState(null);
  const [rlPolicyStatus, setRlPolicyStatus] = useState(KAGGLE_RL_CHECKPOINT_META);
  const [rlLastOptimization, setRlLastOptimization] = useState(null);
  const [cadUploadInfo, setCadUploadInfo] = useState(null);

  useEffect(() => {
    client.fetchScultaTemplates().then((tplRes) => {
      if (tplRes?.version) setScultaVersion(tplRes.version);
      if (tplRes?.templates) setScultaTemplates(tplRes.templates);
    });
    client.checkGeminiStatus().then((status) => {
      if (status?.server_key_configured) setServerGeminiConfigured(true);
      if (status?.redis_api_cache) setApiCacheStats(status.redis_api_cache);
      if (status?.models_memory) setModelMemoryStats(status.models_memory);
      if (status?.rl_policy) setRlPolicyStatus(status.rl_policy);
    });
    client.fetchModelMemoryStats().then((mem) => {
      if (mem?.redis_api_cache) setApiCacheStats(mem.redis_api_cache);
      if (mem?.vector_db) setModelMemoryStats(mem.vector_db);
    });
    client._getJson("/api/rl/status").then((rlRes) => {
      if (rlRes?.policy) setRlPolicyStatus(rlRes.policy);
    }).catch(() => {});
  }, [client]);

  const activeEnvConfig = useMemo(() => {
    if (envKey !== "custom") {
      return PHYSICS_ENVIRONMENTS[envKey] || PHYSICS_ENVIRONMENTS.earth;
    }
    return {
      key: "custom",
      label: "Custom Environment",
      shortLabel: "Custom",
      gravity: [0, Number(customEnv.gravityY), 0],
      airDensity: Number(customEnv.airDensity),
      wind: [Number(customEnv.windX), 0, Number(customEnv.windZ)],
      waterLevel: Number(customEnv.waterLevel),
      fluidDensity: 1000,
      seismicG: Number(customEnv.seismicG),
      seismicHz: 2.2,
    };
  }, [envKey, customEnv]);

  const syncAfterModelChange = useCallback(
    async (nextBase, label = `PLE ${discipline.toUpperCase()} Plane`) => {
      const expanded = expandBlenderScene(nextBase);
      const report = await client.checkClashes(expanded, `studio-${discipline}`);
      setClashReport(report);
      setScultaCode(objectsToScultaPipe(expanded, label));
    },
    [client, discipline]
  );

  const commitObjectChange = useCallback(
    (updaterFn, label) => {
      setBaseObjects((prev) => {
        const next = typeof updaterFn === "function" ? updaterFn(prev) : updaterFn;
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
        syncAfterModelChange(next, label);
        return next;
      });
    },
    [syncAfterModelChange]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setBaseObjects((cur) => {
        setRedoStack((r) => [...r, cur]);
        syncAfterModelChange(previous);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, [syncAfterModelChange]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setBaseObjects((cur) => {
        setUndoStack((u) => [...u, cur]);
        syncAfterModelChange(next);
        return next;
      });
      return r.slice(0, -1);
    });
  }, [syncAfterModelChange]);

  // Blender Keyboard Shortcuts: G/R/S/P/Esc/Space/Ctrl+Z/Ctrl+Y
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (k === "g") setTransformMode("translate");
      else if (k === "r") setTransformMode("rotate");
      else if (k === "s") setTransformMode("scale");
      else if (k === "p") setTransformMode("impulse");
      else if (e.key === "Escape") {
        setTransformMode("select");
        setAddMenuOpen(false);
      } else if (k === " ") {
        e.preventDefault();
        setPhysicsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleSelectSolverProfile = (key) => {
    const prof = SOLVER_PROFILES[key] || SOLVER_PROFILES.unreal_chaos;
    setSolverProfile(prof.key);
    setDlssScale(prof.dlssScale);
    setAmdCasSharpness(prof.amdCasSharpness);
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

  const loadDisciplineScene = (id) => {
    setActiveSceneKey(id);
    setPhysicsPlaying(false);
    setPhysicsResetTrigger((n) => n + 1);
    setAddMenuOpen(false);
    if (id === "graph") {
      setViewMode("graph");
      setInspectorTab("memory");
      return;
    }
    if (id === "testbench" || id === "pendulum" || id === "stack") {
      setViewMode("blender");
      setDiscipline("mechanical");
      const demo =
        id === "pendulum"
          ? createPendulumWreckingScene()
          : id === "stack"
          ? createStackCollapseScene()
          : createPhysicsTestBenchScene();
      setJoints(demo.joints);
      commitObjectChange(demo.objects, `Physics Demo (${id})`);
      setSelectedId(demo.objects[1]?.id || demo.objects[0]?.id || null);
      if (id === "pendulum") {
        handleSelectEnvPreset("earth");
        setPhysicsPlaying(true);
      } else if (id === "stack") {
        handleSelectEnvPreset("seismic");
      } else if (id === "testbench") {
        handleSelectEnvPreset("flood");
      }
      return;
    }
    setViewMode("blender");
    setDiscipline(id);
    setJoints([]);
    handleSelectEnvPreset("earth");
    const raw =
      id === "mechanical"
        ? structuredClone(snapshot?.scene?.elements || FALLBACK_SCENE.elements)
        : structuredClone(DISCIPLINE_SANDBOX_OBJECTS[id] || []);
    const next = raw.map(normalizeBlenderObject);
    commitObjectChange(next, `PLE ${id.toUpperCase()} Sandbox`);
    setSelectedId(next[next.length - 1]?.id || null);
    setSelectedMeta(null);
    if (scultaTemplates[id]?.code) {
      setScultaCode(scultaTemplates[id].code);
    }
  };

  const handleTransformObject = useCallback(
    (id, bounds) => {
      commitObjectChange((prev) => prev.map((el) => (el.id === id ? { ...el, ...bounds } : el)));
    },
    [commitObjectChange]
  );

  const handleAddPrimitive = (preset) => {
    const newEl = createBlenderPrimitive(preset, discipline);
    commitObjectChange((prev) => [...prev, newEl]);
    setSelectedId(newEl.id);
    setViewMode("blender");
    setAddMenuOpen(false);
  };

  const handleDuplicateSelected = () => {
    const src = baseObjects.find((o) => o.id === selectedId);
    if (!src) return;
    const uid = `${src.id}_COPY_${Math.floor(Math.random() * 90 + 10)}`;
    const nextEl = normalizeBlenderObject({
      ...structuredClone(src),
      id: uid,
      name: `${src.name} Copy`,
      min_xyz: [src.min_xyz[0] + 0.5, src.min_xyz[1], src.min_xyz[2] + 0.5],
      max_xyz: [src.max_xyz[0] + 0.5, src.max_xyz[1], src.max_xyz[2] + 0.5],
    });
    commitObjectChange((prev) => [...prev, nextEl]);
    setSelectedId(uid);
  };

  const handleSnapToFloor = () => {
    const src = baseObjects.find((o) => o.id === selectedId);
    if (!src) return;
    const dy = src.min_xyz[1];
    handleTransformObject(src.id, {
      min_xyz: [src.min_xyz[0], 0, src.min_xyz[2]],
      max_xyz: [src.max_xyz[0], Number((src.max_xyz[1] - dy).toFixed(3)), src.max_xyz[2]],
    });
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    commitObjectChange((prev) => {
      const next = prev.filter((o) => o.id !== selectedId);
      setSelectedId(next[0]?.id || null);
      return next;
    });
  };

  const updateSelectedProp = (patchFn) => {
    if (!selectedId) return;
    commitObjectChange((prev) =>
      prev.map((el) => (el.id === selectedId ? normalizeBlenderObject(patchFn(el)) : el))
    );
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
    commitObjectChange(next, "Mechanical Clash-Free Reroute");
    setClashReport(resolved.clashReport);
  };

  const handleVerifyPhysicsServer = async () => {
    setServerPhysicsBusy(true);
    setInspectorTab("physics");
    setInspectorOpen(true);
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
        solverProfile,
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
    setInspectorOpen(true);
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
      const reqArgs = {
        prompt,
        discipline,
        mode: useMode,
        environment: envKey === "custom" ? "earth" : envKey,
        solverProfile,
        objects: expandedObjects,
        envOverrides: overrides,
        model: geminiModel,
        apiKey: geminiApiKey,
      };
      setLastAgentRequest(reqArgs);
      const res = await client.runAutonomousGeminiAgent(reqArgs);
      if (Array.isArray(res.objects)) {
        const next = res.objects.map(normalizeBlenderObject);
        setUndoStack((u) => [...u.slice(-29), baseObjects]);
        setRedoStack([]);
        setBaseObjects(next);
      }
      if (res.added_objects?.length) {
        setSelectedId(res.added_objects[0].id);
      }
      if (res.sculta_code) setScultaCode(res.sculta_code);
      if (res.sculta_result) setScultaResult(res.sculta_result);
      if (res.clash_report) setClashReport(res.clash_report);
      if (res.physics_report) setServerPhysicsReport(res.physics_report);
      if (Array.isArray(res.trace)) setAgentTrace(res.trace);
      if (res.usage) setAgentUsage(res.usage);
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      else setApiCacheStats(client.getApiCacheSnapshot());
      if (res.models_memory) setModelMemoryStats(res.models_memory);
      else setModelMemoryStats(client.getModelMemorySnapshot());
      setVectorRecallHits(Array.isArray(res.vector_recall) ? res.vector_recall : []);
      if (res.rl_reward) {
        setRlLastOptimization({
          recommended_action: "gemini_agent_solve",
          baseline_reward: res.rl_reward.reward,
          optimized_reward: res.rl_reward.reward,
          reward_gain: 0,
          hard_gate_g: res.rl_reward.hard_gate_g,
          clash_free: res.rl_reward.clash_free,
          physics_stable: res.rl_reward.physics_stable,
          candidates: [],
        });
      }
      if (res.environment && res.environment !== envKey && envKey !== "custom") {
        handleSelectEnvPreset(res.environment);
      }
      setViewMode("blender");
      setTransformMode("translate");
      setInspectorTab("agent");
      setInspectorOpen(true);
      setAgentBanner(
        res.agent_message ||
          `Autonomous agent (${res.used_llm ? res.model : "closed-loop"}) built & verified 3D geometry.`
      );
      setAgentLog((prev) => [
        {
          prompt,
          model: res.model || geminiModel,
          usedLlm: Boolean(res.used_llm),
          message: res.agent_message,
          added: (res.added_objects || []).map((o) => o.name),
          overallPass: res.overall_pass,
          clashFree: res.clash_report?.clash_free,
          turns: (res.trace || []).length,
        },
        ...prev.slice(0, 7),
      ]);
      if (agentAutoSimulate) {
        setPhysicsResetTrigger((n) => n + 1);
        setTimeout(() => setPhysicsPlaying(true), 60);
      }
      if (typeof overridePrompt !== "string") setAgentPrompt("");
      if (onSyncTelemetry) await onSyncTelemetry();
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };

  const handleRunRlOptimize = async () => {
    if (agentBusy) return;
    setAgentBusy(true);
    setScultaError("");
    try {
      const envName = envKey === "custom" ? "earth" : envKey;
      const before = computeCadRlRewardJS(expandedObjects, { environment: envName, scultaCode });
      const res = await client.runRlGrpoOptimize({
        elements: expandedObjects,
        environment: envName,
        prompt: agentPrompt || `Optimize ${expandedObjects.length} objects`,
        modelApi: geminiModel,
      });
      if (Array.isArray(res.optimized_objects) && res.optimized_objects.length > 0) {
        const next = res.optimized_objects.map(normalizeBlenderObject);
        setUndoStack((u) => [...u.slice(-29), baseObjects]);
        setRedoStack([]);
        setBaseObjects(next);
        if (res.sculta_code) setScultaCode(res.sculta_code);
        if (res.clash_report) setClashReport(res.clash_report);
        else await syncAfterModelChange(next, "GRPO RL Optimized");
      }
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      else setApiCacheStats(client.getApiCacheSnapshot());
      setRlLastOptimization({
        ...res,
        baseline_reward: res.baseline_reward ?? before.reward,
        optimized_reward: res.optimized_reward ?? res.top_candidate?.verified_reward ?? before.reward,
      });
      setInspectorTab("agent");
      setInspectorOpen(true);
      setAgentBanner(
        `GRPO RL Policy executed '${res.recommended_action}' (reward ${res.baseline_reward ?? before.reward} -> ${res.optimized_reward ?? res.top_candidate?.verified_reward ?? before.reward}).`
      );
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };

  const handleUploadCadFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAgentBusy(true);
    setScultaError("");
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const envName = envKey === "custom" ? "earth" : envKey;
      const isBinary = ext === "stl" || ext === "glb";
      let text = "";
      let arrayBuffer = null;
      let contentB64 = "";
      if (isBinary) {
        arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        contentB64 = btoa(bin);
      } else {
        text = await file.text();
      }
      const res = await client.analyzeCadDocument({
        filename: file.name,
        text,
        arrayBuffer,
        contentB64,
        environment: envName,
        modelApi: geminiModel,
      });
      if (Array.isArray(res.bim_elements) && res.bim_elements.length > 0) {
        const next = res.bim_elements.map(normalizeBlenderObject);
        setUndoStack((u) => [...u.slice(-29), baseObjects]);
        setRedoStack([]);
        setBaseObjects(next);
        await syncAfterModelChange(next, `CAD Import: ${file.name}`);
      }
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      if (res.models_memory) setModelMemoryStats(res.models_memory);
      else setModelMemoryStats(client.getModelMemorySnapshot());
      if (res.rl_recommendation) setRlLastOptimization(res.rl_recommendation);
      setCadUploadInfo({
        filename: file.name,
        format: res.parsed?.format || ext,
        elements: res.bim_elements?.length || 0,
      });
      setInspectorTab("agent");
      setInspectorOpen(true);
      setAgentBanner(
        `Understood ${file.name} (${res.parsed?.format || ext}): ${res.bim_elements?.length || 0} CAD element(s) mapped & RL policy scored.`
      );
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };
  };

  const handleReplayCachedRequest = async () => {
    if (!lastAgentRequest || agentBusy) return;
    setAgentBusy(true);
    try {
      const res = await client.runAutonomousGeminiAgent(lastAgentRequest);
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      else setApiCacheStats(client.getApiCacheSnapshot());
      if (res.models_memory) setModelMemoryStats(res.models_memory);
      if (res.agent_message) {
        const tag = res._cache?.hit ? "[REDIS/API CACHE HIT]" : "[COMPUTED]";
        setAgentBanner(`${tag} ${res.agent_message}`);
      }
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };

  const handleRunRlOptimize = async () => {
    if (agentBusy) return;
    setAgentBusy(true);
    setScultaError("");
    try {
      const envName = envKey === "custom" ? "earth" : envKey;
      const before = computeCadRlRewardJS(expandedObjects, { environment: envName, scultaCode });
      const res = await client.runRlGrpoOptimize({
        elements: expandedObjects,
        environment: envName,
        prompt: agentPrompt || `Optimize ${expandedObjects.length} objects`,
        modelApi: geminiModel,
      });
      if (Array.isArray(res.optimized_objects) && res.optimized_objects.length > 0) {
        const next = res.optimized_objects.map(normalizeBlenderObject);
        setUndoStack((u) => [...u.slice(-29), baseObjects]);
        setRedoStack([]);
        setBaseObjects(next);
        if (res.sculta_code) setScultaCode(res.sculta_code);
        if (res.clash_report) setClashReport(res.clash_report);
        else await syncAfterModelChange(next, "GRPO RL Optimized");
      }
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      else setApiCacheStats(client.getApiCacheSnapshot());
      setRlLastOptimization({
        ...res,
        baseline_reward: res.baseline_reward ?? before.reward,
        optimized_reward: res.optimized_reward ?? res.top_candidate?.verified_reward ?? before.reward,
      });
      setInspectorTab("agent");
      setInspectorOpen(true);
      setAgentBanner(
        `GRPO RL Policy executed '${res.recommended_action}' (reward ${res.baseline_reward ?? before.reward} -> ${res.optimized_reward ?? res.top_candidate?.verified_reward ?? before.reward}).`
      );
    } catch (err) {
      setScultaError(String(err.message || err));
    } finally {
      setAgentBusy(false);
    }
  };

  const handleUploadCadFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAgentBusy(true);
    setScultaError("");
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const envName = envKey === "custom" ? "earth" : envKey;
      const isBinary = ext === "stl" || ext === "glb";
      let text = "";
      let arrayBuffer = null;
      let contentB64 = "";
      if (isBinary) {
        arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        contentB64 = btoa(bin);
      } else {
        text = await file.text();
      }
      const res = await client.analyzeCadDocument({
        filename: file.name,
        text,
        arrayBuffer,
        contentB64,
        environment: envName,
        modelApi: geminiModel,
      });
      if (Array.isArray(res.bim_elements) && res.bim_elements.length > 0) {
        const next = res.bim_elements.map(normalizeBlenderObject);
        setUndoStack((u) => [...u.slice(-29), baseObjects]);
        setRedoStack([]);
        setBaseObjects(next);
        await syncAfterModelChange(next, `CAD Import: ${file.name}`);
      }
      if (res._cache) setLastCacheMeta(res._cache);
      if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
      if (res.models_memory) setModelMemoryStats(res.models_memory);
      else setModelMemoryStats(client.getModelMemorySnapshot());
      if (res.rl_recommendation) setRlLastOptimization(res.rl_recommendation);
      setCadUploadInfo({
        filename: file.name,
        format: res.parsed?.format || ext,
        elements: res.bim_elements?.length || 0,
      });
      setInspectorTab("agent");
      setInspectorOpen(true);
      setAgentBanner(
        `Understood ${file.name} (${res.parsed?.format || ext}): ${res.bim_elements?.length || 0} CAD element(s) mapped & RL policy scored.`
      );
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
    const res = await client.queryGraph(q, snapshot.graph, memoryModelFilter || null);
    if (res._cache) setLastCacheMeta(res._cache);
    if (res.redis_api_cache) setApiCacheStats(res.redis_api_cache);
    else setApiCacheStats(client.getApiCacheSnapshot());
    if (res.models_memory) setModelMemoryStats(res.models_memory);
    setVectorSearchHits(Array.isArray(res.vector_results) ? res.vector_results : []);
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
      {/* Single Compact Studio Header */}
      <header className="plane-topbar">
        <div className="plane-brand-row">
          <button type="button" className="btn-ghost" onClick={onBackToLanding}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Overview</span>
          </button>

          <label className="env-select-wrap" title="Switch Discipline or Physics Demo Scene">
            <Box size={13} aria-hidden="true" />
            <select
              aria-label="Scene Preset"
              value={activeSceneKey}
              onChange={(e) => loadDisciplineScene(e.target.value)}
            >
              <option value="mechanical">Mechanical MEP Bay</option>
              <option value="structural">Structural Steel Frame</option>
              <option value="civil">Civil Site Grading (IFC)</option>
              <option value="electrical">Electrical Switchboard Room</option>
              <option value="testbench">Chaos Drop &amp; Flood Bench</option>
              <option value="pendulum">Pendulum Wrecking Demo</option>
              <option value="stack">Seismic Tower Stack</option>
              <option value="graph">3D Temporal Graph Memory</option>
            </select>
          </label>

          <div className="quick-scene-tabs">
            {[
              { id: "mechanical", label: "MEP" },
              { id: "testbench", label: "Chaos Bench" },
              { id: "pendulum", label: "Pendulum" },
              { id: "stack", label: "Stack" },
              { id: "graph", label: "3D Graph" },
            ].map((item) => {
              const active =
                item.id === "graph"
                  ? viewMode === "graph"
                  : activeSceneKey === item.id && viewMode !== "graph";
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

        {/* Engine, Environment & Physics Simulation Transport */}
        <div className="physics-transport">
          <label className="env-select-wrap" title="Physics & GPU Post-Processing Profile">
            <Gauge size={13} aria-hidden="true" />
            <select
              aria-label="Physics Solver and GPU Profile"
              value={solverProfile}
              onChange={(e) => handleSelectSolverProfile(e.target.value)}
            >
              {Object.values(SOLVER_PROFILES).map((prof) => (
                <option key={prof.key} value={prof.key}>
                  {prof.badge}
                </option>
              ))}
            </select>
          </label>

          <label className="env-select-wrap" title="Environmental Force Model">
            <Activity size={13} aria-hidden="true" />
            <select
              aria-label="Simulation Environment"
              value={envKey}
              onChange={(e) => handleSelectEnvPreset(e.target.value)}
            >
              {Object.values(PHYSICS_ENVIRONMENTS).map((env) => (
                <option key={env.key} value={env.key}>
                  {env.shortLabel}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={`tab-btn compact sim-toggle ${physicsPlaying ? "active" : ""}`}
            onClick={() => setPhysicsPlaying((p) => !p)}
            title="Play/Pause 60Hz FixedUpdate Physics (Space)"
          >
            {physicsPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{physicsPlaying ? "Pause" : "Simulate"}</span>
          </button>

          <button
            type="button"
            className="tab-btn compact"
            disabled={physicsPlaying}
            onClick={() => setPhysicsStepTrigger((n) => n + 1)}
            title="Step 1 FixedUpdate Frame (1/60s)"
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
            title="Reset Bodies & Constraints"
          >
            <RotateCcw size={13} />
          </button>

          <div className="undo-group">
            <button type="button" className="tab-btn compact" disabled={undoStack.length === 0} onClick={handleUndo} title="Undo (Ctrl+Z)">
              <Undo2 size={13} />
            </button>
            <button type="button" className="tab-btn compact" disabled={redoStack.length === 0} onClick={handleRedo} title="Redo (Ctrl+Y)">
              <Redo2 size={13} />
            </button>
          </div>

          <button
            type="button"
            className={`tab-btn compact ${inspectorOpen ? "active" : ""}`}
            onClick={() => setInspectorOpen((o) => !o)}
            title={inspectorOpen ? "Hide Inspector Panel" : "Show Inspector Panel"}
            aria-label={inspectorOpen ? "Hide Inspector Panel" : "Show Inspector Panel"}
          >
            {inspectorOpen ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
          </button>

          <button type="button" className="tab-btn compact" onClick={onToggleTheme} title="Toggle Theme">
            {theme === "light" ? <Moon size={13} /> : <Sun size={13} />}
          </button>
        </div>
      </header>

      {/* Main Clean 2-Column Workspace: Full-Bleed Canvas + Collapsible 340px Inspector */}
      <main className={`plane-workspace ${inspectorOpen ? "" : "inspector-collapsed"}`}>
        <section className="plane-center" aria-label="Interactive 3D Simulation Plane">
          <div className="plane-viewport-wrap">
            <ThreeViewport
              viewMode={viewMode}
              shadingMode={shadingMode}
              solverProfile={solverProfile}
              dlssScale={dlssScale}
              amdCasSharpness={amdCasSharpness}
              showForceVectors={showForceVectors}
              snapGrid={snapGrid}
              objects={expandedObjects}
              joints={joints}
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
              physicsActionSignal={physicsActionSignal}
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

            {/* Floating Translucent Blender Tool Rail inside Viewport */}
            <aside className="floating-blender-rail" aria-label="Blender Modeling Tools">
              {[
                { id: "select", title: "Select (Esc)", icon: MousePointer },
                { id: "translate", title: "Move (G)", icon: Move },
                { id: "rotate", title: "Rotate (R)", icon: RotateCw },
                { id: "scale", title: "Scale (S)", icon: Maximize2 },
                { id: "impulse", title: "Impulse Poke (P)", icon: Zap },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className={`rail-icon-btn ${transformMode === tool.id ? "active" : ""}`}
                    onClick={() => setTransformMode(tool.id)}
                    title={tool.title}
                    aria-label={tool.title}
                  >
                    <Icon size={15} />
                  </button>
                );
              })}

              <div className="rail-divider" />

              <button
                type="button"
                className={`rail-icon-btn ${addMenuOpen ? "active" : ""}`}
                onClick={() => setAddMenuOpen((o) => !o)}
                title="Add Blender BMesh Primitive"
                aria-label="Add Blender BMesh Primitive"
              >
                <Plus size={16} />
              </button>

              <button
                type="button"
                className={`rail-icon-btn ${snapGrid ? "active" : ""}`}
                onClick={() => setSnapGrid((s) => !s)}
                title="Grid Snap (0.25m)"
                aria-label="Grid Snap"
              >
                <Magnet size={14} />
              </button>

              <button
                type="button"
                className={`rail-icon-btn ${xray ? "active" : ""}`}
                onClick={() => setXray((x) => !x)}
                title="X-Ray Wireframe"
                aria-label="Toggle X-Ray"
              >
                <Layers size={14} />
              </button>

              <button
                type="button"
                className="rail-icon-btn"
                onClick={() => setCameraResetTrigger((n) => n + 1)}
                title="Reset Viewport Camera"
                aria-label="Reset Viewport Camera"
              >
                <Camera size={14} />
              </button>

              <div className="rail-divider" />

              <button
                type="button"
                className={`rail-icon-btn ${viewMode === "blender" ? "active" : ""}`}
                onClick={() => setViewMode("blender")}
                title="Interactive 3D Plane"
                aria-label="Interactive 3D Plane"
              >
                <Box size={14} />
              </button>

              <button
                type="button"
                className={`rail-icon-btn ${viewMode === "graph" ? "active" : ""}`}
                onClick={() => setViewMode("graph")}
                title="3D Graph Memory"
                aria-label="3D Graph Memory"
              >
                <Network size={14} />
              </button>

              {addMenuOpen && (
                <div className="bmesh-popover" role="menu" aria-label="Add Mesh Catalog">
                  <div className="popover-head">
                    <span>Add BMesh Primitive</span>
                    <button type="button" onClick={() => setAddMenuOpen(false)} aria-label="Close Add Mesh Menu">
                      <X size={13} />
                    </button>
                  </div>
                  <div className="popover-grid">
                    {PRIMITIVE_CATALOG.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        className="popover-item"
                        onClick={() => handleAddPrimitive(p)}
                      >
                        {p.key === "cut" ? <Scissors size={12} /> : p.key === "cylinder" ? <Cylinder size={12} /> : <Plus size={12} />}
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* Top Floating Clash + Telemetry Pills */}
            {viewMode === "blender" && clashReport && (
              <div className={`clash-banner ${clashReport.clash_free ? "ok" : "err"}`}>
                {clashReport.clash_free ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                <span>
                  {clashReport.clash_free
                    ? `CLASH-FREE (${expandedObjects.length} objects)`
                    : `${clashReport.hard_clash_count} HARD CLASH`}
                </span>
                {!clashReport.clash_free && (
                  <button type="button" className="mini-fix-btn" onClick={handleResolveClash}>
                    Fix
                  </button>
                )}
              </div>
            )}

            <div className="env-hud-pill">
              <DecryptedText
                text={`${SOLVER_PROFILES[solverProfile]?.badge || "Chaos"} · ${activeEnvConfig.shortLabel} · DLSS ${Number(dlssScale).toFixed(2)}x · CAS ${Number(amdCasSharpness).toFixed(2)}`}
              />
            </div>

            {shadingMode === "stress" && (
              <div className="stress-legend">
                <span>0 kPa</span>
                <div className="stress-bar" />
                <span>&ge;650 kPa</span>
              </div>
            )}

            {/* Floating Bottom AI Builder + Viewport Shading Dock */}
            <div className="floating-bottom-dock">
              <div className="dock-top-strip">
                <div className="shading-pills" role="group" aria-label="Viewport Shading Mode">
                  {SHADING_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`shade-chip ${shadingMode === m.id ? "active" : ""}`}
                      onClick={() => setShadingMode(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="quick-preset-row">
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => handleRunCadAgent("Create a structural truss bay on seismic spring isolators, simulate 0.45g shake, and add footings if needed", "replace")}
                    disabled={agentBusy}
                  >
                    + Seismic Frame Bay
                  </button>
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => handleRunCadAgent("Create a chilled-water pump skid in Flood Basin water and attach buoyant pontoons if it sinks", "replace")}
                    disabled={agentBusy}
                  >
                    + Flood Pump Skid
                  </button>
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => handleRunCadAgent("Add 2 meshing spur gears and seismic spring isolator", "append")}
                    disabled={agentBusy}
                  >
                    + Gears &amp; Spring
                  </button>
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => handleRunCadAgent("Add hyperboloid cooling tower shell and CHW piping with 4 NFPA 13 sprinklers", "append")}
                    disabled={agentBusy}
                  >
                    + Tower &amp; CHW
                  </button>
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={handleRunRlOptimize}
                    disabled={agentBusy}
                  >
                    RL GRPO Optimize
                  </button>
                  <label className="preset-chip" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Upload size={11} />
                    <span>Upload CAD</span>
                    <input
                      type="file"
                      accept=".dxf,.ifc,.step,.stp,.stl,.obj,.json"
                      onChange={handleUploadCadFile}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </div>

              <form
                className="agent-prompt-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRunCadAgent();
                }}
              >
                <Bot size={14} className="agent-spark" aria-hidden="true" />
                <select
                  aria-label="Gemini Agent Model"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="agent-mode-select"
                  disabled={agentBusy}
                >
                  {GEMINI_AGENT_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  placeholder="Ask Autonomous Gemini Agent to build, simulate & fix 3D engineering assemblies..."
                  aria-label="Autonomous Gemini 3D Agent instruction"
                  disabled={agentBusy}
                />
                <select value={agentMode} onChange={(e) => setAgentMode(e.target.value)} className="agent-mode-select" aria-label="Agent Scene Mode">
                  <option value="append">Append</option>
                  <option value="replace">Replace</option>
                </select>
                <button type="submit" className="btn-primary" style={{ padding: "5px 11px", fontSize: 12 }} disabled={agentBusy}>
                  {agentBusy ? "Solving..." : "Run Agent"}
                </button>
              </form>

              {agentBanner && (
                <div className="agent-status-banner">
                  <span><strong>Gemini Agent:</strong> {agentBanner}</span>
                  <button type="button" onClick={() => setAgentBanner("")} aria-label="Dismiss message">
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Slim Physics & Harness Telemetry Footer */}
          <footer className="plane-hud-bar">
            <span><strong>Engine:</strong> {physicsMetrics.engineBackend || "cannon-es 6-DOF"}</span>
            <span><strong>t:</strong> {physicsMetrics.simTime}s</span>
            <span><strong>KE:</strong> {physicsMetrics.ke} J</span>
            <span><strong>PE:</strong> {physicsMetrics.pe} J</span>
            <span><strong>Peak Stress:</strong> {physicsMetrics.maxStressKpa} kPa</span>
            <span><strong>Impact:</strong> {physicsMetrics.peakImpactKn} kN</span>
            <span><strong>SAP Culled:</strong> {physicsMetrics.culledPairs}</span>
            <span><strong>Particles:</strong> {physicsMetrics.particleCount}</span>
            <span><strong>Joints:</strong> {physicsMetrics.activeJoints}/{physicsMetrics.brokenJoints} brk</span>
            <span style={{ marginLeft: "auto" }}>
              <strong>API Cache:</strong> {apiCacheStats.last_status || "READY"} ({apiCacheStats.api_hits || 0}H/{apiCacheStats.api_misses || 0}M) ·{" "}
              <strong>L1/L2:</strong> {cacheStats.l1_hits || 0}/{cacheStats.l2_hits || 0} · <strong>{auditStats.valid ? "Merkle OK" : "ERR"}</strong>
            </span>
          </footer>
        </section>

        {/* Collapsible Right 4-Tab Engineering Inspector */}
        {inspectorOpen && (
          <aside className="plane-inspector" aria-label="Object, Physics, Sculta & Memory Inspector">
            <div className="inspector-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={inspectorTab === "outliner"} className={inspectorTab === "outliner" ? "active" : ""} onClick={() => setInspectorTab("outliner")}>
                Outliner
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === "agent"} className={inspectorTab === "agent" ? "active" : ""} onClick={() => setInspectorTab("agent")}>
                Agent
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === "physics"} className={inspectorTab === "physics" ? "active" : ""} onClick={() => setInspectorTab("physics")}>
                Chaos/GPU
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === "sculta"} className={inspectorTab === "sculta" ? "active" : ""} onClick={() => setInspectorTab("sculta")}>
                Sculta
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === "memory"} className={inspectorTab === "memory" ? "active" : ""} onClick={() => setInspectorTab("memory")}>
                Memory
              </button>
            </div>

            {inspectorTab === "agent" && (
              <div className="tab-content" role="tabpanel">
                <div className="mod-card">
                  <h5>Autonomous Gemini Agent Runtime</h5>
                  <p style={{ margin: "0 0 8px", fontSize: 11.5, color: "var(--text-muted)" }}>
                    Status:{" "}
                    <strong>
                      {serverGeminiConfigured
                        ? "Vercel GEMINI_API_KEY Active"
                        : geminiApiKey
                        ? "Session Gemini Key Active"
                        : "Closed-Loop Local Solver (Add key for Gemini 4)"}
                    </strong>
                  </p>
                  <label style={{ display: "block", fontSize: 11.5, marginBottom: 6 }}>
                    Model (@google/genai Interactions API)
                    <select
                      value={geminiModel}
                      onChange={(e) => setGeminiModel(e.target.value)}
                      style={{ width: "100%", marginTop: 3 }}
                    >
                      {GEMINI_AGENT_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, marginBottom: 8 }}>
                    <input
                      type="checkbox"
                      checked={agentAutoSimulate}
                      onChange={(e) => setAgentAutoSimulate(e.target.checked)}
                    />
                    <span>Auto-run 60Hz live physics after Gemini finishes</span>
                  </label>
                  {!serverGeminiConfigured && (
                    <form
                      className="gemini-key-box"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cleaned = geminiKeyDraft.trim();
                        setGeminiApiKey(cleaned);
                        try {
                          if (cleaned) window.sessionStorage.setItem("ple_gemini_key", cleaned);
                          else window.sessionStorage.removeItem("ple_gemini_key");
                        } catch {}
                        setGeminiKeyDraft("");
                      }}
                    >
                      <label htmlFor="gemini-session-key-input" style={{ fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                        <KeyRound size={12} /> Session Gemini API Key (session-only)
                      </label>
                      <div style={{ display: "flex", gap: 5, marginTop: 4 }}>
                        <input
                          id="gemini-session-key-input"
                          name="geminiSessionKey"
                          type="password"
                          autoComplete="off"
                          value={geminiKeyDraft}
                          onChange={(e) => setGeminiKeyDraft(e.target.value)}
                          placeholder={geminiApiKey ? "Key stored in browser session" : "Paste Gemini API key..."}
                          aria-label="Session Gemini API Key"
                        />
                        <button
                          type="submit"
                          className="btn-secondary"
                          style={{ padding: "4px 8px", fontSize: 11 }}
                        >
                          Save
                        </button>
                        {geminiApiKey && (
                          <button
                            type="button"
                            className="mini-btn danger"
                            onClick={() => {
                              setGeminiApiKey("");
                              try {
                                window.sessionStorage.removeItem("ple_gemini_key");
                              } catch {}
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>

                <div className="detail-card">
                  <h4>Redis API Cache &amp; Vector Memory Bridge</h4>
                  <div className="cache-status-row">
                    <span className={`pill-mini ${lastCacheMeta?.hit ? "ok" : "info"}`}>
                      X-PLE-Cache: {lastCacheMeta ? (lastCacheMeta.hit ? "HIT" : "MISS") : apiCacheStats.last_status || "READY"}
                    </span>
                    <span className="cache-meta-text">
                      {lastCacheMeta?.backend || apiCacheStats.backend || "memory-lru"} ({lastCacheMeta?.layer || apiCacheStats.last_layer || "redis_l1"}) ·{" "}
                      <strong>{apiCacheStats.api_hits || 0}</strong> hits / <strong>{apiCacheStats.api_misses || 0}</strong> misses
                    </span>
                  </div>
                  <p style={{ margin: "4px 0 6px", fontSize: 11, color: "var(--text-muted)" }}>
                    Vectors Indexed ({geminiModel}): <strong>{modelMemoryStats?.models?.[geminiModel]?.total_vectors ?? 0}</strong> · Total All Models:{" "}
                    <strong>{modelMemoryStats?.total_vectors ?? 0}</strong>
                  </p>
                  {lastAgentRequest && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: "4px 8px", fontSize: 11 }}
                      onClick={handleReplayCachedRequest}
                      disabled={agentBusy}
                    >
                      Replay Last Request (Verify Cache HIT)
                    </button>
                  )}
                </div>

                <div className="detail-card">
                  <h4>Kaggle GRPO RL Policy &amp; CAD Verifier</h4>
                  <p style={{ margin: "0 0 4px", fontSize: 11, color: "var(--text-muted)" }}>
                    Model: <strong>{rlPolicyStatus?.kaggle_base_model || "google/gemma-4/Transformers/gemma-4-e2b-it"}</strong>
                  </p>
                  <div className="cache-status-row" style={{ marginBottom: 6 }}>
                    <span className="pill-mini ok">
                      Acc: {Math.round((rlPolicyStatus?.pre_accuracy || 0) * 100)}% &rarr; {Math.round((rlPolicyStatus?.post_accuracy ?? 1) * 100)}%
                    </span>
                    <span className="cache-meta-text">
                      Mean Reward: <strong>{rlPolicyStatus?.mean_reward_post ?? 0.9954}</strong>
                    </span>
                  </div>
                  {cadUploadInfo && (
                    <p style={{ margin: "0 0 5px", fontSize: 11 }}>
                      Parsed CAD: <strong>{cadUploadInfo.filename}</strong> ({cadUploadInfo.format}) &middot; {cadUploadInfo.elements} parts
                    </p>
                  )}
                  {rlLastOptimization && (
                    <div style={{ margin: "0 0 6px", fontSize: 11 }}>
                      Action: <strong>{rlLastOptimization.recommended_action}</strong> &middot; Reward:{" "}
                      <strong>{rlLastOptimization.optimized_reward ?? rlLastOptimization.baseline_reward}</strong>
                      {rlLastOptimization.reward_gain ? ` (+${rlLastOptimization.reward_gain})` : ""}
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: "4px 8px", fontSize: 11 }}
                    onClick={handleRunRlOptimize}
                    disabled={agentBusy}
                  >
                    Run GRPO RL CAD Optimize
                  </button>
                </div>

                {vectorRecallHits.length > 0 && (
                  <div className="detail-card">
                    <h4>Vector DB Pre-Solve Recall ({vectorRecallHits.length})</h4>
                    <ul className="trace-list">
                      {vectorRecallHits.map((hit, idx) => (
                        <li key={idx} className="trace-step ok">
                          <div className="trace-step-head">
                            <strong>{hit.model_api}</strong>
                            <span className="pill-mini ok">cos={hit.score}</span>
                          </div>
                          <div className="trace-summary">{String(hit.text || "").slice(0, 140)}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {agentUsage && (agentUsage.input_tokens > 0 || agentUsage.output_tokens > 0) && (
                  <div className="detail-card">
                    <h4>Gemini Interactions Token Usage</h4>
                    <p style={{ margin: 0, fontSize: 11.5 }}>
                      In: <strong>{agentUsage.input_tokens}</strong> · Out: <strong>{agentUsage.output_tokens}</strong> · Cached:{" "}
                      <strong>{agentUsage.cached_tokens}</strong>
                    </p>
                  </div>
                )}

                <div className="detail-card">
                  <h4>Autonomous Tool &amp; Simulation Trace ({agentTrace.length})</h4>
                  {agentTrace.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 11.5, color: "var(--text-muted)" }}>
                      Run a mission below to see Gemini create 3D parts, simulate 6-DOF physics, inspect stress/clashes, and synthesize stabilizing repairs.
                    </p>
                  ) : (
                    <ul className="trace-list">
                      {agentTrace.map((t, idx) => (
                        <li key={idx} className={`trace-step ${t.ok ? "ok" : "warn"}`}>
                          <div className="trace-step-head">
                            <strong>Turn {t.turn} · {t.tool}</strong>
                            <span className={`pill-mini ${t.ok ? "ok" : "warn"}`}>{t.ok ? "OK" : "FIX"}</span>
                          </div>
                          {t.thought && <div className="trace-thought">{t.thought}</div>}
                          <div className="trace-summary">{t.summary}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === "outliner" && (
              <div className="tab-content" role="tabpanel">
                <div className="outliner-toolbar">
                  <strong>Scene Objects ({baseObjects.length})</strong>
                  <div className="outliner-btns">
                    <button type="button" className="mini-btn" onClick={handleSnapToFloor} title="Drop Origin to Floor (Y=0)">
                      <ArrowDownToLine size={13} />
                    </button>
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
                        {o.modifiers?.radialCount > 1 && <span className="badge-mini">R{o.modifiers.radialCount}</span>}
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
                            commitObjectChange((prev) =>
                              prev.map((item) =>
                                item.id === o.id ? { ...item, op: item.op === "cut" ? "solid" : "cut" } : item
                              )
                            );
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
                    <h4>{selectedObj.name}</h4>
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

                    <div className="mod-card">
                      <h5>RigidBody Physics Component (cannon-es 6-DOF)</h5>
                      <div className="mod-two-col">
                        <label>
                          Body Mode
                          <select
                            value={selectedObj.body_type || "dynamic"}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({
                                ...el,
                                body_type: e.target.value,
                                is_static: e.target.value === "static",
                              }))
                            }
                          >
                            <option value="dynamic">Dynamic (Simulated)</option>
                            <option value="static">Static (Anchored)</option>
                          </select>
                        </label>
                        <label>
                          Mass Override (kg)
                          <input
                            type="number"
                            min="1"
                            step="10"
                            placeholder="Auto (density)"
                            value={selectedObj.mass_kg ?? ""}
                            onChange={(e) => {
                              const val = e.target.value === "" ? undefined : Math.max(1, Number(e.target.value));
                              updateSelectedProp((el) => ({ ...el, mass_kg: val }));
                            }}
                          />
                        </label>
                      </div>

                      <div className="mod-two-col">
                        <label>
                          Restitution ({Number(selectedObj.restitution ?? 0.25).toFixed(2)})
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={selectedObj.restitution ?? 0.25}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({ ...el, restitution: parseFloat(e.target.value) }))
                            }
                          />
                        </label>
                        <label>
                          Friction ({Number(selectedObj.friction ?? 0.5).toFixed(2)})
                          <input
                            type="range"
                            min="0"
                            max="1.2"
                            step="0.05"
                            value={selectedObj.friction ?? 0.5}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({ ...el, friction: parseFloat(e.target.value) }))
                            }
                          />
                        </label>
                      </div>

                      <div className="sculta-actions" style={{ marginTop: 8, marginBottom: 0 }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "5px 9px", fontSize: 11.5 }}
                          onClick={() => {
                            updateSelectedProp((el) => ({
                              ...el,
                              body_type: "dynamic",
                              is_static: false,
                              min_xyz: [el.min_xyz[0], el.min_xyz[1] + 2.8, el.min_xyz[2]],
                              max_xyz: [el.max_xyz[0], el.max_xyz[1] + 2.8, el.max_xyz[2]],
                            }));
                            setPhysicsPlaying(true);
                          }}
                        >
                          Drop +2.8m
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: "5px 9px", fontSize: 11.5 }}
                          onClick={() => {
                            setPhysicsPlaying(true);
                            if (selectedObj.body_type === "static") {
                              updateSelectedProp((el) => ({
                                ...el,
                                body_type: "dynamic",
                                is_static: false,
                                initialVelocity: [5.0, 4.0, 1.2],
                              }));
                            } else {
                              setPhysicsActionSignal({
                                type: "poke",
                                id: selectedObj.id,
                                velocityKick: [5.5, 4.2, (Math.random() - 0.5) * 3.0],
                                nonce: Date.now(),
                              });
                            }
                          }}
                        >
                          <Zap size={12} /> Impulse Kick
                        </button>
                      </div>
                    </div>

                    <div className="mod-card">
                      <h5>Material &amp; Blender Modifiers Stack</h5>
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
                                yield_mpa: mat.yieldMpa,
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
                          Radial Pattern
                          <input
                            type="number"
                            min="1"
                            max="12"
                            value={selectedObj.modifiers?.radialCount || 1}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({
                                ...el,
                                modifiers: { ...el.modifiers, radialCount: Number(e.target.value) || 1 },
                              }))
                            }
                          />
                        </label>
                      </div>

                      <div className="mod-two-col">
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
                        <label>
                          Bevel ({Number(selectedObj.modifiers?.bevel || 0).toFixed(2)}m)
                          <input
                            type="range"
                            min="0"
                            max="0.1"
                            step="0.01"
                            value={selectedObj.modifiers?.bevel || 0}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({
                                ...el,
                                modifiers: { ...el.modifiers, bevel: parseFloat(e.target.value) },
                              }))
                            }
                          />
                        </label>
                      </div>

                      <div className="mod-two-col">
                        <label>
                          Taper ({Number(selectedObj.modifiers?.taper || 0).toFixed(2)})
                          <input
                            type="range"
                            min="-0.5"
                            max="0.6"
                            step="0.05"
                            value={selectedObj.modifiers?.taper || 0}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({
                                ...el,
                                modifiers: { ...el.modifiers, taper: parseFloat(e.target.value) },
                              }))
                            }
                          />
                        </label>
                        <label>
                          Twist ({Number(selectedObj.modifiers?.twistDeg || 0).toFixed(0)}°)
                          <input
                            type="range"
                            min="-180"
                            max="180"
                            step="10"
                            value={selectedObj.modifiers?.twistDeg || 0}
                            onChange={(e) =>
                              updateSelectedProp((el) => ({
                                ...el,
                                modifiers: { ...el.modifiers, twistDeg: parseFloat(e.target.value) },
                              }))
                            }
                          />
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
                  <h3>Unreal / NVIDIA / AMD Engine</h3>
                  <span className="pill">{SOLVER_PROFILES[solverProfile]?.badge}</span>
                </div>

                <div className="env-preset-grid" style={{ marginBottom: 8 }}>
                  {Object.values(SOLVER_PROFILES).map((prof) => (
                    <button
                      key={prof.key}
                      type="button"
                      className={`env-chip ${solverProfile === prof.key ? "active" : ""}`}
                      onClick={() => handleSelectSolverProfile(prof.key)}
                    >
                      {prof.badge}
                    </button>
                  ))}
                </div>
                <p className="subtitle" style={{ marginBottom: 8 }}>
                  {SOLVER_PROFILES[solverProfile]?.desc}
                </p>

                <div className="mod-card">
                  <h5>NVIDIA DLSS Scale &amp; AMD FidelityFX RCAS Shader</h5>
                  <div className="slider-row">
                    <span>NVIDIA DLSS Render Scale ({Number(dlssScale).toFixed(2)}x)</span>
                    <input type="range" min="0.55" max="1.0" step="0.05" value={dlssScale} onChange={(e) => setDlssScale(parseFloat(e.target.value))} />
                  </div>
                  <div className="slider-row">
                    <span>AMD FidelityFX RCAS Sharpness ({Number(amdCasSharpness).toFixed(2)})</span>
                    <input type="range" min="0" max="1.0" step="0.05" value={amdCasSharpness} onChange={(e) => setAmdCasSharpness(parseFloat(e.target.value))} />
                  </div>
                  <div className="slider-row">
                    <span>Section Slice Y Plane ({sliceY.toFixed(1)} m)</span>
                    <input type="range" min="1.0" max="6.5" step="0.2" value={sliceY} onChange={(e) => setSliceY(parseFloat(e.target.value))} />
                  </div>
                  <label className="control-inline">
                    <input type="checkbox" checked={showForceVectors} onChange={(e) => setShowForceVectors(e.target.checked)} />
                    <span>Show Live Force Vector Arrows</span>
                  </label>
                </div>

                <div className="mod-card">
                  <h5>Any-Environment Force Presets</h5>
                  <div className="env-preset-grid" style={{ marginBottom: 8 }}>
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
                    <span>Wind Velocity X ({customEnv.windX} m/s)</span>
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
                    {serverPhysicsBusy ? "Simulating..." : "Run 120-Step Solver Audit"}
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => loadDisciplineScene("pendulum")}>
                    Pendulum Demo
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => loadDisciplineScene("stack")}>
                    Stack Collapse
                  </button>
                </div>

                {serverPhysicsReport && (
                  <div className="detail-card">
                    <h4>Deterministic Solver Report ({serverPhysicsReport.solver_profile || solverProfile})</h4>
                    <p style={{ margin: "4px 0", fontSize: 12 }}>
                      Time: <strong>{serverPhysicsReport.sim_time_sec}s</strong> · Culled Pairs:{" "}
                      <strong>{serverPhysicsReport.broadphase_culled_pairs ?? 0}</strong> · Max Bearing:{" "}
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
                <div className="detail-card">
                  <h4>
                    <Database size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
                    Redis API Cache Middleware
                  </h4>
                  <div className="cache-status-row">
                    <span className={`pill-mini ${lastCacheMeta?.hit ? "ok" : "info"}`}>
                      {lastCacheMeta ? (lastCacheMeta.hit ? "HIT" : "MISS") : apiCacheStats.last_status || "READY"}
                    </span>
                    <span className="cache-meta-text">
                      Backend: <strong>{apiCacheStats.backend || "memory-lru"}</strong> · Layer: <strong>{lastCacheMeta?.layer || apiCacheStats.last_layer || "redis_l1"}</strong>
                    </span>
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: 11.5 }}>
                    API Hits: <strong>{apiCacheStats.api_hits || 0}</strong> · Misses: <strong>{apiCacheStats.api_misses || 0}</strong> · Hit Rate:{" "}
                    <strong>{Math.round((apiCacheStats.hit_rate || 0) * 100)}%</strong>
                  </p>
                </div>

                <div className="detail-card">
                  <h4>Per-Model Graph &amp; Vector DB Storage ({modelMemoryStats?.total_vectors || 0} vectors)</h4>
                  {Object.keys(modelMemoryStats?.models || {}).length === 0 ? (
                    <p style={{ margin: 0, fontSize: 11.5, color: "var(--text-muted)" }}>
                      Run any AI Agent mission or Vector query to index per-model geometry, physics metrics, and Graph HARNESSED_BY_MODEL edges.
                    </p>
                  ) : (
                    <div className="model-memory-grid">
                      {Object.entries(modelMemoryStats.models).map(([mId, mInfo]) => (
                        <div key={mId} className="model-memory-card">
                          <div className="trace-step-head">
                            <strong>{mId}</strong>
                            <span className="pill-mini ok">{mInfo.total_vectors || 0} vecs</span>
                          </div>
                          <span className="agent-log-meta">
                            Edges: {mInfo.graph_edges || 0} · {Object.entries(mInfo.disciplines || {}).map(([d, c]) => `${d}:${c}`).join(", ") || "general"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form className="search-bar" onSubmit={handleGraphSearch} style={{ flexWrap: "wrap" }}>
                  <select
                    aria-label="Filter Memory by Model"
                    value={memoryModelFilter}
                    onChange={(e) => setMemoryModelFilter(e.target.value)}
                    className="agent-mode-select"
                    style={{ flexBasis: "100%" }}
                  >
                    <option value="">All Models</option>
                    {GEMINI_AGENT_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Semantic Vector + Graph query (e.g. flood pump, ASHRAE)"
                  />
                  <button type="submit">
                    <Search size={14} /> Query
                  </button>
                </form>

                {vectorSearchHits.length > 0 && (
                  <div className="detail-card">
                    <h4>Vector DB Cosine Matches ({vectorSearchHits.length})</h4>
                    <ul className="trace-list">
                      {vectorSearchHits.map((hit, idx) => (
                        <li key={idx} className="trace-step ok">
                          <div className="trace-step-head">
                            <strong>{hit.model_api}</strong>
                            <span className="pill-mini ok">cos={hit.score}</span>
                          </div>
                          <div className="trace-summary">{hit.text}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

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
        )}
      </main>
    </div>
  );
}
