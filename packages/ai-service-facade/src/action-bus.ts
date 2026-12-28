import { addBuildToCartBatchApi } from "@repo/core-shared";
import {
  broadcastMfeMessage,
  ensureMfeBridgeReplay,
  requestZoneNavigation,
} from "./mfe-bridge";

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

export interface ExecutedActionRecord {
  ok: boolean;
  message: string;
  executedAt: string;
  actionType?: AgentActionType;
}

export const AGENT_ACTION_EVENT = "coreforge:agent-action";
export const EXECUTED_ACTIONS_STORAGE_KEY = "coreforge_executed_actions";
const MAX_STORED_EXECUTED_ACTIONS = 120;

function readExecutedActionsMap(): Record<string, ExecutedActionRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(EXECUTED_ACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, ExecutedActionRecord>;
  } catch {
    return {};
  }
}

export function getExecutedAction(actionId?: string): ExecutedActionRecord | null {
  if (!actionId) return null;
  const map = readExecutedActionsMap();
  return map[actionId] ?? null;
}

export function markActionExecuted(
  actionId: string,
  record: Omit<ExecutedActionRecord, "executedAt">
): ExecutedActionRecord {
  const entry: ExecutedActionRecord = {
    ...record,
    executedAt: new Date().toISOString(),
  };
  if (typeof window === "undefined" || !actionId) return entry;

  try {
    const map = readExecutedActionsMap();
    map[actionId] = entry;

    // Trim oldest entries if storage grows beyond cap
    const keys = Object.keys(map);
    if (keys.length > MAX_STORED_EXECUTED_ACTIONS) {
      keys
        .sort((a, b) => (map[a]?.executedAt ?? "").localeCompare(map[b]?.executedAt ?? ""))
        .slice(0, keys.length - MAX_STORED_EXECUTED_ACTIONS)
        .forEach((oldKey) => {
          delete map[oldKey];
        });
    }

    window.localStorage.setItem(EXECUTED_ACTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore localStorage quota/private-mode errors
  }

  return entry;
}

export function dispatchAgentAction<T = Record<string, unknown>>(action: AgentAction<T>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AgentAction<T>>(AGENT_ACTION_EVENT, { detail: action }));
  broadcastMfeMessage("agent-action", action);
}

export function subscribeAgentAction(
  handler: (action: AgentAction) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  ensureMfeBridgeReplay();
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
  action: AgentAction,
  options?: { actionId?: string }
): Promise<{ ok: boolean; message: string; alreadyExecuted?: boolean }> {
  const actionId = options?.actionId?.trim() || undefined;
  const payload = action.payload ?? {};

  // Guard on client side as well if this one-shot actionId was already completed
  if (actionId) {
    const prior = getExecutedAction(actionId);
    if (prior?.ok) {
      return { ok: true, message: prior.message, alreadyExecuted: true };
    }
  }

  switch (action.type) {
    case "ADD_TO_CART": {
      const productId = typeof payload.productId === "string" ? payload.productId : "";
      const varietyId = typeof payload.varietyId === "string" ? payload.varietyId : "standard";
      const quantity = typeof payload.quantity === "number" ? payload.quantity : 1;
      if (!productId) {
        return { ok: false, message: "Thiếu mã sản phẩm (productId)." };
      }
      const res = await addBuildToCartBatchApi({
        actionId,
        items: [{ productId, varietyId, quantity }],
      });
      if (!res.alreadyExecuted && (res.addedCount ?? 0) <= 0) {
        return {
          ok: false,
          message:
            "Sản phẩm này không thuộc kho linh kiện CoreForge nên không thể thêm vào giỏ hàng.",
        };
      }
      const message = res.message ?? `Đã thêm ${quantity} sản phẩm vào giỏ hàng.`;
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      return { ok: true, message, alreadyExecuted: res.alreadyExecuted };
    }

    case "ADD_BUILD_TO_CART": {
      const rawItems = Array.isArray(payload.items) ? payload.items : [];
      const explicitItems = rawItems
        .filter(
          (entry): entry is { productId: string; varietyId?: string; quantity?: number } =>
            Boolean(entry && typeof entry === "object" && typeof (entry as { productId?: unknown }).productId === "string" && (entry as { productId: string }).productId.trim())
        )
        .map((entry) => ({
          productId: entry.productId.trim(),
          varietyId: typeof entry.varietyId === "string" && entry.varietyId.trim() ? entry.varietyId.trim() : "standard",
          quantity: typeof entry.quantity === "number" && entry.quantity > 0 ? Math.floor(entry.quantity) : 1,
        }));
      const buildName =
        typeof payload.buildName === "string" && payload.buildName.trim()
          ? payload.buildName.trim()
          : undefined;

      const res =
        explicitItems.length > 0
          ? await addBuildToCartBatchApi({
              actionId,
              buildName,
              items: explicitItems,
            })
          : await addBuildToCartBatchApi({
              actionId,
              fromActiveBuild: true,
            });
      if (!res.alreadyExecuted && (res.addedCount ?? 0) <= 0) {
        return {
          ok: false,
          message: "Không có linh kiện hợp lệ nào trong cấu hình để thêm vào giỏ hàng.",
        };
      }
      const message =
        res.message ??
        `Đã thêm toàn bộ ${res.addedCount ?? 0} linh kiện vào giỏ hàng.`;
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      return { ok: true, message, alreadyExecuted: res.alreadyExecuted };
    }

    case "APPLY_SHOPPING_FILTER": {
      dispatchAgentAction(action);
      if (typeof window !== "undefined") {
        const search = new URLSearchParams();
        if (typeof payload.category === "string") search.set("category", payload.category);
        if (typeof payload.sub === "string") search.set("sub", payload.sub);
        if (typeof payload.q === "string") search.set("q", payload.q);
        const qs = search.toString();
        const targetHref = qs ? `/shopping?${qs}` : "/shopping";
        if (!requestZoneNavigation(targetHref) && !window.location.pathname.startsWith("/shopping")) {
          window.location.assign(targetHref);
        }
      }
      const message = "Đã áp dụng bộ lọc sản phẩm.";
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      return { ok: true, message };
    }

    case "LOAD_PC_BUILD":
    case "SWAP_BUILD_PART": {
      dispatchAgentAction(action);
      return { ok: true, message: "Đã đồng bộ cấu hình PC." };
    }

    case "CONFIRM_CHECKOUT": {
      const message = "Đang chuyển sang trang thanh toán...";
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      if (typeof window !== "undefined" && !requestZoneNavigation("/checkout")) {
        window.location.assign("/checkout");
      }
      return { ok: true, message };
    }

    case "NAVIGATE_ZONE": {
      const href = typeof payload.href === "string" ? payload.href : "/";
      const message = `Đang chuyển hướng tới ${href}...`;
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      if (typeof window !== "undefined" && !requestZoneNavigation(href)) {
        window.location.assign(href);
      }
      return { ok: true, message };
    }

    default: {
      dispatchAgentAction(action);
      const message = `Đã thực thi hành động ${action.type}.`;
      if (actionId) {
        markActionExecuted(actionId, { ok: true, message, actionType: action.type });
      }
      return { ok: true, message };
    }
  }
}
