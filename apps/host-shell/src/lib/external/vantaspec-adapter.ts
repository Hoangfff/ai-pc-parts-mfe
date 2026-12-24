import type { CatalogProduct } from "@repo/core-shared";
import { getServerEnv } from "../env";
import { getOrFetchCached } from "./cache-service";

const VANTASPEC_BASE = "https://vantaspec.com/api";
const VANTASPEC_TTL_SECONDS = 30 * 60; // 30 minutes

interface VantaSpecRawProduct {
  id?: string | number;
  slug?: string;
  name?: string;
  title?: string;
  brand?: string;
  category?: string;
  price?: number | string;
  lowest_price?: number | string;
  image?: string;
  image_url?: string;
  url?: string;
  specs?: Record<string, unknown>;
}

function mapVantaCategory(rawCat?: string): { categoryId: string; subcategoryId: string } {
  const lower = (rawCat ?? "").toLowerCase();
  if (lower.includes("cpu") || lower.includes("processor")) {
    return { categoryId: "cpus", subcategoryId: "amd-ryzen" };
  }
  if (lower.includes("gpu") || lower.includes("graphics") || lower.includes("video")) {
    return { categoryId: "gpus", subcategoryId: "nvidia-rtx" };
  }
  if (lower.includes("motherboard") || lower.includes("mobo")) {
    return { categoryId: "motherboards", subcategoryId: "amd-am5" };
  }
  if (lower.includes("ram") || lower.includes("memory")) {
    return { categoryId: "memory", subcategoryId: "ddr5" };
  }
  if (lower.includes("ssd") || lower.includes("storage") || lower.includes("drive")) {
    return { categoryId: "storage", subcategoryId: "gen4-ssd" };
  }
  if (lower.includes("psu") || lower.includes("power")) {
    return { categoryId: "power-supplies", subcategoryId: "atx31-psu" };
  }
  if (lower.includes("cool")) {
    return { categoryId: "cooling", subcategoryId: "aio-cooler" };
  }
  if (lower.includes("case") || lower.includes("chassis")) {
    return { categoryId: "cases", subcategoryId: "mid-tower" };
  }
  return { categoryId: "cpus", subcategoryId: "intel-desktop" };
}

export async function searchVantaSpecProducts(
  query: string,
  limit = 10
): Promise<CatalogProduct[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = `ext:vantaspec:search:${trimmed.toLowerCase()}:${limit}`;
  try {
    const { data } = await getOrFetchCached<CatalogProduct[]>(
      cacheKey,
      VANTASPEC_TTL_SECONDS,
      async () => {
        const { externalData } = getServerEnv();
        const headers: Record<string, string> = { Accept: "application/json" };
        if (externalData.vantaspecApiKey) {
          headers["x-api-key"] = externalData.vantaspecApiKey;
        }

        const url = `${VANTASPEC_BASE}/products/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`;
        const res = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return [];

        const body = (await res.json()) as
          | VantaSpecRawProduct[]
          | { products?: VantaSpecRawProduct[]; data?: VantaSpecRawProduct[]; results?: VantaSpecRawProduct[] };

        const list = Array.isArray(body)
          ? body
          : body.products ?? body.data ?? body.results ?? [];

        return list
          .map((item, idx): CatalogProduct | null => {
            const title = item.name ?? item.title ?? "";
            const rawPrice = Number(item.price ?? item.lowest_price ?? 0);
            if (!title || !Number.isFinite(rawPrice) || rawPrice <= 0) return null;

            const { categoryId, subcategoryId } = mapVantaCategory(item.category);
            const brand = item.brand ?? title.split(" ")[0] ?? "Hardware";
            const id = `vspec-${String(item.slug ?? item.id ?? idx)}`;
            const modelNumber = String(item.slug ?? item.id ?? `VS-${idx}`).toUpperCase().slice(0, 18);

            return {
              id,
              categoryId,
              subcategoryId,
              brand,
              accentLabel: brand.toUpperCase().slice(0, 10),
              title,
              rating: 4.7,
              reviewCount: 42,
              price: Number(rawPrice.toFixed(2)),
              freeShipping: rawPrice >= 99,
              seller: "VantaSpec Verified Retailer",
              inStock: true,
              aiReady: true,
              specs: ["Live VantaSpec Hardware Listing"],
              imageUrl: item.image ?? item.image_url,
              externalUrl: item.url,
              source: "vantaspec",
              modelNumber,
              itemNumber: `VSP${1000 + idx}`,
              varieties: [
                {
                  id: "default",
                  label: title,
                  price: Number(rawPrice.toFixed(2)),
                  modelNumber,
                  specHighlight: "Live external retail price",
                },
              ],
            };
          })
          .filter((p): p is CatalogProduct => p !== null);
      }
    );

    return data;
  } catch {
    return [];
  }
}

export async function pingVantaSpec(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  const start = Date.now();
  const { externalData } = getServerEnv();
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (externalData.vantaspecApiKey) {
      headers["x-api-key"] = externalData.vantaspecApiKey;
    }
    const res = await fetch(`${VANTASPEC_BASE}/categories`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    return {
      ok: res.ok,
      latencyMs,
      detail: res.ok
        ? externalData.vantaspecApiKey
          ? "VantaSpec API reachable (authenticated key)"
          : "VantaSpec API reachable (public read mode)"
        : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : "Connection failed",
    };
  }
}
