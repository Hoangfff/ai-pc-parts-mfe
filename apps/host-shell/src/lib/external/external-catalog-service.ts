import {
  CATEGORIES_SEED,
  PRODUCTS_SEED,
  SUBCATEGORIES_SEED,
  type CatalogProduct,
  type CategorySummary,
  type PrebuiltPc,
  type SourceHealthEntry,
  type SourcesHealthReport,
  type SubCategory,
} from "@repo/core-shared";
import { getConfiguredProviders } from "../env";
import { getCacheBackendName } from "./cache-service";
import {
  fetchCategoryFromRemoteDataset,
  pingRemoteDataset,
} from "./pc-part-dataset-adapter";
import { fetchExternalPrebuiltPcs } from "./retail-prebuilt-adapter";
import { pingVantaSpec, searchVantaSpecProducts } from "./vantaspec-adapter";

const ALL_CATEGORY_IDS = CATEGORIES_SEED.map((c) => c.id);

function tagSeedBackup(products: CatalogProduct[]): CatalogProduct[] {
  return products.map((p) => ({ ...p, source: "seed-backup" }));
}

function filterProductsList(
  products: CatalogProduct[],
  filters: {
    category?: string;
    sub?: string;
    q?: string;
    limit?: number;
    sort?: "price-asc" | "price-desc";
  }
): CatalogProduct[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  const filtered = products.filter((product) => {
    if (filters.category && product.categoryId !== filters.category) return false;
    if (filters.sub && product.subcategoryId !== filters.sub) return false;
    if (query) {
      const haystack = [
        product.title,
        product.brand,
        product.modelNumber,
        product.socket ?? "",
        ...product.specs,
        ...product.varieties.map((v) => `${v.label} ${v.modelNumber}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  if (filters.sort === "price-asc") {
    filtered.sort((a, b) => a.price - b.price);
  } else if (filters.sort === "price-desc") {
    filtered.sort((a, b) => b.price - a.price);
  }

  if (typeof filters.limit === "number" && filters.limit > 0) {
    return filtered.slice(0, filters.limit);
  }
  return filtered;
}

export function getExternalCategories(): CategorySummary[] {
  return CATEGORIES_SEED;
}

export function getExternalSubcategories(categoryId: string): SubCategory[] {
  return SUBCATEGORIES_SEED.filter((sub) => sub.categoryId === categoryId);
}

export async function searchExternalProducts(filters: {
  category?: string;
  sub?: string;
  q?: string;
  limit?: number;
  sort?: "price-asc" | "price-desc";
}): Promise<{ products: CatalogProduct[]; usedBackup: boolean }> {
  const targetCategories = filters.category ? [filters.category] : ALL_CATEGORY_IDS;

  try {
    const [datasetChunks, vantaResults] = await Promise.all([
      Promise.all(
        targetCategories.map((catId) =>
          fetchCategoryFromRemoteDataset(catId).catch(() => [] as CatalogProduct[])
        )
      ),
      filters.q ? searchVantaSpecProducts(filters.q, 8) : Promise.resolve([] as CatalogProduct[]),
    ]);

    const combinedExternal = [...vantaResults, ...datasetChunks.flat()];

    if (combinedExternal.length > 0) {
      const matched = filterProductsList(combinedExternal, filters);
      // If a specific subcategory had 0 items in external pool, supplement gracefully with seed-backup
      if (matched.length > 0 || filters.q) {
        return { products: matched, usedBackup: false };
      }
    }
  } catch {
    // Fall through to emergency seed backup below
  }

  // Emergency Fallback: seed-catalog.ts (only used when external sources fail or return empty)
  const backupProducts = filterProductsList(tagSeedBackup(PRODUCTS_SEED), filters);
  return { products: backupProducts, usedBackup: true };
}

export async function getExternalProductById(
  productId: string
): Promise<CatalogProduct | undefined> {
  // Fast check if it's an external dataset product ID: ext-<categoryId>-...
  const extMatch = productId.match(/^ext-([a-z-]+?)-/);
  if (extMatch) {
    for (const catId of ALL_CATEGORY_IDS) {
      if (productId.startsWith(`ext-${catId}-`)) {
        try {
          const items = await fetchCategoryFromRemoteDataset(catId);
          const found = items.find((p) => p.id === productId);
          if (found) return found;
        } catch {
          // continue
        }
      }
    }
  }

  // Search across all external categories
  try {
    const chunks = await Promise.all(
      ALL_CATEGORY_IDS.map((catId) =>
        fetchCategoryFromRemoteDataset(catId).catch(() => [] as CatalogProduct[])
      )
    );
    const foundExternal = chunks.flat().find((p) => p.id === productId);
    if (foundExternal) return foundExternal;
  } catch {
    // fall through
  }

  // Emergency backup lookup
  const seedHit = PRODUCTS_SEED.find((p) => p.id === productId);
  return seedHit ? { ...seedHit, source: "seed-backup" } : undefined;
}

export async function getExternalPrebuilts(filters?: {
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  useCase?: PrebuiltPc["useCase"];
}): Promise<PrebuiltPc[]> {
  try {
    return await fetchExternalPrebuiltPcs(filters);
  } catch {
    return [];
  }
}

export async function checkExternalSourcesHealth(
  persistenceBackend: "supabase-postgres" | "ephemeral-memory"
): Promise<SourcesHealthReport> {
  const configured = getConfiguredProviders();
  const [datasetPing, vantaPing] = await Promise.all([
    pingRemoteDataset(),
    pingVantaSpec(),
  ]);

  const sources: SourceHealthEntry[] = [
    {
      name: "pc-part-dataset (GitHub Raw CDN)",
      status: datasetPing.ok ? "ok" : "error",
      latencyMs: datasetPing.latencyMs,
      detail: datasetPing.detail,
    },
    {
      name: "VantaSpec Hardware API",
      status: vantaPing.ok ? "ok" : "degraded",
      latencyMs: vantaPing.latencyMs,
      detail: vantaPing.detail,
    },
    {
      name: "Best Buy Developer API",
      status: configured.bestbuyApi ? "ok" : "unconfigured",
      detail: configured.bestbuyApi
        ? "BESTBUY_API_KEY configured"
        : "Optional key not set (using fallback chain)",
    },
    {
      name: "SerpApi Google Shopping",
      status: configured.serpapiShopping ? "ok" : "unconfigured",
      detail: configured.serpapiShopping
        ? "SERPAPI_API_KEY configured"
        : "Optional key not set (using fallback chain)",
    },
    {
      name: "Supabase PostgreSQL",
      status: configured.supabaseCloudDb ? "ok" : "unconfigured",
      detail: configured.supabaseCloudDb
        ? "Connected via SUPABASE_URL + service role key"
        : "Not configured yet (running ephemeral RAM fallback, zero local files)",
    },
    {
      name: "Upstash Redis Cache",
      status: configured.upstashRedisCache ? "ok" : "unconfigured",
      detail: configured.upstashRedisCache
        ? "L2 Upstash Redis enabled"
        : "Not configured yet (running L1 in-memory TTL cache)",
    },
    {
      name: "Google Gemini AI (Celeste Agent)",
      status: configured.googleAiStudio ? "ok" : "unconfigured",
      detail: configured.googleAiStudio
        ? "GOOGLE_GENERATIVE_AI_API_KEY configured (ready for /api/agent/chat)"
        : "Not configured yet — set GOOGLE_GENERATIVE_AI_API_KEY in .env.local",
    },
    {
      name: "Tavily Live Benchmark Search",
      status: configured.tavilySearch ? "ok" : "unconfigured",
      detail: configured.tavilySearch
        ? "TAVILY_API_KEY configured (live FPS & review citations enabled)"
        : "Optional key not set (comparisons fall back to catalog HardwareSpecs)",
    },
    {
      name: "Emergency Seed Backup",
      status: "ok",
      detail: "Standby fallback ready (seed-catalog.ts)",
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    cacheBackend: getCacheBackendName(),
    persistenceBackend,
    sources,
  };
}
