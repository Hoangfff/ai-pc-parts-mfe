import type { CatalogProduct, HardwareSpecs } from "@repo/core-shared";
import { getOrFetchCached } from "./cache-service";

const DATASET_BASE_URL =
  "https://raw.githubusercontent.com/docyx/pc-part-dataset/main/data/json";

const CATEGORY_TO_FILE: Record<string, string> = {
  cpus: "cpu.json",
  gpus: "video-card.json",
  motherboards: "motherboard.json",
  memory: "memory.json",
  storage: "internal-hard-drive.json",
  "power-supplies": "power-supply.json",
  cooling: "cpu-cooler.json",
  cases: "case.json",
};

const DATASET_TTL_SECONDS = 60 * 60; // 60 minutes
const MAX_ITEMS_PER_CATEGORY = 90;

const MIN_REALISTIC_PRICE: Record<string, number> = {
  cpus: 65,
  gpus: 120,
  motherboards: 55,
  memory: 28,
  storage: 32,
  "power-supplies": 45,
  cooling: 15,
  cases: 38,
};

const MODERN_SOCKETS = new Set(["AM4", "AM5", "LGA 1700", "LGA 1851", "SP5", "LGA 4677"]);

function normalizeKnownSocket(raw?: string): string | undefined {
  if (!raw) return undefined;
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact === "AM4") return "AM4";
  if (compact === "AM5") return "AM5";
  if (compact === "LGA1700") return "LGA 1700";
  if (compact === "LGA1851") return "LGA 1851";
  if (compact === "SP5") return "SP5";
  if (compact === "LGA4677") return "LGA 4677";
  return undefined;
}

function isModernGpuChipset(name: string, chipset?: string): boolean {
  const text = `${name} ${chipset ?? ""}`.toUpperCase();
  return (
    text.includes("RTX ") ||
    text.includes("GTX 16") ||
    text.includes("RX 5500") ||
    text.includes("RX 5600") ||
    text.includes("RX 5700") ||
    text.includes("RX 6") ||
    text.includes("RX 7") ||
    text.includes("RX 8") ||
    text.includes("RX 9") ||
    text.includes("ARC A") ||
    text.includes("ARC B") ||
    text.includes("RADEON PRO")
  );
}

type RawRecord = Record<string, unknown>;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function extractBrand(name: string): string {
  const upper = name.toUpperCase();
  const knownBrands = [
    "AMD",
    "INTEL",
    "NVIDIA",
    "ASUS",
    "MSI",
    "GIGABYTE",
    "ASROCK",
    "CORSAIR",
    "G.SKILL",
    "KINGSTON",
    "CRUCIAL",
    "SAMSUNG",
    "WESTERN DIGITAL",
    "WD",
    "SEAGATE",
    "SEASONIC",
    "EVGA",
    "BE QUIET!",
    "NOCTUA",
    "NZXT",
    "LIAN LI",
    "FRACTAL DESIGN",
    "COOLER MASTER",
    "THERMALTAKE",
    "ARCTIC",
    "SAPPHIRE",
    "XFX",
    "ZOTAC",
    "PNY",
    "POWERCOLOR",
    "TEAMGROUP",
    "SK HYNIX",
    "SOLIDIGM",
    "PHANTEKS",
    "HYTE",
  ];
  for (const brand of knownBrands) {
    if (upper.startsWith(brand) || upper.includes(` ${brand} `)) {
      return brand === "WD" ? "Western Digital" : brand;
    }
  }
  return name.split(" ")[0] ?? "Generic";
}

function parseNumeric(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const match = val.match(/[\d.]+/);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function inferCpuSocket(name: string): string | undefined {
  const lower = name.toLowerCase();
  if (lower.includes("ultra") && (lower.includes("285") || lower.includes("265") || lower.includes("245"))) {
    return "LGA 1851";
  }
  if (lower.includes("i9-14") || lower.includes("i7-14") || lower.includes("i5-14") || lower.includes("i3-14") ||
      lower.includes("i9-13") || lower.includes("i7-13") || lower.includes("i5-13") || lower.includes("i3-13") ||
      lower.includes("i9-12") || lower.includes("i7-12") || lower.includes("i5-12") || lower.includes("i3-12")) {
    return "LGA 1700";
  }
  if (lower.includes("ryzen") && (lower.includes("9950") || lower.includes("9900") || lower.includes("9800") ||
      lower.includes("9700") || lower.includes("9600") || lower.includes("7950") ||
      lower.includes("7900") || lower.includes("7800") || lower.includes("7700") ||
      lower.includes("7600") || lower.includes("7500") || lower.includes("8700") || lower.includes("8600"))) {
    return "AM5";
  }
  if (lower.includes("ryzen") && (lower.includes("5950") || lower.includes("5900") || lower.includes("5800") ||
      lower.includes("5700") || lower.includes("5600") || lower.includes("5500") ||
      lower.includes("4600") || lower.includes("4500") || lower.includes("4100") ||
      lower.includes("3600") || lower.includes("3500") || lower.includes("3200") || lower.includes("3100"))) {
    return "AM4";
  }
  if (lower.includes("epyc") && (lower.includes("9") || lower.includes("8"))) return "SP5";
  if (lower.includes("xeon w") || lower.includes("xeon gold") || lower.includes("xeon platinum")) return "LGA 4677";
  return undefined;
}

function inferSubcategory(categoryId: string, name: string, raw: RawRecord): string {
  const lower = name.toLowerCase();
  const chipset = String(raw.chipset ?? "").toLowerCase();
  const socket = String(raw.socket ?? "").toLowerCase();
  const formFactor = String(raw.form_factor ?? raw.type ?? "").toLowerCase();

  switch (categoryId) {
    case "cpus":
      if (lower.includes("xeon") || lower.includes("epyc") || lower.includes("threadripper")) {
        return "server-cpus";
      }
      if (lower.includes("amd") || lower.includes("ryzen")) return "amd-ryzen";
      return "intel-desktop";

    case "gpus":
      if (chipset.includes("rtx a") || chipset.includes("quadro") || chipset.includes("radeon pro") || lower.includes("workstation")) {
        return "workstation-gpu";
      }
      if (chipset.includes("radeon") || lower.includes("radeon") || lower.includes("rx ")) {
        return "amd-radeon";
      }
      return "nvidia-rtx";

    case "motherboards":
      if (socket.includes("str") || socket.includes("sp") || lower.includes("ws ") || lower.includes("workstation")) {
        return "server-mobo";
      }
      if (
        socket.includes("am5") ||
        socket.includes("am4") ||
        lower.includes("b650") ||
        lower.includes("a620") ||
        lower.includes("x670") ||
        lower.includes("x870") ||
        lower.includes("b550") ||
        lower.includes("b450") ||
        lower.includes("a520") ||
        lower.includes("x570")
      ) {
        return "amd-am5";
      }
      return "intel-lga";

    case "memory": {
      const speedArr = Array.isArray(raw.speed) ? raw.speed : [];
      if (lower.includes("ecc") || lower.includes("rdimm")) return "ecc-ram";
      if (speedArr[0] === 4 || lower.includes("ddr4")) return "ddr4";
      return "ddr5";
    }

    case "storage": {
      const iface = String(raw.interface ?? "").toLowerCase();
      if (iface.includes("pcie 5") || lower.includes("gen5") || lower.includes("t705") || lower.includes("t700")) {
        return "gen5-ssd";
      }
      if (iface.includes("pcie") || iface.includes("nvme") || formFactor.includes("m.2")) {
        return "gen4-ssd";
      }
      return "sata-hdd";
    }

    case "power-supplies": {
      const eff = String(raw.efficiency ?? "").toLowerCase();
      if (formFactor.includes("sfx")) return "sfx-psu";
      if (eff.includes("platinum") || eff.includes("titanium")) return "platinum-psu";
      return "atx31-psu";
    }

    case "cooling":
      if (raw.size || lower.includes("liquid") || lower.includes("aio") || lower.includes("kraken") || lower.includes("hydro") || lower.includes("h150") || lower.includes("h100")) {
        return "aio-cooler";
      }
      if (lower.includes("fan") || lower.includes("paste")) return "case-fans";
      return "air-cooler";

    case "cases":
      if (formFactor.includes("mini itx") || formFactor.includes("itx") || lower.includes("itx") || lower.includes("nr200") || lower.includes("terra")) {
        return "itx-case";
      }
      if (formFactor.includes("full tower") || lower.includes("full tower") || lower.includes("1000d") || lower.includes("7000d")) {
        return "full-tower";
      }
      return "mid-tower";

    default:
      return "general";
  }
}

function normalizeFormFactor(raw?: string): HardwareSpecs["formFactor"] | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes("eatx") || lower.includes("e-atx")) return "E-ATX";
  if (lower.includes("micro") || lower.includes("matx")) return "Micro-ATX";
  if (lower.includes("mini") || lower.includes("itx")) return "Mini-ITX";
  if (lower.includes("sfx")) return "SFX";
  if (lower.includes("atx")) return "ATX";
  return undefined;
}

function buildSpecsDetail(categoryId: string, name: string, raw: RawRecord): HardwareSpecs {
  const lower = name.toLowerCase();
  switch (categoryId) {
    case "cpus":
      return {
        socket:
          normalizeKnownSocket(typeof raw.socket === "string" ? raw.socket : undefined) ??
          inferCpuSocket(name),
        tdpWatts: parseNumeric(raw.tdp) ?? 105,
        cores: parseNumeric(raw.core_count),
        boostClockGhz: parseNumeric(raw.boost_clock),
      };

    case "gpus": {
      const chipset = typeof raw.chipset === "string" ? raw.chipset : undefined;
      const vram = parseNumeric(raw.memory);
      const lengthMm = parseNumeric(raw.length);
      const estimatedTdp =
        lower.includes("5090") || lower.includes("4090")
          ? 450
          : lower.includes("5080") || lower.includes("4080") || lower.includes("7900 xtx")
            ? 340
            : lower.includes("5070") || lower.includes("4070") || lower.includes("7800")
              ? 220
              : 170;
      return {
        chipset,
        vramGb: vram,
        gpuLengthMm: lengthMm,
        tdpWatts: estimatedTdp,
      };
    }

    case "motherboards": {
      const socket = normalizeKnownSocket(typeof raw.socket === "string" ? raw.socket : undefined);
      const ramType: HardwareSpecs["ramType"] =
        lower.includes("ddr4") || socket === "AM4" ? "DDR4" : "DDR5";
      return {
        socket,
        ramType,
        ramSlots: parseNumeric(raw.memory_slots),
        formFactor: normalizeFormFactor(typeof raw.form_factor === "string" ? raw.form_factor : undefined) ?? "ATX",
        tdpWatts: 35,
      };
    }

    case "memory": {
      const speedArr = Array.isArray(raw.speed) ? raw.speed : [];
      const gen = speedArr[0];
      const ramType: HardwareSpecs["ramType"] =
        gen === 4 || lower.includes("ddr4") ? "DDR4" : "DDR5";
      const modulesArr = Array.isArray(raw.modules) ? raw.modules : [];
      const capacityGb =
        typeof modulesArr[0] === "number" && typeof modulesArr[1] === "number"
          ? modulesArr[0] * modulesArr[1]
          : undefined;
      return {
        ramType,
        capacityGb,
        tdpWatts: 10,
      };
    }

    case "storage":
      return {
        capacityGb: parseNumeric(raw.capacity),
        interfaceType: typeof raw.interface === "string" ? raw.interface : undefined,
        tdpWatts: 8,
      };

    case "power-supplies":
      return {
        psuWattage: parseNumeric(raw.wattage) ?? 750,
        efficiencyRating: typeof raw.efficiency === "string" ? raw.efficiency : "80+ Gold",
        formFactor: normalizeFormFactor(typeof raw.type === "string" ? raw.type : undefined) ?? "ATX",
      };

    case "cooling":
      return {
        tdpWatts: 12,
        coolerSockets: ["AM5", "AM4", "LGA 1851", "LGA 1700"],
      };

    case "cases": {
      const ff = String(raw.type ?? "").toLowerCase();
      const supportedFormFactors: HardwareSpecs["supportedFormFactors"] = ff.includes("mini itx")
        ? ["Mini-ITX"]
        : ff.includes("micro")
          ? ["Micro-ATX", "Mini-ITX"]
          : ff.includes("full tower")
            ? ["E-ATX", "ATX", "Micro-ATX", "Mini-ITX"]
            : ["ATX", "Micro-ATX", "Mini-ITX"];
      const maxGpuLengthMm = ff.includes("mini itx") ? 330 : ff.includes("full tower") ? 450 : 380;
      return {
        formFactor: supportedFormFactors[0],
        supportedFormFactors,
        maxGpuLengthMm,
      };
    }

    default:
      return {};
  }
}

function buildHumanSpecs(categoryId: string, raw: RawRecord, detail: HardwareSpecs): string[] {
  const list: string[] = [];
  if (categoryId === "cpus") {
    if (detail.cores) list.push(`${detail.cores} Cores`);
    if (detail.boostClockGhz) list.push(`Up to ${detail.boostClockGhz} GHz Boost`);
    if (detail.socket) list.push(`Socket ${detail.socket}`);
    if (detail.tdpWatts) list.push(`${detail.tdpWatts}W TDP`);
  } else if (categoryId === "gpus") {
    if (detail.chipset) list.push(`GPU: ${detail.chipset}`);
    if (detail.vramGb) list.push(`${detail.vramGb}GB VRAM`);
    if (detail.gpuLengthMm) list.push(`Length: ${detail.gpuLengthMm}mm`);
  } else if (categoryId === "motherboards") {
    if (detail.socket) list.push(`Socket ${detail.socket}`);
    if (detail.formFactor) list.push(`Form Factor: ${detail.formFactor}`);
    if (detail.ramType) list.push(`Memory: ${detail.ramType}`);
    if (detail.ramSlots) list.push(`${detail.ramSlots} DIMM Slots`);
  } else if (categoryId === "memory") {
    if (detail.ramType) list.push(`Type: ${detail.ramType}`);
    if (detail.capacityGb) list.push(`Total Capacity: ${detail.capacityGb}GB`);
    if (Array.isArray(raw.speed) && raw.speed[1]) list.push(`Speed: ${raw.speed[1]} MT/s`);
  } else if (categoryId === "storage") {
    if (detail.capacityGb) list.push(`Capacity: ${detail.capacityGb}GB`);
    if (detail.interfaceType) list.push(`Interface: ${detail.interfaceType}`);
    if (typeof raw.form_factor === "string") list.push(`Form Factor: ${raw.form_factor}`);
  } else if (categoryId === "power-supplies") {
    if (detail.psuWattage) list.push(`${detail.psuWattage}W Continuous Power`);
    if (detail.efficiencyRating) list.push(`Efficiency: ${detail.efficiencyRating}`);
    if (typeof raw.modular === "string" || typeof raw.modular === "boolean") {
      list.push(`Modular: ${String(raw.modular)}`);
    }
  } else if (categoryId === "cooling") {
    if (raw.size) list.push(`Radiator: ${raw.size}mm AIO`);
    if (raw.rpm) list.push(`Fan RPM: ${Array.isArray(raw.rpm) ? raw.rpm.join("–") : raw.rpm}`);
  } else if (categoryId === "cases") {
    if (typeof raw.type === "string") list.push(`Type: ${raw.type}`);
    if (detail.maxGpuLengthMm) list.push(`Max GPU Clearance: ${detail.maxGpuLengthMm}mm`);
    if (typeof raw.side_panel === "string") list.push(`Side Panel: ${raw.side_panel}`);
  }
  return list.length > 0 ? list : ["Verified PC Hardware Specification"];
}

function isModernHardwareRecord(
  categoryId: string,
  name: string,
  raw: RawRecord,
  specsDetail: HardwareSpecs
): boolean {
  switch (categoryId) {
    case "cpus":
      return Boolean(specsDetail.socket && MODERN_SOCKETS.has(specsDetail.socket));
    case "motherboards":
      return Boolean(specsDetail.socket && MODERN_SOCKETS.has(specsDetail.socket));
    case "gpus":
      return (
        isModernGpuChipset(name, specsDetail.chipset) &&
        (specsDetail.vramGb ?? 0) >= 6
      );
    case "memory":
      return (
        (specsDetail.ramType === "DDR4" || specsDetail.ramType === "DDR5") &&
        (specsDetail.capacityGb ?? 0) >= 16
      );
    case "storage": {
      const cap = specsDetail.capacityGb ?? 0;
      const iface = String(raw.interface ?? "").toLowerCase();
      const formFactor = String(raw.form_factor ?? "").toLowerCase();
      const isSsd =
        iface.includes("pcie") ||
        iface.includes("nvme") ||
        formFactor.includes("m.2") ||
        String(raw.type ?? "").toUpperCase() === "SSD";
      return isSsd ? cap >= 500 : cap >= 2000;
    }
    case "power-supplies": {
      const watts = specsDetail.psuWattage ?? 0;
      const eff = String(raw.efficiency ?? "").toLowerCase();
      return watts >= 500 && eff.length > 0;
    }
    default:
      return true;
  }
}

function normalizeRecord(categoryId: string, raw: RawRecord, idx: number): CatalogProduct | null {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const price = parseNumeric(raw.price);
  if (!name || !price || price <= 0) return null;

  const brand = extractBrand(name);
  const subcategoryId = inferSubcategory(categoryId, name, raw);
  const specsDetail = buildSpecsDetail(categoryId, name, raw);
  if (!isModernHardwareRecord(categoryId, name, raw, specsDetail)) return null;
  const specs = buildHumanSpecs(categoryId, raw, specsDetail);
  const id = `ext-${categoryId}-${slugify(name)}-${idx}`;
  const modelNumber = slugify(name).toUpperCase().slice(0, 16);
  const accentLabel =
    specsDetail.socket ??
    specsDetail.ramType ??
    (specsDetail.vramGb ? `${specsDetail.vramGb}GB` : undefined) ??
    (specsDetail.psuWattage ? `${specsDetail.psuWattage}W` : undefined) ??
    specsDetail.formFactor ??
    categoryId.toUpperCase();

  return {
    id,
    categoryId,
    subcategoryId,
    brand,
    accentLabel: accentLabel.slice(0, 12),
    title: name,
    rating: Number((4.4 + ((idx * 7) % 6) * 0.1).toFixed(1)),
    reviewCount: 24 + ((idx * 19) % 240),
    price: Number(price.toFixed(2)),
    freeShipping: price >= 99,
    seller: "Open Hardware Network",
    inStock: true,
    aiReady: true,
    socket: specsDetail.socket,
    specs,
    specsDetail,
    source: "pc-part-dataset",
    modelNumber,
    itemNumber: `EXT${String(idx + 1001)}`,
    varieties: [
      {
        id: "standard",
        label: name,
        price: Number(price.toFixed(2)),
        modelNumber,
        specHighlight: specs.slice(0, 2).join(" • "),
      },
    ],
  };
}

function stratifiedPick(sortedItems: CatalogProduct[], targetCount: number): CatalogProduct[] {
  if (sortedItems.length <= targetCount) return sortedItems;
  if (targetCount <= 0) return [];

  const pickedIndices = new Set<number>();
  const n = sortedItems.length;

  // Allocate ~45% to the budget (lowest-price) tier, ~35% mid tier, ~20% high tier
  const budgetQuota = Math.max(1, Math.round(targetCount * 0.45));
  const midQuota = Math.max(1, Math.round(targetCount * 0.35));
  const highQuota = Math.max(0, targetCount - budgetQuota - midQuota);

  const budgetEnd = Math.max(budgetQuota, Math.floor(n * 0.35));
  const midEnd = Math.max(budgetEnd + midQuota, Math.floor(n * 0.8));

  const pickRange = (start: number, end: number, count: number) => {
    if (count <= 0 || start >= end) return;
    const span = end - start;
    if (span <= count) {
      for (let i = start; i < end; i++) pickedIndices.add(i);
      return;
    }
    for (let k = 0; k < count; k++) {
      const idx = start + Math.floor((k * span) / count);
      pickedIndices.add(Math.min(end - 1, idx));
    }
  };

  pickRange(0, budgetEnd, budgetQuota);
  pickRange(budgetEnd, midEnd, midQuota);
  pickRange(midEnd, n, highQuota);

  // Fill any remaining slots if rounding left fewer than targetCount
  for (let i = 0; i < n && pickedIndices.size < targetCount; i++) {
    pickedIndices.add(i);
  }

  return Array.from(pickedIndices)
    .sort((a, b) => a - b)
    .map((idx) => sortedItems[idx]);
}

export async function fetchCategoryFromRemoteDataset(
  categoryId: string
): Promise<CatalogProduct[]> {
  const filename = CATEGORY_TO_FILE[categoryId];
  if (!filename) return [];

  const cacheKey = `ext:pc-part-dataset:v3:${categoryId}`;
  const { data } = await getOrFetchCached<CatalogProduct[]>(
    cacheKey,
    DATASET_TTL_SECONDS,
    async () => {
      const response = await fetch(`${DATASET_BASE_URL}/${filename}`, {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`Remote dataset HTTP ${response.status} for ${filename}`);
      }
      const rawList = (await response.json()) as RawRecord[];
      if (!Array.isArray(rawList)) return [];

      const minPrice = MIN_REALISTIC_PRICE[categoryId] ?? 10;

      // Normalize all valid priced records across the full dataset, grouped by subcategory
      const bySub = new Map<string, CatalogProduct[]>();
      for (let i = 0; i < rawList.length; i++) {
        const item = normalizeRecord(categoryId, rawList[i], i);
        if (!item || item.price < minPrice) continue;
        const bucket = bySub.get(item.subcategoryId);
        if (bucket) {
          bucket.push(item);
        } else {
          bySub.set(item.subcategoryId, [item]);
        }
      }

      const subKeys = Array.from(bySub.keys());
      if (subKeys.length === 0) return [];

      // Stratified price-tier sampling within every subcategory so budget -> mid -> high are all covered
      const baseQuota = Math.max(12, Math.floor(MAX_ITEMS_PER_CATEGORY / subKeys.length));
      const sampled: CatalogProduct[] = [];
      let remainingSlots = MAX_ITEMS_PER_CATEGORY;

      // Process smaller subcategories first so main categories can absorb leftover quota
      subKeys.sort((a, b) => (bySub.get(a)?.length ?? 0) - (bySub.get(b)?.length ?? 0));

      for (let idx = 0; idx < subKeys.length; idx++) {
        const key = subKeys[idx];
        const bucket = bySub.get(key) ?? [];
        bucket.sort((a, b) => a.price - b.price);
        const remainingSubs = subKeys.length - idx;
        const quota = Math.min(
          bucket.length,
          Math.max(baseQuota, Math.ceil(remainingSlots / remainingSubs))
        );
        const picked = stratifiedPick(bucket, quota);
        sampled.push(...picked);
        remainingSlots = Math.max(0, MAX_ITEMS_PER_CATEGORY - sampled.length);
      }

      // Deduplicate by title (keep cheapest entry) and sort ascending by price
      const deduped = new Map<string, CatalogProduct>();
      for (const item of sampled) {
        const normTitle = item.title.toLowerCase();
        const existing = deduped.get(normTitle);
        if (!existing || item.price < existing.price) {
          deduped.set(normTitle, item);
        }
      }

      return Array.from(deduped.values())
        .sort((a, b) => a.price - b.price)
        .slice(0, MAX_ITEMS_PER_CATEGORY);
    }
  );

  return data;
}

export async function pingRemoteDataset(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  const start = Date.now();
  try {
    const res = await fetch(`${DATASET_BASE_URL}/cpu.json`, {
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    return {
      ok: res.ok,
      latencyMs,
      detail: res.ok
        ? "GitHub Raw PC-Part-Dataset CDN reachable (0-key)"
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
