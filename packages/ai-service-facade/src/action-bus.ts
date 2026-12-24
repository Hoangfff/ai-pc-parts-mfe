import {
  addToCartApi,
  fetchBuildDraft,
  type PcBuildSlotItem,
} from "@repo/core-shared";

export type AgentActionType =
  | "ADD_TO_CART"
  | "ADD_BUILD_TO_CART"
  | "COMPARE_PRODUCTS"
  | "CALCULATE_PSU"
  | "CONFIRM_CHECKOUT"
  | "APPLY_SHOPPING_FILTER"
  | "LOAD_PC_BUILD"
  | "SWAP_BUILD_PART"
  | "NAVIGATE_ZONE";

export type AgentReasoningMode = "fast" | "deep";

export interface AgentMfeContext {
  currentZone?: "home" | "shopping" | "builder" | "checkout" | "profile";
  pathname?: string;
  activeCategory?: string;
  activeSubcategory?: string;
  viewedProductTitle?: string;
  viewedProductId?: string;
  cartCount?: number;
}

export interface AgentAction<T = Record<string, unknown>> {
  type: AgentActionType;
  label?: string;
  requiresConfirmation?: boolean;
  payload: T;
}

export const AGENT_ACTION_EVENT = "coreforge:agent-action";

export function dispatchAgentAction<T = Record<string, unknown>>(action: AgentAction<T>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AgentAction<T>>(AGENT_ACTION_EVENT, { detail: action }));
}

export function subscribeAgentAction(
  handler: (action: AgentAction) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    const custom = event as CustomEvent<AgentAction>;
    if (custom.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(AGENT_ACTION_EVENT, listener);
  return () => window.removeEventListener(AGENT_ACTION_EVENT, listener);
}

export async function executeConfirmedAgentAction(
  action: AgentAction
): Promise<{ ok: boolean; message: string }> {
  const payload = action.payload ?? {};

  switch (action.type) {
    case "ADD_TO_CART": {
      const productId = typeof payload.productId === "string" ? payload.productId : "";
      const varietyId = typeof payload.varietyId === "string" ? payload.varietyId : "standard";
      const quantity = typeof payload.quantity === "number" ? payload.quantity : 1;
      if (!productId) {
        return { ok: false, message: "Thiếu mã sản phẩm (productId)." };
      }
      await addToCartApi({ productId, varietyId, quantity });
      return { ok: true, message: `Đã thêm ${quantity} sản phẩm vào giỏ hàng.` };
    }

    case "ADD_BUILD_TO_CART": {
      const build = await fetchBuildDraft();
      const slotItems = Object.values(build.slots).filter(
        (item): item is PcBuildSlotItem => Boolean(item)
      );
      if (slotItems.length === 0) {
        return { ok: false, message: "Chưa có linh kiện nào trong bản nháp PC Build." };
      }
      for (const item of slotItems) {
        await addToCartApi({
          productId: item.productId,
          varietyId: item.varietyId || "standard",
          quantity: 1,
        });
      }
      return {
        ok: true,
        message: `Đã thêm toàn bộ ${slotItems.length} linh kiện của cấu hình "${build.name}" vào giỏ hàng.`,
      };
    }

    case "APPLY_SHOPPING_FILTER": {
      dispatchAgentAction(action);
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/shopping")) {
        const search = new URLSearchParams();
        if (typeof payload.category === "string") search.set("category", payload.category);
        if (typeof payload.sub === "string") search.set("sub", payload.sub);
        if (typeof payload.q === "string") search.set("q", payload.q);
        const qs = search.toString();
        window.location.assign(qs ? `/shopping?${qs}` : "/shopping");
      }
      return { ok: true, message: "Đã áp dụng bộ lọc sản phẩm." };
    }

    case "LOAD_PC_BUILD":
    case "SWAP_BUILD_PART": {
      dispatchAgentAction(action);
      return { ok: true, message: "Đã đồng bộ cấu hình PC." };
    }

    case "CONFIRM_CHECKOUT": {
      if (typeof window !== "undefined") {
        window.location.assign("/checkout");
      }
      return { ok: true, message: "Đang chuyển sang trang thanh toán..." };
    }

    case "NAVIGATE_ZONE": {
      const href = typeof payload.href === "string" ? payload.href : "/";
      if (typeof window !== "undefined") {
        window.location.assign(href);
      }
      return { ok: true, message: `Đang chuyển hướng tới ${href}...` };
    }

    default: {
      dispatchAgentAction(action);
      return { ok: true, message: `Đã thực thi hành động ${action.type}.` };
    }
  }
}
