import type {
  AuthSessionSnapshot,
  CartSnapshot,
  CatalogProduct,
  CategorySummary,
  CompatibilityReport,
  PcBuildDraft,
  PcBuildSlotItem,
  PcBuildSlotKey,
  PrebuiltPc,
  ProfileSnapshot,
  PurchaseOrder,
  SourcesHealthReport,
  SubCategory,
  UserProfileData,
} from "./types";
import {
  generateChatSessionId,
  getActiveChatSessionId,
  getIdentityHeaders,
  getOrCreateGuestId,
  notifyAuthUpdated,
  resetGuestId,
  setActiveChatSessionId,
} from "./auth-identity";

export const CART_UPDATED_EVENT = "coreforge:cart-updated";
export const BUILD_UPDATED_EVENT = "coreforge:build-updated";
const MFE_BRIDGE_CHANNEL = "coreforge-mfe-bridge";
const API_CLIENT_SENDER_ID =
  typeof window !== "undefined"
    ? `api-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    : "ssr";

function postBridgeUpdate(type: "cart-updated" | "build-updated", payload: unknown): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(MFE_BRIDGE_CHANNEL);
    ch.postMessage({
      senderId: API_CLIENT_SENDER_ID,
      type,
      payload,
      timestamp: Date.now(),
    });
    ch.close();
  } catch {
    // ignore BroadcastChannel restrictions
  }
}

function notifyCartUpdated(snapshot: CartSnapshot): void {
  if (typeof window !== "undefined") {
    const detail = { totalCount: snapshot.totalCount };
    window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail }));
    postBridgeUpdate("cart-updated", detail);
  }
}

function notifyBuildUpdated(build: PcBuildDraft): void {
  if (typeof window !== "undefined") {
    const detail = { build };
    window.dispatchEvent(new CustomEvent(BUILD_UPDATED_EVENT, { detail }));
    postBridgeUpdate("build-updated", detail);
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...getIdentityHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const err = new Error(errorBody?.error ?? `API Error (${response.status}) on ${url}`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = response.status;
    err.code = typeof errorBody?.code === "string" ? errorBody.code : undefined;
    throw err;
  }
  return response.json() as Promise<T>;
}

export async function fetchCategories(): Promise<CategorySummary[]> {
  const data = await requestJson<{ categories: CategorySummary[] }>("/api/categories");
  return data.categories;
}

export async function fetchSubcategories(categoryId: string): Promise<SubCategory[]> {
  const data = await requestJson<{ subcategories: SubCategory[] }>(
    `/api/categories/${encodeURIComponent(categoryId)}/subcategories`
  );
  return data.subcategories;
}

export async function fetchProducts(params?: {
  category?: string;
  sub?: string;
  q?: string;
  limit?: number;
}): Promise<CatalogProduct[]> {
  const search = new URLSearchParams();
  if (params?.category) search.set("category", params.category);
  if (params?.sub) search.set("sub", params.sub);
  if (params?.q) search.set("q", params.q);
  if (typeof params?.limit === "number") search.set("limit", String(params.limit));
  const queryString = search.toString();
  const url = queryString ? `/api/products?${queryString}` : "/api/products";
  const data = await requestJson<{ products: CatalogProduct[] }>(url);
  return data.products;
}

export async function fetchProductById(productId: string): Promise<CatalogProduct> {
  const data = await requestJson<{ product: CatalogProduct }>(
    `/api/products/${encodeURIComponent(productId)}`
  );
  return data.product;
}

export async function fetchPrebuiltPcs(params?: {
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  useCase?: PrebuiltPc["useCase"];
}): Promise<PrebuiltPc[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (typeof params?.minPrice === "number") search.set("minPrice", String(params.minPrice));
  if (typeof params?.maxPrice === "number") search.set("maxPrice", String(params.maxPrice));
  if (params?.useCase) search.set("useCase", params.useCase);
  const queryString = search.toString();
  const url = queryString ? `/api/prebuilts?${queryString}` : "/api/prebuilts";
  const data = await requestJson<{ prebuilts: PrebuiltPc[] }>(url);
  return data.prebuilts;
}

export async function fetchBuildDraft(): Promise<PcBuildDraft> {
  const data = await requestJson<{ build: PcBuildDraft }>("/api/build");
  return data.build;
}

export async function saveBuildDraftApi(payload: {
  name?: string;
  budget?: number;
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
}): Promise<PcBuildDraft> {
  const data = await requestJson<{ build: PcBuildDraft }>("/api/build", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  notifyBuildUpdated(data.build);
  return data.build;
}

export async function swapBuildPartApi(payload: {
  slot: PcBuildSlotKey;
  productId: string | null;
  varietyId?: string;
}): Promise<PcBuildDraft> {
  const data = await requestJson<{ build: PcBuildDraft }>("/api/build", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  notifyBuildUpdated(data.build);
  return data.build;
}

export async function clearBuildDraftApi(): Promise<PcBuildDraft> {
  const data = await requestJson<{ build: PcBuildDraft }>("/api/build", {
    method: "DELETE",
  });
  notifyBuildUpdated(data.build);
  return data.build;
}

export async function checkBuildCompatibilityApi(
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem | CatalogProduct>>
): Promise<CompatibilityReport> {
  return requestJson<CompatibilityReport>("/api/build/compatibility", {
    method: "POST",
    body: JSON.stringify({ slots }),
  });
}

export async function fetchSourcesHealth(): Promise<SourcesHealthReport> {
  return requestJson<SourcesHealthReport>("/api/health/sources");
}

export async function fetchCart(): Promise<CartSnapshot> {
  return requestJson<CartSnapshot>("/api/cart");
}

export async function addToCartApi(payload: {
  productId: string;
  varietyId: string;
  quantity: number;
}): Promise<CartSnapshot> {
  const snapshot = await requestJson<CartSnapshot>("/api/cart", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  notifyCartUpdated(snapshot);
  return snapshot;
}

export interface CartBatchResult extends CartSnapshot {
  alreadyExecuted?: boolean;
  addedCount?: number;
  buildName?: string;
  message?: string;
}

export async function addBuildToCartBatchApi(payload: {
  actionId?: string;
  fromActiveBuild?: boolean;
  buildName?: string;
  items?: Array<{ productId: string; varietyId?: string; quantity?: number }>;
}): Promise<CartBatchResult> {
  const result = await requestJson<CartBatchResult>("/api/cart/batch", {
    method: "POST",
    keepalive: true,
    body: JSON.stringify(payload),
  });
  notifyCartUpdated(result);
  return result;
}

export async function updateCartItemApi(lineId: string, quantity: number): Promise<CartSnapshot> {
  const snapshot = await requestJson<CartSnapshot>("/api/cart", {
    method: "PATCH",
    body: JSON.stringify({ lineId, quantity }),
  });
  notifyCartUpdated(snapshot);
  return snapshot;
}

export async function removeCartItemApi(lineId: string): Promise<CartSnapshot> {
  const snapshot = await requestJson<CartSnapshot>(
    `/api/cart?lineId=${encodeURIComponent(lineId)}`,
    { method: "DELETE" }
  );
  notifyCartUpdated(snapshot);
  return snapshot;
}

export async function clearCartApi(): Promise<CartSnapshot> {
  const snapshot = await requestJson<CartSnapshot>("/api/cart?all=true", {
    method: "DELETE",
  });
  notifyCartUpdated(snapshot);
  return snapshot;
}

export async function placeOrderApi(payload: {
  shippingMethod: "express" | "nextday";
  promoApplied?: boolean;
}): Promise<{ order: PurchaseOrder; cart: CartSnapshot }> {
  const result = await requestJson<{ order: PurchaseOrder; cart: CartSnapshot }>("/api/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  notifyCartUpdated(result.cart);
  return result;
}

export async function fetchProfile(): Promise<ProfileSnapshot> {
  return requestJson<ProfileSnapshot>("/api/profile");
}

export async function updateProfileApi(
  profile: UserProfileData
): Promise<{ profile: UserProfileData }> {
  return requestJson<{ profile: UserProfileData }>("/api/profile", {
    method: "PUT",
    body: JSON.stringify(profile),
  });
}

export async function fetchAuthMe(): Promise<AuthSessionSnapshot> {
  return requestJson<AuthSessionSnapshot>("/api/auth/me");
}

export async function registerApi(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthSessionSnapshot & { cart?: CartSnapshot; build?: PcBuildDraft }> {
  const res = await requestJson<
    AuthSessionSnapshot & { cart?: CartSnapshot; build?: PcBuildDraft }
  >("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      guestId: getOrCreateGuestId(),
      sessionId: getActiveChatSessionId(),
    }),
  });
  notifyAuthUpdated({ authenticated: res.authenticated, user: res.user });
  if (res.cart) notifyCartUpdated(res.cart);
  if (res.build) notifyBuildUpdated(res.build);
  return res;
}

export async function loginApi(payload: {
  email: string;
  password: string;
}): Promise<AuthSessionSnapshot & { cart?: CartSnapshot; build?: PcBuildDraft }> {
  const res = await requestJson<
    AuthSessionSnapshot & { cart?: CartSnapshot; build?: PcBuildDraft }
  >("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      guestId: getOrCreateGuestId(),
      sessionId: getActiveChatSessionId(),
    }),
  });
  notifyAuthUpdated({ authenticated: res.authenticated, user: res.user });
  if (res.cart) notifyCartUpdated(res.cart);
  if (res.build) notifyBuildUpdated(res.build);
  return res;
}

export async function logoutApi(): Promise<AuthSessionSnapshot> {
  await requestJson<AuthSessionSnapshot>("/api/auth/logout", {
    method: "POST",
  });
  const nextGuestId = resetGuestId();
  setActiveChatSessionId(generateChatSessionId());
  const snapshot: AuthSessionSnapshot = {
    authenticated: false,
    user: null,
    guestId: nextGuestId,
  };
  notifyAuthUpdated(snapshot);
  notifyCartUpdated({ items: [], totalCount: 0, subtotal: 0 });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(BUILD_UPDATED_EVENT, { detail: {} }));
    postBridgeUpdate("build-updated", {});
  }
  return snapshot;
}
