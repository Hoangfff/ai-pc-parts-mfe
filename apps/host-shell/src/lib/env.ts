/**
 * Centralized server-side environment loader and capability flags for host-shell.
 * Never import this module from Client Components ("use client").
 */

function readOptionalEnv(key: string): string | undefined {
  const raw = process.env[key];
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readEnvWithDefault(key: string, fallback: string): string {
  return readOptionalEnv(key) ?? fallback;
}

export interface ServerEnvConfig {
  zones: {
    shoppingUrl: string;
    checkoutUrl: string;
    profileUrl: string;
    builderUrl: string;
  };
  supabase: {
    url?: string;
    serviceRoleKey?: string;
  };
  upstashRedis: {
    restUrl?: string;
    restToken?: string;
  };
  externalData: {
    vantaspecApiKey?: string;
    bestbuyApiKey?: string;
    serpapiApiKey?: string;
  };
  ai: {
    googleApiKey?: string;
    vertexExpressApiKey?: string;
    defaultModel: string;
    deepModel: string;
    tavilyApiKey?: string;
    openrouterApiKey?: string;
  };
}

export interface ConfiguredProvidersStatus {
  supabaseCloudDb: boolean;
  upstashRedisCache: boolean;
  vantaspecApiKey: boolean;
  bestbuyApi: boolean;
  serpapiShopping: boolean;
  googleAiStudio: boolean;
  vertexExpress: boolean;
  tavilySearch: boolean;
  openrouterFallback: boolean;
}

export function getServerEnv(): ServerEnvConfig {
  return {
    zones: {
      shoppingUrl: readEnvWithDefault("SHOPPING_URL", "http://localhost:3001"),
      checkoutUrl: readEnvWithDefault("CHECKOUT_URL", "http://localhost:3002"),
      profileUrl: readEnvWithDefault("PROFILE_URL", "http://localhost:3003"),
      builderUrl: readEnvWithDefault("BUILDER_URL", "http://localhost:3004"),
    },
    supabase: {
      url: readOptionalEnv("SUPABASE_URL"),
      serviceRoleKey: readOptionalEnv("SUPABASE_SERVICE_ROLE_KEY"),
    },
    upstashRedis: {
      restUrl: readOptionalEnv("UPSTASH_REDIS_REST_URL"),
      restToken: readOptionalEnv("UPSTASH_REDIS_REST_TOKEN"),
    },
    externalData: {
      vantaspecApiKey: readOptionalEnv("VANTASPEC_API_KEY"),
      bestbuyApiKey: readOptionalEnv("BESTBUY_API_KEY"),
      serpapiApiKey: readOptionalEnv("SERPAPI_API_KEY"),
    },
    ai: {
      googleApiKey: readOptionalEnv("GOOGLE_GENERATIVE_AI_API_KEY"),
      vertexExpressApiKey: readOptionalEnv("VERTEX_EXPRESS_API_KEY"),
      defaultModel: readEnvWithDefault("AI_DEFAULT_MODEL", "gemini-3.5-flash-lite"),
      deepModel: readEnvWithDefault("AI_DEEP_MODEL", "gemini-4-hydrogen"),
      tavilyApiKey: readOptionalEnv("TAVILY_API_KEY"),
      openrouterApiKey: readOptionalEnv("OPENROUTER_API_KEY"),
    },
  };
}

export function getConfiguredProviders(): ConfiguredProvidersStatus {
  const env = getServerEnv();
  return {
    supabaseCloudDb: Boolean(env.supabase.url && env.supabase.serviceRoleKey),
    upstashRedisCache: Boolean(env.upstashRedis.restUrl && env.upstashRedis.restToken),
    vantaspecApiKey: Boolean(env.externalData.vantaspecApiKey),
    bestbuyApi: Boolean(env.externalData.bestbuyApiKey),
    serpapiShopping: Boolean(env.externalData.serpapiApiKey),
    googleAiStudio: Boolean(env.ai.googleApiKey),
    vertexExpress: Boolean(env.ai.vertexExpressApiKey),
    tavilySearch: Boolean(env.ai.tavilyApiKey),
    openrouterFallback: Boolean(env.ai.openrouterApiKey),
  };
}
