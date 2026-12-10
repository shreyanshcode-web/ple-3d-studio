/**
 * Clean-room Blender-style Object Data-Block Architecture & Non-Destructive Modifier Kernel.
 *
 * Mirrors Blender's Object -> Mesh/Curve Data -> Modifiers -> Physics Rig pipeline:
 *  - Base objects hold transform (min_xyz, max_xyz, rotation), mesh shape, material tag,
 *    CSG boolean op ("solid" | "cut"), non-destructive modifiers ("array", "mirror"),
 *    and RigidBody physics properties ("dynamic" | "static", restitution, friction).
 *  - `expandBlenderScene` evaluates active modifiers non-destructively into live scene instances.
 */

export const MATERIAL_PRESETS = {
  steel: { label: "Structural Steel (A992)", density: 7850, color: "#64748b", metalness: 0.65, roughness: 0.35, restitution: 0.25, friction: 0.45 },
  concrete: { label: "Concrete (4000 psi)", density: 2400, color: "#94a3b8", metalness: 0.05, roughness: 0.85, restitution: 0.12, friction: 0.72 },
  aluminum: { label: "Aluminum 6061-T6", density: 2700, color: "#cbd5e1", metalness: 0.75, roughness: 0.28, restitution: 0.35, friction: 0.38 },
  copper: { label: "Copper Bus / Pipe", density: 8960, color: "#d97706", metalness: 0.82, roughness: 0.25, restitution: 0.22, friction: 0.42 },
  wood: { label: "Timber (Buoyant)", density: 650, color: "#b45309", metalness: 0.02, roughness: 0.80, restitution: 0.32, friction: 0.58 },
  equipment: { label: "MEP Equipment Avg", density: 1400, color: "#0ea5e9", metalness: 0.35, roughness: 0.45, restitution: 0.18, friction: 0.55 },
  water: { label: "Fluid Domain", density: 1000, color: "#0284c7", metalness: 0.10, roughness: 0.12, restitution: 0.0, friction: 0.05 },
};

export const PRIMITIVE_CATALOG = [
  { key: "box", label: "Steel Cube / Member", shape: "box", category: "beam", material_type: "steel", color: "#64748b", min: [2.0, 2.2, 2.0], max: [3.4, 3.6, 3.4], body_type: "dynamic" },
  { key: "sphere", label: "Float / Tank Sphere", shape: "sphere", category: "tank", material_type: "wood", color: "#b45309", min: [3.2, 1.0, 2.6], max: [4.4, 2.2, 3.8], body_type: "dynamic" },
  { key: "cylinder", label: "Column / Drum", shape: "cylinder", category: "column", material_type: "concrete", color: "#94a3b8", min: [6.2, 0.0, 2.4], max: [7.0, 2.8, 3.2], body_type: "dynamic" },
  { key: "cone", label: "Cooling Nozzle Cone", shape: "cone", category: "equipment", material_type: "aluminum", color: "#38bdf8", min: [4.2, 0.0, 4.4], max: [5.4, 1.8, 5.6], body_type: "dynamic" },
  { key: "torus", label: "Pipe Flange Torus", shape: "torus", category: "equipment", material_type: "copper", color: "#d97706", min: [1.5, 2.5, 1.5], max: [2.5, 2.9, 2.5], body_type: "dynamic" },
  { key: "pipe", label: "CHW Supply Pipe", shape: "pipe", category: "chw_pipe", material_type: "copper", color: "#22c55e", min: [0.5, 2.95, 1.5], max: [8.5, 3.20, 1.75], body_type: "static" },
  { key: "cut", label: "Boolean Cutter Box", shape: "box", category: "cut_volume", material_type: "equipment", color: "#f59e0b", min: [2.4, 2.4, 2.4], max: [3.2, 3.2, 3.2], body_type: "static", op: "cut" },
];

export function inferDefaultMaterial(obj) {
  if (obj.material_type && MATERIAL_PRESETS[obj.material_type]) {
    return obj.material_type;
  }
  const cat = String(obj.category || "").toLowerCase();
  const disc = String(obj.discipline || "").toLowerCase();
  if (cat.includes("footing") || cat.includes("slab") || cat.includes("wall")) return "concrete";
  if (cat.includes("pipe") || cat.includes("bus") || disc === "electrical") return "copper";
  if (cat.includes("duct") || cat.includes("equipment") || disc === "mechanical") return "equipment";
  if (disc === "structural") return "steel";
  return "steel";
}

export function inferDefaultBodyType(obj) {
  if (obj.body_type) return obj.body_type;
  if (obj.is_static === true) return "static";
  if (obj.is_static === false) return "dynamic";
  const cat = String(obj.category || "").toLowerCase();
  if (["column", "footing", "slab", "wall", "site", "buffer", "building"].includes(cat) || obj.op === "cut") {
    return "static";
  }
  return "dynamic";
}

export function normalizeBlenderObject(obj) {
  const matKey = inferDefaultMaterial(obj);
  const preset = MATERIAL_PRESETS[matKey] || MATERIAL_PRESETS.steel;
  const bodyType = inferDefaultBodyType(obj);
  return {
    ...obj,
    shape: obj.shape || "box",
    material_type: matKey,
    density_kg_m3: obj.density_kg_m3 ?? preset.density,
    body_type: bodyType,
    is_static: bodyType === "static",
    restitution: obj.restitution ?? preset.restitution,
    friction: obj.friction ?? preset.friction,
    rotation: obj.rotation || [0, 0, 0],
    modifiers: {
      arrayCount: Math.max(1, Number(obj.modifiers?.arrayCount || 1)),
      arrayOffset: obj.modifiers?.arrayOffset || [1.6, 0, 0],
      mirrorAxis: obj.modifiers?.mirrorAxis || "",
    },
  };
}

/**
 * Create a new normalized Blender mesh primitive data-block.
 */
export function createBlenderPrimitive(preset, discipline = "mechanical") {
  const uid = `${String(preset.category || preset.key || "PART").toUpperCase()}_${Math.floor(Math.random() * 900 + 100)}`;
  return normalizeBlenderObject({
    id: uid,
    name: `${preset.label.split(" ")[0]} ${uid.slice(-3)}`,
    shape: preset.shape || "box",
    discipline: preset.discipline || discipline,
    category: preset.category || "equipment",
    min_xyz: [...preset.min],
    max_xyz: [...preset.max],
    color: preset.color,
    material_type: preset.material_type || "steel",
    body_type: preset.body_type || "dynamic",
    op: preset.op || "solid",
    sheet: "BLENDER-PLANE",
    code_ref: "USER-MOD",
  });
}

/**
 * Create a multi-body Physics Drop / Buoyancy / Seismic Benchmark Assembly
 * so users can test Earth drop, Seismic Shake Table, Flood Buoyancy (wood vs steel),
 * and Wind Tunnel behavior immediately in 1 click.
 */
export function createPhysicsTestBenchScene() {
  return [
    normalizeBlenderObject({
      id: "BASE_PAD",
      name: "Concrete Test Slab",
      shape: "box",
      discipline: "civil",
      category: "slab",
      min_xyz: [-1.0, -0.4, -1.0],
      max_xyz: [12.0, 0.0, 8.0],
      color: "#475569",
      material_type: "concrete",
      body_type: "static",
      sheet: "TEST-01",
    }),
    normalizeBlenderObject({
      id: "COL_ANCHOR",
      name: "Anchored Steel Tower",
      shape: "box",
      discipline: "structural",
      category: "column",
      min_xyz: [1.5, 0.0, 2.8],
      max_xyz: [2.2, 3.2, 3.5],
      color: "#64748b",
      material_type: "steel",
      body_type: "static",
      sheet: "TEST-01",
    }),
    normalizeBlenderObject({
      id: "DROP_STEEL",
      name: "Free-Fall Steel Mass (7850 kg/m3)",
      shape: "box",
      discipline: "structural",
      category: "beam",
      min_xyz: [3.8, 3.8, 2.5],
      max_xyz: [4.8, 4.8, 3.5],
      color: "#334155",
      material_type: "steel",
      body_type: "dynamic",
      restitution: 0.25,
      friction: 0.5,
    }),
    normalizeBlenderObject({
      id: "FLOAT_WOOD",
      name: "Timber Float Crate (650 kg/m3)",
      shape: "box",
      discipline: "civil",
      category: "equipment",
      min_xyz: [6.0, 0.6, 2.5],
      max_xyz: [7.2, 1.8, 3.7],
      color: "#b45309",
      material_type: "wood",
      body_type: "dynamic",
      restitution: 0.2,
      friction: 0.55,
    }),
    normalizeBlenderObject({
      id: "WIND_NOZZLE",
      name: "Hollow Aluminum Duct (38 kg)",
      shape: "cylinder",
      discipline: "mechanical",
      category: "equipment",
      min_xyz: [8.4, 2.4, 2.6],
      max_xyz: [9.4, 4.0, 3.6],
      color: "#0ea5e9",
      material_type: "aluminum",
      mass_kg: 38.0,
      body_type: "dynamic",
      restitution: 0.3,
      friction: 0.25,
    }),
  ];
}

/**
 * Evaluate non-destructive Blender modifiers (`Array`, `Mirror`) into flattened scene instances.
 */
export function expandBlenderScene(baseObjects) {
  const expanded = [];
  for (const raw of baseObjects || []) {
    const base = normalizeBlenderObject(raw);
    const arrCount = Math.min(8, Math.max(1, Number(base.modifiers?.arrayCount || 1)));
    const offset = base.modifiers?.arrayOffset || [1.6, 0, 0];
    const mirrorAxis = base.modifiers?.mirrorAxis || "";

    const localCopies = [];
    for (let i = 0; i < arrCount; i++) {
      const dx = offset[0] * i;
      const dy = offset[1] * i;
      const dz = offset[2] * i;
      const copy = {
        ...base,
        sourceId: base.id,
        id: i === 0 ? base.id : `${base.id}_ARR${i}`,
        name: i === 0 ? base.name : `${base.name} [${i}]`,
        isModifierInstance: i > 0,
        min_xyz: [
          Number((base.min_xyz[0] + dx).toFixed(4)),
          Number((base.min_xyz[1] + dy).toFixed(4)),
          Number((base.min_xyz[2] + dz).toFixed(4)),
        ],
        max_xyz: [
          Number((base.max_xyz[0] + dx).toFixed(4)),
          Number((base.max_xyz[1] + dy).toFixed(4)),
          Number((base.max_xyz[2] + dz).toFixed(4)),
        ],
      };
      localCopies.push(copy);
      expanded.push(copy);
    }

    if (mirrorAxis === "x" || mirrorAxis === "z") {
      const pivot = mirrorAxis === "x" ? 5.5 : 3.0;
      for (const src of localCopies) {
        const mn = [...src.min_xyz];
        const mx = [...src.max_xyz];
        const idx = mirrorAxis === "x" ? 0 : 2;
        const nMin = 2 * pivot - mx[idx];
        const nMax = 2 * pivot - mn[idx];
        mn[idx] = Number(Math.min(nMin, nMax).toFixed(4));
        mx[idx] = Number(Math.max(nMin, nMax).toFixed(4));
        expanded.push({
          ...src,
          id: `${src.id}_MIR${mirrorAxis.toUpperCase()}`,
          name: `${src.name} (Mirror ${mirrorAxis.toUpperCase()})`,
          isModifierInstance: true,
          min_xyz: mn,
          max_xyz: mx,
        });
      }
    }
  }
  return expanded;
}
