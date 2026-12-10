import * as THREE from "three";

const TYPE_COLORS = {
  DrawingSheet: 0x38bdf8,
  StructuralMember: 0x94a3b8,
  MEPElement: 0x22c55e,
  CodeClause: 0xa855f7,
  Parameter: 0xf59e0b,
  Deliverable: 0x3b82f6,
  EngineeringEntity: 0x64748b,
};

export class GraphMemoryScene {
  constructor(group) {
    this.group = group;
    this.pickables = [];
    this.nodePositions = new Map();
  }

  render(graphData) {
    this.clear();
    const nodes = graphData?.nodes || [];
    const edges = graphData?.edges || [];
    if (!nodes.length) return;

    const count = nodes.length;
    const radius = Math.max(3.4, Math.sqrt(count) * 1.45);
    const golden = Math.PI * (3 - Math.sqrt(5));

    nodes.forEach((n, i) => {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      const pos = new THREE.Vector3(
        Math.cos(theta) * r * radius + 5.2,
        y * radius * 0.65 + 2.4,
        Math.sin(theta) * r * radius + 2.8
      );
      this.nodePositions.set(n.id, pos);

      const size = Math.min(0.46, 0.19 + (n.degree || 1) * 0.045);
      const geo =
        n.entity_type === "CodeClause"
          ? new THREE.OctahedronGeometry(size)
          : new THREE.SphereGeometry(size, 22, 22);
      const color = TYPE_COLORS[n.entity_type] ?? 0x38bdf8;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.userData = { kind: "graph_node", payload: n };
      this.group.add(mesh);
      this.pickables.push(mesh);
    });

    for (const edge of edges) {
      const p1 = this.nodePositions.get(edge.source);
      const p2 = this.nodePositions.get(edge.target);
      if (!p1 || !p2) continue;

      const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const mat = new THREE.LineBasicMaterial({
        color: edge.active ? 0x22d3ee : 0xf59e0b,
        transparent: true,
        opacity: edge.active ? 0.85 : 0.48,
      });
      const line = new THREE.Line(geo, mat);
      line.userData = { kind: "graph_edge", payload: edge };
      this.group.add(line);
    }
  }

  animate(t) {
    this.group.rotation.y = Math.sin(t * 0.16) * 0.12;
  }

  clear() {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.pickables = [];
    this.nodePositions.clear();
  }
}
