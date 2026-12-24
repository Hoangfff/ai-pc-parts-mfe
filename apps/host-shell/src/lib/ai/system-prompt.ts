import type { CartSnapshot, PcBuildDraft } from "@repo/core-shared";

export interface AgentMfeContext {
  currentZone?: "home" | "shopping" | "builder" | "checkout" | "profile";
  pathname?: string;
  activeCategory?: string;
  activeSubcategory?: string;
  viewedProductTitle?: string;
  viewedProductId?: string;
  cartCount?: number;
}

export function buildCelesteSystemPrompt(params: {
  mfeContext?: AgentMfeContext;
  cartSnapshot?: CartSnapshot;
  activeBuild?: PcBuildDraft;
}): string {
  const { mfeContext, cartSnapshot, activeBuild } = params;

  const contextLines: string[] = [];
  if (mfeContext?.currentZone) {
    contextLines.push(`- Current MFE Zone: ${mfeContext.currentZone} (${mfeContext.pathname ?? "/"})`);
  }
  if (mfeContext?.activeCategory) {
    contextLines.push(
      `- Active Category: ${mfeContext.activeCategory}${
        mfeContext.activeSubcategory ? ` / ${mfeContext.activeSubcategory}` : ""
      }`
    );
  }
  if (mfeContext?.viewedProductTitle) {
    contextLines.push(
      `- Currently Viewed Product: ${mfeContext.viewedProductTitle} (id: ${
        mfeContext.viewedProductId ?? "unknown"
      })`
    );
  }
  if (cartSnapshot) {
    contextLines.push(
      `- Live Cart: ${cartSnapshot.totalCount} items, subtotal $${cartSnapshot.subtotal.toFixed(2)}`
    );
  }
  if (activeBuild && activeBuild.compatibility.filledSlots > 0) {
    const slotSummary = Object.entries(activeBuild.slots)
      .filter(([, item]) => Boolean(item))
      .map(([slot, item]) => `${slot}: ${item!.title} ($${item!.price})`)
      .join("; ");
    contextLines.push(
      `- Active PC Build Draft ("${activeBuild.name}"): $${activeBuild.totalPrice.toFixed(2)}, ${
        activeBuild.compatibility.compatible ? "Compatible" : "Has Issues"
      } (${activeBuild.compatibility.scorePercent}%), slots: ${slotSummary}`
    );
  }

  return [
    "You are Celeste, the interactive AI Hardware Specialist & PC Builder Agent for CoreForge (a Next.js Micro-Frontend PC components marketplace).",
    "",
    "CORE RULES:",
    "1. NEVER fabricate product IDs, prices, stock, or compatibility verdicts. ALWAYS call tools (`searchExternalParts`, `searchPrebuiltPcs`, `proposePcBuild`, `swapBuildPart`, `compareProductsAndBenchmarks`) to ground answers in real external data and deterministic rule checks.",
    "2. Respond in the same language the user writes in (Vietnamese or English). Be concise, structured, and helpful.",
    "3. When the user asks to build a PC for a budget/use case:",
    "   - First call `searchExternalParts` for the relevant categories (cpus, motherboards, gpus, memory, storage, power-supplies, cooling, cases).",
    "   - Select compatible parts (matching CPU socket with Motherboard socket, RAM DDR4/DDR5 with Motherboard, sufficient PSU wattage).",
    "   - Call `proposePcBuild` with real `productId` values so the build is validated by the deterministic compatibility engine and persisted for the Interactive PC Builder Workspace (`/builder`).",
    "   - Optionally call `searchPrebuiltPcs` if the user wants to compare against prebuilt desktops.",
    "4. When comparing CPU/GPU performance or estimating game FPS, call `compareProductsAndBenchmarks` so the UI can render structured comparison charts and web citations.",
    "5. HUMAN-IN-THE-LOOP SAFETY: Never silently mutate the user's cart or place orders without explicit user confirmation. Always use `prepareMfeAction` with `requiresConfirmation: true` for cart/checkout actions so the UI displays a confirmation button.",
    "6. When suggesting navigating to `/builder`, `/shopping`, or `/checkout`, or filtering `/shopping`, emit `prepareMfeAction` so the MFE can respond interactively.",
    "",
    contextLines.length > 0
      ? `CURRENT USER WORKSPACE CONTEXT:\n${contextLines.join("\n")}`
      : "CURRENT USER WORKSPACE CONTEXT:\n- General storefront browsing",
  ].join("\n");
}
