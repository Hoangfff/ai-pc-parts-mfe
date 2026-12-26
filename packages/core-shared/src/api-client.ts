import type {
  AuthSessionSnapshot,
  CartSnapshot,
  CatalogProduct,
  CategorySummary,
  ProfileSnapshot,
  PurchaseOrder,
  SubCategory,
  UserProfileData,
} from "./types";
import {
  getIdentityHeaders,
  getOrCreateGuestId,
  notifyAuthUpdated,
  resetGuestId,
} from "./auth-identity";

export const CART_UPDATED_EVENT = "coreforge:cart-updated";

function notifyCartUpdated(snapshot: CartSnapshot): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(CART_UPDATED_EVENT, { detail: { totalCount: snapshot.totalCount } })
    );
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
}): Promise<CatalogProduct[]> {
  const search = new URLSearchParams();
  if (params?.category) search.set("category", params.category);
  if (params?.sub) search.set("sub", params.sub);
  if (params?.q) search.set("q", params.q);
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

export async function updateProfileApi(profile: UserProfileData): Promise<{ profile: UserProfileData }> {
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
}): Promise<AuthSessionSnapshot & { cart?: CartSnapshot }> {
  const res = await requestJson<AuthSessionSnapshot & { cart?: CartSnapshot }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      guestId: getOrCreateGuestId(),
    }),
  });
  notifyAuthUpdated({ authenticated: res.authenticated, user: res.user });
  if (res.cart) notifyCartUpdated(res.cart);
  return res;
}

export async function loginApi(payload: {
  email: string;
  password: string;
}): Promise<AuthSessionSnapshot & { cart?: CartSnapshot }> {
  const res = await requestJson<AuthSessionSnapshot & { cart?: CartSnapshot }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      guestId: getOrCreateGuestId(),
    }),
  });
  notifyAuthUpdated({ authenticated: res.authenticated, user: res.user });
  if (res.cart) notifyCartUpdated(res.cart);
  return res;
}

export async function logoutApi(): Promise<AuthSessionSnapshot> {
  const res = await requestJson<AuthSessionSnapshot>("/api/auth/logout", {
    method: "POST",
  });
  const nextGuestId = resetGuestId();
  const snapshot: AuthSessionSnapshot = {
    authenticated: false,
    user: null,
    guestId: nextGuestId,
  };
  notifyAuthUpdated(snapshot);
  notifyCartUpdated({ items: [], totalCount: 0, subtotal: 0 });
  return snapshot;
}
