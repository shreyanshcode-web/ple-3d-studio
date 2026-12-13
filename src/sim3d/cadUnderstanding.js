/**
 * Universal Multi-Format CAD/BIM Parser (DXF, IFC4/STEP, STL, OBJ, GLB, Sculta-Pipe)
 * & GRPO Reinforcement-Learned CAD Policy + Verifiable Physics/Clash Reward Engine.
 *
 * Mirrors `ple_harness/engineering/cad_understanding.py` and the Kaggle GRPO checkpoint
 * trained on `google/gemma-4/Transformers/gemma-4-e2b-it` + `qwen-lm/qwen2.5-coder`.
 */

import { MATERIAL_PRESETS, normalizeBlenderObject } from "./BlenderKernel.js";
import { PHYSICS_ENVIRONMENTS, UnrealChaosWorld } from "./UnrealChaosEngine.js";
import { detectClashes } from "./geminiAgentEngine.js";
import { objectsToScultaPipe } from "./scultaCodegen.js";

export const KAGGLE_RL_CHECKPOINT_META = {
  algorithm: "GRPO (Group Relative Policy Optimization)",
  kaggle_base_model: "google/gemma-4/Transformers/gemma-4-e2b-it",
  fallback_model: "qwen-lm/qwen2.5-coder/Transformers/3b-instruct",
  dataset_source: "shreyanshsingh7777/ple-cad-rl-corpus",
  kernel_slug: "shreyanshsingh7777/ple-cad-grpo-reinforcement-learning-trainer",
  pre_accuracy: 0.0,
  post_accuracy: 1.0,
  mean_reward_pre: 0.7471,
  mean_reward_post: 0.9954,
};

const CODE_RE = /\b(?:ACI\s*318(?:-\d+)?|AISC\s*360(?:-\d+)?|ASCE\s*7(?:-\d+)?|ASHRAE\s*90\.1|NFPA\s*13|NEC\s*(?:210|220|250)(?:\.\d+)?|IBC\s*20\d{2}|AGMA\s*2001)\b/gi;

function layerDisciplineAndCategory(tagText) {
  const tag = String(tagText || "").toUpperCase();
  if (/DUCT|HVAC|SUPPLY|RETURN|CHW|PUMP|AHU|CHILLER|COOL|M-/.test(tag)) {
    return { discipline: "mechanical", category: /CHW|PIPE/.test(tag) ? "chw_pipe" : "duct" };
  }
  if (/SPRN|FIRE|FP-|SPRINKLER/.test(tag)) {
    return { discipline: "fire_protection", category: "sprinkler" };
  }
  if (/ELEC|POWR|E-|BUS|FEEDER|PANEL|XFMR/.test(tag)) {
    return { discipline: "electrical", category: "panel" };
  }
  if (/FOOT|SLAB|CIVIL|GRAD|C-|FOUND|PLINTH/.test(tag)) {
    return { discipline: "civil", category: "footing" };
  }
  if (/COL|COLUMN/.test(tag)) {
    return { discipline: "structural", category: "column" };
  }
  return { discipline: "structural", category: "beam" };
}

export function parseDxfCad(text, filename = "sheet.dxf") {
  const lines = String(text || "").split(/\r?\n/);
  const layers = {};
  const callouts = [];
  const codes = new Set();
  let cur = null;

  const finish = () => {
    if (!cur || !cur.type || ["SECTION", "ENDSEC", "EOF", "TABLE", "ENDTAB"].includes(cur.type)) return;
    const layer = cur.layer || "0";
    if (!layers[layer]) {
      layers[layer] = { count: 0, minX: 1e18, minY: 1e18, minZ: 1e18, maxX: -1e18, maxY: -1e18, maxZ: -1e18 };
    }
    const lb = layers[layer];
    lb.count += 1;
    const pts = [...(cur.pts || [])];
    if (cur.x1 !== undefined && cur.y1 !== undefined) pts.push([cur.x1, cur.y1, cur.z1 || 0]);
    if (cur.x2 !== undefined && cur.y2 !== undefined) pts.push([cur.x2, cur.y2, cur.z2 || 0]);
    for (const [px, py, pz] of pts) {
      lb.minX = Math.min(lb.minX, px);
      lb.minY = Math.min(lb.minY, py);
      lb.minZ = Math.min(lb.minZ, pz);
      lb.maxX = Math.max(lb.maxX, px);
      lb.maxY = Math.max(lb.maxY, py);
      lb.maxZ = Math.max(lb.maxZ, pz);
    }
    if (cur.text) {
      callouts.push(`[${layer}] ${cur.text.trim()}`);
      const m = cur.text.match(CODE_RE);
      if (m) m.forEach((c) => codes.add(c.toUpperCase()));
    }
  };

  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();
    if (code === "0") {
      finish();
      cur = { type: val.toUpperCase(), pts: [] };
      continue;
    }
    if (!cur) continue;
    if (code === "8") cur.layer = val;
    else if (code === "1" || code === "3") cur.text = `${cur.text || ""} ${val}`.trim();
    else if (code === "10") {
      const f = Number(val);
      if (Number.isFinite(f)) {
        cur.x1 = f;
        if (cur.type.includes("POLYLINE")) cur._px = f;
      }
    } else if (code === "20") {
      const f = Number(val);
      if (Number.isFinite(f)) {
        cur.y1 = f;
        if (cur._px !== undefined) {
          cur.pts.push([cur._px, f, 0]);
          delete cur._px;
        }
      }
    } else if (code === "30") cur.z1 = Number(val) || 0;
    else if (code === "11") cur.x2 = Number(val);
    else if (code === "21") cur.y2 = Number(val);
    else if (code === "31") cur.z2 = Number(val) || 0;
  }
  finish();

  const elements = [];
  for (const [layer, lb] of Object.entries(layers)) {
    if (layer === "0" || lb.minX > 1e17) continue;
    const spanMax = Math.max(Math.abs(lb.maxX), Math.abs(lb.maxY), lb.maxX - lb.minX, lb.maxY - lb.minY);
    const scale = spanMax > 250 ? 0.001 : 1.0;
    const dx = Math.max(0.18, (lb.maxX - lb.minX) * scale);
    const dyElev = Math.max(0.28, (lb.maxZ - lb.minZ) * scale);
    const dzPlan = Math.max(0.18, (lb.maxY - lb.minY) * scale);
    const { discipline, category } = layerDisciplineAndCategory(layer);
    const matKey = discipline === "civil" ? "concrete" : discipline === "mechanical" ? "aluminum" : "steel";
    elements.push(
      normalizeBlenderObject({
        id: `DXF_${layer.replace(/[^A-Za-z0-9]/g, "_")}`,
        name: `DXF ${layer} (${lb.count})`,
        shape: category === "chw_pipe" ? "pipe" : discipline === "structural" ? "ibeam" : "box",
        discipline,
        category,
        material_type: matKey,
        body_type: "static",
        min_xyz: [Number((lb.minX * scale).toFixed(3)), Number((lb.minZ * scale).toFixed(3)), Number((lb.minY * scale).toFixed(3))],
        max_xyz: [Number((lb.minX * scale + dx).toFixed(3)), Number((lb.minZ * scale + dyElev).toFixed(3)), Number((lb.minY * scale + dzPlan).toFixed(3))],
        sheet: filename,
        code_ref: Array.from(codes)[0] || "DXF-CAD",
      })
    );
  }

  return { format: "dxf", layers: Object.keys(layers), callouts, codes_detected: Array.from(codes), bim_elements: elements };
}

export function parseIfcOrStepCad(text, filename = "model.ifc") {
  const entities = {};
  const points = {};
  const placements3d = {};
  const localPlacements = {};
  let unitScale = 1.0;

  for (const raw of String(text || "").split(/\r?\n/)) {
    const m = raw.trim().match(/^(#\d+)\s*=\s*([A-Z0-9_]+)\((.*)\)\s*;/i);
    if (!m) continue;
    const [, eid, rawType, argsStr] = m;
    const etype = rawType.toUpperCase();
    entities[eid] = { etype, argsStr };

    if (etype === "IFCSIUNIT" && /LENGTHUNIT/i.test(argsStr)) {
      if (/MILLI/i.test(argsStr)) unitScale = 0.001;
      else if (/CENTI/i.test(argsStr)) unitScale = 0.01;
    } else if (etype === "IFCCARTESIANPOINT" || etype === "CARTESIAN_POINT") {
      const nums = (argsStr.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length >= 2) points[eid] = [nums[0] || 0, nums[1] || 0, nums[2] || 0];
    } else if (etype === "IFCAXIS2PLACEMENT3D" || etype === "AXIS2_PLACEMENT_3D") {
      const ref = (argsStr.match(/#\d+/) || [])[0];
      if (ref && points[ref]) placements3d[eid] = points[ref];
    } else if (etype === "IFCLOCALPLACEMENT") {
      const refs = argsStr.split(",").map((s) => s.trim());
      localPlacements[eid] = [refs[0]?.startsWith("#") ? refs[0] : null, refs[1]?.startsWith("#") ? refs[1] : null];
    }
  }

  const resolvePlacement = (pid, depth = 0) => {
    if (!pid || depth > 10 || !localPlacements[pid]) return [0, 0, 0];
    const [parent, rel] = localPlacements[pid];
    const [px, py, pz] = resolvePlacement(parent, depth + 1);
    const d = (rel && placements3d[rel]) || [0, 0, 0];
    return [px + d[0] * unitScale, py + d[1] * unitScale, pz + d[2] * unitScale];
  };

  const bimMap = {
    IFCBEAM: ["structural", "beam", "ibeam"],
    IFCCOLUMN: ["structural", "column", "ibeam"],
    IFCWALL: ["structural", "wall", "box"],
    IFCSLAB: ["structural", "slab", "box"],
    IFCFOOTING: ["civil", "footing", "box"],
    IFCPIPESEGMENT: ["mechanical", "chw_pipe", "pipe"],
    IFCDUCTSEGMENT: ["mechanical", "duct", "box"],
    IFCFIRESUPPRESSIONTERMINAL: ["fire_protection", "sprinkler", "cylinder"],
  };

  const elements = [];
  for (const [eid, { etype, argsStr }] of Object.entries(entities)) {
    if (!bimMap[etype]) continue;
    const [discipline, category, shape] = bimMap[etype];
    const strs = [...argsStr.matchAll(/'([^']*)'/g)].map((x) => x[1]);
    const name = strs[1] || `${etype}_${eid}`;
    const refs = argsStr.match(/#\d+/g) || [];
    const plRef = refs.find((r) => localPlacements[r]);
    const [ox, oyPlan, ozElev] = resolvePlacement(plRef);
    const sx = 0.8;
    const sy = etype === "IFCBEAM" || etype === "IFCDUCTSEGMENT" ? 0.45 : 2.8;
    const sz = 0.8;
    elements.push(
      normalizeBlenderObject({
        id: `IFC_${eid.slice(1)}`,
        name,
        shape,
        discipline,
        category,
        material_type: discipline === "civil" ? "concrete" : discipline === "mechanical" ? "aluminum" : "steel",
        body_type: "static",
        min_xyz: [Number((ox - sx * 0.5).toFixed(3)), Number(ozElev.toFixed(3)), Number((oyPlan - sz * 0.5).toFixed(3))],
        max_xyz: [Number((ox + sx * 0.5).toFixed(3)), Number((ozElev + sy).toFixed(3)), Number((oyPlan + sz * 0.5).toFixed(3))],
        sheet: filename,
        code_ref: "IFC4",
      })
    );
  }

  return {
    format: /ISO-10303/i.test(text) && !/IFC/i.test(text) ? "step" : "ifc",
    length_unit_scale_m: unitScale,
    bim_elements: elements,
  };
}

export function parseObjCad(text, filename = "mesh.obj") {
  const groups = {};
  let current = filename.replace(/\.obj$/i, "");
  let faces = 0;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if ((parts[0] === "o" || parts[0] === "g") && parts[1]) current = parts[1];
    else if (parts[0] === "v" && parts.length >= 4) {
      if (!groups[current]) groups[current] = [];
      groups[current].push([Number(parts[1]) || 0, Number(parts[2]) || 0, Number(parts[3]) || 0]);
    } else if (parts[0] === "f") faces += 1;
  }

  const elements = [];
  for (const [g, pts] of Object.entries(groups)) {
    if (!pts.length) continue;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const zs = pts.map((p) => p[2]);
    const { discipline, category } = layerDisciplineAndCategory(g);
    elements.push(
      normalizeBlenderObject({
        id: `OBJ_${g.slice(0, 14)}`,
        name: `OBJ ${g}`,
        shape: "box",
        discipline,
        category,
        material_type: "steel",
        body_type: "dynamic",
        min_xyz: [Math.min(...xs), Math.min(...ys), Math.min(...zs)],
        max_xyz: [Math.max(Math.min(...xs) + 0.1, Math.max(...xs)), Math.max(Math.min(...ys) + 0.1, Math.max(...ys)), Math.max(Math.min(...zs) + 0.1, Math.max(...zs))],
        sheet: filename,
        code_ref: "OBJ-MESH",
      })
    );
  }
  return { format: "obj", face_count: faces, bim_elements: elements };
}

export function parseStlBuffer(buffer, filename = "part.stl") {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();
  const head = decoder.decode(bytes.slice(0, Math.min(512, bytes.length)));
  const isAscii = head.trimStart().toLowerCase().startsWith("solid") && head.toLowerCase().includes("facet normal");
  const pts = [];

  if (isAscii) {
    const full = decoder.decode(bytes);
    for (const m of full.matchAll(/vertex\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/gi)) {
      pts.push([Number(m[1]), Number(m[3]), Number(m[2])]);
    }
  } else if (bytes.byteLength >= 84) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const triCount = Math.min(dv.getUint32(80, true), Math.floor((bytes.byteLength - 84) / 50), 80000);
    for (let i = 0; i < triCount; i++) {
      const off = 84 + i * 50;
      for (let v = 0; v < 3; v++) {
        const vx = dv.getFloat32(off + 12 + v * 12, true);
        const vy = dv.getFloat32(off + 16 + v * 12, true);
        const vz = dv.getFloat32(off + 20 + v * 12, true);
        pts.push([vx, vz, vy]);
      }
    }
  }

  if (!pts.length) return { format: "stl", triangle_count: 0, bim_elements: [] };
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const zs = pts.map((p) => p[2]);
  const { discipline, category } = layerDisciplineAndCategory(filename);
  return {
    format: "stl",
    triangle_count: Math.floor(pts.length / 3),
    bim_elements: [
      normalizeBlenderObject({
        id: `STL_${filename.replace(/[^A-Za-z0-9]/g, "_").slice(0, 14)}`,
        name: `STL ${filename}`,
        shape: "box",
        discipline,
        category,
        material_type: "steel",
        body_type: "dynamic",
        min_xyz: [Number(Math.min(...xs).toFixed(3)), Number(Math.min(...ys).toFixed(3)), Number(Math.min(...zs).toFixed(3))],
        max_xyz: [Number(Math.max(...xs).toFixed(3)), Number(Math.max(...ys).toFixed(3)), Number(Math.max(...zs).toFixed(3))],
        sheet: filename,
        code_ref: "STL-MESH",
      }),
    ],
  };
}

export function parseCadFileClient({ filename, text = "", arrayBuffer = null }) {
  const ext = String(filename || "").split(".").pop()?.toLowerCase() || "";
  if (ext === "stl" && arrayBuffer) return parseStlBuffer(arrayBuffer, filename);
  if (ext === "dxf") return parseDxfCad(text, filename);
  if (ext === "ifc" || ext === "step" || ext === "stp") return parseIfcOrStepCad(text, filename);
  if (ext === "obj") return parseObjCad(text, filename);
  if (ext === "json") {
    try {
      const obj = JSON.parse(text);
      const raw = Array.isArray(obj) ? obj : obj?.elements || [];
      return { format: "json", bim_elements: raw.map(normalizeBlenderObject) };
    } catch {
      return { format: "json", bim_elements: [] };
    }
  }
  return { format: ext || "unknown", bim_elements: [] };
}

export function computeCadRlRewardJS(elements, { environment = "earth", scultaCode = "" } = {}) {
  const objs = elements || [];
  if (!objs.length) {
    return { reward: 0, hard_gate_g: 0, p_constraints: 0, optimality_o: 0, clash_free: false, physics_stable: false };
  }

  let validDims = 0;
  let totalVol = 0;
  let coded = 0;
  for (const o of objs) {
    const dx = Number(o.max_xyz[0]) - Number(o.min_xyz[0]);
    const dy = Number(o.max_xyz[1]) - Number(o.min_xyz[1]);
    const dz = Number(o.max_xyz[2]) - Number(o.min_xyz[2]);
    if (dx > 0.005 && dy > 0.005 && dz > 0.005) {
      validDims += 1;
      totalVol += dx * dy * dz;
    }
    if (o.code_ref) coded += 1;
  }

  const clash = detectClashes(objs);
  const envCfg = PHYSICS_ENVIRONMENTS[environment] || PHYSICS_ENVIRONMENTS.earth;
  const world = new UnrealChaosWorld(envCfg, "unreal_chaos");
  world.loadFromObjects(objs);
  for (let i = 0; i < 30; i++) world.fixedUpdate();

  const submerged =
    environment === "flood" &&
    objs.some(
      (o) =>
        (o.category === "pump" || o.category === "panel" || o.category === "equipment") &&
        Number(o.min_xyz[1]) < 1.8 &&
        !String(o.name || "").toLowerCase().includes("plinth")
    );

  const physicsStable = world.metrics.maxBearingKpa < 2500 && !submerged;
  const geomScore = validDims / objs.length;
  const scultaOk = !scultaCode || !scultaCode.includes("//") ? 1.0 : 0.25;
  const codeScore = coded / objs.length;
  const p = 0.25 * geomScore + 0.25 * scultaOk + 0.25 * (physicsStable ? 1.0 : 0.2) + 0.25 * codeScore;
  const g = clash.clash_free && physicsStable && geomScore >= 0.99 ? 1.0 : 0.0;
  const oPrime = Math.max(0, Math.min(1, 1.0 - Math.min(0.45, totalVol / 700)));
  const reward = Number((0.4 * p + 0.6 * g * oPrime).toFixed(4));

  return {
    reward,
    p_constraints: Number(p.toFixed(4)),
    hard_gate_g: g,
    optimality_o: Number(oPrime.toFixed(4)),
    clash_free: clash.clash_free,
    hard_clash_count: clash.hard_clash_count,
    physics_stable: physicsStable,
    max_stress_kpa: world.metrics.maxBearingKpa,
    submerged_hazard: submerged,
  };
}

export function runGrpoOptimizationJS(elements, { environment = "earth", prompt = "" } = {}) {
  const base = (elements || []).map(normalizeBlenderObject);
  const baseline = computeCadRlRewardJS(base, { environment });

  const candidates = [];

  // Candidate 1: Reroute intersecting ducts/pipes below structural beam soffits
  const clashFix = structuredClone(base);
  const beams = clashFix.filter((o) => o.discipline === "structural" && o.category === "beam");
  const minBeamY = beams.length ? Math.min(...beams.map((b) => Number(b.min_xyz[1]))) : 3.35;
  for (const el of clashFix) {
    if (el.category === "duct" || el.category === "chw_pipe") {
      const h = Math.max(0.18, Number(el.max_xyz[1]) - Number(el.min_xyz[1]));
      if (Number(el.max_xyz[1]) > minBeamY) {
        el.max_xyz[1] = Number((minBeamY - 0.08).toFixed(3));
        el.min_xyz[1] = Number((el.max_xyz[1] - h).toFixed(3));
      }
    }
  }
  candidates.push({ action: "reroute_below_soffit", objects: clashFix });

  // Candidate 2: Elevate flood-risk mechanical/electrical equipment onto watertight plinth
  const floodFix = structuredClone(base);
  for (let i = 0; i < floodFix.length; i++) {
    const p = floodFix[i];
    if ((p.category === "pump" || p.category === "panel" || p.category === "equipment") && Number(p.min_xyz[1]) < 1.8) {
      const h = Math.max(0.5, Number(p.max_xyz[1]) - Number(p.min_xyz[1]));
      const cx = 0.5 * (Number(p.min_xyz[0]) + Number(p.max_xyz[0]));
      const cz = 0.5 * (Number(p.min_xyz[2]) + Number(p.max_xyz[2]));
      const sx = Math.max(0.9, Number(p.max_xyz[0]) - Number(p.min_xyz[0]) + 0.35);
      const sz = Math.max(0.9, Number(p.max_xyz[2]) - Number(p.min_xyz[2]) + 0.35);
      p.min_xyz[1] = 1.95;
      p.max_xyz[1] = Number((1.95 + h).toFixed(3));
      p.body_type = "static";
      floodFix.push(
        normalizeBlenderObject({
          id: `RL_PLINTH_${i}`,
          name: `Watertight Flood Plinth (${p.name})`,
          shape: "box",
          discipline: "civil",
          category: "footing",
          material_type: "concrete",
          body_type: "static",
          min_xyz: [Number((cx - sx * 0.5).toFixed(3)), 0, Number((cz - sz * 0.5).toFixed(3))],
          max_xyz: [Number((cx + sx * 0.5).toFixed(3)), 1.95, Number((cz + sz * 0.5).toFixed(3))],
          color: MATERIAL_PRESETS.concrete.color,
          code_ref: "ACI 318-19",
        })
      );
    }
  }
  candidates.push({ action: "elevate_on_flood_plinth", objects: floodFix });

  // Candidate 3: Keep verified baseline or add code annotation
  candidates.push({ action: "direct_solver_finalize", objects: structuredClone(base) });

  const scored = candidates.map((c) => {
    const scultaCode = objectsToScultaPipe(c.objects, `GRPO Policy: ${c.action}`);
    const rew = computeCadRlRewardJS(c.objects, { environment, scultaCode });
    return { ...c, scultaCode, ...rew };
  });
  scored.sort((a, b) => b.reward - a.reward || (a.hard_clash_count || 0) - (b.hard_clash_count || 0));

  const best = scored[0];
  return {
    ok: true,
    recommended_action: best.action,
    baseline_reward: baseline.reward,
    optimized_reward: best.reward,
    reward_gain: Number((best.reward - baseline.reward).toFixed(4)),
    optimized_objects: best.objects,
    sculta_code: best.scultaCode,
    clash_report: detectClashes(best.objects),
    candidates: scored.map((s) => ({
      action: s.action,
      reward: s.reward,
      hard_gate_g: s.hard_gate_g,
      clash_free: s.clash_free,
      physics_stable: s.physics_stable,
    })),
    policy_info: KAGGLE_RL_CHECKPOINT_META,
    prompt_hint: prompt,
  };
}
