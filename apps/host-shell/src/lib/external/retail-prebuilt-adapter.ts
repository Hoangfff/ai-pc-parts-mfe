import type { PrebuiltPc } from "@repo/core-shared";
import { getServerEnv } from "../env";
import { getOrFetchCached } from "./cache-service";
import { fetchCategoryFromRemoteDataset } from "./pc-part-dataset-adapter";

const PREBUILT_TTL_SECONDS = 60 * 60; // 60 minutes

async function fetchBestBuyPrebuilts(apiKey: string, query?: string): Promise<PrebuiltPc[]> {
  const searchFilter = query
    ? `search=${encodeURIComponent(query)}&categoryPath.id=pcmcat287600050002`
    : "categoryPath.id=pcmcat287600050002";
  const url = `https://api.bestbuy.com/v1/products((${searchFilter}))?apiKey=${encodeURIComponent(
    apiKey
  )}&show=sku,name,salePrice,regularPrice,manufacturer,image,url,onlineAvailability,shortDescription&pageSize=12&format=json`;

  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) return [];

  const body = (await res.json()) as {
    products?: Array<{
      sku?: number;
      name?: string;
      salePrice?: number;
      regularPrice?: number;
      manufacturer?: string;
      image?: string;
      url?: string;
      onlineAvailability?: boolean;
      shortDescription?: string;
    }>;
  };

  return (body.products ?? [])
    .filter((p) => p.name && typeof p.salePrice === "number" && p.salePrice > 0)
    .map((p): PrebuiltPc => {
      const price = Number(p.salePrice!.toFixed(2));
      return {
        id: `bby-${p.sku}`,
        title: p.name!,
        brand: p.manufacturer ?? "Gaming PC",
        price,
        originalPrice:
          p.regularPrice && p.regularPrice > price
            ? Number(p.regularPrice.toFixed(2))
            : undefined,
        imageUrl: p.image,
        externalUrl: p.url,
        seller: "Best Buy Live Retail",
        inStock: Boolean(p.onlineAvailability ?? true),
        source: "bestbuy",
        useCase: price >= 2200 ? "ai" : price >= 1200 ? "gaming" : "budget",
        summarySpecs: p.shortDescription ? [p.shortDescription] : ["Prebuilt Gaming Desktop"],
      };
    });
}

async function fetchSerpApiPrebuilts(apiKey: string, query?: string): Promise<PrebuiltPc[]> {
  const q = query ? `${query} gaming desktop pc` : "gaming desktop pc rtx";
  const url = `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(
    q
  )}&num=10&api_key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) return [];

  const body = (await res.json()) as {
    shopping_results?: Array<{
      product_id?: string;
      title?: string;
      extracted_price?: number;
      source?: string;
      thumbnail?: string;
      link?: string;
      snippet?: string;
    }>;
  };

  return (body.shopping_results ?? [])
    .filter((r) => r.title && typeof r.extracted_price === "number" && r.extracted_price > 0)
    .map((r, idx): PrebuiltPc => {
      const price = Number(r.extracted_price!.toFixed(2));
      return {
        id: `serp-${r.product_id ?? idx}`,
        title: r.title!,
        brand: r.title!.split(" ")[0] ?? "Prebuilt",
        price,
        imageUrl: r.thumbnail,
        externalUrl: r.link,
        seller: r.source ?? "Google Shopping Merchant",
        inStock: true,
        source: "serpapi",
        useCase: price >= 2200 ? "workstation" : price >= 1100 ? "gaming" : "budget",
        summarySpecs: r.snippet ? [r.snippet] : ["Live Google Shopping Prebuilt Listing"],
      };
    });
}

async function synthesizePrebuiltsFromExternalParts(): Promise<PrebuiltPc[]> {
  const [cpus, gpus, rams, ssds] = await Promise.all([
    fetchCategoryFromRemoteDataset("cpus"),
    fetchCategoryFromRemoteDataset("gpus"),
    fetchCategoryFromRemoteDataset("memory"),
    fetchCategoryFromRemoteDataset("storage"),
  ]);

  if (cpus.length === 0 || gpus.length === 0) return [];

  const sortedCpus = [...cpus].sort((a, b) => a.price - b.price);
  const sortedGpus = [...gpus].sort((a, b) => a.price - b.price);
  const pickAt = <T,>(arr: T[], ratio: number): T =>
    arr[Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * ratio)))];

  const tiers: Array<{
    id: string;
    name: string;
    useCase: PrebuiltPc["useCase"];
    ratio: number;
    overhead: number;
  }> = [
    { id: "pb-budget-1080p", name: "CoreForge Starter 1080p Gaming Rig", useCase: "budget", ratio: 0.25, overhead: 280 },
    { id: "pb-mid-1440p", name: "CoreForge Pro 1440p AAA Gaming PC", useCase: "gaming", ratio: 0.55, overhead: 380 },
    { id: "pb-creator-ws", name: "CoreForge Studio Creator Workstation", useCase: "workstation", ratio: 0.75, overhead: 460 },
    { id: "pb-flagship-ai", name: "CoreForge Apex 4K & Local AI Rig", useCase: "ai", ratio: 0.9, overhead: 580 },
  ];

  return tiers.map((tier) => {
    const cpu = pickAt(sortedCpus, tier.ratio);
    const gpu = pickAt(sortedGpus, tier.ratio);
    const ram = rams.length > 0 ? pickAt(rams, tier.ratio) : undefined;
    const ssd = ssds.length > 0 ? pickAt(ssds, tier.ratio) : undefined;
    const price = Number(
      (cpu.price + gpu.price + (ram?.price ?? 95) + (ssd?.price ?? 85) + tier.overhead).toFixed(2)
    );

    return {
      id: tier.id,
      title: tier.name,
      brand: "CoreForge Prebuilt",
      price,
      seller: "CoreForge Assembled (Live External Parts)",
      inStock: true,
      source: "pc-part-dataset",
      useCase: tier.useCase,
      cpu: cpu.title,
      gpu: gpu.title,
      ram: ram?.title ?? "32GB DDR5 Kit",
      storage: ssd?.title ?? "1TB NVMe Gen4 SSD",
      summarySpecs: [
        `CPU: ${cpu.title}`,
        `GPU: ${gpu.title}`,
        `RAM: ${ram?.title ?? "32GB DDR5"}`,
        `Storage: ${ssd?.title ?? "1TB NVMe SSD"}`,
      ],
    };
  });
}

export async function fetchExternalPrebuiltPcs(filters?: {
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  useCase?: PrebuiltPc["useCase"];
}): Promise<PrebuiltPc[]> {
  const { externalData } = getServerEnv();
  const providerTag = externalData.bestbuyApiKey
    ? "bestbuy"
    : externalData.serpapiApiKey
      ? "serpapi"
      : "synthesized-dataset";
  const cacheKey = `ext:prebuilts:${providerTag}:${(filters?.q ?? "").toLowerCase()}`;

  const { data } = await getOrFetchCached<PrebuiltPc[]>(
    cacheKey,
    PREBUILT_TTL_SECONDS,
    async () => {
      if (externalData.bestbuyApiKey) {
        const bby = await fetchBestBuyPrebuilts(externalData.bestbuyApiKey, filters?.q);
        if (bby.length > 0) return bby;
      }
      if (externalData.serpapiApiKey) {
        const serp = await fetchSerpApiPrebuilts(externalData.serpapiApiKey, filters?.q);
        if (serp.length > 0) return serp;
      }
      return synthesizePrebuiltsFromExternalParts();
    }
  );

  return data.filter((item) => {
    if (typeof filters?.minPrice === "number" && item.price < filters.minPrice) return false;
    if (typeof filters?.maxPrice === "number" && item.price > filters.maxPrice) return false;
    if (filters?.useCase && item.useCase !== filters.useCase) return false;
    if (filters?.q) {
      const hay = `${item.title} ${item.brand} ${item.summarySpecs.join(" ")}`.toLowerCase();
      if (!hay.includes(filters.q.toLowerCase())) return false;
    }
    return true;
  });
}
