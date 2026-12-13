/**
 * Per-Model Graph Memory + 128-D Dense Vector Database Store (Browser & Node.js).
 * Partitions every agent run, created 3D geometry, and physics/clash audit by `model_api`
 * (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`, etc.).
 */

const TOKEN_RE = /[a-zA-Z0-9_.\-/]+/g;
const STORAGE_KEY = "ple_model_vector_memory_v1";

function fnv1a64(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return [h1, h2];
}

export function embedText128(text) {
  const vec = new Float32Array(128);
  const raw = String(text || "").toLowerCase().trim();
  if (!raw) return vec;

  const tokens = raw.match(TOKEN_RE) || [];
  const features = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const w = /\d/.test(tok) ? 1.6 : 1.0;
    features.push([`w:${tok}`, w]);
    if (i + 1 < tokens.length) {
      features.push([`bg:${tok}_${tokens[i + 1]}`, 1.25]);
    }
    if (tok.length >= 4) {
      for (let j = 0; j <= tok.length - 3; j++) {
        features.push([`c3:${tok.slice(j, j + 3)}`, 0.45]);
      }
    }
  }

  for (const [feat, w] of features) {
    const [h1, h2] = fnv1a64(feat);
    const idx = h1 & 127;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * w;
  }

  let normSq = 0;
  for (let i = 0; i < 128; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm > 1e-8) {
    for (let i = 0; i < 128; i++) vec[i] /= norm;
  }
  return vec;
}

function cosineSim(a, b) {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

export class ModelMemoryVectorStore {
  constructor() {
    this.vectors = [];
    this.graphEdges = [];
    this.maxVectors = 400;
    this._hydrateFromBrowser();
  }

  _hydrateFromBrowser() {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.vectors)) {
        this.vectors = parsed.vectors.slice(-this.maxVectors).map((v) => ({
          ...v,
          vector: embedText128(v.text || ""),
        }));
      }
      if (Array.isArray(parsed.graphEdges)) {
        this.graphEdges = parsed.graphEdges.slice(-this.maxVectors);
      }
    } catch {
      // Ignore storage quota / JSON errors
    }
  }

  _persistToBrowser() {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      const compactVectors = this.vectors.slice(-120).map((v) => ({
        vector_id: v.vector_id,
        content_hash: v.content_hash,
        model_api: v.model_api,
        discipline: v.discipline,
        source_ref: v.source_ref,
        text: v.text,
        metadata: v.metadata,
        created_at: v.created_at,
      }));
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ vectors: compactVectors, graphEdges: this.graphEdges.slice(-120) })
      );
    } catch {
      // Non-fatal
    }
  }

  ingestRun({
    modelApi = "gemini-4-hydrogen",
    prompt = "",
    summary = "",
    discipline = "mechanical",
    environment = "earth",
    addedObjects = [],
    physicsReport = null,
    clashReport = null,
    sourceRef = "gemini-agent",
  }) {
    const cleanModel = String(modelApi || "global").trim();
    const objNames = (addedObjects || []).map((o) => o.name || o.id).filter(Boolean);
    const fullText = [
      `Model: ${cleanModel}`,
      `Discipline: ${discipline} | Environment: ${environment}`,
      prompt ? `Mission: ${prompt}` : "",
      objNames.length ? `Objects: ${objNames.join(", ")}` : "",
      clashReport ? `ClashFree: ${clashReport.clash_free !== false} (hard=${clashReport.hard_clash_count || 0})` : "",
      physicsReport ? `MaxStressKPa: ${physicsReport.max_bearing_pressure_kpa || 0}` : "",
      summary ? `Outcome: ${summary}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const [h1, h2] = fnv1a64(`${cleanModel}|${fullText}`);
    const contentHash = `${h1.toString(16)}_${h2.toString(16)}`;
    const dup = this.vectors.find((v) => v.model_api === cleanModel && v.content_hash === contentHash);
    if (dup) {
      return { status: "duplicate_skipped", vector_id: dup.vector_id, model_api: cleanModel };
    }

    const vid = `vec_${cleanModel.replace(/[^a-z0-9]/gi, "_")}_${Date.now().toString(36)}_${h1.toString(16).slice(0, 4)}`;
    const nowIso = new Date().toISOString();
    const record = {
      vector_id: vid,
      content_hash: contentHash,
      model_api: cleanModel,
      discipline: String(discipline || "mechanical"),
      source_ref: sourceRef,
      text: fullText,
      vector: embedText128(fullText),
      metadata: {
        environment,
        objects_count: objNames.length,
        clash_free: clashReport ? clashReport.clash_free !== false : true,
        overall_pass: clashReport ? clashReport.clash_free !== false : true,
      },
      created_at: nowIso,
    };

    if (this.vectors.length >= this.maxVectors) this.vectors.shift();
    this.vectors.push(record);

    const edge = {
      id: `edge_${vid}`,
      source: `Model:${cleanModel}`,
      target: objNames[0] || `${discipline}:${sourceRef}`,
      relation: "HARNESSED_BY_MODEL",
      fact: `[${cleanModel}] (${discipline}/${environment}) -> ${objNames.slice(0, 4).join(", ") || summary.slice(0, 90)}`,
      model_api: cleanModel,
      discipline,
      active: true,
      created_at: nowIso,
    };
    if (this.graphEdges.length >= this.maxVectors) this.graphEdges.shift();
    this.graphEdges.push(edge);

    this._persistToBrowser();
    return {
      status: "indexed",
      vector_id: vid,
      model_api: cleanModel,
      edge_id: edge.id,
      dim: 128,
    };
  }

  search({ query, modelApi = null, discipline = null, topK = 6, minScore = 0.05 }) {
    const q = String(query || "").trim();
    const qVec = embedText128(q);
    const cleanModel = modelApi ? String(modelApi).trim() : null;

    const scored = [];
    for (const entry of this.vectors) {
      if (cleanModel && entry.model_api !== cleanModel) continue;
      if (discipline && entry.discipline !== discipline) continue;
      const score = cosineSim(qVec, entry.vector);
      if (score >= minScore) {
        scored.push({
          vector_id: entry.vector_id,
          model_api: entry.model_api,
          discipline: entry.discipline,
          source_ref: entry.source_ref,
          score: Number(score.toFixed(4)),
          text: entry.text,
          metadata: entry.metadata,
          created_at: entry.created_at,
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);

    const qLower = q.toLowerCase();
    const matchingEdges = this.graphEdges
      .filter((e) => {
        if (cleanModel && e.model_api !== cleanModel) return false;
        return !qLower || e.fact.toLowerCase().includes(qLower) || e.source.toLowerCase().includes(qLower);
      })
      .slice(-topK)
      .reverse();

    return {
      query: q,
      model_api: cleanModel || "all",
      embed_backend: "local-dense-128d",
      results: scored.slice(0, Math.max(1, topK)),
      graph_edges: matchingEdges,
      total_scanned: this.vectors.length,
    };
  }

  modelStatistics() {
    const models = {};
    for (const v of this.vectors) {
      if (!models[v.model_api]) {
        models[v.model_api] = {
          total_vectors: 0,
          graph_edges: 0,
          disciplines: {},
          last_updated: v.created_at,
        };
      }
      const m = models[v.model_api];
      m.total_vectors += 1;
      m.disciplines[v.discipline] = (m.disciplines[v.discipline] || 0) + 1;
      m.last_updated = v.created_at;
    }
    for (const e of this.graphEdges) {
      if (!models[e.model_api]) {
        models[e.model_api] = {
          total_vectors: 0,
          graph_edges: 0,
          disciplines: {},
          last_updated: e.created_at,
        };
      }
      models[e.model_api].graph_edges += 1;
    }
    return {
      total_vectors: this.vectors.length,
      total_graph_edges: this.graphEdges.length,
      dim: 128,
      models,
    };
  }
}

export const sharedModelMemoryStore = new ModelMemoryVectorStore();
