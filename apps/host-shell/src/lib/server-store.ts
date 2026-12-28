import crypto from "node:crypto";
import {
  DEFAULT_CHAT_SESSION_ID,
  INITIAL_PROFILE_SEED,
  calculateOrderTotals,
  checkBuildCompatibility,
  type AuthUser,
  type CartLineItem,
  type CartSnapshot,
  type CatalogProduct,
  type CategorySummary,
  type CompatibilityReport,
  type PcBuildDraft,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
  type PrebuiltPc,
  type ProfileSnapshot,
  type PurchaseOrder,
  type SourcesHealthReport,
  type SubCategory,
  type UserProfileData,
} from "@repo/core-shared";
import {
  dbCreateAppUser,
  dbGetAppUserByEmail,
  hashPassword,
  makeAvatarInitials,
  toPublicAuthUser,
  verifyPassword,
  type StoredAppUser,
} from "./auth/auth-service";
import { dbTransferGuestSessions } from "./db/agent-session-store";
import {
  createEmptyBuildDraft,
  dbClearCart,
  dbDeleteCartItem,
  dbDeleteSessionBuild,
  dbGetActiveBuild,
  dbGetCartItems,
  dbGetOrders,
  dbGetProfile,
  dbInsertOrder,
  dbMergeGuestCartAndBuilds,
  dbSaveActiveBuild,
  dbUpsertCartItem,
  dbUpsertCartItemsBatch,
  dbUpsertProfile,
  makeCartLineId,
  makeSessionBuildId,
} from "./db/cloud-store";
import { getPersistenceBackendName } from "./db/supabase-client";
import {
  checkExternalSourcesHealth,
  getExternalCategories,
  getExternalPrebuilts,
  getExternalProductById,
  getExternalSubcategories,
  searchExternalProducts,
} from "./external/external-catalog-service";

const DEFAULT_USER_ID = "default-user";

function buildCartSnapshot(items: CartLineItem[]): CartSnapshot {
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
  );
  return { items, totalCount, subtotal };
}

/* ----------------------------- AUTH & MERGE -------------------------------- */

export async function registerMemberAccount(params: {
  name: string;
  email: string;
  password: string;
  guestId?: string;
  sessionId?: string;
}): Promise<{ user: AuthUser; cart: CartSnapshot; build: PcBuildDraft }> {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;
  const sessionId = params.sessionId || DEFAULT_CHAT_SESSION_ID;

  if (name.length < 2) {
    throw new Error("Display name must be at least 2 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Please enter a valid email address.");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const existing = await dbGetAppUserByEmail(email);
  if (existing) {
    throw new Error("This email is already registered. Please sign in.");
  }

  const id = `usr-${crypto.randomUUID().slice(0, 12)}`;
  const avatarInitials = makeAvatarInitials(name);
  const record: StoredAppUser = {
    id,
    email,
    name,
    avatarInitials,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  await dbCreateAppUser(record);
  await dbUpsertProfile(id, {
    name,
    email,
    phone: "",
    avatarInitials,
    memberSince: String(new Date().getFullYear()),
    payment: {
      brand: "",
      last4: "",
      expiry: "",
      billingZip: "",
    },
  });

  // Preserve 100% of Guest's cart, PC builds, and chat sessions seamlessly!
  const [{ cartItems, activeBuild }] = await Promise.all([
    dbMergeGuestCartAndBuilds(params.guestId ?? "", id, sessionId),
    dbTransferGuestSessions(params.guestId ?? "", id),
  ]);

  return {
    user: toPublicAuthUser(record),
    cart: buildCartSnapshot(cartItems),
    build: activeBuild,
  };
}

export async function loginMemberAccount(params: {
  email: string;
  password: string;
  guestId?: string;
  sessionId?: string;
}): Promise<{ user: AuthUser; cart: CartSnapshot; build: PcBuildDraft }> {
  const email = params.email.trim().toLowerCase();
  const sessionId = params.sessionId || DEFAULT_CHAT_SESSION_ID;

  const found = await dbGetAppUserByEmail(email);
  if (!found || !verifyPassword(params.password, found.passwordHash)) {
    throw new Error("Invalid email or password.");
  }

  // Preserve 100% of Guest's cart, PC builds, and chat sessions seamlessly!
  const [{ cartItems, activeBuild }] = await Promise.all([
    dbMergeGuestCartAndBuilds(params.guestId ?? "", found.id, sessionId),
    dbTransferGuestSessions(params.guestId ?? "", found.id),
  ]);

  return {
    user: toPublicAuthUser(found),
    cart: buildCartSnapshot(cartItems),
    build: activeBuild,
  };
}

/* --------------------------- CATALOG & PREBUILTS --------------------------- */

export function listCategories(): CategorySummary[] {
  return getExternalCategories();
}

export function listSubcategories(categoryId: string): SubCategory[] {
  return getExternalSubcategories(categoryId);
}

export async function listProducts(filters: {
  category?: string;
  sub?: string;
  q?: string;
  limit?: number;
  sort?: "price-asc" | "price-desc";
}): Promise<{ products: CatalogProduct[]; usedBackup: boolean }> {
  return searchExternalProducts(filters);
}

export async function getProductById(productId: string): Promise<CatalogProduct | undefined> {
  return getExternalProductById(productId);
}

export async function listPrebuiltPcs(filters?: {
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  useCase?: PrebuiltPc["useCase"];
}): Promise<PrebuiltPc[]> {
  return getExternalPrebuilts(filters);
}

/* ----------------------------- CART & ORDERS ------------------------------- */

export async function getCartSnapshot(userId = DEFAULT_USER_ID): Promise<CartSnapshot> {
  const items = await dbGetCartItems(userId);
  return buildCartSnapshot(items);
}

export async function addCartItem(
  productId: string,
  varietyId: string,
  quantity: number,
  userId = DEFAULT_USER_ID
): Promise<CartSnapshot> {
  const product = await getExternalProductById(productId);
  if (!product) {
    throw new Error(`Product "${productId}" not found.`);
  }
  const variety = product.varieties.find((v) => v.id === varietyId) ?? product.varieties[0];
  const safeQty = Math.max(1, Math.min(99, Math.floor(quantity || 1)));
  const lineId = makeCartLineId(userId, product.id, variety.id);

  const currentItems = await dbGetCartItems(userId);
  const existing = currentItems.find((item) => item.id === lineId);

  const nextLine: CartLineItem = existing
    ? {
        ...existing,
        quantity: Math.min(99, existing.quantity + safeQty),
      }
    : {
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
      };

  await dbUpsertCartItem(userId, nextLine);
  const updated = await dbGetCartItems(userId);
  return buildCartSnapshot(updated);
}

export async function addCartItemsBatch(
  requests: Array<{ productId: string; varietyId?: string; quantity?: number }>,
  userId = DEFAULT_USER_ID
): Promise<{ cart: CartSnapshot; addedCount: number }> {
  if (requests.length === 0) {
    const current = await dbGetCartItems(userId);
    return { cart: buildCartSnapshot(current), addedCount: 0 };
  }

  const [currentItems, resolvedProducts] = await Promise.all([
    dbGetCartItems(userId),
    Promise.all(requests.map((req) => getExternalProductById(req.productId))),
  ]);

  const byLineId = new Map<string, CartLineItem>(currentItems.map((item) => [item.id, { ...item }]));
  const touchedIds = new Set<string>();
  let addedCount = 0;

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    const product = resolvedProducts[i];
    if (!product) continue;

    const variety =
      (req.varietyId ? product.varieties.find((v) => v.id === req.varietyId) : undefined) ??
      product.varieties[0];
    const safeQty = Math.max(1, Math.min(99, Math.floor(req.quantity ?? 1)));
    const lineId = makeCartLineId(userId, product.id, variety.id);

    const existing = byLineId.get(lineId);
    const nextLine: CartLineItem = existing
      ? {
          ...existing,
          quantity: Math.min(99, existing.quantity + safeQty),
        }
      : {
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
        };

    byLineId.set(lineId, nextLine);
    touchedIds.add(lineId);
    addedCount += safeQty;
  }

  const linesToUpsert = Array.from(touchedIds)
    .map((id) => byLineId.get(id))
    .filter((line): line is CartLineItem => Boolean(line));

  await dbUpsertCartItemsBatch(userId, linesToUpsert);
  const updated = await dbGetCartItems(userId);
  return { cart: buildCartSnapshot(updated), addedCount };
}

export async function addActiveBuildToCartBatch(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<{
  cart: CartSnapshot;
  addedCount: number;
  buildName: string;
}> {
  const [build, currentItems] = await Promise.all([
    dbGetActiveBuild(userId, sessionId),
    dbGetCartItems(userId),
  ]);
  const slotItems = Object.values(build.slots).filter(
    (item): item is PcBuildSlotItem => Boolean(item)
  );

  if (slotItems.length === 0) {
    throw new Error("No parts in the current PC build draft.");
  }

  const resolvedProducts = await Promise.all(
    slotItems.map((slotItem) => getExternalProductById(slotItem.productId).catch(() => undefined))
  );

  const byLineId = new Map<string, CartLineItem>(currentItems.map((item) => [item.id, { ...item }]));
  const touchedIds = new Set<string>();

  for (let i = 0; i < slotItems.length; i++) {
    const slotItem = slotItems[i];
    const product = resolvedProducts[i];
    const variety =
      (product &&
        (product.varieties.find((v) => v.id === slotItem.varietyId) ?? product.varieties[0])) ||
      undefined;

    const varietyId = variety?.id ?? slotItem.varietyId ?? "standard";
    const lineId = makeCartLineId(userId, slotItem.productId, varietyId);
    const existing = byLineId.get(lineId);

    const nextLine: CartLineItem = existing
      ? {
          ...existing,
          quantity: Math.min(99, existing.quantity + 1),
        }
      : {
          id: lineId,
          productId: slotItem.productId,
          varietyId,
          varietyLabel: variety?.label ?? slotItem.varietyLabel ?? slotItem.title,
          brand: (product?.brand ?? slotItem.brand ?? "COREFORGE").toUpperCase(),
          accentLabel: product?.accentLabel ?? slotItem.accentLabel ?? "PART",
          title: product?.title ?? slotItem.title,
          modelNumber: variety?.modelNumber ?? slotItem.modelNumber ?? "N/A",
          unitPrice: variety?.price ?? slotItem.price,
          originalPrice: variety?.originalPrice,
          quantity: 1,
          seller: product?.seller ?? "Open Hardware Network",
          inStock: product?.inStock ?? true,
        };

    byLineId.set(lineId, nextLine);
    touchedIds.add(lineId);
  }

  const linesToUpsert = Array.from(touchedIds)
    .map((id) => byLineId.get(id))
    .filter((line): line is CartLineItem => Boolean(line));

  await dbUpsertCartItemsBatch(userId, linesToUpsert);
  const updated = await dbGetCartItems(userId);
  return {
    cart: buildCartSnapshot(updated),
    addedCount: slotItems.length,
    buildName: build.name,
  };
}

export async function updateCartItemQuantity(
  lineId: string,
  quantity: number,
  userId = DEFAULT_USER_ID
): Promise<CartSnapshot> {
  if (quantity <= 0) {
    await dbDeleteCartItem(userId, lineId);
  } else {
    const items = await dbGetCartItems(userId);
    const existing = items.find((item) => item.id === lineId);
    if (existing) {
      await dbUpsertCartItem(userId, {
        ...existing,
        quantity: Math.min(99, Math.floor(quantity)),
      });
    }
  }
  const updated = await dbGetCartItems(userId);
  return buildCartSnapshot(updated);
}

export async function removeCartItem(
  lineId: string,
  userId = DEFAULT_USER_ID
): Promise<CartSnapshot> {
  await dbDeleteCartItem(userId, lineId);
  const updated = await dbGetCartItems(userId);
  return buildCartSnapshot(updated);
}

export async function clearCart(userId = DEFAULT_USER_ID): Promise<CartSnapshot> {
  await dbClearCart(userId);
  return buildCartSnapshot([]);
}

export async function createOrderFromCart(
  shippingMethod: "express" | "nextday",
  promoApplied = false,
  userId = DEFAULT_USER_ID
): Promise<{ order: PurchaseOrder; cart: CartSnapshot }> {
  const items = await dbGetCartItems(userId);
  if (items.length === 0) {
    throw new Error("Cannot place an order with an empty cart.");
  }

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const { grandTotal } = calculateOrderTotals(subtotal, { shippingMethod, promoApplied });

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
    items: items.map((item) => `${item.quantity}× ${item.varietyLabel}`),
  };

  await dbInsertOrder(userId, order);
  await dbClearCart(userId);
  const emptyCart = await dbGetCartItems(userId);

  return { order, cart: buildCartSnapshot(emptyCart) };
}

/* --------------------------------- PROFILE --------------------------------- */

export async function getProfileSnapshot(
  userId = DEFAULT_USER_ID,
  isAuthenticated = false,
  authUser?: AuthUser | null
): Promise<ProfileSnapshot> {
  if (!isAuthenticated) {
    return {
      profile: {
        name: "Guest Account",
        email: "Not signed in — data is kept for this browser tab session only",
        phone: "",
        avatarInitials: "GS",
        memberSince: String(new Date().getFullYear()),
        payment: {
          brand: "",
          last4: "",
          expiry: "",
          billingZip: "",
        },
      },
      orders: [],
    };
  }

  const [profile, orders] = await Promise.all([
    dbGetProfile(userId, authUser ?? undefined),
    dbGetOrders(userId),
  ]);
  return { profile, orders };
}

export async function updateProfile(
  nextProfile: UserProfileData,
  userId = DEFAULT_USER_ID
): Promise<UserProfileData> {
  const current = await dbGetProfile(userId);
  const avatarInitials = makeAvatarInitials(nextProfile.name);

  const merged: UserProfileData = {
    ...current,
    ...nextProfile,
    avatarInitials,
    payment: {
      ...current.payment,
      ...nextProfile.payment,
    },
  };

  return dbUpsertProfile(userId, merged);
}

/* ----------------------- SESSION-SCOPED PC BUILD & HEALTH ----------------------- */

export async function getActiveBuild(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<PcBuildDraft> {
  return dbGetActiveBuild(userId, sessionId);
}

export async function saveActiveBuild(
  payload: {
    name?: string;
    budget?: number;
    slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  },
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<PcBuildDraft> {
  const current = await dbGetActiveBuild(userId, sessionId);
  return dbSaveActiveBuild(userId, sessionId, {
    name: payload.name ?? current.name,
    budget: payload.budget ?? current.budget,
    slots: payload.slots,
  });
}

export async function swapBuildSlotPart(
  payload: {
    slot: PcBuildSlotKey;
    productId: string | null;
    varietyId?: string;
  },
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<PcBuildDraft> {
  const current = await dbGetActiveBuild(userId, sessionId);
  const nextSlots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = { ...current.slots };

  if (!payload.productId) {
    delete nextSlots[payload.slot];
  } else {
    const product = await getExternalProductById(payload.productId);
    if (!product) {
      throw new Error(`Product "${payload.productId}" not found.`);
    }
    const variety =
      (payload.varietyId
        ? product.varieties.find((v) => v.id === payload.varietyId)
        : undefined) ?? product.varieties[0];

    nextSlots[payload.slot] = {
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

  return dbSaveActiveBuild(userId, sessionId, {
    name: current.name,
    budget: current.budget,
    slots: nextSlots,
  });
}

export async function clearActiveBuild(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<PcBuildDraft> {
  await dbDeleteSessionBuild(userId, sessionId);
  return createEmptyBuildDraft("Custom PC Build", undefined, makeSessionBuildId(userId, sessionId));
}

export function evaluateBuildCompatibility(
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem | CatalogProduct>>
): CompatibilityReport {
  return checkBuildCompatibility(slots);
}

export async function getSourcesHealth(): Promise<SourcesHealthReport> {
  return checkExternalSourcesHealth(getPersistenceBackendName());
}
