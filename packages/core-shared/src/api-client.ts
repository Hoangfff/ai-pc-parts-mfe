import type {
  CartSnapshot,
  CatalogProduct,
  CategorySummary,
  ProfileSnapshot,
  PurchaseOrder,
  SubCategory,
  UserProfileData,
} from "./types";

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
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody?.error ?? `API Error (${response.status}) on ${url}`);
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
