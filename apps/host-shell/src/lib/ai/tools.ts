import { tool } from "ai";
import { z } from "zod";
import {
  checkBuildCompatibility,
  type CatalogProduct,
  type CompatibilityReport,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
} from "@repo/core-shared";
import {
  addActiveBuildToCartBatch,
  addCartItemsBatch,
  getActiveBuild,
  getProductById,
  listPrebuiltPcs,
  listProducts,
  saveActiveBuild,
  swapBuildSlotPart,
} from "../server-store";
import { searchLiveBenchmarks } from "./tavily-adapter";

const SLOT_ENUM = z.enum([
  "cpu",
  "motherboard",
  "gpu",
  "ram",
  "storage",
  "psu",
  "cooler",
  "case",
]);

const SLOT_PRODUCT_IDS_SCHEMA = z.object({
  cpu: z.string().optional(),
  motherboard: z.string().optional(),
  gpu: z.string().optional(),
  ram: z.string().optional(),
  storage: z.string().optional(),
  psu: z.string().optional(),
  cooler: z.string().optional(),
  case: z.string().optional(),
});

const CATEGORY_LABELS: Record<string, string> = {
  cpus: "🔲 CPU / Bộ vi xử lý",
  gpus: "🎮 Card đồ họa (GPU)",
  motherboards: "🧩 Bo mạch chủ (Mainboard)",
  memory: "⚡ Bộ nhớ RAM",
  storage: "💾 Ổ cứng SSD / HDD",
  "power-supplies": "🔌 Nguồn máy tính (PSU)",
  cooling: "❄️ Tản nhiệt CPU",
  cases: "🖥️ Vỏ máy (Case)",
};

function toSlotItem(product: CatalogProduct): PcBuildSlotItem {
  const variety = product.varieties[0];
  return {
    productId: product.id,
    varietyId: variety.id,
    varietyLabel: variety.label,
    title: product.title,
    brand: product.brand,
    accentLabel: product.accentLabel,
    price: variety.price,
    modelNumber: variety.modelNumber,
    imageUrl: product.imageUrl,
    source: product.source,
    specsDetail: product.specsDetail,
  };
}

async function resolveSlotsMap(
  slotProductIds: Partial<Record<PcBuildSlotKey, string | undefined>>
): Promise<{
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  unresolvedIds: string[];
  totalPrice: number;
  compatibility: CompatibilityReport;
}> {
  const entries = Object.entries(slotProductIds).filter(
    (entry): entry is [PcBuildSlotKey, string] => Boolean(entry[1])
  );

  const slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = {};
  const unresolvedIds: string[] = [];

  await Promise.all(
    entries.map(async ([slot, productId]) => {
      const product = await getProductById(productId);
      if (product) {
        slots[slot] = toSlotItem(product);
      } else {
        unresolvedIds.push(`${slot}:${productId}`);
      }
    })
  );

  const totalPrice = Number(
    Object.values(slots)
      .reduce((acc, item) => acc + (item?.price ?? 0), 0)
      .toFixed(2)
  );
  const compatibility = checkBuildCompatibility(slots);

  return { slots, unresolvedIds, totalPrice, compatibility };
}

const SLOT_TO_CATEGORY: Record<PcBuildSlotKey, string> = {
  cpu: "cpus",
  motherboard: "motherboards",
  gpu: "gpus",
  ram: "memory",
  storage: "storage",
  psu: "power-supplies",
  cooler: "cooling",
  case: "cases",
};

const DOWNGRADE_PRIORITY: PcBuildSlotKey[] = [
  "cooler",
  "case",
  "storage",
  "psu",
  "motherboard",
  "ram",
  "cpu",
  "gpu",
];

function computeSlotsPrice(
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>
): number {
  return Number(
    Object.values(slots)
      .reduce((acc, item) => acc + (item?.price ?? 0), 0)
      .toFixed(2)
  );
}

export interface BudgetGuardReport {
  budget: number;
  originalPrice: number;
  finalPrice: number;
  status: "within_budget" | "auto_fitted_to_budget" | "impossible_under_budget";
  adjustments: string[];
  minPossiblePrice?: number;
}

async function autoRepairCompatibility(
  initialSlots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>
): Promise<{
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  repairs: string[];
}> {
  const working: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = { ...initialSlots };
  const repairs: string[] = [];

  let report = checkBuildCompatibility(working);
  if (report.compatible) {
    return { slots: working, repairs };
  }

  const issueIds = new Set(report.issues.filter((i) => i.severity === "error").map((i) => i.id));

  // Repair 1: Case too small for Motherboard form factor or GPU length
  if ((issueIds.has("case-form-factor-mismatch") || issueIds.has("gpu-clearance-exceeded")) && working.case) {
    const { products } = await listProducts({ category: "cases", sort: "price-asc", limit: 90 });
    for (const prod of products) {
      const cand = toSlotItem(prod);
      const testReport = checkBuildCompatibility({ ...working, case: cand });
      const stillHasCaseErr = testReport.issues.some(
        (i) => i.severity === "error" && (i.id === "case-form-factor-mismatch" || i.id === "gpu-clearance-exceeded")
      );
      if (!stillHasCaseErr) {
        repairs.push(`CASE (tương thích): ${working.case.title} → ${cand.title} ($${cand.price.toFixed(0)})`);
        working.case = cand;
        break;
      }
    }
  }

  // Repair 2: RAM DDR4/DDR5 mismatch with Motherboard
  if (issueIds.has("ram-type-mismatch") && working.ram) {
    const { products } = await listProducts({ category: "memory", sort: "price-asc", limit: 90 });
    for (const prod of products) {
      const cand = toSlotItem(prod);
      const testReport = checkBuildCompatibility({ ...working, ram: cand });
      if (!testReport.issues.some((i) => i.severity === "error" && i.id === "ram-type-mismatch")) {
        repairs.push(`RAM (tương thích): ${working.ram.title} → ${cand.title} ($${cand.price.toFixed(0)})`);
        working.ram = cand;
        break;
      }
    }
  }

  // Repair 3: PSU insufficient wattage
  if (issueIds.has("psu-insufficient-critical") && working.psu) {
    const { products } = await listProducts({ category: "power-supplies", sort: "price-asc", limit: 90 });
    for (const prod of products) {
      const cand = toSlotItem(prod);
      const testReport = checkBuildCompatibility({ ...working, psu: cand });
      if (
        !testReport.issues.some((i) => i.id === "psu-insufficient-critical") &&
        (cand.specsDetail?.psuWattage ?? 0) >= testReport.recommendedPsu
      ) {
        repairs.push(`PSU (tương thích): ${working.psu.title} → ${cand.title} ($${cand.price.toFixed(0)})`);
        working.psu = cand;
        break;
      }
    }
  }

  report = checkBuildCompatibility(working);
  void report;
  return { slots: working, repairs };
}

async function autoFitBuildToBudget(
  initialSlots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>,
  budget: number
): Promise<{
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  totalPrice: number;
  compatibility: CompatibilityReport;
  guard: BudgetGuardReport;
}> {
  const originalPrice = computeSlotsPrice(initialSlots);
  const initialCompat = checkBuildCompatibility(initialSlots);

  if (originalPrice <= budget) {
    return {
      slots: initialSlots,
      totalPrice: originalPrice,
      compatibility: initialCompat,
      guard: {
        budget,
        originalPrice,
        finalPrice: originalPrice,
        status: "within_budget",
        adjustments: [],
      },
    };
  }

  const working: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = { ...initialSlots };
  const adjustments: string[] = [];

  // Load price-ascending candidates for all filled slots (plus cpu/motherboard/ram for platform fallback)
  const slotsToFetch = new Set<PcBuildSlotKey>(
    Object.keys(working).filter((k): k is PcBuildSlotKey => Boolean(working[k as PcBuildSlotKey]))
  );
  if (working.cpu && working.motherboard) {
    slotsToFetch.add("cpu");
    slotsToFetch.add("motherboard");
    if (working.ram) slotsToFetch.add("ram");
  }

  const candidatePools: Partial<Record<PcBuildSlotKey, CatalogProduct[]>> = {};
  await Promise.all(
    Array.from(slotsToFetch).map(async (slot) => {
      const { products } = await listProducts({
        category: SLOT_TO_CATEGORY[slot],
        sort: "price-asc",
        limit: 90,
      });
      candidatePools[slot] = products;
    })
  );

  const trySingleSlotDowngrades = (slotsObj: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>) => {
    for (const slot of DOWNGRADE_PRIORITY) {
      const current = slotsObj[slot];
      if (!current) continue;
      const currentTotal = computeSlotsPrice(slotsObj);
      if (currentTotal <= budget) break;

      const excess = currentTotal - budget;
      const pool = candidatePools[slot] ?? [];

      // Collect all compatible cheaper candidates
      const compatibleCheaper: PcBuildSlotItem[] = [];
      for (const product of pool) {
        if (product.price >= current.price) continue;
        const candidateItem = toSlotItem(product);
        const testSlots = { ...slotsObj, [slot]: candidateItem };
        const report = checkBuildCompatibility(testSlots);
        if (!report.compatible) continue;
        // For PSU, also require recommended headroom so we don't drop to an unsafe PSU
        if (
          slot === "psu" &&
          typeof candidateItem.specsDetail?.psuWattage === "number" &&
          candidateItem.specsDetail.psuWattage < report.recommendedPsu
        ) {
          continue;
        }
        compatibleCheaper.push(candidateItem);
      }

      if (compatibleCheaper.length === 0) continue;

      // Prefer the highest-priced candidate that still brings total <= budget (preserves performance);
      // otherwise pick the cheapest compatible option to make maximum progress toward budget.
      const fitsTarget = compatibleCheaper.filter(
        (cand) => current.price - cand.price >= excess
      );
      const chosen =
        fitsTarget.length > 0
          ? fitsTarget[fitsTarget.length - 1]
          : compatibleCheaper[0];

      if (chosen.productId !== current.productId) {
        slotsObj[slot] = chosen;
        adjustments.push(
          `${slot.toUpperCase()}: ${current.title} ($${current.price.toFixed(0)}) → ${chosen.title} ($${chosen.price.toFixed(0)})`
        );
      }
    }
  };

  // Pass A: Downgrade individual slots while keeping the original CPU/Motherboard platform
  trySingleSlotDowngrades(working);

  // Pass B: If still over budget, try downgrading the (CPU + Motherboard + RAM) platform together (e.g., AM5/DDR5 -> AM4/DDR4)
  if (computeSlotsPrice(working) > budget && working.cpu && working.motherboard) {
    const cpuPool = (candidatePools.cpu ?? []).slice(0, 24);
    const moboPool = (candidatePools.motherboard ?? []).slice(0, 24);
    const ramPool = working.ram ? (candidatePools.ram ?? []).slice(0, 20) : [];

    const currentCoreCost =
      (working.cpu?.price ?? 0) +
      (working.motherboard?.price ?? 0) +
      (working.ram?.price ?? 0);

    let bestCombo: {
      cpu: PcBuildSlotItem;
      motherboard: PcBuildSlotItem;
      ram?: PcBuildSlotItem;
      cost: number;
    } | null = null;

    const otherSlotsCost = computeSlotsPrice(working) - currentCoreCost;
    const targetCoreBudget = Math.max(0, budget - otherSlotsCost);

    for (const cpuProd of cpuPool) {
      const cpuItem = toSlotItem(cpuProd);
      for (const moboProd of moboPool) {
        const moboItem = toSlotItem(moboProd);
        const baseCost = cpuItem.price + moboItem.price;
        if (baseCost >= currentCoreCost) continue;

        if (working.ram) {
          for (const ramProd of ramPool) {
            const ramItem = toSlotItem(ramProd);
            const comboCost = baseCost + ramItem.price;
            if (comboCost >= currentCoreCost) continue;
            const testSlots = {
              ...working,
              cpu: cpuItem,
              motherboard: moboItem,
              ram: ramItem,
            };
            if (!checkBuildCompatibility(testSlots).compatible) continue;

            // Prefer the best combo that fits targetCoreBudget, otherwise the cheapest compatible combo
            if (!bestCombo) {
              bestCombo = { cpu: cpuItem, motherboard: moboItem, ram: ramItem, cost: comboCost };
            } else {
              const bestFits = bestCombo.cost <= targetCoreBudget;
              const candFits = comboCost <= targetCoreBudget;
              if (candFits && !bestFits) {
                bestCombo = { cpu: cpuItem, motherboard: moboItem, ram: ramItem, cost: comboCost };
              } else if (candFits && bestFits && comboCost > bestCombo.cost) {
                bestCombo = { cpu: cpuItem, motherboard: moboItem, ram: ramItem, cost: comboCost };
              } else if (!candFits && !bestFits && comboCost < bestCombo.cost) {
                bestCombo = { cpu: cpuItem, motherboard: moboItem, ram: ramItem, cost: comboCost };
              }
            }
          }
        } else {
          const testSlots = { ...working, cpu: cpuItem, motherboard: moboItem };
          if (!checkBuildCompatibility(testSlots).compatible) continue;
          if (!bestCombo || baseCost < bestCombo.cost) {
            bestCombo = { cpu: cpuItem, motherboard: moboItem, cost: baseCost };
          }
        }
      }
    }

    if (bestCombo) {
      const oldCpu = working.cpu;
      const oldMobo = working.motherboard;
      const oldRam = working.ram;
      working.cpu = bestCombo.cpu;
      working.motherboard = bestCombo.motherboard;
      if (bestCombo.ram) working.ram = bestCombo.ram;

      adjustments.push(
        `Nền tảng CPU/Main${bestCombo.ram ? "/RAM" : ""}: ${oldCpu.title} + ${oldMobo.title}${oldRam ? ` + ${oldRam.title}` : ""} → ${bestCombo.cpu.title} + ${bestCombo.motherboard.title}${bestCombo.ram ? ` + ${bestCombo.ram.title}` : ""}`
      );

      // Re-run single-slot downgrade in case GPU/storage/etc. still need a slight trim
      if (computeSlotsPrice(working) > budget) {
        trySingleSlotDowngrades(working);
      }
    }
  }

  const finalPrice = computeSlotsPrice(working);
  const compatibility = checkBuildCompatibility(working);
  const withinBudget = finalPrice <= budget;

  return {
    slots: working,
    totalPrice: finalPrice,
    compatibility,
    guard: {
      budget,
      originalPrice,
      finalPrice,
      status: withinBudget ? "auto_fitted_to_budget" : "impossible_under_budget",
      adjustments,
      minPossiblePrice: withinBudget ? undefined : finalPrice,
    },
  };
}

export function createCelesteTools(scope?: {
  userId?: string;
  sessionId?: string;
  autoExecute?: boolean;
}) {
  const scopedUserId = scope?.userId;
  const scopedSessionId = scope?.sessionId;
  const isAutoExecute = scope?.autoExecute === true;
  return {
    searchExternalParts: tool({
      description:
        "Search live PC components from external hardware data sources by category, subcategory, keyword, sort order, and optional max price.",
      inputSchema: z.object({
        category: z
          .enum([
            "cpus",
            "gpus",
            "motherboards",
            "memory",
            "storage",
            "power-supplies",
            "cooling",
            "cases",
          ])
          .optional()
          .describe("Hardware category ID"),
        sub: z.string().optional().describe("Optional subcategory ID such as amd-ryzen, nvidia-rtx, ddr5, ddr4"),
        q: z.string().optional().describe("Keyword query such as RTX 4070, Ryzen 5, RX 6600, AM4, AM5, 650W"),
        maxPrice: z.number().positive().optional().describe("Optional maximum price in USD"),
        sort: z
          .enum(["price-asc", "price-desc"])
          .optional()
          .describe("Sort order by price. Always pass 'price-asc' for budget builds under $800."),
        limit: z.number().int().min(1).max(12).default(5),
      }),
      execute: async ({ category, sub, q, maxPrice, sort, limit }) => {
        const { products, usedBackup } = await listProducts({
          category,
          sub,
          q,
          sort,
          limit: maxPrice ? 120 : limit,
        });

        const filtered = (
          typeof maxPrice === "number"
            ? products.filter((p) => p.price <= maxPrice)
            : products
        ).slice(0, limit);

        return {
          category: category ?? "all",
          categoryLabel: category ? (CATEGORY_LABELS[category] ?? category) : "🔍 Linh kiện PC",
          count: filtered.length,
          usedBackup,
          products: filtered.map((p) => ({
            id: p.id,
            categoryId: p.categoryId,
            subcategoryId: p.subcategoryId,
            brand: p.brand,
            title: p.title,
            price: p.price,
            source: p.source ?? "pc-part-dataset",
            purchasableInStore: p.source !== "vantaspec",
            externalUrl: p.externalUrl,
            socket: p.socket,
            specs: p.specs.slice(0, 4),
            specsDetail: p.specsDetail,
            varietyId: p.varieties[0]?.id ?? "standard",
          })),
        };
      },
    }),

    searchPrebuiltPcs: tool({
      description:
        "Fetch prebuilt desktop PCs from external retail sources (Google Shopping / Best Buy / reference listings) filtered by budget range, use case, or keyword. NOTE: These are external reference listings and CANNOT be added to CoreForge's cart.",
      inputSchema: z.object({
        q: z.string().optional().describe("Optional keyword such as RTX, Gaming, Creator"),
        minPrice: z.number().nonnegative().optional(),
        maxPrice: z.number().positive().optional(),
        useCase: z.enum(["gaming", "workstation", "budget", "ai"]).optional(),
      }),
      execute: async ({ q, minPrice, maxPrice, useCase }) => {
        const prebuilts = await listPrebuiltPcs({ q, minPrice, maxPrice, useCase });
        return {
          count: prebuilts.length,
          purchasableInStoreCart: false,
          storeCartNote:
            "These prebuilt PCs are external listings and are NOT in CoreForge's purchasable cart catalog. Never call prepareMfeAction(ADD_TO_CART) for them. If the user wants to buy one, explain it is an external listing (share its externalUrl if available) and invite them to pick existing PC parts from our store or build an equivalent custom PC.",
          prebuilts,
        };
      },
    }),

    proposePcBuild: tool({
      description:
        "Assemble and persist the recommended PC build using real product IDs returned by searchExternalParts, together with a clear performance assessment and 1-2 alternative build options (cheaper/stronger) so the user can compare and switch in 1 click.",
      inputSchema: z.object({
        name: z.string().min(2).max(90).describe("Descriptive build title"),
        budget: z.number().positive().optional().describe("Target user budget in USD"),
        slotProductIds: SLOT_PRODUCT_IDS_SCHEMA.describe(
          "Map of PC build slot keys to real productId strings for the primary recommended build"
        ),
        performanceSummary: z
          .object({
            targetWorkload: z.string().describe("User's target game/workload e.g. 'Valorant 1080p Medium'"),
            expectedFps: z.string().describe("Expected FPS / performance e.g. 'Valorant 1080p Medium: ~220-260 FPS (vượt xa 80 FPS)'"),
            verdict: z.string().describe("Short verdict on value & suitability"),
            highlights: z.array(z.string()).max(4).optional(),
          })
          .optional(),
        alternatives: z
          .array(
            z.object({
              tier: z.enum(["budget", "upgrade", "alternative"]),
              name: z.string().min(2).max(80),
              tagline: z.string().describe("Short comparison note e.g. 'Tiết kiệm hơn ~$90, vẫn đạt >150 FPS Valorant'"),
              expectedFps: z.string().describe("Expected FPS summary for this alternative"),
              slotProductIds: SLOT_PRODUCT_IDS_SCHEMA,
            })
          )
          .max(2)
          .optional()
          .describe("1-2 alternative complete builds (slightly cheaper or stronger) using real productIds"),
      }),
      execute: async ({ name, budget, slotProductIds, performanceSummary, alternatives }) => {
        const primary = await resolveSlotsMap(slotProductIds);

        // Step 1: Deterministic Compatibility Auto-Repair (fixes minor case/RAM/PSU mismatches)
        const repairedPrimary = await autoRepairCompatibility(primary.slots);

        // Step 2: Hard Budget Guard + Deterministic Auto-Fit when a budget ceiling is provided
        let finalSlots = repairedPrimary.slots;
        let budgetGuard: BudgetGuardReport | undefined;

        if (typeof budget === "number" && budget > 0) {
          const fitted = await autoFitBuildToBudget(repairedPrimary.slots, budget);
          finalSlots = fitted.slots;
          budgetGuard = {
            ...fitted.guard,
            adjustments: [...repairedPrimary.repairs, ...fitted.guard.adjustments],
          };
        }

        const build = await saveActiveBuild(
          {
            name,
            budget,
            slots: finalSlots,
          },
          scopedUserId,
          scopedSessionId
        );

        const resolvedAlternatives = alternatives
          ? await Promise.all(
              alternatives.map(async (alt) => {
                const resolved = await resolveSlotsMap(alt.slotProductIds);
                const repairedAlt = await autoRepairCompatibility(resolved.slots);
                let altSlots = repairedAlt.slots;
                let altTotal = computeSlotsPrice(altSlots);
                let altCompat = checkBuildCompatibility(altSlots);

                // Ensure "budget" alternative is strictly cheaper than the primary build
                if (alt.tier === "budget" && altTotal >= build.totalPrice && build.totalPrice > 280) {
                  const targetAltBudget = Math.max(250, Math.floor(build.totalPrice * 0.88));
                  const fittedAlt = await autoFitBuildToBudget(altSlots, targetAltBudget);
                  altSlots = fittedAlt.slots;
                  altTotal = fittedAlt.totalPrice;
                  altCompat = fittedAlt.compatibility;
                }

                return {
                  tier: alt.tier,
                  name: alt.name,
                  tagline: alt.tagline,
                  expectedFps: alt.expectedFps,
                  totalPrice: altTotal,
                  compatibility: altCompat,
                  slots: altSlots,
                };
              })
            )
          : [];

        return {
          build,
          budgetGuard,
          performanceSummary,
          alternatives: resolvedAlternatives,
          unresolvedIds: primary.unresolvedIds,
          action: {
            type: "LOAD_PC_BUILD" as const,
            requiresConfirmation: false,
            payload: { buildId: build.id, targetZone: "/builder" },
          },
        };
      },
    }),

    swapBuildPart: tool({
      description:
        "Swap or clear a single hardware slot in the active PC build draft and immediately re-evaluate compatibility and PSU wattage.",
      inputSchema: z.object({
        slot: SLOT_ENUM,
        productId: z.string().nullable().describe("New productId from searchExternalParts, or null to remove slot"),
      }),
      execute: async ({ slot, productId }) => {
        const build = await swapBuildSlotPart(
          { slot, productId },
          scopedUserId,
          scopedSessionId
        );
        return {
          swappedSlot: slot,
          build,
          action: {
            type: "SWAP_BUILD_PART" as const,
            requiresConfirmation: false,
            payload: { slot, productId, buildId: build.id },
          },
        };
      },
    }),

    compareProductsAndBenchmarks: tool({
      description:
        "Compare 2 to 3 PC parts side-by-side by hardware specifications and fetch live benchmark / game FPS insights with web citations via Tavily Search.",
      inputSchema: z.object({
        productIds: z
          .array(z.string())
          .max(3)
          .optional()
          .describe("Optional real product IDs to inspect specs from catalog"),
        partNames: z
          .array(z.string())
          .min(2)
          .max(3)
          .describe("Human-readable names of the 2-3 parts to compare (e.g. ['RTX 4070 Super', 'RX 7800 XT'])"),
        gameOrWorkload: z
          .string()
          .optional()
          .describe("Optional game or workload context such as 'Cyberpunk 2077 1440p' or 'Blender rendering'"),
      }),
      execute: async ({ productIds, partNames, gameOrWorkload }) => {
        const resolvedProducts = productIds
          ? (await Promise.all(productIds.map((id) => getProductById(id)))).filter(
              (p): p is CatalogProduct => Boolean(p)
            )
          : [];

        const query = `${partNames.join(" vs ")} benchmark performance ${
          gameOrWorkload ?? "gaming 1440p fps"
        }`;
        const liveBenchmarks = await searchLiveBenchmarks(query, 4);

        return {
          comparedParts: partNames,
          workload: gameOrWorkload ?? "1440p Gaming & Productivity",
          catalogSpecs: resolvedProducts.map((p) => ({
            id: p.id,
            title: p.title,
            brand: p.brand,
            price: p.price,
            specs: p.specs,
            specsDetail: p.specsDetail,
          })),
          liveBenchmarks,
        };
      },
    }),

    prepareMfeAction: tool({
      description:
        "Prepare an interactive Micro-Frontend UI action such as filtering /shopping, navigating to /builder or /checkout, or proposing a Human-in-the-Loop confirmation card to add store-catalog parts or an active PC build to the shopping cart. ONLY use ADD_TO_CART for productIds that exist in CoreForge's store catalog (purchasableInStore: true). NEVER use ADD_TO_CART for external prebuilt PCs or non-store listings.",
      inputSchema: z.object({
        type: z.enum([
          "ADD_TO_CART",
          "ADD_BUILD_TO_CART",
          "APPLY_SHOPPING_FILTER",
          "NAVIGATE_ZONE",
          "CONFIRM_CHECKOUT",
        ]),
        label: z.string().describe("Button label displayed to the user"),
        requiresConfirmation: z
          .boolean()
          .describe("Must be true for ADD_TO_CART, ADD_BUILD_TO_CART, and CONFIRM_CHECKOUT"),
        payload: z
          .record(z.string(), z.unknown())
          .describe("Structured payload for the target MFE (e.g. productId, varietyId, quantity, category, sub, q, href)"),
      }),
      execute: async ({ type, label, requiresConfirmation, payload }) => {
        if (type === "ADD_TO_CART") {
          const productId =
            typeof payload.productId === "string" ? payload.productId.trim() : "";
          const storeProduct = productId ? await getProductById(productId) : undefined;

          if (!storeProduct) {
            return {
              blocked: true,
              reason: "NOT_IN_STORE_CATALOG",
              productId: productId || null,
              message:
                "Sản phẩm này đến từ nguồn tham khảo bên ngoài và không tồn tại trong kho linh kiện CoreForge nên không thể thêm vào giỏ hàng.",
              guidance:
                "Do NOT offer to add this item to the cart. Politely explain to the user that it is an external listing not sold through CoreForge's cart (include its external retailer link if available from earlier tool results), and invite the user to pick existing PC parts from CoreForge's store or ask you to assemble an equivalent custom build.",
            };
          }

          const requestedVarietyId =
            typeof payload.varietyId === "string" ? payload.varietyId : undefined;
          const resolvedVariety =
            (requestedVarietyId
              ? storeProduct.varieties.find((v) => v.id === requestedVarietyId)
              : undefined) ?? storeProduct.varieties[0];
          const safeQuantity =
            typeof payload.quantity === "number" && Number.isFinite(payload.quantity)
              ? Math.max(1, Math.min(99, Math.floor(payload.quantity)))
              : 1;
          const normalizedPayload = {
            ...payload,
            productId: storeProduct.id,
            varietyId: resolvedVariety.id,
            quantity: safeQuantity,
          };

          if (isAutoExecute) {
            const batch = await addCartItemsBatch(
              [
                {
                  productId: storeProduct.id,
                  varietyId: resolvedVariety.id,
                  quantity: safeQuantity,
                },
              ],
              scopedUserId
            );
            const execMsg = `Đã tự động thêm ${batch.addedCount}x ${storeProduct.title} vào giỏ hàng.`;
            return {
              autoExecuted: true,
              cartTotalCount: batch.cart.totalCount,
              executionResult: {
                ok: true,
                message: execMsg,
              },
              action: {
                type,
                label,
                requiresConfirmation: false,
                payload: normalizedPayload,
              },
            };
          }

          return {
            action: {
              type,
              label,
              requiresConfirmation: true,
              payload: normalizedPayload,
            },
          };
        }

        if (type === "ADD_BUILD_TO_CART") {
          const activeBuild = await getActiveBuild(scopedUserId, scopedSessionId);
          if (activeBuild.compatibility.filledSlots === 0) {
            return {
              blocked: true,
              reason: "EMPTY_BUILD",
              message: "Hiện chưa có cấu hình PC nào trong PC Builder để thêm vào giỏ hàng.",
              guidance:
                "Tell the user there is no active PC build yet and offer to assemble one using existing PC parts from CoreForge's store.",
            };
          }

          if (isAutoExecute) {
            const batch = await addActiveBuildToCartBatch(scopedUserId, scopedSessionId);
            const execMsg = `Đã tự động thêm toàn bộ ${batch.addedCount} linh kiện của cấu hình "${batch.buildName}" vào giỏ hàng.`;
            return {
              autoExecuted: true,
              cartTotalCount: batch.cart.totalCount,
              executionResult: {
                ok: true,
                message: execMsg,
              },
              action: {
                type,
                label,
                requiresConfirmation: false,
                payload,
              },
            };
          }
        }

        if (isAutoExecute) {
          const execMsg =
            type === "CONFIRM_CHECKOUT"
              ? "Đang tự động chuyển sang trang thanh toán (/checkout)..."
              : type === "APPLY_SHOPPING_FILTER"
                ? "Đã tự động áp dụng bộ lọc linh kiện trong /shopping."
                : `Đang tự động chuyển hướng tới ${
                    typeof payload.href === "string" ? payload.href : "/"
                  }...`;

          return {
            autoExecuted: true,
            executionResult: {
              ok: true,
              message: execMsg,
            },
            action: {
              type,
              label,
              requiresConfirmation: false,
              payload,
            },
          };
        }

        const mustConfirm =
          type === "ADD_BUILD_TO_CART" || type === "CONFIRM_CHECKOUT"
            ? true
            : requiresConfirmation;

        return {
          action: {
            type,
            label,
            requiresConfirmation: mustConfirm,
            payload,
          },
        };
      },
    }),
  };
}
