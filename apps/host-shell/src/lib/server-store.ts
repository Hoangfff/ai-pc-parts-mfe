import fs from "node:fs";
import path from "node:path";
import {
  CATEGORIES_SEED,
  INITIAL_CART_SEED,
  INITIAL_ORDERS_SEED,
  INITIAL_PROFILE_SEED,
  PRODUCTS_SEED,
  SUBCATEGORIES_SEED,
  type CartLineItem,
  type CartSnapshot,
  type CatalogProduct,
  type CategorySummary,
  type ProfileSnapshot,
  type PurchaseOrder,
  type SubCategory,
  type UserProfileData,
} from "@repo/core-shared";

interface PersistedState {
  cart: CartLineItem[];
  profile: UserProfileData;
  orders: PurchaseOrder[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "mock-db.json");

const globalForStore = globalThis as unknown as {
  __coreforgeMemStore?: PersistedState;
};

export async function simulateDelay(ms = 140): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function createInitialState(): PersistedState {
  return {
    cart: structuredClone(INITIAL_CART_SEED),
    profile: structuredClone(INITIAL_PROFILE_SEED),
    orders: structuredClone(INITIAL_ORDERS_SEED),
  };
}

function readState(): PersistedState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        cart: Array.isArray(parsed.cart) ? parsed.cart : structuredClone(INITIAL_CART_SEED),
        profile: parsed.profile ?? structuredClone(INITIAL_PROFILE_SEED),
        orders: Array.isArray(parsed.orders) ? parsed.orders : structuredClone(INITIAL_ORDERS_SEED),
      };
    }
    const seed = createInitialState();
    writeState(seed);
    return seed;
  } catch {
    if (!globalForStore.__coreforgeMemStore) {
      globalForStore.__coreforgeMemStore = createInitialState();
    }
    return globalForStore.__coreforgeMemStore;
  }
}

function writeState(state: PersistedState): void {
  globalForStore.__coreforgeMemStore = state;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Fallback to memory store if filesystem is unavailable
  }
}

function buildCartSnapshot(items: CartLineItem[]): CartSnapshot {
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
  );
  return { items, totalCount, subtotal };
}

export function listCategories(): CategorySummary[] {
  return CATEGORIES_SEED;
}

export function listSubcategories(categoryId: string): SubCategory[] {
  return SUBCATEGORIES_SEED.filter((sub) => sub.categoryId === categoryId);
}

export function listProducts(filters: {
  category?: string;
  sub?: string;
  q?: string;
}): CatalogProduct[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  return PRODUCTS_SEED.filter((product) => {
    if (filters.category && product.categoryId !== filters.category) return false;
    if (filters.sub && product.subcategoryId !== filters.sub) return false;
    if (query) {
      const haystack = [
        product.title,
        product.brand,
        product.modelNumber,
        product.socket ?? "",
        ...product.specs,
        ...product.varieties.map((v) => `${v.label} ${v.modelNumber}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function getProductById(productId: string): CatalogProduct | undefined {
  return PRODUCTS_SEED.find((p) => p.id === productId);
}

export function getCartSnapshot(): CartSnapshot {
  const state = readState();
  return buildCartSnapshot(state.cart);
}

export function addCartItem(
  productId: string,
  varietyId: string,
  quantity: number
): CartSnapshot {
  const product = getProductById(productId);
  if (!product) {
    throw new Error(`Product "${productId}" not found.`);
  }
  const variety = product.varieties.find((v) => v.id === varietyId) ?? product.varieties[0];
  const safeQty = Math.max(1, Math.min(99, Math.floor(quantity || 1)));
  const lineId = `${product.id}::${variety.id}`;

  const state = readState();
  const existingIdx = state.cart.findIndex((item) => item.id === lineId);

  if (existingIdx >= 0) {
    state.cart[existingIdx] = {
      ...state.cart[existingIdx],
      quantity: Math.min(99, state.cart[existingIdx].quantity + safeQty),
    };
  } else {
    state.cart.push({
      id: lineId,
      productId: product.id,
      varietyId: variety.id,
      varietyLabel: variety.label,
      brand: product.brand.toUpperCase(),
      accentLabel: product.accentLabel,
      title: product.title,
      modelNumber: variety.modelNumber,
      unitPrice: variety.price,
      originalPrice: variety.originalPrice,
      quantity: safeQty,
      seller: product.seller,
      inStock: product.inStock,
    });
  }

  writeState(state);
  return buildCartSnapshot(state.cart);
}

export function updateCartItemQuantity(lineId: string, quantity: number): CartSnapshot {
  const state = readState();
  if (quantity <= 0) {
    state.cart = state.cart.filter((item) => item.id !== lineId);
  } else {
    const safeQty = Math.min(99, Math.floor(quantity));
    state.cart = state.cart.map((item) =>
      item.id === lineId ? { ...item, quantity: safeQty } : item
    );
  }
  writeState(state);
  return buildCartSnapshot(state.cart);
}

export function removeCartItem(lineId: string): CartSnapshot {
  const state = readState();
  state.cart = state.cart.filter((item) => item.id !== lineId);
  writeState(state);
  return buildCartSnapshot(state.cart);
}

export function createOrderFromCart(
  shippingMethod: "express" | "nextday",
  promoApplied = false
): { order: PurchaseOrder; cart: CartSnapshot } {
  const state = readState();
  if (state.cart.length === 0) {
    throw new Error("Cannot place an order with an empty cart.");
  }

  const subtotal = state.cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const discount = promoApplied ? subtotal * 0.1 : 0;
  const shippingCost = shippingMethod === "nextday" ? 19.99 : 0;
  const tax = (subtotal - discount) * 0.0825;
  const grandTotal = Number((subtotal - discount + shippingCost + tax).toFixed(2));

  const orderNumber = `CF-${Math.floor(900000 + Math.random() * 99999)}`;
  const dateLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  const order: PurchaseOrder = {
    id: orderNumber,
    date: dateLabel,
    status: "Processing",
    total: grandTotal,
    shippingMethod: shippingMethod === "nextday" ? "Next-Day Air Priority" : "Free Express Shipping",
    items: state.cart.map((item) => `${item.quantity}× ${item.varietyLabel}`),
  };

  state.orders = [order, ...state.orders];
  state.cart = [];
  writeState(state);

  return { order, cart: buildCartSnapshot(state.cart) };
}

export function getProfileSnapshot(): ProfileSnapshot {
  const state = readState();
  return { profile: state.profile, orders: state.orders };
}

export function updateProfile(nextProfile: UserProfileData): UserProfileData {
  const state = readState();
  const initials = nextProfile.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  state.profile = {
    ...state.profile,
    ...nextProfile,
    avatarInitials: initials || state.profile.avatarInitials || "CF",
    payment: {
      ...state.profile.payment,
      ...nextProfile.payment,
    },
  };
  writeState(state);
  return state.profile;
}
