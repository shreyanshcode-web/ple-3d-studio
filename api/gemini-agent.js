/**
 * Vercel Fluid Compute Node.js Serverless Function for Autonomous Gemini 3D Engineering Agent
 * protected by In-Between Redis API Cache Middleware (`api/_redisCache.js`)
 * and Per-Model Graph + 128-D Vector Database Storage (`src/sim3d/modelMemoryStore.js`).
 */

import { ALLOWED_GEMINI_MODELS, runGeminiAutonomousAgent } from "../src/sim3d/geminiAgentEngine.js";
import {
  KAGGLE_RL_CHECKPOINT_META,
  computeCadRlRewardJS,
  parseCadFileClient,
  runGrpoOptimizationJS,
} from "../src/sim3d/cadUnderstanding.js";
import { sharedModelMemoryStore } from "../src/sim3d/modelMemoryStore.js";
import { sharedRedisApiCache } from "./_redisCache.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Gemini-Api-Key, X-PLE-Token",
  "Access-Control-Expose-Headers": "X-PLE-Cache, X-PLE-Cache-Layer, X-PLE-Cache-Backend, X-PLE-Model",
};

function jsonWithHeaders(body, { status = 200, extraHeaders = {} } = {}) {
  return Response.json(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function cacheHeadersFromMeta(meta, modelApi) {
  return {
    "X-PLE-Cache": meta?.hit ? "HIT" : "MISS",
    "X-PLE-Cache-Layer": String(meta?.layer || "compute"),
    "X-PLE-Cache-Backend": String(meta?.backend || "memory-lru"),
    "X-PLE-Model": String(meta?.model_api || modelApi || "gemini-4-hydrogen"),
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request) {
  try {
    const reqUrl = new URL(request.url, "http://localhost");
    const body = await request.json();
    const action = String(reqUrl.searchParams.get("action") || body?.action || "run_agent").trim();
    const bypassCache = Boolean(body?.bypass_cache);

    const requestedModel = String(body?.model || body?.model_api || "gemini-4-hydrogen").trim();
    const model = ALLOWED_GEMINI_MODELS.has(requestedModel) ? requestedModel : requestedModel || "gemini-4-hydrogen";

    // Route 1: Per-model Vector + Graph Semantic Search cached in Redis
    if (action === "vector_search") {
      const query = String(body?.query || "").trim();
      const filterModel = body?.model_api ? String(body.model_api).trim() : null;
      const topK = Math.min(20, Math.max(1, Number(body?.top_k) || 6));

      const { value, meta } = await sharedRedisApiCache.executeCached({
        route: "vector_search",
        modelApi: filterModel || "all",
        payload: { query, model_api: filterModel || "", discipline: body?.discipline || "", top_k: topK },
        ttlSec: 900,
        bypassCache,
        computeFn: async () =>
          sharedModelMemoryStore.search({
            query,
            modelApi: filterModel,
            discipline: body?.discipline || null,
            topK,
          }),
      });

      return jsonWithHeaders(
        {
          ok: true,
          ...value,
          _cache: meta,
          redis_api_cache: sharedRedisApiCache.statsSnapshot(),
          models_memory: sharedModelMemoryStore.modelStatistics(),
        },
        { extraHeaders: cacheHeadersFromMeta(meta, filterModel || "all") }
      );
    }

    // Route 2: Direct Vector + Graph episode ingestion per model
    if (action === "vector_ingest") {
      const text = String(body?.text || body?.prompt || "").trim();
      if (!text) {
        return jsonWithHeaders({ ok: false, error: "text or prompt is required" }, { status: 400 });
      }
      const res = sharedModelMemoryStore.ingestRun({
        modelApi: model,
        prompt: text,
        summary: String(body?.summary || text),
        discipline: String(body?.discipline || "mechanical"),
        environment: String(body?.environment || "earth"),
        addedObjects: Array.isArray(body?.added_objects) ? body.added_objects : [],
        sourceRef: String(body?.source_ref || "api-vector-ingest"),
      });
      return jsonWithHeaders({
        ok: true,
        ...res,
        models_memory: sharedModelMemoryStore.modelStatistics(),
      });
    }

    // Route 2B: Multi-format CAD parsing & GRPO RL recommendation cached in Redis
    if (action === "cad_understand") {
      const filename = String(body?.filename || "model.ifc");
      const content = String(body?.content || "");
      const envName = String(body?.environment || "earth");
      const { value, meta } = await sharedRedisApiCache.executeCached({
        route: "cad_understand",
        modelApi: model,
        payload: { filename, head: content.slice(0, 400), len: content.length, environment: envName },
        ttlSec: 1800,
        bypassCache,
        computeFn: async () => {
          const parsed = parseCadFileClient({ filename, text: content });
          const rlOpt = runGrpoOptimizationJS(parsed.bim_elements || [], {
            environment: envName,
            prompt: String(body?.prompt || filename),
          });
          sharedModelMemoryStore.ingestRun({
            modelApi: model,
            prompt: `CAD Upload: ${filename} (${parsed.format})`,
            summary: `Parsed ${parsed.bim_elements?.length || 0} BIM elements, best RL action=${rlOpt.recommended_action}`,
            discipline: parsed.bim_elements?.[0]?.discipline || "structural",
            environment: envName,
            addedObjects: parsed.bim_elements || [],
            sourceRef: filename,
          });
          return { ok: true, parsed, bim_elements: parsed.bim_elements || [], rl_recommendation: rlOpt };
        },
      });
      return jsonWithHeaders(
        {
          ...value,
          _cache: meta,
          redis_api_cache: sharedRedisApiCache.statsSnapshot(),
          models_memory: sharedModelMemoryStore.modelStatistics(),
        },
        { extraHeaders: cacheHeadersFromMeta(meta, model) }
      );
    }

    // Route 2C: GRPO Reinforcement Learning CAD optimization
    if (action === "rl_optimize") {
      const elements = Array.isArray(body?.elements) ? body.elements : [];
      const envName = String(body?.environment || "earth");
      const promptText = String(body?.prompt || "");
      const { value, meta } = await sharedRedisApiCache.executeCached({
        route: "rl_optimize",
        modelApi: model,
        payload: { elements, environment: envName, prompt: promptText },
        ttlSec: 1800,
        bypassCache,
        computeFn: async () => runGrpoOptimizationJS(elements, { environment: envName, prompt: promptText }),
      });
      return jsonWithHeaders(
        {
          ...value,
          _cache: meta,
          redis_api_cache: sharedRedisApiCache.statsSnapshot(),
          models_memory: sharedModelMemoryStore.modelStatistics(),
        },
        { extraHeaders: cacheHeadersFromMeta(meta, model) }
      );
    }

    // Route 3: Autonomous Gemini 3D Engineering Agent (default POST) wrapped in Redis API Cache
    const prompt = String(body?.prompt || "").trim();
    if (!prompt) {
      return jsonWithHeaders({ ok: false, error: "prompt is required" }, { status: 400 });
    }

    const headerKey = request.headers.get("x-gemini-api-key") || "";
    const serverKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
    const apiKey = String(headerKey || serverKey).trim();
    const safeModel = ALLOWED_GEMINI_MODELS.has(requestedModel) ? requestedModel : "gemini-4-hydrogen";

    const discipline = String(body?.discipline || "mechanical");
    const mode = String(body?.mode || "append");
    const environment = String(body?.environment || "earth");
    const solverProfile = String(body?.solver_profile || "unreal_chaos");
    const objects = Array.isArray(body?.objects) ? body.objects : [];
    const envOverrides = body?.env_overrides || null;

    const { value: cachedResult, meta } = await sharedRedisApiCache.executeCached({
      route: "gemini_agent",
      modelApi: safeModel,
      payload: {
        prompt,
        discipline,
        mode,
        environment,
        solver_profile: solverProfile,
        objects,
        env_overrides: envOverrides,
        has_custom_key: Boolean(headerKey),
      },
      ttlSec: 1800,
      bypassCache,
      computeFn: async () => {
        const vectorRecall = sharedModelMemoryStore.search({
          query: prompt,
          modelApi: safeModel,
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
          model: safeModel,
          apiKey,
          maxTurns: Math.min(8, Math.max(2, Number(body?.max_turns) || 7)),
        });

        const vectorRecord = sharedModelMemoryStore.ingestRun({
          modelApi: safeModel,
          prompt,
          summary: ans.agent_message || "",
          discipline,
          environment: ans.environment || environment,
          addedObjects: ans.added_objects || [],
          physicsReport: ans.physics_report || null,
          clashReport: ans.clash_report || null,
          sourceRef: ans.used_llm ? "gemini-interactions-api" : (ans.model || "closed-loop-solver"),
        });

        const rlReward = computeCadRlRewardJS(ans.objects || [], {
          environment: ans.environment || environment,
          scultaCode: ans.sculta_code || "",
        });

        return {
          ...ans,
          rl_reward: rlReward,
          rl_policy: KAGGLE_RL_CHECKPOINT_META,
          vector_recall: vectorRecall.results,
          vector_indexed: vectorRecord,
        };
      },
    });

    return jsonWithHeaders(
      {
        ...cachedResult,
        server_key_configured: Boolean(serverKey),
        _cache: meta,
        redis_api_cache: sharedRedisApiCache.statsSnapshot(),
        models_memory: sharedModelMemoryStore.modelStatistics(),
      },
      { extraHeaders: cacheHeadersFromMeta(meta, safeModel) }
    );
  } catch (err) {
    return jsonWithHeaders(
      { ok: false, error: String(err?.message || err) },
      { status: 500 }
    );
  }
}

export async function GET() {
  const serverKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  return jsonWithHeaders({
    ok: true,
    service: "ple-3d-studio-gemini-agent",
    server_key_configured: serverKey,
    default_model: "gemini-4-hydrogen",
    redis_api_cache: sharedRedisApiCache.statsSnapshot(),
    models_memory: sharedModelMemoryStore.modelStatistics(),
    rl_policy: KAGGLE_RL_CHECKPOINT_META,
  });
}
