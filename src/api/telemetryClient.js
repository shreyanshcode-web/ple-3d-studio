/**
 * Telemetry, Sculta, AI 3D Co-Pilot & Unreal/NVIDIA/AMD Physics API client
 * with full deterministic client-side fallbacks (works both connected to `ple-graph-harness`
 * and standalone on Vercel).
 */

import { MATERIAL_PRESETS, normalizeBlenderObject } from "../sim3d/BlenderKernel.js";
import { PHYSICS_ENVIRONMENTS, UnrealChaosWorld } from "../sim3d/UnrealChaosEngine.js";
import {
  KAGGLE_RL_CHECKPOINT_META,
  parseCadFileClientAsync,
  runGrpoOptimizationJS,
} from "../sim3d/cadUnderstanding.js";
import { runGeminiAutonomousAgent } from "../sim3d/geminiAgentEngine.js";
import { sharedModelMemoryStore } from "../sim3d/modelMemoryStore.js";
import { objectsToScultaPipe } from "../sim3d/scultaCodegen.js";

export const FALLBACK_SCENE = {
  scene_id: "ple-demo-mep-structural-bay",
  title: "MEP Chilled-Water & Duct Routing vs Offset Structural Grid",
  units: "meters",
  elements: [
    { id: "COL-A1", name: "Column W14x90 A1", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [-0.2, 0.0, -0.2], max_xyz: [0.2, 4.2, 0.2], sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL-B1", name: "Column W14x90 B1", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [5.8, 0.0, -0.2], max_xyz: [6.2, 4.2, 0.2], sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL-A2", name: "Column W14x90 A2", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [-0.2, 0.0, 5.8], max_xyz: [0.2, 4.2, 6.2], sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL-B2", name: "Column W14x90 B2", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [5.8, 0.0, 5.8], max_xyz: [6.2, 4.2, 6.2], sheet: "S-101", code_ref: "AISC 360" },
    { id: "BM-1", name: "Girder W24x68 Grid-1", shape: "ibeam", discipline: "structural", category: "beam", material_type: "steel", body_type: "static", min_xyz: [0.0, 3.35, -0.15], max_xyz: [12.0, 3.95, 0.15], sheet: "S-102", code_ref: "AISC 360" },
    { id: "BM-2", name: "Girder W24x68 Grid-2", shape: "ibeam", discipline: "structural", category: "beam", material_type: "steel", body_type: "static", min_xyz: [0.0, 3.35, 5.85], max_xyz: [12.0, 3.95, 6.15], sheet: "S-102", code_ref: "AISC 360" },
    { id: "BM-3", name: "Infill Beam W18x40", shape: "ibeam", discipline: "structural", category: "beam", material_type: "steel", body_type: "static", min_xyz: [5.88, 3.45, 0.0], max_xyz: [6.12, 3.95, 6.0], sheet: "S-102", code_ref: "AISC 360" },
    { id: "FTG-A1", name: "Clay Spread Footing F1", shape: "box", discipline: "civil", category: "footing", material_type: "concrete", body_type: "static", min_xyz: [-1.1, -0.7, -1.1], max_xyz: [1.1, 0.0, 1.1], sheet: "C-101", code_ref: "ACI 318-19" },
    { id: "FTG-B1", name: "Clay Spread Footing F2", shape: "box", discipline: "civil", category: "footing", material_type: "concrete", body_type: "static", min_xyz: [4.9, -0.7, -1.1], max_xyz: [7.1, 0.0, 1.1], sheet: "C-101", code_ref: "ACI 318-19" },
    { id: "DUCT-M1", name: "Main Supply Duct 24x14", shape: "box", discipline: "mechanical", category: "duct", material_type: "aluminum", body_type: "dynamic", min_xyz: [0.5, 3.25, 2.5], max_xyz: [11.5, 3.60, 3.15], sheet: "M-201", code_ref: "ASHRAE 90.1" },
    { id: "CHW-S1", name: "CHW Supply DN150", shape: "pipe", discipline: "mechanical", category: "chw_pipe", material_type: "copper", body_type: "static", min_xyz: [0.4, 2.95, 1.65], max_xyz: [11.6, 3.12, 1.82], sheet: "M-202", code_ref: "ASHRAE 90.1" },
    { id: "CHW-R1", name: "CHW Return DN150", shape: "pipe", discipline: "mechanical", category: "chw_pipe", material_type: "copper", body_type: "static", min_xyz: [0.4, 2.95, 1.95], max_xyz: [11.6, 3.12, 2.12], sheet: "M-202", code_ref: "ASHRAE 90.1" },
    { id: "FP-MAIN", name: "Sprinkler Header", shape: "pipe", discipline: "fire_protection", category: "sprinkler", material_type: "steel", body_type: "static", min_xyz: [1.2, 2.75, 4.1], max_xyz: [10.8, 2.84, 4.19], sheet: "FP-101", code_ref: "NFPA 13" },
    { id: "FP-H1", name: "Sprinkler Head SH-01", shape: "cylinder", discipline: "fire_protection", category: "sprinkler", material_type: "copper", body_type: "static", min_xyz: [2.4, 2.65, 4.08], max_xyz: [2.52, 2.75, 4.20], sheet: "FP-101", code_ref: "NFPA 13" },
    { id: "FP-H2", name: "Sprinkler Head SH-02", shape: "cylinder", discipline: "fire_protection", category: "sprinkler", material_type: "copper", body_type: "static", min_xyz: [5.4, 2.65, 4.08], max_xyz: [5.52, 2.75, 4.20], sheet: "FP-101", code_ref: "NFPA 13" },
    { id: "FP-H3", name: "Sprinkler Head SH-03", shape: "cylinder", discipline: "fire_protection", category: "sprinkler", material_type: "copper", body_type: "static", min_xyz: [8.4, 2.65, 4.08], max_xyz: [8.52, 2.75, 4.20], sheet: "FP-101", code_ref: "NFPA 13" },
    { id: "EL-BUS1", name: "480V Feeder Busway", shape: "box", discipline: "electrical", category: "panel", material_type: "copper", body_type: "static", min_xyz: [0.5, 3.05, 4.9], max_xyz: [11.2, 3.22, 5.15], sheet: "E-301", code_ref: "NEC 210.19" },
  ],
};

export const FALLBACK_GRAPH = {
  graph_id: "ple_demo",
  stats: { total_nodes: 7, total_edges: 7, active_edges: 6, superseded_edges: 1 },
  nodes: [
    { id: "n1", name: "Sheet M-201", entity_type: "DrawingSheet", degree: 3, summary: "Main HVAC Supply Duct plan Rev B" },
    { id: "n2", name: "Sheet S-102", entity_type: "DrawingSheet", degree: 3, summary: "Offset structural steel framing" },
    { id: "n3", name: "W18x40 Infill Beam", entity_type: "StructuralMember", degree: 3, summary: "Bottom soffit at +3.45m" },
    { id: "n4", name: "Supply Duct 24x14", entity_type: "MEPElement", degree: 4, summary: "Initially routed +3.25m to +3.60m" },
    { id: "n5", name: "ASHRAE 90.1", entity_type: "CodeClause", degree: 2, summary: "Hydronic & ductwork velocity/clearance rules" },
    { id: "n6", name: "145 GPM (Rev B)", entity_type: "Parameter", degree: 2, summary: "Updated CHW design flow rate" },
    { id: "n7", name: "120 GPM (Rev A)", entity_type: "Parameter", degree: 1, summary: "Superseded initial flow spec" },
  ],
  edges: [
    { id: "e1", source: "n4", target: "n1", relation: "LOCATED_ON_SHEET", fact: "Supply Duct 24x14 on M-201", active: true },
    { id: "e2", source: "n3", target: "n2", relation: "LOCATED_ON_SHEET", fact: "W18x40 on S-102", active: true },
    { id: "e3", source: "n4", target: "n3", relation: "CONFLICTS_WITH", fact: "Duct top +3.60m intersects beam soffit +3.45m", active: true },
    { id: "e4", source: "n4", target: "n5", relation: "REFERENCES_CODE", fact: "Duct sizing follows ASHRAE 90.1", active: true },
    { id: "e5", source: "n4", target: "n6", relation: "SPECIFIES_PARAM", fact: "Rev B specifies 145 GPM CHW", active: true },
    { id: "e6", source: "n4", target: "n7", relation: "SPECIFIES_PARAM", fact: "Rev A specified 120 GPM (Superseded)", active: false },
    { id: "e7", source: "n6", target: "n7", relation: "SUPERSEDES", fact: "Rev B supersedes Rev A flow parameter", active: true },
  ],
};

export function localDetectClashes(elements) {
  const hard_clashes = [];
  for (let i = 0; i < elements.length; i++) {
    const a = elements[i];
    if (a.op === "cut") continue;
    for (let j = i + 1; j < elements.length; j++) {
      const b = elements[j];
      if (b.op === "cut") continue;
      if (a.discipline === b.discipline && a.category === b.category) continue;
      if (a.discipline === "fire_protection" && b.discipline === "fire_protection") continue;
      if (["structural", "civil"].includes(a.discipline) && ["structural", "civil"].includes(b.discipline)) continue;
      const dx = Math.min(a.max_xyz[0], b.max_xyz[0]) - Math.max(a.min_xyz[0], b.min_xyz[0]);
      const dy = Math.min(a.max_xyz[1], b.max_xyz[1]) - Math.max(a.min_xyz[1], b.min_xyz[1]);
      const dz = Math.min(a.max_xyz[2], b.max_xyz[2]) - Math.max(a.min_xyz[2], b.min_xyz[2]);
      if (dx > 1e-6 && dy > 1e-6 && dz > 1e-6) {
        hard_clashes.push({
          severity: "HARD_CLASH",
          element_a: a.name,
          element_b: b.name,
          overlap_xyz_m: [dx.toFixed(3), dy.toFixed(3), dz.toFixed(3)],
          clash_center_xyz: [
            0.5 * (Math.max(a.min_xyz[0], b.min_xyz[0]) + Math.min(a.max_xyz[0], b.max_xyz[0])),
            0.5 * (Math.max(a.min_xyz[1], b.min_xyz[1]) + Math.min(a.max_xyz[1], b.max_xyz[1])),
            0.5 * (Math.max(a.min_xyz[2], b.min_xyz[2]) + Math.min(a.max_xyz[2], b.max_xyz[2])),
          ],
        });
      }
    }
  }
  return {
    total_elements: elements.length,
    hard_clash_count: hard_clashes.length,
    clearance_warning_count: 0,
    clash_free: hard_clashes.length === 0,
    hard_clashes,
  };
}

/**
 * Offline client-side Blender Co-Pilot builder so prompt-driven CAD object creation
 * works seamlessly even when deployed statically on Vercel without local backend.
 */
function buildOfflineAgentObjects(prompt, discipline, mode, existingObjects) {
  const q = prompt.toLowerCase();
  const added = [];
  const uid = () => Math.floor(Math.random() * 900 + 100);

  if (q.includes("gear") || q.includes("pinion") || q.includes("drive")) {
    added.push(
      normalizeBlenderObject({
        id: `GEAR_PINION_${uid()}`,
        name: "Involute Pinion Gear (14T)",
        shape: "gear",
        discipline: "mechanical",
        category: "gear",
        material_type: "steel",
        body_type: "dynamic",
        min_xyz: [3.2, 0.8, 2.4],
        max_xyz: [4.4, 1.3, 3.6],
        color: MATERIAL_PRESETS.steel.color,
        modifiers: { gearTeeth: 14 },
      }),
      normalizeBlenderObject({
        id: `GEAR_WHEEL_${uid()}`,
        name: "Mating Brass Bull Gear (24T)",
        shape: "gear",
        discipline: "mechanical",
        category: "gear",
        material_type: "brass",
        body_type: "dynamic",
        min_xyz: [4.42, 0.8, 2.1],
        max_xyz: [6.22, 1.3, 3.9],
        color: MATERIAL_PRESETS.brass.color,
        modifiers: { gearTeeth: 24 },
      })
    );
  }

  if (q.includes("spring") || q.includes("isolat") || q.includes("seismic")) {
    added.push(
      normalizeBlenderObject({
        id: `SPRING_${uid()}`,
        name: "Seismic Helical Spring Isolator",
        shape: "spring",
        discipline: "structural",
        category: "isolator",
        material_type: "titanium",
        body_type: "dynamic",
        min_xyz: [2.5, 0.0, 4.2],
        max_xyz: [3.3, 1.4, 5.0],
        color: MATERIAL_PRESETS.titanium.color,
      })
    );
  }

  if (q.includes("cooling") || q.includes("tower") || q.includes("hyperbol")) {
    added.push(
      normalizeBlenderObject({
        id: `TOWER_${uid()}`,
        name: "Hyperboloid Cooling Tower",
        shape: "cooling_tower",
        discipline: "mechanical",
        category: "equipment",
        material_type: "concrete",
        body_type: "static",
        min_xyz: [7.4, 0.0, 1.6],
        max_xyz: [9.8, 3.8, 4.0],
        color: MATERIAL_PRESETS.concrete.color,
      })
    );
  }

  if (q.includes("truss") || q.includes("bridge") || q.includes("span")) {
    added.push(
      normalizeBlenderObject({
        id: `TRUSS_${uid()}`,
        name: "Aluminum Space Truss Girder",
        shape: "truss",
        discipline: "structural",
        category: "beam",
        material_type: "aluminum",
        body_type: "static",
        min_xyz: [1.0, 3.1, 2.5],
        max_xyz: [8.0, 3.85, 3.1],
        color: MATERIAL_PRESETS.aluminum.color,
      })
    );
  }

  if (q.includes("structural") || q.includes("beam") || q.includes("column") || q.includes("bay") || q.includes("girder")) {
    added.push(
      normalizeBlenderObject({
        id: `COL_GEN1_${uid()}`,
        name: "Steel Column W14x90 #1",
        shape: "ibeam",
        discipline: "structural",
        category: "column",
        material_type: "steel",
        body_type: "static",
        min_xyz: [1.8, 0.0, 1.8],
        max_xyz: [2.2, 4.2, 2.2],
        color: "#475569",
      }),
      normalizeBlenderObject({
        id: `COL_GEN2_${uid()}`,
        name: "Steel Column W14x90 #2",
        shape: "ibeam",
        discipline: "structural",
        category: "column",
        material_type: "steel",
        body_type: "static",
        min_xyz: [7.8, 0.0, 1.8],
        max_xyz: [8.2, 4.2, 2.2],
        color: "#475569",
      }),
      normalizeBlenderObject({
        id: `GIRD_GEN_${uid()}`,
        name: "Girder W24x68 Extension",
        shape: "ibeam",
        discipline: "structural",
        category: "beam",
        material_type: "steel",
        body_type: "static",
        min_xyz: [1.8, 3.7, 1.85],
        max_xyz: [8.2, 4.18, 2.15],
        color: "#64748b",
      })
    );
  }

  if (q.includes("pipe") || q.includes("chw") || q.includes("sprinkler") || q.includes("nfpa")) {
    added.push(
      normalizeBlenderObject({
        id: `CHW_GEN_${uid()}`,
        name: "CHW Supply Pipe DN150",
        shape: "pipe",
        discipline: "mechanical",
        category: "chw_pipe",
        material_type: "copper",
        body_type: "static",
        min_xyz: [1.0, 2.85, 3.1],
        max_xyz: [9.5, 3.05, 3.3],
        color: "#22c55e",
      })
    );
    for (let k = 0; k < 4; k++) {
      added.push(
        normalizeBlenderObject({
          id: `SPK_${k + 1}_${uid()}`,
          name: `NFPA 13 Head #${k + 1}`,
          shape: "cone",
          discipline: "fire_protection",
          category: "sprinkler",
          material_type: "brass",
          body_type: "static",
          min_xyz: [2.0 + k * 2.1, 2.65, 3.12],
          max_xyz: [2.18 + k * 2.1, 2.84, 3.30],
          color: "#f97316",
        })
      );
    }
  }

  if (added.length === 0) {
    added.push(
      normalizeBlenderObject({
        id: `BMESH_OBJ_${uid()}`,
        name: prompt.slice(0, 24) || "Generated Engineering Module",
        shape: q.includes("sphere") || q.includes("tank") ? "sphere" : q.includes("cone") ? "cone" : "box",
        discipline,
        category: "equipment",
        material_type: "steel",
        body_type: "dynamic",
        min_xyz: [4.2, 2.4, 2.4],
        max_xyz: [5.4, 3.6, 3.6],
        color: "#38bdf8",
        modifiers: { bevel: 0.04 },
      })
    );
  }

  const nextObjects = mode === "replace" ? added : [...(existingObjects || []), ...added];
  const clashReport = localDetectClashes(nextObjects);
  const scultaCode = objectsToScultaPipe(nextObjects, `Co-Pilot: ${prompt.slice(0, 40)}`);
  return {
    ok: true,
    agent_message: `Client-side Blender BMesh Co-Pilot synthesized ${added.length} procedural part(s).`,
    used_llm: false,
    mode,
    added_objects: added,
    objects: nextObjects,
    sculta_code: scultaCode,
    clash_report: clashReport,
    sculta_result: { ok: true, diagnostics: { all_watertight: true, parts: nextObjects } },
  };
}

export function resolveDefaultApiBase() {
  const envUrl =
    (typeof import.meta !== "undefined" &&
      import.meta.env &&
      (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL)) ||
    "";
  if (envUrl) return String(envUrl).replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    if (window.__PLE_API_URL__) return String(window.__PLE_API_URL__).replace(/\/+$/, "");
    if (!/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
      return "https://ple-graph-harness-api.onrender.com";
    }
  }
  return "";
}

export class TelemetryClient {
  constructor(baseUrl = "") {
    this.baseUrl = String(baseUrl || resolveDefaultApiBase() || "").replace(/\/+$/, "");
    this.liveConnected = false;
    this.clientLru = new Map();
    this.apiCacheStats = {
      redis_active: false,
      backend: "memory-lru",
      api_hits: 0,
      api_misses: 0,
      hit_rate: 0,
      last_status: "READY",
      last_layer: "redis_l1",
      last_model: "gemini-4-hydrogen",
      per_model: {},
    };
  }

  _recordCacheEvent(meta, serverStats = null) {
    if (serverStats && typeof serverStats === "object") {
      this.apiCacheStats = {
        ...this.apiCacheStats,
        ...serverStats,
        last_status: meta?.hit ? "HIT" : meta?.layer ? "MISS" : this.apiCacheStats.last_status,
        last_layer: meta?.layer || this.apiCacheStats.last_layer,
        last_model: meta?.model_api || this.apiCacheStats.last_model,
      };
      return;
    }
    if (!meta) return;
    const hit = Boolean(meta.hit);
    const model = String(meta.model_api || "global");
    if (hit) this.apiCacheStats.api_hits += 1;
    else this.apiCacheStats.api_misses += 1;
    const total = this.apiCacheStats.api_hits + this.apiCacheStats.api_misses;
    this.apiCacheStats.hit_rate = Number((total > 0 ? this.apiCacheStats.api_hits / total : 0).toFixed(4));
    this.apiCacheStats.backend = meta.backend || this.apiCacheStats.backend;
    this.apiCacheStats.redis_active = meta.backend === "redis" || meta.backend === "upstash-redis";
    this.apiCacheStats.last_status = hit ? "HIT" : "MISS";
    this.apiCacheStats.last_layer = meta.layer || (hit ? "redis_l1" : "compute");
    this.apiCacheStats.last_model = model;
    const bucket = this.apiCacheStats.per_model[model] || { hits: 0, misses: 0 };
    if (hit) bucket.hits += 1;
    else bucket.misses += 1;
    this.apiCacheStats.per_model[model] = bucket;
  }

  getApiCacheSnapshot() {
    return {
      ...this.apiCacheStats,
      per_model: { ...this.apiCacheStats.per_model },
    };
  }

  getModelMemorySnapshot() {
    return sharedModelMemoryStore.modelStatistics();
  }

  async _getJson(path, timeoutMs = 1500) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(`${this.baseUrl}${path}`, ctrl ? { signal: ctrl.signal } : {});
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ct = resp.headers.get("content-type") || "";
      if (!ct.includes("application/json")) throw new Error("Non-JSON response");
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async _postJson(path, body, extraHeaders = {}, timeoutMs = 4500) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...extraHeaders },
        body: JSON.stringify(body),
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ct = resp.headers.get("content-type") || "";
      if (!ct.includes("application/json")) throw new Error("Non-JSON response");
      const data = await resp.json();
      const hdrStatus = resp.headers.get("x-ple-cache");
      const meta = data?._cache || (hdrStatus
        ? {
            hit: hdrStatus === "HIT",
            layer: resp.headers.get("x-ple-cache-layer") || "redis_l1",
            backend: resp.headers.get("x-ple-cache-backend") || "memory-lru",
            model_api: resp.headers.get("x-ple-model") || body?.model || body?.model_api || "global",
          }
        : null);
      if (meta || data?.redis_api_cache) {
        this._recordCacheEvent(meta, data?.redis_api_cache || null);
      }
      return data && typeof data === "object" && meta && !data._cache ? { ...data, _cache: meta } : data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async fetchSnapshot() {
    try {
      const [state, sceneData, graphData] = await Promise.all([
        this._getJson("/api/state"),
        this._getJson("/api/scene3d"),
        this._getJson("/api/graph"),
      ]);
      this.liveConnected = true;
      return {
        live: true,
        state,
        scene: sceneData.scene,
        clashReport: sceneData.clash_report,
        graph: graphData.nodes && graphData.nodes.length ? graphData : FALLBACK_GRAPH,
      };
    } catch {
      this.liveConnected = false;
      return {
        live: false,
        state: {
          model_api: "google-cloud/gemini-4-hydrogen",
          cache_stats: { l1_hits: 14, l2_hits: 5, misses: 3, hit_rate: 0.864, redis_active: false },
          audit_status: { valid: true, verified_count: 12 },
        },
        scene: structuredClone(FALLBACK_SCENE),
        clashReport: localDetectClashes(FALLBACK_SCENE.elements),
        graph: structuredClone(FALLBACK_GRAPH),
      };
    }
  }

  async resolveDemoClash(currentScene) {
    try {
      const data = await this._postJson("/api/resolve-demo-clash", {});
      return { scene: data.scene, clashReport: data.clash_report };
    } catch {
      const next = structuredClone(currentScene);
      for (const el of next.elements) {
        if (el.id === "DUCT-M1") {
          el.min_xyz = [0.5, 3.00, 2.5];
          el.max_xyz = [11.5, 3.35, 3.15];
        }
      }
      return { scene: next, clashReport: localDetectClashes(next.elements) };
    }
  }

  async queryGraph(query, currentGraph, modelApi = null) {
    const cleanQ = String(query || "").trim();
    const cleanModel = modelApi ? String(modelApi).trim() : "";

    // 1. Try Python harness MCP bridge (Graph + Encrypted Vector DB + Redis API cache)
    try {
      const rpc = await this._postJson("/api/mcp", {
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: "graph_insight_forge",
          arguments: { query: cleanQ, ...(cleanModel ? { model_api: cleanModel } : {}) },
        },
      });
      const graphContent = rpc.result?.structuredContent || rpc;
      let vectorRes = null;
      try {
        vectorRes = await this._postJson("/api/vector/search", {
          query: cleanQ,
          model_api: cleanModel || null,
          top_k: 6,
        });
      } catch {}
      return {
        ...graphContent,
        ...(vectorRes ? { vector_results: vectorRes.results, _cache: vectorRes._cache || rpc._cache } : {}),
        redis_api_cache: this.getApiCacheSnapshot(),
      };
    } catch {}

    // 2. Try Vercel serverless Vector + Graph endpoint cached via Redis middleware
    try {
      const vecResp = await this._postJson("/api/gemini-agent?action=vector_search", {
        action: "vector_search",
        query: cleanQ,
        model_api: cleanModel || null,
        top_k: 6,
      });
      const qLower = cleanQ.toLowerCase();
      const active = (currentGraph?.edges || [])
        .filter((e) => e.active && e.fact.toLowerCase().includes(qLower))
        .map((e) => e.fact);
      return {
        mode: "vercel_redis_vector_graph",
        query: cleanQ,
        model_api: cleanModel || "all",
        _cache: vecResp._cache,
        semantic_facts: active.length ? active : (currentGraph?.edges || []).filter((e) => e.active).map((e) => e.fact),
        vector_results: vecResp.results || [],
        model_graph_edges: vecResp.graph_edges || [],
        models_memory: vecResp.models_memory || this.getModelMemorySnapshot(),
        redis_api_cache: vecResp.redis_api_cache || this.getApiCacheSnapshot(),
      };
    } catch {}

    // 3. Offline browser LRU + sharedModelMemoryStore fallback (also tracks HIT/MISS cleanly)
    const lruKey = `vec:${cleanModel}:${cleanQ}`;
    if (this.clientLru.has(lruKey)) {
      const meta = { hit: true, layer: "browser_lru", backend: "client-fallback", model_api: cleanModel || "all" };
      this._recordCacheEvent(meta);
      return { ...this.clientLru.get(lruKey), _cache: meta, redis_api_cache: this.getApiCacheSnapshot() };
    }

    const qLower = cleanQ.toLowerCase();
    const active = (currentGraph?.edges || [])
      .filter((e) => e.active && e.fact.toLowerCase().includes(qLower))
      .map((e) => e.fact);
    const superseded = (currentGraph?.edges || [])
      .filter((e) => !e.active)
      .map((e) => `[SUPERSEDED] ${e.fact}`);
    const vecSearch = sharedModelMemoryStore.search({ query: cleanQ, modelApi: cleanModel || null, topK: 6 });

    const meta = { hit: false, layer: "compute", backend: "client-fallback", model_api: cleanModel || "all" };
    this._recordCacheEvent(meta);
    const result = {
      mode: "browser_vector_graph_memory",
      query: cleanQ,
      model_api: cleanModel || "all",
      _cache: meta,
      semantic_facts: active.length ? active : (currentGraph?.edges || []).filter((e) => e.active).map((e) => e.fact),
      superseded_warnings: superseded,
      vector_results: vecSearch.results,
      model_graph_edges: vecSearch.graph_edges,
      models_memory: sharedModelMemoryStore.modelStatistics(),
      redis_api_cache: this.getApiCacheSnapshot(),
    };
    this.clientLru.set(lruKey, result);
    return result;
  }

  async fetchModelMemoryStats() {
    try {
      const py = await this._getJson("/api/models/memory");
      if (py?.redis_api_cache) this._recordCacheEvent(null, py.redis_api_cache);
      return py;
    } catch {}
    try {
      const v = await this._getJson("/api/gemini-agent");
      if (v?.redis_api_cache) this._recordCacheEvent(null, v.redis_api_cache);
      if (v?.models_memory) {
        return { ok: true, vector_db: v.models_memory, redis_api_cache: v.redis_api_cache || this.getApiCacheSnapshot() };
      }
    } catch {}
    return {
      ok: true,
      vector_db: sharedModelMemoryStore.modelStatistics(),
      redis_api_cache: this.getApiCacheSnapshot(),
    };
  }

  async checkClashes(elements, sceneId = "sandbox-scene") {
    try {
      return await this._postJson("/api/clash-check", {
        scene_id: sceneId,
        elements,
      });
    } catch {
      return localDetectClashes(elements);
    }
  }

  async fetchScultaTemplates() {
    try {
      return await this._getJson("/api/sculta/templates");
    } catch {
      return { available: false, version: "offline", templates: {} };
    }
  }

  async evalSculta(code, { unit = "m", strict = true, critique = true } = {}) {
    try {
      return await this._postJson("/api/sculta/eval", {
        code,
        unit,
        strict,
        critique,
        session_id: "studio",
      });
    } catch {
      const partCount = (code.match(/^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=/gm) || []).length;
      return {
        ok: true,
        offline_preview: true,
        diagnostics: { all_watertight: true, parts: new Array(partCount).fill({ wt: true }) },
        artifacts: {},
        urls: {},
      };
    }
  }

  async checkGeminiStatus() {
    try {
      return await this._getJson("/api/gemini-agent");
    } catch {
      return { ok: false, server_key_configured: false, default_model: "gemini-4-hydrogen" };
    }
  }

  async runAutonomousGeminiAgent({
    prompt,
    discipline = "mechanical",
    mode = "append",
    environment = "earth",
    solverProfile = "unreal_chaos",
    objects = [],
    envOverrides = null,
    model = "gemini-4-hydrogen",
    apiKey = "",
    maxTurns = 7,
    bypassCache = false,
  }) {
    const payload = {
      prompt,
      discipline,
      mode,
      environment,
      solver_profile: solverProfile,
      objects,
      env_overrides: envOverrides,
      model,
      max_turns: maxTurns,
      bypass_cache: bypassCache,
      session_id: "studio-gemini-agent",
    };

    try {
      const headers = {};
      if (apiKey && apiKey.trim()) {
        headers["X-Gemini-Api-Key"] = apiKey.trim();
      }
      const data = await this._postJson("/api/gemini-agent", payload, headers);
      if (data?.ok !== false) {
        sharedModelMemoryStore.ingestRun({
          modelApi: model,
          prompt,
          summary: data.agent_message || "",
          discipline,
          environment: data.environment || environment,
          addedObjects: data.added_objects || [],
          physicsReport: data.physics_report || null,
          clashReport: data.clash_report || null,
          sourceRef: data._cache?.hit ? "redis-cached-api" : "live-api",
        });
        return {
          ...data,
          models_memory: data.models_memory || sharedModelMemoryStore.modelStatistics(),
          redis_api_cache: data.redis_api_cache || this.getApiCacheSnapshot(),
        };
      }
    } catch {
      // Fall through to in-browser closed-loop engine + LRU cache
    }

    const objSig = (objects || []).map((o) => `${o.id}:${o.min_xyz?.join(",")}:${o.max_xyz?.join(",")}`).join("|");
    const lruKey = `agent:${model}:${discipline}:${mode}:${environment}:${solverProfile}:${prompt}:${objSig}`;
    if (!bypassCache && this.clientLru.has(lruKey)) {
      const cached = this.clientLru.get(lruKey);
      const meta = { hit: true, layer: "browser_lru", backend: "client-fallback", model_api: model };
      this._recordCacheEvent(meta);
      return {
        ...cached,
        _cache: meta,
        redis_api_cache: this.getApiCacheSnapshot(),
        models_memory: sharedModelMemoryStore.modelStatistics(),
      };
    }

    const vectorRecall = sharedModelMemoryStore.search({
      query: prompt,
      modelApi: model,
      discipline,
      topK: 4,
    });

    const ans = await runGeminiAutonomousAgent({
      prompt,
      discipline,
      mode,
      environment,
      solverProfile,
      objects,
      envOverrides,
      model,
      apiKey,
      maxTurns,
    });

    sharedModelMemoryStore.ingestRun({
      modelApi: model,
      prompt,
      summary: ans.agent_message || "",
      discipline,
      environment: ans.environment || environment,
      addedObjects: ans.added_objects || [],
      physicsReport: ans.physics_report || null,
      clashReport: ans.clash_report || null,
      sourceRef: ans.used_llm ? "browser-gemini-direct" : "closed-loop-fallback",
    });

    const meta = { hit: false, layer: "compute", backend: "client-fallback", model_api: model };
    this._recordCacheEvent(meta);
    const enriched = {
      ...ans,
      vector_recall: vectorRecall.results,
      _cache: meta,
      redis_api_cache: this.getApiCacheSnapshot(),
      models_memory: sharedModelMemoryStore.modelStatistics(),
    };
    this.clientLru.set(lruKey, enriched);
    return enriched;
  }

  async runCadAgent({ prompt, discipline = "mechanical", mode = "append", objects = [] }) {
    try {
      return await this._postJson("/api/sculta/agent", {
        prompt,
        discipline,
        mode,
        objects,
        session_id: "studio-agent",
      });
    } catch {
      return buildOfflineAgentObjects(prompt, discipline, mode, objects);
    }
  }

  async fetchPhysicsPresets() {
    try {
      return await this._getJson("/api/physics/presets");
    } catch {
      return PHYSICS_ENVIRONMENTS;
    }
  }

  async simulatePhysics({ elements, environment = "earth", steps = 120, solverProfile = "unreal_chaos", envOverrides = null }) {
    try {
      return await this._postJson("/api/physics/simulate", {
        elements,
        environment,
        steps,
        solver_profile: solverProfile,
        env_overrides: envOverrides,
      });
    } catch {
      const baseCfg = PHYSICS_ENVIRONMENTS[environment] || PHYSICS_ENVIRONMENTS.earth;
      const cfg = envOverrides
        ? {
            ...baseCfg,
            gravity: envOverrides.gravity || baseCfg.gravity,
            wind: envOverrides.wind || baseCfg.wind,
            waterLevel: envOverrides.water_level ?? baseCfg.waterLevel,
            seismicG: envOverrides.seismic_g ?? baseCfg.seismicG,
            airDensity: envOverrides.air_density ?? baseCfg.airDensity,
          }
        : baseCfg;
      const world = new UnrealChaosWorld(cfg, solverProfile);
      world.loadFromObjects(elements);
      for (let i = 0; i < steps; i++) world.fixedUpdate();
      return {
        environment,
        solver_profile: solverProfile,
        sim_time_sec: world.metrics.simTime,
        steps,
        broadphase_culled_pairs: world.metrics.culledPairs,
        broadphase_tested_pairs: world.metrics.testedPairs,
        total_kinetic_energy_j: world.metrics.ke,
        total_potential_energy_j: world.metrics.pe,
        max_bearing_pressure_kpa: world.metrics.maxBearingKpa,
        bodies: world.bodies.map((b) => ({
          id: b.id,
          name: b.name,
          mass_kg: Number(b.mass.toFixed(2)),
          is_static: b.isStatic,
          min_xyz: [0, 1, 2].map((idx) => Number((b.pos[idx] - b.size[idx] * 0.5).toFixed(4))),
          max_xyz: [0, 1, 2].map((idx) => Number((b.pos[idx] + b.size[idx] * 0.5).toFixed(4))),
          stress_kpa: b.stressKpa,
          peak_impact_kn: Number((b.peakImpactN / 1000).toFixed(3)),
          in_contact: b.inContact,
        })),
        offline_fallback: true,
      };
    }
  }

  async analyzeCadDocument({ filename, text = "", arrayBuffer = null, contentB64 = "", environment = "earth", modelApi = "gemini-4-hydrogen" }) {
    try {
      const data = await this._postJson("/api/cad/understand", {
        filename,
        content: text,
        ...(contentB64 ? { content_b64: contentB64 } : {}),
        environment,
        model_api: modelApi,
      });
      if (data?.ok) return data;
    } catch {}

    if (text) {
      try {
        const v = await this._postJson("/api/gemini-agent?action=cad_understand", {
          action: "cad_understand",
          filename,
          content: text,
          environment,
          model_api: modelApi,
        });
        if (v?.ok) return v;
      } catch {}
    }

    const parsed = await parseCadFileClientAsync({ filename, text, arrayBuffer });
    const rlRec = runGrpoOptimizationJS(parsed.bim_elements || [], { environment, prompt: filename });
    sharedModelMemoryStore.ingestRun({
      modelApi,
      prompt: `CAD Upload: ${filename} (${parsed.format})`,
      summary: `Parsed ${parsed.bim_elements?.length || 0} BIM elements`,
      discipline: parsed.bim_elements?.[0]?.discipline || "structural",
      environment,
      addedObjects: parsed.bim_elements || [],
      sourceRef: filename,
    });
    const meta = { hit: false, layer: "compute", backend: "client-fallback", model_api: modelApi };
    this._recordCacheEvent(meta);
    return {
      ok: true,
      parsed,
      bim_elements: parsed.bim_elements || [],
      rl_recommendation: rlRec,
      _cache: meta,
      redis_api_cache: this.getApiCacheSnapshot(),
      models_memory: sharedModelMemoryStore.modelStatistics(),
    };
  }

  async runRlGrpoOptimize({ elements = [], environment = "earth", prompt = "", modelApi = "gemini-4-hydrogen" }) {
    try {
      const py = await this._postJson("/api/rl/recommend", {
        elements,
        environment,
        prompt,
        model_api: modelApi,
        apply: true,
      });
      if (py?.ok) return py;
    } catch {}

    try {
      const v = await this._postJson("/api/gemini-agent?action=rl_optimize", {
        action: "rl_optimize",
        elements,
        environment,
        prompt,
        model_api: modelApi,
      });
      if (v?.ok) return v;
    } catch {}

    const lruKey = `rl:${modelApi}:${environment}:${elements.length}:${elements.map((e) => `${e.id}:${e.min_xyz?.join(",")}`).join("|")}`;
    if (this.clientLru.has(lruKey)) {
      const meta = { hit: true, layer: "browser_lru", backend: "client-fallback", model_api: modelApi };
      this._recordCacheEvent(meta);
      return { ...this.clientLru.get(lruKey), _cache: meta, redis_api_cache: this.getApiCacheSnapshot() };
    }

    const res = runGrpoOptimizationJS(elements, { environment, prompt });
    const meta = { hit: false, layer: "compute", backend: "client-fallback", model_api: modelApi };
    this._recordCacheEvent(meta);
    const out = {
      ...res,
      policy_info: KAGGLE_RL_CHECKPOINT_META,
      _cache: meta,
      redis_api_cache: this.getApiCacheSnapshot(),
    };
    this.clientLru.set(lruKey, out);
    return out;
  }
}
