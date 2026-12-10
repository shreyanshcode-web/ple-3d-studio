/**
 * Bidirectional helpers bridging interactive Blender BMesh objects <-> Sculta-Pipe Z-up DSL
 * and PLE discipline starter assemblies.
 */

export const DISCIPLINE_SANDBOX_OBJECTS = {
  structural: [
    { id: "COL_A1", name: "Col W14x90 A1", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [-0.14, 0, -0.14], max_xyz: [0.14, 4.2, 0.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL_B1", name: "Col W14x90 B1", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [5.86, 0, -0.14], max_xyz: [6.14, 4.2, 0.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL_A2", name: "Col W14x90 A2", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [-0.14, 0, 5.86], max_xyz: [0.14, 4.2, 6.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL_B2", name: "Col W14x90 B2", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [5.86, 0, 5.86], max_xyz: [6.14, 4.2, 6.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL_C1", name: "Col W14x90 C1", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [11.86, 0, -0.14], max_xyz: [12.14, 4.2, 0.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "COL_C2", name: "Col W14x90 C2", shape: "ibeam", discipline: "structural", category: "column", material_type: "steel", body_type: "static", min_xyz: [11.86, 0, 5.86], max_xyz: [12.14, 4.2, 6.14], color: "#475569", op: "solid", sheet: "S-101", code_ref: "AISC 360" },
    { id: "GIRD_1", name: "Girder W24x68 G1", shape: "ibeam", discipline: "structural", category: "beam", material_type: "steel", body_type: "static", min_xyz: [0, 3.72, -0.11], max_xyz: [12.0, 4.10, 0.11], color: "#64748b", op: "solid", sheet: "S-102", code_ref: "AISC 360" },
    { id: "GIRD_2", name: "Girder W24x68 G2", shape: "ibeam", discipline: "structural", category: "beam", material_type: "steel", body_type: "static", min_xyz: [0, 3.72, 5.89], max_xyz: [12.0, 4.10, 6.11], color: "#64748b", op: "solid", sheet: "S-102", code_ref: "AISC 360" },
    { id: "TRUSS_MID", name: "Space Truss Bay T1", shape: "truss", discipline: "structural", category: "beam", material_type: "aluminum", body_type: "static", min_xyz: [5.85, 3.55, 0.1], max_xyz: [6.15, 4.08, 5.9], color: "#cbd5e1", op: "solid", sheet: "S-102", code_ref: "AISC 360" },
    { id: "DECK_STD", name: "Steel Roof Deck", shape: "box", discipline: "structural", category: "slab", material_type: "steel", body_type: "static", min_xyz: [-0.2, 4.12, -0.2], max_xyz: [8.0, 4.24, 6.2], color: "#94a3b8", op: "solid", sheet: "S-201", code_ref: "SDI" },
    { id: "DECK_DRIFT", name: "Drift Critical Deck", shape: "box", discipline: "structural", category: "slab", material_type: "steel", body_type: "dynamic", min_xyz: [8.05, 4.12, -0.2], max_xyz: [12.2, 4.25, 6.2], color: "#dc2626", op: "solid", sheet: "S-201", code_ref: "ASCE 7-22" },
  ],
  civil: [
    { id: "SITE_PAD", name: "Graded Site Pad", shape: "box", discipline: "civil", category: "site", material_type: "concrete", body_type: "static", min_xyz: [-1.5, 0, -1.5], max_xyz: [12.5, 0.30, 8.5], color: "#334155", op: "solid", sheet: "C-101", code_ref: "ASTM D1586" },
    { id: "WETLAND", name: "Wetland Buffer (50ft)", shape: "box", discipline: "civil", category: "buffer", material_type: "water", body_type: "static", min_xyz: [0.2, 0.30, 1.2], max_xyz: [4.2, 0.42, 4.8], color: "#0d9488", op: "solid", sheet: "C-102", code_ref: "IFC4" },
    { id: "BLDG_A", name: "Lab Building A (IFC)", shape: "box", discipline: "civil", category: "building", material_type: "concrete", body_type: "static", min_xyz: [6.6, 0.30, 0.3], max_xyz: [10.2, 2.50, 2.7], color: "#94a3b8", op: "solid", sheet: "C-101", code_ref: "IBC 2021" },
    { id: "BLDG_B", name: "Utility Plant (IFC)", shape: "box", discipline: "civil", category: "building", material_type: "concrete", body_type: "static", min_xyz: [6.6, 0.30, 3.9], max_xyz: [10.6, 2.10, 6.5], color: "#94a3b8", op: "solid", sheet: "C-101", code_ref: "IBC 2021" },
    { id: "UTIL_1", name: "Stormwater Utility Seg1", shape: "pipe", discipline: "civil", category: "utility", material_type: "concrete", body_type: "dynamic", min_xyz: [-0.8, 0.32, 5.2], max_xyz: [5.4, 0.56, 5.45], color: "#dc2626", op: "solid", sheet: "C-103", code_ref: "IFC4" },
    { id: "UTIL_2", name: "Stormwater Utility Seg2", shape: "pipe", discipline: "civil", category: "utility", material_type: "concrete", body_type: "dynamic", min_xyz: [5.2, 0.32, 1.5], max_xyz: [5.45, 0.56, 5.45], color: "#dc2626", op: "solid", sheet: "C-103", code_ref: "IFC4" },
  ],
  electrical: [
    { id: "EL_SLAB", name: "Room Floor Slab", shape: "box", discipline: "electrical", category: "slab", material_type: "concrete", body_type: "static", min_xyz: [-0.5, 0, -0.5], max_xyz: [11.5, 0.2, 7.0], color: "#334155", op: "solid", sheet: "E-101", code_ref: "NEC 110.26" },
    { id: "EL_WALL", name: "2-Hr Masonry Wall", shape: "box", discipline: "electrical", category: "wall", material_type: "concrete", body_type: "static", min_xyz: [-0.5, 0.2, -0.5], max_xyz: [11.5, 3.8, -0.25], color: "#64748b", op: "solid", sheet: "E-101", code_ref: "IBC" },
    { id: "MSB_1", name: "Switchboard MSB-1", shape: "box", discipline: "electrical", category: "panel", material_type: "steel", body_type: "dynamic", min_xyz: [1.2, 0.2, 0.1], max_xyz: [2.3, 2.5, 1.1], color: "#dc2626", op: "solid", sheet: "E-301", code_ref: "NEC 210.19" },
    { id: "MSB_2", name: "Switchboard MSB-2", shape: "box", discipline: "electrical", category: "panel", material_type: "steel", body_type: "dynamic", min_xyz: [2.4, 0.2, 0.1], max_xyz: [3.5, 2.5, 1.1], color: "#dc2626", op: "solid", sheet: "E-301", code_ref: "NEC 210.19" },
    { id: "MSB_3", name: "Switchboard MSB-3", shape: "box", discipline: "electrical", category: "panel", material_type: "steel", body_type: "dynamic", min_xyz: [3.6, 0.2, 0.1], max_xyz: [4.7, 2.5, 1.1], color: "#dc2626", op: "solid", sheet: "E-301", code_ref: "NEC 210.19" },
    { id: "XFMR_1", name: "1500 kVA Transformer", shape: "box", discipline: "electrical", category: "transformer", material_type: "copper", body_type: "dynamic", min_xyz: [7.6, 0.2, 0.1], max_xyz: [9.4, 2.1, 1.5], color: "#64748b", op: "solid", sheet: "E-302", code_ref: "NEC 450" },
    { id: "FEEDER_BUS", name: "32-Feeder Busway", shape: "box", discipline: "electrical", category: "busway", material_type: "copper", body_type: "static", min_xyz: [1.5, 2.65, 0.45], max_xyz: [8.8, 2.85, 0.75], color: "#eab308", op: "solid", sheet: "E-303", code_ref: "NEC 215.2" },
  ],
};

function hexToRgbTuple(hex) {
  const clean = (hex || "#64748b").replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return `(${r.toFixed(2)}, ${g.toFixed(2)}, ${b.toFixed(2)})`;
}

function sanitizeVarName(id, idx) {
  const s = String(id || `part_${idx}`).replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase();
  return /^[a-z]/.test(s) ? s : `p_${s}`;
}

/**
 * Convert interactive Three.js Y-up Blender BMesh objects & modifiers
 * into clean Z-up Sculta-Pipe DSL code (`three_y -> sculta_z`, `three_z -> -sculta_y`).
 */
export function objectsToScultaPipe(objects, title = "Interactive Sandbox Scene") {
  const lines = [`# ${title} (Auto-synced from Blender BMesh -> Sculta-Pipe Z-up)`];
  const solids = (objects || []).filter((o) => o.op !== "cut");
  const cutters = (objects || []).filter((o) => o.op === "cut");

  const buildPrimExpr = (o) => {
    const [minX, minY, minZ] = o.min_xyz;
    const [maxX, maxY, maxZ] = o.max_xyz;
    const sx = Math.max(0.05, maxX - minX);
    const sy = Math.max(0.05, maxY - minY);
    const sz = Math.max(0.05, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const mods = o.modifiers || {};

    const scX = cx.toFixed(3);
    const scY = (-cz).toFixed(3);
    const scZ = cy.toFixed(3);

    let expr;
    if (o.shape === "sphere") {
      const r = (Math.max(sx, sy, sz) * 0.5).toFixed(3);
      expr = `sphere(${r}, at=(${scX}, ${scY}, ${scZ}))`;
    } else if (o.shape === "gear" || o.category === "gear") {
      const teeth = Math.max(8, Math.round(mods.gearTeeth || 18));
      const m = (Math.max(sx, sz) / (teeth + 2)).toFixed(4);
      expr = `gear(${teeth}, module=${m}, h=${sy.toFixed(3)}, bore=${(Math.max(sx, sz) * 0.14).toFixed(3)}) | move(${scX}, ${scY}, ${scZ})`;
    } else if (o.shape === "spring") {
      const rOuter = (Math.max(sx, sz) * 0.42).toFixed(3);
      const rWire = Math.max(0.025, Math.max(sx, sz) * 0.06).toFixed(3);
      const pitch = (sy / 5.5).toFixed(3);
      expr = `thread(${rOuter}, ${rWire}, ${pitch}, 5) | move(${scX}, ${scY}, ${(minY).toFixed(3)})`;
    } else if (o.shape === "cooling_tower") {
      const r = Math.max(sx, sz) * 0.5;
      expr = `loft([(0.0, [(${r.toFixed(2)},0),(0,${r.toFixed(2)}),(-${r.toFixed(2)},0),(0,-${r.toFixed(2)})]), (${(sy * 0.7).toFixed(2)}, [(${(r * 0.65).toFixed(2)},0),(0,${(r * 0.65).toFixed(2)}),(-${(r * 0.65).toFixed(2)},0),(0,-${(r * 0.65).toFixed(2)})]), (${sy.toFixed(2)}, [(${(r * 0.85).toFixed(2)},0),(0,${(r * 0.85).toFixed(2)}),(-${(r * 0.85).toFixed(2)},0),(0,-${(r * 0.85).toFixed(2)})])]) | shell(0.08) | move(${scX}, ${scY}, ${minY.toFixed(3)})`;
    } else if (o.shape === "cone") {
      const r = (Math.max(sx, sz) * 0.5).toFixed(3);
      expr = `cone(${r}, 0.02, ${sy.toFixed(3)}, at=(${scX}, ${scY}, ${scZ}))`;
    } else if (o.shape === "torus") {
      const majorR = Math.max(0.12, Math.max(sx, sz) * 0.36).toFixed(3);
      const minorR = Math.max(0.04, Math.min(sx, sy, sz) * 0.18).toFixed(3);
      expr = `torus(${majorR}, ${minorR}) | move(${scX}, ${scY}, ${scZ})`;
    } else if (o.shape === "cylinder" || o.category === "sprinkler") {
      const r = (Math.max(sx, sz) * 0.5).toFixed(3);
      expr = `cyl(${r}, ${sy.toFixed(3)}, segs=24, at=(${scX}, ${scY}, ${scZ}))`;
    } else if (o.shape === "pipe" || o.category === "chw_pipe") {
      const ro = Math.max(0.04, Math.min(sy, sz) * 0.5);
      const ri = Math.max(0.02, ro * 0.75);
      expr = `pipe(${ro.toFixed(3)}, ${ri.toFixed(3)}, ${sx.toFixed(3)}) | rot(0, 90, 0) | move(${scX}, ${scY}, ${scZ})`;
    } else {
      expr = `box(${sx.toFixed(3)}, ${sz.toFixed(3)}, ${sy.toFixed(3)}, at=(${scX}, ${scY}, ${scZ}))`;
      if (Number(mods.bevel || 0) >= 0.02) {
        const bw = Math.min(Number(mods.bevel), sx * 0.2, sy * 0.2, sz * 0.2).toFixed(3);
        expr += ` | bevel(vertical, ${bw}, segs=2)`;
      }
    }

    if (Math.abs(Number(mods.taper || 0)) > 0.05) {
      expr += ` | deform("taper", amount=${Number(mods.taper).toFixed(2)})`;
    }
    if (Math.abs(Number(mods.twistDeg || 0)) > 2) {
      expr += ` | deform("twist", angle=${Number(mods.twistDeg).toFixed(0)})`;
    }
    return expr;
  };

  const solidNames = [];
  const usedNames = new Set();
  for (let i = 0; i < solids.length; i++) {
    const obj = solids[i];
    let vname = sanitizeVarName(obj.id || obj.name, i);
    while (usedNames.has(vname)) vname = `${vname}_${i}`;
    usedNames.add(vname);
    solidNames.push(vname);
    let expr = buildPrimExpr(obj);
    for (const c of cutters) {
      expr += `\n  | cut(${buildPrimExpr(c)})`;
    }
    const rgb = hexToRgbTuple(obj.color || "#64748b");
    const matName = sanitizeVarName(obj.material_type || obj.category || "material", i);
    expr += `\n  | mat("${matName}", color=${rgb}, metallic=0.55, roughness=0.32)`;
    lines.push(`${vname} = ${expr}`);
  }

  if (solidNames.length >= 2) {
    lines.push(`clearance(${solidNames[0]}, ${solidNames[solidNames.length - 1]})`);
  }
  return lines.join("\n");
}
