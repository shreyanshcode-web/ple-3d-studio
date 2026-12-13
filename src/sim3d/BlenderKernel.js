/**
 * Clean-room Blender-style Object Data-Block, BMesh Procedural Geometry & Non-Destructive Modifier Kernel.
 *
 * Implements:
 *  - Procedural Three.js BufferGeometry builders for engineering & CAD shapes:
 *    Box (with bevel), Wide-Flange I-Beam, Involute Spur Gear, Helical Spring Isolator,
 *    Hyperboloid Cooling Tower (Lathe), 3D Space Truss, Flanged Pipe, Sphere, Cylinder, Cone, Torus.
 *  - Live BMesh Vertex Deformers (`taper`, `twistDeg`, `bendDeg`, `bevel`) + normal recomputation.
 *  - Non-destructive Stack Evaluators (`array`, `radial`, `mirror`).
 *  - Engineering Material & Physics Constants (density, yield MPa, restitution, friction, PBR metallic/clearcoat).
 */

import * as THREE from "three";

export const MATERIAL_PRESETS = {
  steel: { label: "Structural Steel (A992)", density: 7850, yieldMpa: 345, color: "#64748b", metalness: 0.78, roughness: 0.30, clearcoat: 0.35, restitution: 0.25, friction: 0.45 },
  concrete: { label: "Concrete (4000 psi)", density: 2400, yieldMpa: 28, color: "#94a3b8", metalness: 0.04, roughness: 0.88, clearcoat: 0.0, restitution: 0.12, friction: 0.72 },
  aluminum: { label: "Aluminum 6061-T6", density: 2700, yieldMpa: 276, color: "#cbd5e1", metalness: 0.82, roughness: 0.24, clearcoat: 0.45, restitution: 0.35, friction: 0.38 },
  copper: { label: "Copper Bus / Pipe", density: 8960, yieldMpa: 210, color: "#d97706", metalness: 0.88, roughness: 0.22, clearcoat: 0.50, restitution: 0.22, friction: 0.42 },
  brass: { label: "C360 Brass Gear Alloy", density: 8500, yieldMpa: 310, color: "#ca8a04", metalness: 0.88, roughness: 0.26, clearcoat: 0.42, restitution: 0.28, friction: 0.40 },
  titanium: { label: "Titanium Ti-6Al-4V", density: 4430, yieldMpa: 880, color: "#a1a1aa", metalness: 0.86, roughness: 0.22, clearcoat: 0.55, restitution: 0.30, friction: 0.38 },
  wood: { label: "Timber (Buoyant)", density: 650, yieldMpa: 40, color: "#b45309", metalness: 0.02, roughness: 0.80, clearcoat: 0.05, restitution: 0.32, friction: 0.58 },
  rubber: { label: "Neoprene Base Isolator", density: 1150, yieldMpa: 15, color: "#1e293b", metalness: 0.0, roughness: 0.90, clearcoat: 0.0, restitution: 0.52, friction: 0.85 },
  acrylic: { label: "Clear Tempered Glass", density: 1180, yieldMpa: 70, color: "#bae6fd", metalness: 0.05, roughness: 0.08, clearcoat: 0.90, transmission: 0.72, restitution: 0.15, friction: 0.22 },
  equipment: { label: "MEP Equipment Avg", density: 1400, yieldMpa: 180, color: "#0ea5e9", metalness: 0.42, roughness: 0.40, clearcoat: 0.25, restitution: 0.18, friction: 0.55 },
  water: { label: "Fluid Domain", density: 1000, yieldMpa: 1, color: "#0284c7", metalness: 0.10, roughness: 0.10, clearcoat: 0.80, transmission: 0.65, restitution: 0.0, friction: 0.05 },
};

export const PRIMITIVE_CATALOG = [
  { key: "box", label: "Beveled Steel Block", shape: "box", category: "beam", material_type: "steel", color: "#64748b", min: [2.0, 2.2, 2.0], max: [3.4, 3.6, 3.4], body_type: "dynamic" },
  { key: "ibeam", label: "Wide-Flange W-Beam", shape: "ibeam", category: "beam", material_type: "steel", color: "#64748b", min: [1.0, 2.4, 2.6], max: [6.0, 2.9, 3.0], body_type: "dynamic" },
  { key: "gear", label: "Involute Spur Gear", shape: "gear", category: "gear", material_type: "brass", color: "#ca8a04", min: [3.5, 1.2, 2.5], max: [5.1, 1.6, 4.1], body_type: "dynamic" },
  { key: "spring", label: "Seismic Coil Spring", shape: "spring", category: "isolator", material_type: "titanium", color: "#94a3b8", min: [4.2, 0.0, 3.2], max: [5.0, 1.5, 4.0], body_type: "dynamic" },
  { key: "cooling_tower", label: "Cooling Tower Shell", shape: "cooling_tower", category: "equipment", material_type: "concrete", color: "#94a3b8", min: [7.0, 0.0, 1.8], max: [9.4, 3.6, 4.2], body_type: "static" },
  { key: "truss", label: "Space Truss Span", shape: "truss", category: "beam", material_type: "aluminum", color: "#cbd5e1", min: [0.5, 3.1, 4.0], max: [6.5, 3.7, 4.5], body_type: "static" },
  { key: "sphere", label: "Buoyant / Press Tank", shape: "sphere", category: "tank", material_type: "wood", color: "#b45309", min: [3.2, 1.2, 2.4], max: [4.4, 2.4, 3.6], body_type: "dynamic" },
  { key: "cylinder", label: "Column / Reactor", shape: "cylinder", category: "column", material_type: "concrete", color: "#94a3b8", min: [6.2, 0.0, 2.4], max: [7.0, 2.8, 3.2], body_type: "dynamic" },
  { key: "cone", label: "Venturi Hopper Cone", shape: "cone", category: "equipment", material_type: "aluminum", color: "#38bdf8", min: [4.2, 0.0, 4.4], max: [5.4, 1.8, 5.6], body_type: "dynamic" },
  { key: "torus", label: "Flange Seal Torus", shape: "torus", category: "equipment", material_type: "copper", color: "#d97706", min: [1.5, 2.5, 1.5], max: [2.5, 2.9, 2.5], body_type: "dynamic" },
  { key: "pipe", label: "CHW Supply Pipe", shape: "pipe", category: "chw_pipe", material_type: "copper", color: "#22c55e", min: [0.5, 2.95, 1.5], max: [8.5, 3.20, 1.75], body_type: "static" },
  { key: "cut", label: "Boolean Cutter Box", shape: "box", category: "cut_volume", material_type: "equipment", color: "#f59e0b", min: [2.4, 2.4, 2.4], max: [3.2, 3.2, 3.2], body_type: "static", op: "cut" },
];

export function inferDefaultMaterial(obj) {
  if (obj.material_type && MATERIAL_PRESETS[obj.material_type]) {
    return obj.material_type;
  }
  const cat = String(obj.category || "").toLowerCase();
  const disc = String(obj.discipline || "").toLowerCase();
  if (cat.includes("gear")) return "brass";
  if (cat.includes("isolator")) return "titanium";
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
    yield_mpa: obj.yield_mpa ?? preset.yieldMpa,
    body_type: bodyType,
    is_static: bodyType === "static",
    restitution: obj.restitution ?? preset.restitution,
    friction: obj.friction ?? preset.friction,
    rotation: obj.rotation || [0, 0, 0],
    modifiers: {
      arrayCount: Math.max(1, Number(obj.modifiers?.arrayCount || 1)),
      arrayOffset: obj.modifiers?.arrayOffset || [1.6, 0, 0],
      radialCount: Math.max(1, Number(obj.modifiers?.radialCount || 1)),
      radialRadius: Number(obj.modifiers?.radialRadius ?? 2.0),
      mirrorAxis: obj.modifiers?.mirrorAxis || "",
      bevel: Number(obj.modifiers?.bevel ?? (obj.shape === "box" ? 0.025 : 0)),
      taper: Number(obj.modifiers?.taper ?? 0),
      twistDeg: Number(obj.modifiers?.twistDeg ?? 0),
      bendDeg: Number(obj.modifiers?.bendDeg ?? 0),
      gearTeeth: Math.max(8, Number(obj.modifiers?.gearTeeth ?? 18)),
    },
  };
}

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
    sheet: "BLENDER-BMESH",
    code_ref: "CLEAN-ROOM-CAD",
  });
}

/**
 * Multi-body Physics + Unreal Chaos Breakable Joints + Buoyancy + Wind Testbench
 */
export function createPhysicsTestBenchScene() {
  return {
    objects: [
      normalizeBlenderObject({
        id: "BASE_PAD",
        name: "Concrete Test Slab",
        shape: "box",
        discipline: "civil",
        category: "slab",
        min_xyz: [-1.0, -0.45, -1.0],
        max_xyz: [13.0, 0.0, 8.5],
        color: "#475569",
        material_type: "concrete",
        body_type: "static",
        modifiers: { bevel: 0.03 },
      }),
      normalizeBlenderObject({
        id: "ISO_COL",
        name: "Wide-Flange Tower W14x90",
        shape: "ibeam",
        discipline: "structural",
        category: "column",
        min_xyz: [1.0, 0.0, 2.5],
        max_xyz: [2.2, 3.4, 3.5],
        color: "#64748b",
        material_type: "steel",
        body_type: "static",
      }),
      normalizeBlenderObject({
        id: "SPRING_ISOLATOR",
        name: "Seismic Helical Isolator",
        shape: "spring",
        discipline: "structural",
        category: "isolator",
        min_xyz: [2.4, 0.0, 2.6],
        max_xyz: [3.2, 1.3, 3.4],
        color: "#cbd5e1",
        material_type: "titanium",
        body_type: "static",
      }),
      normalizeBlenderObject({
        id: "ISOLATED_MASS",
        name: "Isolated Roof Gear Mass",
        shape: "gear",
        discipline: "mechanical",
        category: "gear",
        min_xyz: [2.1, 1.35, 2.3],
        max_xyz: [3.5, 1.95, 3.7],
        color: "#ca8a04",
        material_type: "brass",
        body_type: "dynamic",
        restitution: 0.22,
        friction: 0.55,
      }),
      normalizeBlenderObject({
        id: "DROP_STEEL",
        name: "Free-Fall Steel Block (7850 kg/m3)",
        shape: "box",
        discipline: "structural",
        category: "beam",
        min_xyz: [4.2, 4.0, 2.5],
        max_xyz: [5.2, 5.0, 3.5],
        color: "#475569",
        material_type: "steel",
        body_type: "dynamic",
        restitution: 0.25,
        friction: 0.50,
        modifiers: { bevel: 0.05 },
      }),
      normalizeBlenderObject({
        id: "FLOAT_WOOD",
        name: "Timber Buoyancy Sphere (650 kg/m3)",
        shape: "sphere",
        discipline: "civil",
        category: "tank",
        min_xyz: [6.2, 0.6, 2.4],
        max_xyz: [7.5, 1.9, 3.7],
        color: "#b45309",
        material_type: "wood",
        body_type: "dynamic",
        restitution: 0.30,
        friction: 0.50,
      }),
      normalizeBlenderObject({
        id: "WIND_NOZZLE",
        name: "Hollow Aluminum Stack (38 kg)",
        shape: "cylinder",
        discipline: "mechanical",
        category: "equipment",
        min_xyz: [8.6, 2.2, 2.5],
        max_xyz: [9.6, 4.0, 3.5],
        color: "#0ea5e9",
        material_type: "aluminum",
        mass_kg: 38.0,
        body_type: "dynamic",
        restitution: 0.28,
        friction: 0.22,
      }),
      normalizeBlenderObject({
        id: "COOLING_TWR",
        name: "Hyperboloid Cooling Tower",
        shape: "cooling_tower",
        discipline: "mechanical",
        category: "equipment",
        min_xyz: [10.3, 0.0, 1.9],
        max_xyz: [12.3, 3.6, 3.9],
        color: "#94a3b8",
        material_type: "concrete",
        body_type: "static",
      }),
    ],
    joints: [
      {
        id: "JNT_SEISMIC_SPR",
        type: "spring",
        bodyA: "SPRING_ISOLATOR",
        bodyB: "ISOLATED_MASS",
        restLength: 1.0,
        stiffness: 42000,
        damping: 1850,
        breakForceKn: 650.0,
      },
    ],
  };
}

/**
 * Pendulum Wrecking Ball & Target Tower (`cannon-es` DistanceConstraint arc + 6-DOF impact)
 */
export function createPendulumWreckingScene() {
  return {
    objects: [
      normalizeBlenderObject({
        id: "GANTRY_PIVOT",
        name: "Crane Pivot Anchor",
        shape: "box",
        discipline: "structural",
        category: "column",
        min_xyz: [3.8, 4.8, 2.8],
        max_xyz: [4.4, 5.2, 3.4],
        color: "#334155",
        material_type: "steel",
        body_type: "static",
      }),
      normalizeBlenderObject({
        id: "WRECK_BALL",
        name: "Steel Wrecking Sphere (7850 kg/m3)",
        shape: "sphere",
        discipline: "mechanical",
        category: "tank",
        min_xyz: [0.4, 3.1, 2.5],
        max_xyz: [1.6, 4.3, 3.7],
        color: "#dc2626",
        material_type: "steel",
        mass_kg: 320.0,
        body_type: "dynamic",
        restitution: 0.42,
        friction: 0.35,
      }),
      normalizeBlenderObject({
        id: "TARGET_1",
        name: "Concrete Pier Block #1",
        shape: "box",
        discipline: "civil",
        category: "beam",
        min_xyz: [3.8, 0.0, 2.2],
        max_xyz: [4.6, 1.0, 4.0],
        color: "#94a3b8",
        material_type: "concrete",
        body_type: "dynamic",
        restitution: 0.15,
        friction: 0.55,
      }),
      normalizeBlenderObject({
        id: "TARGET_2",
        name: "Timber Crate Block #2",
        shape: "box",
        discipline: "civil",
        category: "equipment",
        min_xyz: [3.85, 1.02, 2.35],
        max_xyz: [4.55, 1.95, 3.85],
        color: "#b45309",
        material_type: "wood",
        body_type: "dynamic",
        restitution: 0.25,
        friction: 0.5,
      }),
      normalizeBlenderObject({
        id: "TARGET_3",
        name: "Top Brass Gear #3",
        shape: "gear",
        discipline: "mechanical",
        category: "gear",
        min_xyz: [3.75, 1.98, 2.65],
        max_xyz: [4.65, 2.48, 3.55],
        color: "#ca8a04",
        material_type: "brass",
        body_type: "dynamic",
        restitution: 0.3,
        friction: 0.45,
      }),
      normalizeBlenderObject({
        id: "TARGET_4",
        name: "Rear Aluminum Stack",
        shape: "cylinder",
        discipline: "mechanical",
        category: "equipment",
        min_xyz: [5.4, 0.0, 2.6],
        max_xyz: [6.2, 2.1, 3.6],
        color: "#0ea5e9",
        material_type: "aluminum",
        mass_kg: 45,
        body_type: "dynamic",
        restitution: 0.35,
        friction: 0.35,
      }),
    ],
    joints: [
      {
        id: "JNT_PENDULUM_CABLE",
        type: "distance",
        bodyA: "GANTRY_PIVOT",
        bodyB: "WRECK_BALL",
        restLength: 3.15,
        breakForceKn: 2500.0,
      },
    ],
  };
}

/**
 * Multi-Story Structural Stack for Seismic 0.45g, Wind 22 m/s, or Impulse Poke Testing
 */
export function createStackCollapseScene() {
  const objects = [];
  for (let row = 0; row < 4; row++) {
    const y0 = row * 0.92 + 0.01;
    const isTimber = row % 2 === 1;
    objects.push(
      normalizeBlenderObject({
        id: `STACK_L_${row}`,
        name: `Tier ${row + 1} Left Pier`,
        shape: "box",
        discipline: "structural",
        category: "beam",
        material_type: isTimber ? "wood" : "concrete",
        body_type: "dynamic",
        min_xyz: [4.0, y0, 2.4],
        max_xyz: [4.75, y0 + 0.88, 3.2],
        color: isTimber ? "#b45309" : "#94a3b8",
        restitution: 0.15,
        friction: 0.48,
      }),
      normalizeBlenderObject({
        id: `STACK_R_${row}`,
        name: `Tier ${row + 1} Right Pier`,
        shape: "box",
        discipline: "structural",
        category: "beam",
        material_type: isTimber ? "wood" : "concrete",
        body_type: "dynamic",
        min_xyz: [5.35, y0, 2.4],
        max_xyz: [6.1, y0 + 0.88, 3.2],
        color: isTimber ? "#b45309" : "#94a3b8",
        restitution: 0.15,
        friction: 0.48,
      })
    );
  }
  objects.push(
    normalizeBlenderObject({
      id: "STACK_CAP",
      name: "Roof I-Beam Girder",
      shape: "ibeam",
      discipline: "structural",
      category: "beam",
      material_type: "steel",
      body_type: "dynamic",
      min_xyz: [3.8, 3.72, 2.35],
      max_xyz: [6.3, 4.22, 3.25],
      color: "#475569",
      restitution: 0.22,
      friction: 0.5,
    })
  );
  return { objects, joints: [] };
}

/**
 * Evaluate non-destructive Blender modifiers (`Array`, `Radial`, `Mirror`)
 * into flattened live scene instances while preserving BMesh shape/deformation metadata.
 */
export function expandBlenderScene(baseObjects) {
  const expanded = [];
  for (const raw of baseObjects || []) {
    const base = normalizeBlenderObject(raw);
    const mods = base.modifiers || {};
    const arrCount = Math.min(8, Math.max(1, Number(mods.arrayCount || 1)));
    const offset = mods.arrayOffset || [1.6, 0, 0];
    const radialCount = Math.min(12, Math.max(1, Number(mods.radialCount || 1)));
    const radialRadius = Number(mods.radialRadius || 2.0);
    const mirrorAxis = mods.mirrorAxis || "";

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

    if (radialCount > 1) {
      const sx = base.max_xyz[0] - base.min_xyz[0];
      const sy = base.max_xyz[1] - base.min_xyz[1];
      const sz = base.max_xyz[2] - base.min_xyz[2];
      const cx0 = 0.5 * (base.min_xyz[0] + base.max_xyz[0]);
      const cy0 = 0.5 * (base.min_xyz[1] + base.max_xyz[1]);
      const cz0 = 0.5 * (base.min_xyz[2] + base.max_xyz[2]);
      for (let k = 1; k < radialCount; k++) {
        const ang = (2 * Math.PI * k) / radialCount;
        const nx = cx0 + radialRadius * Math.cos(ang);
        const nz = cz0 + radialRadius * Math.sin(ang);
        expanded.push({
          ...base,
          sourceId: base.id,
          id: `${base.id}_RAD${k}`,
          name: `${base.name} (Rad ${k})`,
          isModifierInstance: true,
          rotation: [base.rotation[0] || 0, (base.rotation[1] || 0) - ang, base.rotation[2] || 0],
          min_xyz: [Number((nx - sx * 0.5).toFixed(4)), Number((cy0 - sy * 0.5).toFixed(4)), Number((nz - sz * 0.5).toFixed(4))],
          max_xyz: [Number((nx + sx * 0.5).toFixed(4)), Number((cy0 + sy * 0.5).toFixed(4)), Number((nz + sz * 0.5).toFixed(4))],
        });
      }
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

/**
 * Apply non-destructive Blender BMesh vertex deformers (`taper`, `twistDeg`, `bendDeg`)
 * in local space [-sy/2 .. sy/2] and recompute normals cleanly.
 */
function applyBMeshDeformers(geo, sx, sy, sz, mods) {
  const taper = Number(mods?.taper || 0);
  const twistRad = ((Number(mods?.twistDeg || 0)) * Math.PI) / 180;
  const bendRad = ((Number(mods?.bendDeg || 0)) * Math.PI) / 180;
  if (Math.abs(taper) < 1e-4 && Math.abs(twistRad) < 1e-4 && Math.abs(bendRad) < 1e-4) {
    return geo;
  }

  const pos = geo.attributes.position;
  const halfY = Math.max(1e-4, sy * 0.5);
  const halfX = Math.max(1e-4, sx * 0.5);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = (y + halfY) / (2 * halfY); // 0 bottom .. 1 top

    if (Math.abs(taper) > 1e-4) {
      const factor = Math.max(0.15, 1 + taper * (ny - 0.5));
      x *= factor;
      z *= factor;
    }

    if (Math.abs(twistRad) > 1e-4) {
      const a = twistRad * (ny - 0.5);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = x * ca - z * sa;
      const nz = x * sa + z * ca;
      x = nx;
      z = nz;
    }

    if (Math.abs(bendRad) > 1e-4) {
      const nx = x / halfX; // -1 .. 1
      const theta = bendRad * nx * 0.5;
      y += Math.sin(Math.abs(theta)) * halfX * 0.45 * Math.sign(bendRad);
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildBeveledBoxGeometry(sx, sy, sz, bevelAmt, segs) {
  const b = Math.min(bevelAmt, sx * 0.22, sy * 0.22, sz * 0.22);
  if (b <= 0.004) {
    return new THREE.BoxGeometry(sx, sy, sz, segs, segs, segs);
  }
  const w = sx - 2 * b;
  const d = sz - 2 * b;
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, -d * 0.5);
  shape.lineTo(w * 0.5, -d * 0.5);
  shape.lineTo(w * 0.5, d * 0.5);
  shape.lineTo(-w * 0.5, d * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, sy - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function buildIBeamGeometry(sx, sy, sz) {
  // Orient span along longest horizontal axis (X or Z)
  const spanAlongX = sx >= sz;
  const w = spanAlongX ? sz : sx;
  const h = sy;
  const span = spanAlongX ? sx : sz;
  const tf = Math.max(0.03, h * 0.14);
  const tw = Math.max(0.025, w * 0.16);

  const hw = w * 0.5;
  const hh = h * 0.5;
  const htw = tw * 0.5;

  const s = new THREE.Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, -hh + tf);
  s.lineTo(htw, -hh + tf);
  s.lineTo(htw, hh - tf);
  s.lineTo(hw, hh - tf);
  s.lineTo(hw, hh);
  s.lineTo(-hw, hh);
  s.lineTo(-hw, hh - tf);
  s.lineTo(-htw, hh - tf);
  s.lineTo(-htw, -hh + tf);
  s.lineTo(-hw, -hh + tf);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: Math.min(0.015, tf * 0.25),
    bevelSize: Math.min(0.012, tw * 0.2),
    bevelSegments: 2,
  });
  geo.center();
  if (spanAlongX) geo.rotateY(Math.PI / 2);
  return geo;
}

function buildInvoluteGearGeometry(sx, sy, sz, teeth = 18) {
  const outerR = Math.max(0.15, Math.max(sx, sz) * 0.5);
  const rootR = outerR * 0.80;
  const boreR = outerR * 0.26;
  const n = Math.max(8, Math.min(36, Math.round(teeth)));
  const step = (2 * Math.PI) / n;

  const shape = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.78;
    if (i === 0) shape.moveTo(rootR * Math.cos(a0), rootR * Math.sin(a0));
    else shape.lineTo(rootR * Math.cos(a0), rootR * Math.sin(a0));
    shape.lineTo(rootR * Math.cos(a1), rootR * Math.sin(a1));
    shape.lineTo(outerR * Math.cos(a2), outerR * Math.sin(a2));
    shape.lineTo(outerR * Math.cos(a3), outerR * Math.sin(a3));
    shape.lineTo(rootR * Math.cos(a4), rootR * Math.sin(a4));
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, sy * 0.88),
    bevelEnabled: true,
    bevelThickness: Math.min(0.025, sy * 0.08),
    bevelSize: Math.min(0.02, outerR * 0.03),
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function buildHelicalSpringGeometry(sx, sy, sz) {
  const coilR = Math.max(0.12, Math.max(sx, sz) * 0.40);
  const wireR = Math.max(0.025, coilR * 0.16);
  const turns = 5.5;
  const pts = [];
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(coilR * Math.cos(ang), (t - 0.5) * (sy - wireR * 2), coilR * Math.sin(ang)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, wireR, 10, false);
}

function buildCoolingTowerGeometry(sx, sy, sz) {
  const baseR = Math.max(0.25, Math.max(sx, sz) * 0.5);
  const pts = [];
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const throat = 0.62 + 0.38 * Math.pow((t - 0.68) / 0.68, 2);
    pts.push(new THREE.Vector2(baseR * Math.min(1.0, throat), (t - 0.5) * sy));
  }
  // Thickness return path inside for open manifold appearance
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const throat = 0.62 + 0.38 * Math.pow((t - 0.68) / 0.68, 2);
    pts.push(new THREE.Vector2(Math.max(0.08, baseR * Math.min(1.0, throat) - 0.09), (t - 0.5) * sy));
  }
  return new THREE.LatheGeometry(pts, 28);
}

function buildTrussGeometry(sx, sy, sz) {
  // Architectural perforated space truss profile extruded cleanly along transverse axis
  const spanAlongX = sx >= sz;
  const L = spanAlongX ? sx : sz;
  const depth = spanAlongX ? sz : sx;
  const h = sy;
  const s = new THREE.Shape();
  s.moveTo(-L * 0.5, -h * 0.5);
  s.lineTo(L * 0.5, -h * 0.5);
  s.lineTo(L * 0.5, h * 0.5);
  s.lineTo(-L * 0.5, h * 0.5);
  s.closePath();

  const bays = Math.max(3, Math.min(8, Math.round(L / Math.max(0.5, h * 1.1))));
  const bw = (L - 0.24) / bays;
  const marginY = Math.max(0.06, h * 0.18);
  for (let i = 0; i < bays; i++) {
    const x0 = -L * 0.5 + 0.12 + i * bw + 0.05;
    const x1 = -L * 0.5 + 0.12 + (i + 1) * bw - 0.05;
    if (x1 > x0 + 0.05) {
      const hole = new THREE.Path();
      hole.moveTo(x0, -h * 0.5 + marginY);
      hole.lineTo(x1, -h * 0.5 + marginY);
      hole.lineTo(0.5 * (x0 + x1), h * 0.5 - marginY);
      hole.closePath();
      s.holes.push(hole);
    }
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.08, depth * 0.85),
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.center();
  if (!spanAlongX) geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Build real Blender-grade procedural Three.js BufferGeometry + apply live BMesh deformers.
 */
export function buildBlenderBufferGeometry(el, sx, sy, sz) {
  const mods = el.modifiers || {};
  const shape = el.shape || "box";
  const hasDeform =
    Math.abs(mods.taper || 0) > 1e-4 ||
    Math.abs(mods.twistDeg || 0) > 1e-4 ||
    Math.abs(mods.bendDeg || 0) > 1e-4;
  const segs = hasDeform ? 10 : 1;

  let geo;
  if (shape === "ibeam") {
    geo = buildIBeamGeometry(sx, sy, sz);
  } else if (shape === "gear" || el.category === "gear") {
    geo = buildInvoluteGearGeometry(sx, sy, sz, mods.gearTeeth || 18);
  } else if (shape === "spring" || el.category === "isolator") {
    geo = buildHelicalSpringGeometry(sx, sy, sz);
  } else if (shape === "cooling_tower") {
    geo = buildCoolingTowerGeometry(sx, sy, sz);
  } else if (shape === "truss") {
    geo = buildTrussGeometry(sx, sy, sz);
  } else if (shape === "sphere") {
    geo = new THREE.SphereGeometry(Math.max(sx, sy, sz) * 0.5, 28, 22);
  } else if (shape === "cone") {
    geo = new THREE.ConeGeometry(Math.max(sx, sz) * 0.5, sy, 28, hasDeform ? 8 : 1);
  } else if (shape === "torus") {
    const major = Math.max(0.14, Math.max(sx, sz) * 0.36);
    const tube = Math.max(0.04, Math.min(sx, sy, sz) * 0.18);
    geo = new THREE.TorusGeometry(major, tube, 16, 32);
    geo.rotateX(Math.PI / 2);
  } else if (shape === "pipe" || el.category === "chw_pipe") {
    const alongX = sx >= sz;
    const len = alongX ? sx : sz;
    const radius = Math.max(0.035, Math.min(sy, alongX ? sz : sx) * 0.5);
    geo = new THREE.CylinderGeometry(radius, radius, len, 20, hasDeform ? 8 : 1);
    if (alongX) geo.rotateZ(Math.PI / 2);
    else geo.rotateX(Math.PI / 2);
  } else if (shape === "cylinder" || el.category === "sprinkler") {
    geo = new THREE.CylinderGeometry(Math.max(sx, sz) * 0.5, Math.max(sx, sz) * 0.5, sy, 24, hasDeform ? 8 : 1);
  } else {
    geo = buildBeveledBoxGeometry(sx, sy, sz, Number(mods.bevel || 0), segs);
  }

  return applyBMeshDeformers(geo, sx, sy, sz, mods);
}
