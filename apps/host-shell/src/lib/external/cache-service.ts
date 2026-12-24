import { Redis } from "@upstash/redis";
import { getServerEnv } from "../env";

interface MemoryCacheEntry {
  value: unknown;
  expiresAt: number;
}

const globalForCache = globalThis as unknown as {
  __coreforgeTtlCache?: Map<string, MemoryCacheEntry>;
  __coreforgeRedisClient?: Redis | null;
};

function getMemoryCache(): Map<string, MemoryCacheEntry> {
  if (!globalForCache.__coreforgeTtlCache) {
    globalForCache.__coreforgeTtlCache = new Map();
  }
  return globalForCache.__coreforgeTtlCache;
}

function getRedisClient(): Redis | null {
  if (globalForCache.__coreforgeRedisClient !== undefined) {
    return globalForCache.__coreforgeRedisClient;
  }
  const { upstashRedis } = getServerEnv();
  if (upstashRedis.restUrl && upstashRedis.restToken) {
    globalForCache.__coreforgeRedisClient = new Redis({
      url: upstashRedis.restUrl,
      token: upstashRedis.restToken,
    });
  } else {
    globalForCache.__coreforgeRedisClient = null;
  }
  return globalForCache.__coreforgeRedisClient;
}

export function getCacheBackendName(): "upstash-redis" | "memory-l1" {
  return getRedisClient() ? "upstash-redis" : "memory-l1";
}

export async function getCached<T>(key: string): Promise<T | null> {
  const mem = getMemoryCache();
  const localHit = mem.get(key);
  if (localHit) {
    if (Date.now() < localHit.expiresAt) {
      return localHit.value as T;
    }
    mem.delete(key);
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      const remoteVal = await redis.get<T>(key);
      if (remoteVal !== null && remoteVal !== undefined) {
        mem.set(key, { value: remoteVal, expiresAt: Date.now() + 5 * 60 * 1000 });
        return remoteVal;
      }
    } catch {
      // Fall through to live fetch on Redis transient error
    }
  }

  return null;
}

export async function setCached<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<void> {
  const mem = getMemoryCache();
  mem.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(key, value, { ex: ttlSeconds });
    } catch {
      // Keep L1 cache even if L2 Redis write fails
    }
  }
}

export async function getOrFetchCached<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cacheHit: boolean }> {
  const cached = await getCached<T>(key);
  if (cached !== null) {
    return { data: cached, cacheHit: true };
  }
  const data = await fetcher();
  await setCached(key, data, ttlSeconds);
  return { data, cacheHit: false };
}
