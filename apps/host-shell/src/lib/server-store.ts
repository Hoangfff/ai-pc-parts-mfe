import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import {
  CATEGORIES_SEED,
  INITIAL_PROFILE_SEED,
  PRODUCTS_SEED,
  SUBCATEGORIES_SEED,
  type AuthUser,
  type CartLineItem,
  type CartSnapshot,
  type CatalogProduct,
  type CategorySummary,
  type ProfileSnapshot,
  type PurchaseOrder,
  type SubCategory,
  type UserProfileData,
} from "@repo/core-shared";
import {
  extractAuthUserIdFromRequest,
  extractGuestIdFromRequest,
  hashPassword,
  verifyPassword,
  type RequestIdentity,
} from "./auth-service";

interface StoredUserRecord {
  id: string;
  email: string;
  name: string;
  avatarInitials: string;
  passwordHash: string;
  createdAt: string;
}

interface PersistedState {
  users: Record<string, StoredUserRecord>;
  cartsByUser: Record<string, CartLineItem[]>;
  profilesByUser: Record<string, UserProfileData>;
  ordersByUser: Record<string, PurchaseOrder[]>;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "mock-db.json");

const globalForStore = globalThis as unknown as {
  __coreforgeMemStore?: PersistedState;
};

export async function simulateDelay(ms = 120): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function makeInitials(name: string): string {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "CF";
}

function createInitialState(): PersistedState {
  return {
    users: {},
    cartsByUser: {},
    profilesByUser: {},
    ordersByUser: {},
  };
}

function readState(): PersistedState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
        cartsByUser:
          parsed.cartsByUser && typeof parsed.cartsByUser === "object"
            ? parsed.cartsByUser
            : {},
        profilesByUser:
          parsed.profilesByUser && typeof parsed.profilesByUser === "object"
            ? parsed.profilesByUser
            : {},
        ordersByUser:
          parsed.ordersByUser && typeof parsed.ordersByUser === "object"
            ? parsed.ordersByUser
            : {},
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

function toPublicUser(rec: StoredUserRecord): AuthUser {
  return {
    id: rec.id,
    email: rec.email,
    name: rec.name,
    avatarInitials: rec.avatarInitials,
    createdAt: rec.createdAt,
  };
}

function buildCartSnapshot(items: CartLineItem[]): CartSnapshot {
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
  );
  return { items, totalCount, subtotal };
}

/* ----------------------------- IDENTITY & AUTH ----------------------------- */

export function resolveRequestIdentity(request: NextRequest): RequestIdentity {
  const guestId = extractGuestIdFromRequest(request);
  const authUid = extractAuthUserIdFromRequest(request);
  if (authUid) {
    const state = readState();
    const record = state.users[authUid];
    if (record) {
      return {
        isAuthenticated: true,
        userId: record.id,
        guestId,
        user: toPublicUser(record),
      };
    }
  }
  return {
    isAuthenticated: false,
    userId: guestId,
    guestId,
    user: null,
  };
}

export function mergeGuestToUser(guestId: string | undefined, userId: string): CartSnapshot {
  const state = readState();
  const userCart = state.cartsByUser[userId] ?? [];

  if (guestId && guestId.startsWith("guest-") && guestId !== userId) {
    const guestCart = state.cartsByUser[guestId] ?? [];
    if (guestCart.length > 0) {
      const mergedMap = new Map<string, CartLineItem>();
      for (const item of userCart) {
        mergedMap.set(`${item.productId}::${item.varietyId}`, { ...item });
      }
      for (const gItem of guestCart) {
        const key = `${gItem.productId}::${gItem.varietyId}`;
        const existing = mergedMap.get(key);
        if (existing) {
          mergedMap.set(key, {
            ...existing,
            quantity: Math.min(99, existing.quantity + gItem.quantity),
          });
        } else {
          mergedMap.set(key, { ...gItem, id: key });
        }
      }
      state.cartsByUser[userId] = Array.from(mergedMap.values());
      delete state.cartsByUser[guestId];
      writeState(state);
    }
  }

  return buildCartSnapshot(state.cartsByUser[userId] ?? []);
}

export function registerUser(params: {
  name: string;
  email: string;
  password: string;
  guestId?: string;
}): { user: AuthUser; cart: CartSnapshot } {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;

  if (name.length < 2) {
    throw new Error("Tên hiển thị cần tối thiểu 2 ký tự.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Địa chỉ email không hợp lệ.");
  }
  if (password.length < 6) {
    throw new Error("Mật khẩu cần tối thiểu 6 ký tự.");
  }

  const state = readState();
  const exists = Object.values(state.users).some((u) => u.email === email);
  if (exists) {
    throw new Error("Email này đã được đăng ký. Vui lòng đăng nhập.");
  }

  const id = `usr-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const avatarInitials = makeInitials(name);

  const record: StoredUserRecord = {
    id,
    email,
    name,
    avatarInitials,
    passwordHash: hashPassword(password),
    createdAt: now,
  };

  state.users[id] = record;
  state.profilesByUser[id] = {
    ...structuredClone(INITIAL_PROFILE_SEED),
    name,
    email,
    phone: "",
    avatarInitials,
    memberSince: String(new Date().getFullYear()),
  };
  state.ordersByUser[id] = [];
  state.cartsByUser[id] = [];
  writeState(state);

  const cart = mergeGuestToUser(params.guestId, id);
  return { user: toPublicUser(record), cart };
}

export function authenticateUser(params: {
  email: string;
  password: string;
  guestId?: string;
}): { user: AuthUser; cart: CartSnapshot } {
  const email = params.email.trim().toLowerCase();
  const state = readState();
  const found = Object.values(state.users).find((u) => u.email === email);
  if (!found || !verifyPassword(params.password, found.passwordHash)) {
    throw new Error("Email hoặc mật khẩu không chính xác.");
  }

  const cart = mergeGuestToUser(params.guestId, found.id);
  return { user: toPublicUser(found), cart };
}

/* --------------------------------- CATALOG --------------------------------- */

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

/* ----------------------------- CART & ORDERS ------------------------------- */

export function getCartSnapshot(userId: string): CartSnapshot {
  const state = readState();
  return buildCartSnapshot(state.cartsByUser[userId] ?? []);
}

export function addCartItem(
  userId: string,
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
  const cart = state.cartsByUser[userId] ?? [];
  const existingIdx = cart.findIndex((item) => item.id === lineId);

  if (existingIdx >= 0) {
    cart[existingIdx] = {
      ...cart[existingIdx],
      quantity: Math.min(99, cart[existingIdx].quantity + safeQty),
    };
  } else {
    cart.push({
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

  state.cartsByUser[userId] = cart;
  writeState(state);
  return buildCartSnapshot(cart);
}

export function updateCartItemQuantity(
  userId: string,
  lineId: string,
  quantity: number
): CartSnapshot {
  const state = readState();
  const cart = state.cartsByUser[userId] ?? [];
  const nextCart =
    quantity <= 0
      ? cart.filter((item) => item.id !== lineId)
      : cart.map((item) =>
          item.id === lineId ? { ...item, quantity: Math.min(99, Math.floor(quantity)) } : item
        );
  state.cartsByUser[userId] = nextCart;
  writeState(state);
  return buildCartSnapshot(nextCart);
}

export function removeCartItem(userId: string, lineId: string): CartSnapshot {
  const state = readState();
  const cart = (state.cartsByUser[userId] ?? []).filter((item) => item.id !== lineId);
  state.cartsByUser[userId] = cart;
  writeState(state);
  return buildCartSnapshot(cart);
}

export function createOrderFromCart(
  userId: string,
  shippingMethod: "express" | "nextday",
  promoApplied = false
): { order: PurchaseOrder; cart: CartSnapshot } {
  const state = readState();
  const cart = state.cartsByUser[userId] ?? [];
  if (cart.length === 0) {
    throw new Error("Cannot place an order with an empty cart.");
  }

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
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
    shippingMethod:
      shippingMethod === "nextday" ? "Next-Day Air Priority" : "Free Express Shipping",
    items: cart.map((item) => `${item.quantity}× ${item.varietyLabel}`),
  };

  state.ordersByUser[userId] = [order, ...(state.ordersByUser[userId] ?? [])];
  state.cartsByUser[userId] = [];
  writeState(state);

  return { order, cart: buildCartSnapshot([]) };
}

/* --------------------------------- PROFILE --------------------------------- */

export function getProfileSnapshot(userId: string, isAuthenticated: boolean): ProfileSnapshot {
  if (!isAuthenticated) {
    return {
      profile: {
        name: "Tài khoản Khách (Guest)",
        email: "Chưa đăng nhập — lịch sử sẽ không được lưu khi thoát web",
        phone: "",
        avatarInitials: "GK",
        memberSince: String(new Date().getFullYear()),
        payment: {
          brand: "Chưa lưu",
          last4: "0000",
          expiry: "--/--",
          billingZip: "",
        },
      },
      orders: [],
    };
  }

  const state = readState();
  const userRec = state.users[userId];
  const profile =
    state.profilesByUser[userId] ??
    ({
      ...structuredClone(INITIAL_PROFILE_SEED),
      name: userRec?.name ?? "CoreForge Member",
      email: userRec?.email ?? "",
      avatarInitials: userRec?.avatarInitials ?? "CF",
    } as UserProfileData);

  return {
    profile,
    orders: state.ordersByUser[userId] ?? [],
  };
}

export function updateProfile(userId: string, nextProfile: UserProfileData): UserProfileData {
  const state = readState();
  const current = state.profilesByUser[userId] ?? structuredClone(INITIAL_PROFILE_SEED);
  const avatarInitials = makeInitials(nextProfile.name);

  const merged: UserProfileData = {
    ...current,
    ...nextProfile,
    avatarInitials,
    payment: {
      ...current.payment,
      ...nextProfile.payment,
    },
  };

  state.profilesByUser[userId] = merged;
  if (state.users[userId]) {
    state.users[userId].name = merged.name;
    state.users[userId].avatarInitials = avatarInitials;
  }
  writeState(state);
  return merged;
}
