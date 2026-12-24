import { tool } from "ai";
import { z } from "zod";
import type {
  CatalogProduct,
  PcBuildSlotItem,
  PcBuildSlotKey,
} from "@repo/core-shared";
import {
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

export function createCelesteTools() {
  return {
    searchExternalParts: tool({
      description:
        "Search live PC components from external hardware data sources by category, subcategory, keyword, and optional max price.",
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
        sub: z.string().optional().describe("Optional subcategory ID such as amd-ryzen, nvidia-rtx, ddr5"),
        q: z.string().optional().describe("Keyword query such as RTX 4070, Ryzen 7, AM5, 850W"),
        maxPrice: z.number().positive().optional().describe("Optional maximum price in USD"),
        limit: z.number().int().min(1).max(12).default(6),
      }),
      execute: async ({ category, sub, q, maxPrice, limit }) => {
        const { products, usedBackup } = await listProducts({
          category,
          sub,
          q,
          limit: maxPrice ? 40 : limit,
        });

        const filtered = (
          typeof maxPrice === "number"
            ? products.filter((p) => p.price <= maxPrice)
            : products
        ).slice(0, limit);

        return {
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
        "Fetch prebuilt desktop PCs from external retail/hardware sources filtered by budget range, use case, or keyword.",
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
          prebuilts,
        };
      },
    }),

    proposePcBuild: tool({
      description:
        "Assemble and persist a complete or partial custom PC build using real product IDs returned by searchExternalParts. Automatically runs the deterministic hardware compatibility & PSU wattage engine.",
      inputSchema: z.object({
        name: z.string().min(2).max(80).describe("Descriptive build title"),
        budget: z.number().positive().optional().describe("Target user budget in USD"),
        slotProductIds: z
          .object({
            cpu: z.string().optional(),
            motherboard: z.string().optional(),
            gpu: z.string().optional(),
            ram: z.string().optional(),
            storage: z.string().optional(),
            psu: z.string().optional(),
            cooler: z.string().optional(),
            case: z.string().optional(),
          })
          .describe("Map of PC build slot keys to real productId strings"),
      }),
      execute: async ({ name, budget, slotProductIds }) => {
        const entries = Object.entries(slotProductIds).filter(
          (entry): entry is [PcBuildSlotKey, string] => Boolean(entry[1])
        );

        const resolvedSlots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = {};
        const unresolvedIds: string[] = [];

        await Promise.all(
          entries.map(async ([slot, productId]) => {
            const product = await getProductById(productId);
            if (product) {
              resolvedSlots[slot] = toSlotItem(product);
            } else {
              unresolvedIds.push(`${slot}:${productId}`);
            }
          })
        );

        const build = await saveActiveBuild({
          name,
          budget,
          slots: resolvedSlots,
        });

        return {
          build,
          unresolvedIds,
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
        const build = await swapBuildSlotPart({ slot, productId });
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
        "Prepare an interactive Micro-Frontend UI action such as filtering /shopping, navigating to /builder or /checkout, or proposing a Human-in-the-Loop confirmation card to add items or an entire PC build to the shopping cart.",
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
        const mustConfirm =
          type === "ADD_TO_CART" ||
          type === "ADD_BUILD_TO_CART" ||
          type === "CONFIRM_CHECKOUT"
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
