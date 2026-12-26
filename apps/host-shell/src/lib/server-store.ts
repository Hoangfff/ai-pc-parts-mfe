import {
  calculateOrderTotals,
  checkBuildCompatibility,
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
  createEmptyBuildDraft,
  dbClearCart,
  dbDeleteCartItem,
  dbGetActiveBuild,
  dbGetCartItems,
  dbGetOrders,
  dbGetProfile,
  dbInsertOrder,
  dbSaveActiveBuild,
  dbUpsertCartItem,
  dbUpsertCartItemsBatch,
  dbUpsertProfile,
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

function buildCartSnapshot(items: CartLineItem[]): CartSnapshot {
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
  );
  return { items, totalCount, subtotal };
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

export async function getCartSnapshot(): Promise<CartSnapshot> {
  const items = await dbGetCartItems();
  return buildCartSnapshot(items);
}

export async function addCartItem(
  productId: string,
  varietyId: string,
  quantity: number
): Promise<CartSnapshot> {
  const product = await getExternalProductById(productId);
  if (!product) {
    throw new Error(`Product "${productId}" not found.`);
  }
  const variety = product.varieties.find((v) => v.id === varietyId) ?? product.varieties[0];
  const safeQty = Math.max(1, Math.min(99, Math.floor(quantity || 1)));
  const lineId = `${product.id}::${variety.id}`;

  const currentItems = await dbGetCartItems();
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

  await dbUpsertCartItem(nextLine);
  const updated = await dbGetCartItems();
  return buildCartSnapshot(updated);
}

export async function addCartItemsBatch(
  requests: Array<{ productId: string; varietyId?: string; quantity?: number }>
): Promise<{ cart: CartSnapshot; addedCount: number }> {
  if (requests.length === 0) {
    const current = await dbGetCartItems();
    return { cart: buildCartSnapshot(current), addedCount: 0 };
  }

  const [currentItems, resolvedProducts] = await Promise.all([
    dbGetCartItems(),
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
    const lineId = `${product.id}::${variety.id}`;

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

  await dbUpsertCartItemsBatch(linesToUpsert);
  const updated = await dbGetCartItems();
  return { cart: buildCartSnapshot(updated), addedCount };
}

export async function addActiveBuildToCartBatch(): Promise<{
  cart: CartSnapshot;
  addedCount: number;
  buildName: string;
}> {
  const [build, currentItems] = await Promise.all([dbGetActiveBuild(), dbGetCartItems()]);
  const slotItems = Object.values(build.slots).filter(
    (item): item is PcBuildSlotItem => Boolean(item)
  );

  if (slotItems.length === 0) {
    throw new Error("Chưa có linh kiện nào trong bản nháp PC Build.");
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
    const lineId = `${slotItem.productId}::${varietyId}`;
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

  await dbUpsertCartItemsBatch(linesToUpsert);
  const updated = await dbGetCartItems();
  return {
    cart: buildCartSnapshot(updated),
    addedCount: slotItems.length,
    buildName: build.name,
  };
}

export async function updateCartItemQuantity(
  lineId: string,
  quantity: number
): Promise<CartSnapshot> {
  if (quantity <= 0) {
    await dbDeleteCartItem(lineId);
  } else {
    const items = await dbGetCartItems();
    const existing = items.find((item) => item.id === lineId);
    if (existing) {
      await dbUpsertCartItem({
        ...existing,
        quantity: Math.min(99, Math.floor(quantity)),
      });
    }
  }
  const updated = await dbGetCartItems();
  return buildCartSnapshot(updated);
}

export async function removeCartItem(lineId: string): Promise<CartSnapshot> {
  await dbDeleteCartItem(lineId);
  const updated = await dbGetCartItems();
  return buildCartSnapshot(updated);
}

export async function createOrderFromCart(
  shippingMethod: "express" | "nextday",
  promoApplied = false
): Promise<{ order: PurchaseOrder; cart: CartSnapshot }> {
  const items = await dbGetCartItems();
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

  await dbInsertOrder(order);
  await dbClearCart();
  const emptyCart = await dbGetCartItems();

  return { order, cart: buildCartSnapshot(emptyCart) };
}

/* --------------------------------- PROFILE --------------------------------- */

export async function getProfileSnapshot(): Promise<ProfileSnapshot> {
  const [profile, orders] = await Promise.all([dbGetProfile(), dbGetOrders()]);
  return { profile, orders };
}

export async function updateProfile(nextProfile: UserProfileData): Promise<UserProfileData> {
  const current = await dbGetProfile();
  const initials = nextProfile.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const merged: UserProfileData = {
    ...current,
    ...nextProfile,
    avatarInitials: initials || current.avatarInitials || "CF",
    payment: {
      ...current.payment,
      ...nextProfile.payment,
    },
  };

  return dbUpsertProfile(merged);
}

/* ---------------------------- PC BUILD & HEALTH ---------------------------- */

export async function getActiveBuild(): Promise<PcBuildDraft> {
  return dbGetActiveBuild();
}

export async function saveActiveBuild(payload: {
  name?: string;
  budget?: number;
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
}): Promise<PcBuildDraft> {
  const current = await dbGetActiveBuild();
  return dbSaveActiveBuild({
    id: current.id,
    name: payload.name ?? current.name,
    budget: payload.budget ?? current.budget,
    slots: payload.slots,
  });
}

export async function swapBuildSlotPart(payload: {
  slot: PcBuildSlotKey;
  productId: string | null;
  varietyId?: string;
}): Promise<PcBuildDraft> {
  const current = await dbGetActiveBuild();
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

  return dbSaveActiveBuild({
    id: current.id,
    name: current.name,
    budget: current.budget,
    slots: nextSlots,
  });
}

export async function clearActiveBuild(): Promise<PcBuildDraft> {
  const empty = createEmptyBuildDraft();
  return dbSaveActiveBuild({
    id: empty.id,
    name: empty.name,
    slots: {},
  });
}

export function evaluateBuildCompatibility(
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem | CatalogProduct>>
): CompatibilityReport {
  return checkBuildCompatibility(slots);
}

export async function getSourcesHealth(): Promise<SourcesHealthReport> {
  return checkExternalSourcesHealth(getPersistenceBackendName());
}
