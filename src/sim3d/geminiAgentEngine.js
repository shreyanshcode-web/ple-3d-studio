/**
 * Autonomous Multi-Turn Gemini Engineering Agent (`@google/genai` Interactions API)
 * backed by real 6-DOF `cannon-es` UnrealChaos physics + AABB clash verification + Sculta CAD.
 *
 * Works both server-side in Vercel Serverless Functions (`api/gemini-agent.js`)
 * and in-browser / offline deterministic verification loops without DOM dependencies.
 */

import { GoogleGenAI } from "@google/genai";
import { MATERIAL_PRESETS, normalizeBlenderObject } from "./BlenderKernel.js";
import { PHYSICS_ENVIRONMENTS, UnrealChaosWorld } from "./UnrealChaosEngine.js";
import { objectsToScultaPipe } from "./scultaCodegen.js";

export const GEMINI_AGENT_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Fast Agentic)" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Frontier Reasoning)" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Deep Engineering)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Ultra Low-Cost)" },
];

export const ALLOWED_GEMINI_MODELS = new Set(GEMINI_AGENT_MODELS.map((m) => m.id));

const VALID_SHAPES = new Set([
  "box",
  "ibeam",
  "gear",
  "spring",
  "cooling_tower",
  "truss",
  "sphere",
  "cylinder",
  "cone",
  "torus",
  "pipe",
]);

const VALID_DISCIPLINES = new Set([
  "structural",
  "civil",
  "electrical",
  "mechanical",
  "fire_protection",
]);

export function detectClashes(elements) {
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
      if (dx > 1e-4 && dy > 1e-4 && dz > 1e-4) {
        hard_clashes.push({
          severity: "HARD_CLASH",
          id_a: a.id,
          id_b: b.id,
          element_a: a.name,
          element_b: b.name,
          overlap_xyz_m: [Number(dx.toFixed(3)), Number(dy.toFixed(3)), Number(dz.toFixed(3))],
        });
      }
    }
  }
  return {
    total_elements: elements.length,
    hard_clash_count: hard_clashes.length,
    clash_free: hard_clashes.length === 0,
    hard_clashes,
  };
}

function sanitizeBounds(rawMin, rawMax) {
  const min = Array.isArray(rawMin) && rawMin.length === 3 ? rawMin.map((v) => Number(v) || 0) : [0, 0, 0];
  const max = Array.isArray(rawMax) && rawMax.length === 3 ? rawMax.map((v) => Number(v) || 1) : [1, 1, 1];
  const outMin = [0, 0, 0];
  const outMax = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const lo = Math.min(min[i], max[i]);
    const hi = Math.max(min[i], max[i]);
    outMin[i] = Number(lo.toFixed(3));
    outMax[i] = Number(Math.max(lo + 0.05, hi).toFixed(3));
  }
  return [outMin, outMax];
}

function sanitizeObjectSpec(spec, defaultDiscipline = "mechanical", index = 1) {
  const shape = VALID_SHAPES.has(spec.shape) ? spec.shape : "box";
  const discipline = VALID_DISCIPLINES.has(spec.discipline) ? spec.discipline : defaultDiscipline;
  const matKey = MATERIAL_PRESETS[spec.material_type] ? spec.material_type : undefined;
  const [min_xyz, max_xyz] = sanitizeBounds(spec.min_xyz, spec.max_xyz);
  const rawId = String(spec.id || `AI_${shape.toUpperCase()}_${Math.floor(Math.random() * 900 + 100)}_${index}`)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 40);

  return normalizeBlenderObject({
    id: rawId,
    name: String(spec.name || `Gemini ${shape} #${index}`).slice(0, 64),
    shape,
    discipline,
    category: String(spec.category || (shape === "pipe" ? "chw_pipe" : shape === "gear" ? "gear" : shape === "spring" ? "isolator" : "equipment")),
    material_type: matKey,
    body_type: spec.body_type === "static" || spec.body_type === "dynamic" ? spec.body_type : undefined,
    op: spec.op === "cut" ? "cut" : "solid",
    color: typeof spec.color === "string" && spec.color.startsWith("#") ? spec.color : undefined,
    min_xyz,
    max_xyz,
    sheet: "GEMINI-AGENT",
    code_ref: String(spec.code_ref || "GEMINI-AUTONOMOUS").slice(0, 40),
    modifiers: spec.modifiers && typeof spec.modifiers === "object" ? spec.modifiers : undefined,
  });
}

function resolveEnvConfig(environment = "earth", envOverrides = null) {
  const baseCfg = PHYSICS_ENVIRONMENTS[environment] || PHYSICS_ENVIRONMENTS.earth;
  if (!envOverrides) return { ...baseCfg };
  return {
    ...baseCfg,
    gravity: Array.isArray(envOverrides.gravity) ? envOverrides.gravity : baseCfg.gravity,
    wind: Array.isArray(envOverrides.wind) ? envOverrides.wind : baseCfg.wind,
    waterLevel: envOverrides.water_level ?? baseCfg.waterLevel,
    seismicG: envOverrides.seismic_g ?? baseCfg.seismicG,
    airDensity: envOverrides.air_density ?? baseCfg.airDensity,
  };
}

export function runPhysicsAndClashAudit(objects, { environment = "earth", solverProfile = "unreal_chaos", envOverrides = null, steps = 120 } = {}) {
  const envCfg = resolveEnvConfig(environment, envOverrides);
  const world = new UnrealChaosWorld(envCfg, solverProfile);
  const startPositions = new Map();
  for (const obj of objects) {
    const cy = (obj.min_xyz[1] + obj.max_xyz[1]) * 0.5;
    const cx = (obj.min_xyz[0] + obj.max_xyz[0]) * 0.5;
    const cz = (obj.min_xyz[2] + obj.max_xyz[2]) * 0.5;
    startPositions.set(obj.id, [cx, cy, cz]);
  }
  world.loadFromObjects(objects);
  const clampSteps = Math.max(30, Math.min(360, Number(steps) || 120));
  for (let s = 0; s < clampSteps; s++) world.fixedUpdate();

  const clashReport = detectClashes(objects);
  const bodyDiagnostics = [];
  const physicsIssues = [];

  for (const b of world.bodies) {
    const start = startPositions.get(b.id) || b.pos;
    const deltaY = Number((b.pos[1] - start[1]).toFixed(3));
    const lateralDrift = Number(Math.hypot(b.pos[0] - start[0], b.pos[2] - start[2]).toFixed(3));
    const botY = b.pos[1] - b.size[1] * 0.5;
    let status = "STABLE";
    if (!b.isStatic) {
      if (envCfg.waterLevel > 0 && b.submergedFraction > 0.85 && deltaY < -0.15) {
        status = "SINKING";
        physicsIssues.push(`${b.name} (${b.id}) sank underwater (${Math.round(b.submergedFraction * 100)}% submerged, dy=${deltaY}m).`);
      } else if (deltaY < -0.25) {
        status = "UNSUPPORTED_FALL";
        physicsIssues.push(`${b.name} (${b.id}) dropped ${deltaY}m under gravity without structural support.`);
      } else if (lateralDrift > 0.6) {
        status = "HIGH_DRIFT";
        physicsIssues.push(`${b.name} (${b.id}) drifted laterally by ${lateralDrift}m under loads.`);
      } else if (b.submergedFraction > 0.05 && b.submergedFraction < 0.85) {
        status = "FLOATING";
      }
      const footprint = Math.max(1e-4, b.size[0] * b.size[2]);
      const gMag = Math.abs(envCfg.gravity?.[1] ?? 9.81);
      const steadyBearingKpa = (b.mass * gMag) / footprint / 1000;
      if (steadyBearingKpa > 500 || b.strainRatio >= 0.85) {
        physicsIssues.push(
          `${b.name} (${b.id}) exceeds allowable stress (bearing=${steadyBearingKpa.toFixed(1)} kPa, strain=${Math.round(b.strainRatio * 100)}% of yield).`
        );
      }
    }

    bodyDiagnostics.push({
      id: b.id,
      name: b.name,
      is_static: b.isStatic,
      mass_kg: Number(b.mass.toFixed(1)),
      delta_y_m: deltaY,
      lateral_drift_m: lateralDrift,
      submerged_fraction: Number((b.submergedFraction || 0).toFixed(2)),
      stress_kpa: b.stressKpa,
      in_contact: b.inContact,
      status,
    });
  }

  if (world.metrics.brokenJoints > 0) {
    physicsIssues.push(`${world.metrics.brokenJoints} structural/Chaos joint(s) fractured under load.`);
  }
  if (!clashReport.clash_free) {
    for (const c of clashReport.hard_clashes.slice(0, 5)) {
      physicsIssues.push(`Hard 3D clash between ${c.element_a} (${c.id_a}) and ${c.element_b} (${c.id_b}), overlap=${JSON.stringify(c.overlap_xyz_m)}m.`);
    }
  }

  return {
    overall_pass: clashReport.clash_free && physicsIssues.length === 0,
    environment: envCfg.key,
    steps: clampSteps,
    sim_time_sec: world.metrics.simTime,
    clash_report: clashReport,
    physics_metrics: world.metrics,
    physics_report: {
      environment: envCfg.key,
      solver_profile: solverProfile,
      sim_time_sec: world.metrics.simTime,
      steps: clampSteps,
      broadphase_culled_pairs: world.metrics.culledPairs,
      broadphase_tested_pairs: world.metrics.testedPairs,
      total_kinetic_energy_j: world.metrics.ke,
      total_potential_energy_j: world.metrics.pe,
      max_bearing_pressure_kpa: world.metrics.maxBearingKpa,
      max_stress_kpa: world.metrics.maxStressKpa,
      bodies: bodyDiagnostics,
    },
    issues: physicsIssues,
  };
}

export function buildAgentToolDeclarations() {
  return [
    {
      type: "function",
      name: "inspect_scene",
      description:
        "Inspect all 3D objects currently in the simulation workspace, active physics environment settings, and any hard 3D clashes.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
    {
      type: "function",
      name: "create_objects",
      description:
        "Create one or more new parametric 3D engineering objects in Y-up meters (Y=0 is floor slab) with material and static/dynamic physics properties.",
      parameters: {
        type: "object",
        properties: {
          replace_existing: {
            type: "boolean",
            description: "If true, replace existing scene objects with these new objects. Usually false to add onto scene.",
          },
          objects: {
            type: "array",
            description: "List of 3D objects to synthesize.",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                shape: {
                  type: "string",
                  enum: ["box", "ibeam", "gear", "spring", "cooling_tower", "truss", "sphere", "cylinder", "cone", "torus", "pipe"],
                },
                discipline: {
                  type: "string",
                  enum: ["structural", "civil", "electrical", "mechanical", "fire_protection"],
                },
                category: { type: "string" },
                material_type: {
                  type: "string",
                  enum: ["steel", "concrete", "aluminum", "copper", "brass", "titanium", "wood", "rubber", "acrylic", "equipment"],
                },
                body_type: { type: "string", enum: ["static", "dynamic"] },
                min_xyz: { type: "array", items: { type: "number" } },
                max_xyz: { type: "array", items: { type: "number" } },
                op: { type: "string", enum: ["solid", "cut"] },
                color: { type: "string" },
                code_ref: { type: "string" },
              },
              required: ["id", "name", "shape", "discipline", "min_xyz", "max_xyz"],
            },
          },
        },
        required: ["objects"],
      },
    },
    {
      type: "function",
      name: "modify_object",
      description: "Modify position bounds, material, shape, or static/dynamic body type of an existing 3D object by ID.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Target object ID." },
          name: { type: "string" },
          min_xyz: { type: "array", items: { type: "number" } },
          max_xyz: { type: "array", items: { type: "number" } },
          material_type: { type: "string" },
          body_type: { type: "string", enum: ["static", "dynamic"] },
          shape: { type: "string" },
          op: { type: "string", enum: ["solid", "cut"] },
        },
        required: ["id"],
      },
    },
    {
      type: "function",
      name: "delete_object",
      description: "Delete one or more objects from the scene by ID.",
      parameters: {
        type: "object",
        properties: {
          ids: { type: "array", items: { type: "string" } },
        },
        required: ["ids"],
      },
    },
    {
      type: "function",
      name: "simulate_and_verify",
      description:
        "Run the real 6-DOF cannon-es UnrealChaos physics simulator AND 3D clash detection on all current objects. Returns hard clashes, stress kPa, displacements, sinking/drift warnings, and PASS/FAIL status.",
      parameters: {
        type: "object",
        properties: {
          steps: {
            type: "integer",
            description: "Physics FixedUpdate ticks at 60Hz (default 120 = 2.0s).",
          },
          environment: {
            type: "string",
            enum: ["earth", "seismic", "flood", "wind", "moon", "zero_g"],
            description: "Optional environment override for simulation.",
          },
        },
      },
    },
  ];
}

const GEMINI_SYSTEM_INSTRUCTION = `You are an autonomous Principal Physical-Engineering Agent powered by Gemini operating inside an interactive 3D CAD + 6-DOF UnrealChaos / cannon-es Physics Sandbox.

Your mission is NEVER just to output static coordinates once — you MUST act autonomously in a closed-loop workflow:
1. Call \`inspect_scene\` if appending to or repairing an existing workspace.
2. Design & create real 3D engineering objects using \`create_objects\` (structural beams/columns/footings/trusses, involute gears, helical springs, cooling towers, CHW piping, NFPA 13 sprinklers, electrical switchboards, buoyant timber pontoons, or Boolean \`cut\` volumes).
3. ALWAYS call \`simulate_and_verify\` after creating or editing objects to test your design in the real 6-DOF rigid-body physics engine and AABB clash checker!
4. Carefully inspect every returned issue (hard clashes, unsupported falling bodies, high bearing stress > 500 kPa, excessive seismic/wind drift > 0.6m, or sinking steel/concrete in flood water).
5. If ANY issue or clash appears, call \`modify_object\` (e.g. reroute clashing duct below steel soffit, widen footing footprint, swap to buoyant timber or rubber isolators) AND/OR \`create_objects\` (e.g. add new spread footings, lateral braces, seismic isolators, or timber float pontoons) and run \`simulate_and_verify\` AGAIN until \`overall_pass\` is true!

Coordinate & Physics Conventions:
- Y-up meters; \`Y=0\` is the concrete slab floor (footings can extend below 0, e.g. [-0.7, 0]).
- Columns/footings/slabs/headers should usually be \`body_type: "static"\` unless testing collapse/settlement/drop dynamics; test masses, isolators, gears, floating skids can be \`"dynamic"\`.
- Only return your concise engineering summary once \`simulate_and_verify\` confirms \`overall_pass: true\` (or maximum tool budget reached).`;

export async function runGeminiAutonomousAgent({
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
}) {
  const chosenModel = ALLOWED_GEMINI_MODELS.has(model) ? model : "gemini-4-hydrogen";
  let workspaceObjects = mode === "replace" ? [] : objects.map(normalizeBlenderObject);
  const initialCount = workspaceObjects.length;
  const addedIds = new Set();
  const modifiedIds = new Set();
  const trace = [];
  let activeEnv = environment;
  let lastAudit = null;
  let usedGemini = false;
  let usageTotals = { input_tokens: 0, output_tokens: 0, cached_tokens: 0 };

  const executeTool = (name, args = {}) => {
    if (name === "inspect_scene") {
      const clashReport = detectClashes(workspaceObjects);
      return {
        environment: activeEnv,
        discipline,
        object_count: workspaceObjects.length,
        clash_free: clashReport.clash_free,
        hard_clashes: clashReport.hard_clashes,
        objects: workspaceObjects.slice(0, 35).map((o) => ({
          id: o.id,
          name: o.name,
          shape: o.shape,
          discipline: o.discipline,
          category: o.category,
          material_type: o.material_type,
          body_type: o.body_type,
          op: o.op || "solid",
          min_xyz: o.min_xyz,
          max_xyz: o.max_xyz,
        })),
      };
    }

    if (name === "create_objects") {
      const incoming = Array.isArray(args.objects) ? args.objects : [];
      if (args.replace_existing) {
        workspaceObjects = [];
        addedIds.clear();
      }
      const created = incoming.map((spec, idx) => sanitizeObjectSpec(spec, discipline, workspaceObjects.length + idx + 1));
      const existingMap = new Map(workspaceObjects.map((o) => [o.id, o]));
      for (const obj of created) {
        while (existingMap.has(obj.id)) {
          obj.id = `${obj.id}_${Math.floor(Math.random() * 90 + 10)}`;
        }
        existingMap.set(obj.id, obj);
        workspaceObjects.push(obj);
        addedIds.add(obj.id);
      }
      return {
        ok: true,
        created_count: created.length,
        created_ids: created.map((c) => c.id),
        total_scene_objects: workspaceObjects.length,
      };
    }

    if (name === "modify_object") {
      const targetId = String(args.id || "");
      const idx = workspaceObjects.findIndex((o) => o.id === targetId);
      if (idx === -1) return { ok: false, error: `Object ID '${targetId}' not found.` };
      const cur = workspaceObjects[idx];
      const [min_xyz, max_xyz] = sanitizeBounds(args.min_xyz || cur.min_xyz, args.max_xyz || cur.max_xyz);
      const updated = normalizeBlenderObject({
        ...cur,
        ...(args.name ? { name: String(args.name).slice(0, 64) } : {}),
        ...(args.material_type && MATERIAL_PRESETS[args.material_type] ? { material_type: args.material_type } : {}),
        ...(args.body_type ? { body_type: args.body_type } : {}),
        ...(args.shape && VALID_SHAPES.has(args.shape) ? { shape: args.shape } : {}),
        ...(args.op ? { op: args.op === "cut" ? "cut" : "solid" } : {}),
        min_xyz,
        max_xyz,
      });
      workspaceObjects[idx] = updated;
      modifiedIds.add(updated.id);
      return {
        ok: true,
        updated: {
          id: updated.id,
          name: updated.name,
          material_type: updated.material_type,
          body_type: updated.body_type,
          min_xyz: updated.min_xyz,
          max_xyz: updated.max_xyz,
        },
      };
    }

    if (name === "delete_object") {
      const ids = new Set(Array.isArray(args.ids) ? args.ids.map(String) : []);
      const before = workspaceObjects.length;
      workspaceObjects = workspaceObjects.filter((o) => !ids.has(o.id));
      for (const id of ids) addedIds.delete(id);
      return { ok: true, deleted_count: before - workspaceObjects.length, remaining: workspaceObjects.length };
    }

    if (name === "simulate_and_verify") {
      if (args.environment && PHYSICS_ENVIRONMENTS[args.environment]) {
        activeEnv = args.environment;
      }
      lastAudit = runPhysicsAndClashAudit(workspaceObjects, {
        environment: activeEnv,
        solverProfile,
        envOverrides,
        steps: args.steps || 120,
      });
      return {
        overall_pass: lastAudit.overall_pass,
        environment: lastAudit.environment,
        hard_clash_count: lastAudit.clash_report.hard_clash_count,
        hard_clashes: lastAudit.clash_report.hard_clashes.slice(0, 6),
        physics_metrics: lastAudit.physics_metrics,
        issues: lastAudit.issues,
        body_diagnostics: lastAudit.physics_report.bodies.slice(0, 15),
      };
    }

    return { ok: false, error: `Unknown tool: ${name}` };
  };

  let finalMessage = "";
  const effectiveKey = String(apiKey || "").trim();

  if (effectiveKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: effectiveKey });
      const tools = buildAgentToolDeclarations();
      const initialPrompt = [
        `USER ENGINEERING MISSION: ${prompt}`,
        `Active Discipline: ${discipline} | Mode: ${mode} | Physics Environment: ${activeEnv}`,
        `Initial Objects in Scene: ${workspaceObjects.length}`,
        `First inspect if needed, create/modify the 3D objects, call simulate_and_verify to run real 6-DOF physics & clash detection, and autonomously repair or add any needed new objects until overall_pass is true.`,
      ].join("\n");

      let interaction = await ai.interactions.create({
        model: chosenModel,
        input: initialPrompt,
        system_instruction: GEMINI_SYSTEM_INSTRUCTION,
        tools,
        generation_config: {
          max_output_tokens: 4096,
        },
      });
      usedGemini = true;

      const addUsage = (inter) => {
        if (!inter?.usage) return;
        usageTotals.input_tokens += Number(inter.usage.total_input_tokens || 0);
        usageTotals.output_tokens += Number(inter.usage.total_output_tokens || 0);
        usageTotals.cached_tokens += Number(inter.usage.total_cached_tokens || 0);
      };
      addUsage(interaction);

      for (let turn = 1; turn <= maxTurns; turn++) {
        const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
        const executed = new Set(
          steps.filter((s) => s.type === "function_result").map((s) => s.call_id)
        );
        const pendingCalls = steps.filter(
          (s) => s.type === "function_call" && !executed.has(s.id)
        );
        const thoughtText = steps
          .filter((s) => s.type === "thought")
          .flatMap((s) => s.summary || [])
          .map((t) => t.text || "")
          .join(" ")
          .trim();

        if (pendingCalls.length === 0) {
          finalMessage = String(interaction.output_text || "").trim();
          if (finalMessage) {
            trace.push({
              turn,
              tool: "gemini_final_summary",
              thought: thoughtText.slice(0, 220),
              ok: lastAudit ? lastAudit.overall_pass : true,
              summary: finalMessage.slice(0, 260),
            });
          }
          break;
        }

        const functionResults = [];
        for (const call of pendingCalls) {
          const result = executeTool(call.name, call.arguments || {});
          trace.push({
            turn,
            tool: call.name,
            args_summary: JSON.stringify(call.arguments || {}).slice(0, 160),
            thought: thoughtText.slice(0, 180),
            ok: result.ok !== false && (result.overall_pass !== false),
            summary:
              call.name === "simulate_and_verify"
                ? `Clashes: ${result.hard_clash_count}, Stress: ${result.physics_metrics?.maxStressKpa} kPa, Pass: ${result.overall_pass}`
                : call.name === "create_objects"
                ? `Created ${result.created_count} object(s): ${(result.created_ids || []).join(", ")}`
                : call.name === "modify_object"
                ? `Modified ${argsId(call.arguments)}: ${result.ok ? "OK" : result.error}`
                : `Inspected ${result.object_count ?? ""} scene item(s)`,
          });
          functionResults.push({
            type: "function_result",
            name: call.name,
            call_id: call.id,
            result: [{ type: "text", text: JSON.stringify(result) }],
          });
        }

        if (turn === maxTurns) {
          finalMessage = `Reached ${maxTurns} autonomous Gemini tool turns; returning verified 3D assembly.`;
          break;
        }

        interaction = await ai.interactions.create({
          model: chosenModel,
          previous_interaction_id: interaction.id,
          input: functionResults,
          system_instruction: GEMINI_SYSTEM_INSTRUCTION,
          tools,
          generation_config: {
            max_output_tokens: 4096,
          },
        });
        addUsage(interaction);
      }
    } catch (err) {
      trace.push({
        turn: trace.length + 1,
        tool: "gemini_api_fallback",
        ok: false,
        summary: `Gemini API call failed (${String(err?.message || err).slice(0, 140)}); running local autonomous closed-loop solver.`,
      });
      usedGemini = false;
    }
  }

  // Fallback autonomous closed-loop create -> simulate -> repair -> re-simulate when no Gemini key or API error
  if (!usedGemini) {
    const q = prompt.toLowerCase();
    const synthObjects = [];
    const uid = () => Math.floor(Math.random() * 900 + 100);

    if (q.includes("flood") || q.includes("buoyant") || q.includes("skid") || q.includes("float")) {
      synthObjects.push(
        sanitizeObjectSpec({
          id: `PUMP_SKID_${uid()}`,
          name: "Chilled-Water Pump Skid",
          shape: "box",
          discipline: "mechanical",
          category: "equipment",
          material_type: "steel",
          body_type: "dynamic",
          min_xyz: [3.2, 1.3, 2.2],
          max_xyz: [5.0, 2.3, 3.6],
          color: "#0ea5e9",
        })
      );
      activeEnv = environment === "earth" ? "flood" : environment;
    } else if (q.includes("gear") || q.includes("pinion")) {
      synthObjects.push(
        sanitizeObjectSpec({
          id: `GEAR_P_${uid()}`,
          name: "Involute Pinion (14T)",
          shape: "gear",
          discipline: "mechanical",
          category: "gear",
          material_type: "steel",
          body_type: "dynamic",
          min_xyz: [2.4, 0.2, 2.2],
          max_xyz: [3.6, 0.7, 3.4],
          modifiers: { gearTeeth: 14 },
        }),
        sanitizeObjectSpec({
          id: `GEAR_W_${uid()}`,
          name: "Brass Driven Gear (24T)",
          shape: "gear",
          discipline: "mechanical",
          category: "gear",
          material_type: "brass",
          body_type: "dynamic",
          min_xyz: [3.65, 0.2, 1.9],
          max_xyz: [5.45, 0.7, 3.7],
          modifiers: { gearTeeth: 24 },
        })
      );
    } else if (q.includes("cooling") || q.includes("tower")) {
      synthObjects.push(
        sanitizeObjectSpec({
          id: `COOL_TOWER_${uid()}`,
          name: "Hyperboloid Cooling Tower",
          shape: "cooling_tower",
          discipline: "mechanical",
          category: "equipment",
          material_type: "concrete",
          body_type: "static",
          min_xyz: [7.2, 0.0, 1.6],
          max_xyz: [9.6, 3.6, 4.0],
        })
      );
    } else if (q.includes("beam") || q.includes("frame") || q.includes("truss") || q.includes("seismic") || q.includes("structural") || q.includes("bay")) {
      synthObjects.push(
        sanitizeObjectSpec({
          id: `ISO_FL_${uid()}`,
          name: "Seismic Coil Isolator #1",
          shape: "spring",
          discipline: "structural",
          category: "isolator",
          material_type: "titanium",
          body_type: "dynamic",
          min_xyz: [1.6, 0.0, 1.6],
          max_xyz: [2.4, 0.9, 2.4],
        }),
        sanitizeObjectSpec({
          id: `ISO_FR_${uid()}`,
          name: "Seismic Coil Isolator #2",
          shape: "spring",
          discipline: "structural",
          category: "isolator",
          material_type: "titanium",
          body_type: "dynamic",
          min_xyz: [7.6, 0.0, 1.6],
          max_xyz: [8.4, 0.9, 2.4],
        }),
        sanitizeObjectSpec({
          id: `TRUSS_SPAN_${uid()}`,
          name: "Space Truss Girder Span",
          shape: "truss",
          discipline: "structural",
          category: "beam",
          material_type: "aluminum",
          body_type: "dynamic",
          min_xyz: [1.4, 0.95, 1.65],
          max_xyz: [8.6, 1.75, 2.35],
        })
      );
    } else {
      synthObjects.push(
        sanitizeObjectSpec({
          id: `AGENT_MOD_${uid()}`,
          name: prompt.slice(0, 26) || "Autonomous Engineering Unit",
          shape: q.includes("pipe") ? "pipe" : q.includes("cone") ? "cone" : q.includes("sphere") ? "sphere" : "box",
          discipline,
          category: q.includes("pipe") ? "chw_pipe" : "equipment",
          material_type: q.includes("wood") ? "wood" : "aluminum",
          body_type: "dynamic",
          min_xyz: [3.4, 0.4, 2.4],
          max_xyz: [4.8, 1.8, 3.8],
        })
      );
    }

    const r1 = executeTool("create_objects", { objects: synthObjects, replace_existing: mode === "replace" });
    trace.push({
      turn: 1,
      tool: "create_objects",
      ok: true,
      summary: `Synthesized ${r1.created_count} initial 3D object(s) in ${activeEnv} mode.`,
    });

    const sim1 = executeTool("simulate_and_verify", { steps: 120, environment: activeEnv });
    trace.push({
      turn: 2,
      tool: "simulate_and_verify",
      ok: sim1.overall_pass,
      summary: `6-DOF Physics check -> Clashes: ${sim1.hard_clash_count}, Max Stress: ${sim1.physics_metrics.maxStressKpa} kPa, Pass: ${sim1.overall_pass}`,
    });

    // Autonomous repair pass if physics or clashes failed
    if (!sim1.overall_pass) {
      const repairs = [];
      for (const clash of sim1.hard_clashes || []) {
        const targetObj = workspaceObjects.find((o) => o.id === clash.id_a || o.id === clash.id_b);
        if (targetObj) {
          executeTool("modify_object", {
            id: targetObj.id,
            min_xyz: [targetObj.min_xyz[0], targetObj.min_xyz[1] - (clash.overlap_xyz_m[1] + 0.12), targetObj.min_xyz[2]],
            max_xyz: [targetObj.max_xyz[0], targetObj.max_xyz[1] - (clash.overlap_xyz_m[1] + 0.12), targetObj.max_xyz[2]],
          });
          repairs.push(`rerouted ${targetObj.id}`);
        }
      }
      const waterY = (PHYSICS_ENVIRONMENTS[activeEnv] || PHYSICS_ENVIRONMENTS.earth).waterLevel;
      for (const diag of sim1.body_diagnostics || []) {
        if (diag.status === "SINKING") {
          const obj = workspaceObjects.find((o) => o.id === diag.id);
          if (obj) {
            const h = Math.max(0.4, obj.max_xyz[1] - obj.min_xyz[1]);
            const plinthTop = Math.max(1.95, (waterY > 0 ? waterY : 1.8) + 0.14);
            executeTool("create_objects", {
              objects: [
                {
                  id: `FLOOD_PLINTH_${obj.id}`,
                  name: `Watertight Flood Plinth for ${obj.name}`,
                  shape: "box",
                  discipline: "civil",
                  category: "footing",
                  material_type: "concrete",
                  body_type: "static",
                  min_xyz: [obj.min_xyz[0] - 0.25, 0.0, obj.min_xyz[2] - 0.25],
                  max_xyz: [obj.max_xyz[0] + 0.25, plinthTop, obj.max_xyz[2] + 0.25],
                },
              ],
            });
            executeTool("modify_object", {
              id: obj.id,
              material_type: "aluminum",
              min_xyz: [obj.min_xyz[0], plinthTop, obj.min_xyz[2]],
              max_xyz: [obj.max_xyz[0], plinthTop + h, obj.max_xyz[2]],
            });
            repairs.push(`built concrete flood plinth (to +${plinthTop.toFixed(2)}m) & elevated ${obj.id} above floodwater`);
          }
        } else if (diag.status === "UNSUPPORTED_FALL" || diag.status === "HIGH_DRIFT") {
          const obj = workspaceObjects.find((o) => o.id === diag.id);
          if (obj) {
            const supTop = Math.max(0.25, obj.min_xyz[1] - 0.02);
            executeTool("create_objects", {
              objects: [
                {
                  id: `FTG_SUP_${obj.id}`,
                  name: `Concrete Pedestal Support (${obj.id})`,
                  shape: "box",
                  discipline: "civil",
                  category: "footing",
                  material_type: "concrete",
                  body_type: "static",
                  min_xyz: [obj.min_xyz[0] - 0.25, 0.0, obj.min_xyz[2] - 0.25],
                  max_xyz: [obj.max_xyz[0] + 0.25, supTop, obj.max_xyz[2] + 0.25],
                },
              ],
            });
            repairs.push(`added concrete support pedestal under ${obj.id}`);
          }
        }
      }

      if (repairs.length > 0) {
        trace.push({
          turn: 3,
          tool: "autonomous_repair",
          ok: true,
          summary: `Created/updated stabilizing elements: ${repairs.join("; ")}`,
        });
        const sim2 = executeTool("simulate_and_verify", { steps: 120, environment: activeEnv });
        trace.push({
          turn: 4,
          tool: "simulate_and_verify",
          ok: sim2.overall_pass,
          summary: `Re-verified after repair -> Clashes: ${sim2.hard_clash_count}, Stress: ${sim2.physics_metrics.maxStressKpa} kPa, Pass: ${sim2.overall_pass}`,
        });
      }
    }

    finalMessage =
      `Local autonomous physics loop completed (${workspaceObjects.length} objects in ${activeEnv}). ` +
      (effectiveKey
        ? ""
        : "Add a GEMINI_API_KEY in Vercel env or the Agent tab for generative Gemini 4 Interactions tool-calling.");
  }

  // Ensure final audit exists even if model finished right after an edit
  if (!lastAudit) {
    lastAudit = runPhysicsAndClashAudit(workspaceObjects, {
      environment: activeEnv,
      solverProfile,
      envOverrides,
      steps: 120,
    });
  }

  const scultaCode = objectsToScultaPipe(workspaceObjects, `Autonomous Agent (${usedGemini ? chosenModel : "Closed-Loop"})`);
  const addedObjects = workspaceObjects.filter((o) => addedIds.has(o.id));

  return {
    ok: true,
    used_llm: usedGemini,
    model: usedGemini ? chosenModel : "closed-loop-local-solver",
    environment: activeEnv,
    agent_message:
      finalMessage ||
      `${usedGemini ? chosenModel : "Autonomous loop"} synthesized ${addedObjects.length} new object(s), simulated ${lastAudit.steps} ticks (${lastAudit.physics_metrics.maxStressKpa} kPa), overall_pass=${lastAudit.overall_pass}.`,
    mode,
    added_objects: addedObjects,
    modified_ids: [...modifiedIds],
    objects: workspaceObjects,
    initial_count: initialCount,
    sculta_code: scultaCode,
    clash_report: lastAudit.clash_report,
    physics_report: lastAudit.physics_report,
    overall_pass: lastAudit.overall_pass,
    trace,
    usage: usageTotals,
  };
}

function argsId(args) {
  return args && args.id ? String(args.id) : "object";
}
