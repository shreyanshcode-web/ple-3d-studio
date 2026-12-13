/**
 * In-between Redis API Cache Middleware for Vercel Serverless Functions.
 * Supports Upstash Redis / Vercel KV REST API (`UPSTASH_REDIS_REST_URL` or `KV_REST_API_URL`)
 * with deterministic SHA-256 keyed bounded TTL-LRU fallback when running without external Redis.
 */

import { createHash } from "node:crypto";

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
}

export function sha256Hex(input) {
  return createHash("sha256").update(String(input || ""), "utf8").digest("hex");
}

class RedisAPICacheMiddleware {
  constructor(maxEntries = 256) {
    this.maxEntries = maxEntries;
    this.memoryLru = new Map();
    this.stats = {
      api_hits: 0,
      api_misses: 0,
      redis_hits: 0,
      memory_hits: 0,
      per_model: {},
    };
  }

  _redisConfig() {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
    if (!url || !token) return null;
    return { url: url.replace(/\/+$/, ""), token };
  }

  _recordStat(modelApi, hit, backend) {
    const model = modelApi || "global";
    if (hit) {
      this.stats.api_hits += 1;
      if (backend === "upstash-redis") this.stats.redis_hits += 1;
      else this.stats.memory_hits += 1;
    } else {
      this.stats.api_misses += 1;
    }
    if (!this.stats.per_model[model]) {
      this.stats.per_model[model] = { hits: 0, misses: 0 };
    }
    if (hit) this.stats.per_model[model].hits += 1;
    else this.stats.per_model[model].misses += 1;
  }

  _memGet(key) {
    const entry = this.memoryLru.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.memoryLru.delete(key);
      return null;
    }
    this.memoryLru.delete(key);
    this.memoryLru.set(key, entry);
    return entry.value;
  }

  _memSet(key, value, ttlSec) {
    if (this.memoryLru.size >= this.maxEntries) {
      const oldestKey = this.memoryLru.keys().next().value;
      if (oldestKey !== undefined) this.memoryLru.delete(oldestKey);
    }
    this.memoryLru.set(key, {
      value,
      expiresAt: ttlSec ? Date.now() + ttlSec * 1000 : null,
    });
  }

  async _upstashGet(cfg, key) {
    try {
      const resp = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${cfg.token}` },
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || data.result === null || data.result === undefined) return null;
      return typeof data.result === "string" ? JSON.parse(data.result) : data.result;
    } catch {
      return null;
    }
  }

  async _upstashSet(cfg, key, value, ttlSec) {
    try {
      const raw = JSON.stringify(value);
      await fetch(`${cfg.url}/set/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: ttlSec ? JSON.stringify({ value: raw, ex: ttlSec }) : JSON.stringify(raw),
      });
    } catch {
      // Non-fatal fallback to warm memory LRU
    }
  }

  async executeCached({
    route,
    modelApi = "gemini-4-hydrogen",
    payload,
    ttlSec = 1800,
    bypassCache = false,
    computeFn,
  }) {
    const cleanModel = String(modelApi || "global").trim();
    const digest = sha256Hex(stableStringify({ route, modelApi: cleanModel, payload }));
    const key = `ple:api:${route}:${cleanModel}:${digest}`;
    const redisCfg = this._redisConfig();
    const activeBackend = redisCfg ? "upstash-redis" : "memory-lru";

    if (!bypassCache) {
      if (redisCfg) {
        const remote = await this._upstashGet(redisCfg, key);
        if (remote && typeof remote === "object") {
          this._memSet(key, remote, ttlSec);
          this._recordStat(cleanModel, true, "upstash-redis");
          return {
            value: remote,
            meta: {
              hit: true,
              layer: "redis_l1",
              backend: "upstash-redis",
              model_api: cleanModel,
              cache_key: digest.slice(0, 16),
              ttl_sec: ttlSec,
            },
          };
        }
      }

      const local = this._memGet(key);
      if (local && typeof local === "object") {
        this._recordStat(cleanModel, true, "memory-lru");
        return {
          value: local,
          meta: {
            hit: true,
            layer: "redis_l1_warm",
            backend: activeBackend,
            model_api: cleanModel,
            cache_key: digest.slice(0, 16),
            ttl_sec: ttlSec,
          },
        };
      }
    }

    const result = await computeFn();
    this._recordStat(cleanModel, false, activeBackend);

    const cacheable = result && typeof result === "object" && result.ok !== false && !result.error;
    if (cacheable && !bypassCache) {
      this._memSet(key, result, ttlSec);
      if (redisCfg) {
        await this._upstashSet(redisCfg, key, result, ttlSec);
      }
    }

    return {
      value: result,
      meta: {
        hit: false,
        layer: "compute",
        backend: activeBackend,
        model_api: cleanModel,
        cache_key: digest.slice(0, 16),
        ttl_sec: ttlSec,
      },
    };
  }

  statsSnapshot() {
    const total = this.stats.api_hits + this.stats.api_misses;
    return {
      redis_active: Boolean(this._redisConfig()),
      backend: this._redisConfig() ? "upstash-redis" : "memory-lru",
      api_hits: this.stats.api_hits,
      api_misses: this.stats.api_misses,
      redis_hits: this.stats.redis_hits,
      memory_hits: this.stats.memory_hits,
      hit_rate: Number((total > 0 ? this.stats.api_hits / total : 0).toFixed(4)),
      entries: this.memoryLru.size,
      per_model: { ...this.stats.per_model },
    };
  }
}

export const sharedRedisApiCache = new RedisAPICacheMiddleware(256);
