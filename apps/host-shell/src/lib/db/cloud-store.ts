import {
  DEFAULT_CHAT_SESSION_ID,
  INITIAL_PROFILE_SEED,
  checkBuildCompatibility,
  type CartLineItem,
  type PcBuildDraft,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
  type PurchaseOrder,
  type UserProfileData,
} from "@repo/core-shared";
import { getSupabaseClient } from "./supabase-client";

const DEFAULT_USER_ID = "default-user";

interface EphemeralUserStore {
  carts: Map<string, CartLineItem[]>;
  profiles: Map<string, UserProfileData>;
  orders: Map<string, PurchaseOrder[]>;
  builds: Map<string, PcBuildDraft>;
}

const globalForEphemeral = globalThis as unknown as {
  __coreforgeEphemeralMultiStore?: EphemeralUserStore;
  __coreforgeWarnedNoSupabase?: boolean;
};

function computeBuildTotal(slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>): number {
  const sum = Object.values(slots).reduce((acc, item) => acc + (item?.price ?? 0), 0);
  return Number(sum.toFixed(2));
}

export function makeSessionBuildId(userId: string, sessionId = DEFAULT_CHAT_SESSION_ID): string {
  return `build::${userId}::${sessionId}`;
}

export function makeCartLineId(userId: string, productId: string, varietyId: string): string {
  return `${userId}::${productId}::${varietyId}`;
}

export function createEmptyBuildDraft(
  name = "Custom PC Build",
  budget?: number,
  buildId = makeSessionBuildId(DEFAULT_USER_ID, DEFAULT_CHAT_SESSION_ID)
): PcBuildDraft {
  const slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = {};
  return {
    id: buildId,
    name,
    budget,
    slots,
    compatibility: checkBuildCompatibility(slots),
    totalPrice: 0,
    updatedAt: new Date().toISOString(),
  };
}

function getEphemeralStore(): EphemeralUserStore {
  if (!globalForEphemeral.__coreforgeWarnedNoSupabase && !getSupabaseClient()) {
    globalForEphemeral.__coreforgeWarnedNoSupabase = true;
    console.warn(
      "[CoreForge] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured — using ephemeral in-memory state."
    );
  }
  if (!globalForEphemeral.__coreforgeEphemeralMultiStore) {
    globalForEphemeral.__coreforgeEphemeralMultiStore = {
      carts: new Map(),
      profiles: new Map(),
      orders: new Map(),
      builds: new Map(),
    };
  }
  return globalForEphemeral.__coreforgeEphemeralMultiStore;
}

/* ----------------------------- CART OPERATIONS ----------------------------- */

export async function dbGetCartItems(userId = DEFAULT_USER_ID): Promise<CartLineItem[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralStore().carts.get(userId) ?? [];

  const { data, error } = await supabase
    .from("cart_items")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: true });

  if (error || !data) return getEphemeralStore().carts.get(userId) ?? [];

  return data.map((row) => ({
    id: String(row.id),
    productId: String(row.product_id),
    varietyId: String(row.variety_id),
    varietyLabel: String(row.variety_label),
    brand: String(row.brand),
    accentLabel: String(row.accent_label ?? ""),
    title: String(row.title),
    modelNumber: String(row.model_number ?? ""),
    unitPrice: Number(row.unit_price),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    quantity: Number(row.quantity),
    seller: String(row.seller),
    inStock: Boolean(row.in_stock),
  }));
}

export async function dbUpsertCartItem(
  userId: string,
  item: CartLineItem
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const store = getEphemeralStore();
    const list = [...(store.carts.get(userId) ?? [])];
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list[idx] = item;
    else list.push(item);
    store.carts.set(userId, list);
    return;
  }

  const { error } = await supabase.from("cart_items").upsert(
    {
      id: item.id,
      user_id: userId,
      product_id: item.productId,
      variety_id: item.varietyId,
      variety_label: item.varietyLabel,
      brand: item.brand,
      accent_label: item.accentLabel,
      title: item.title,
      model_number: item.modelNumber,
      unit_price: item.unitPrice,
      original_price: item.originalPrice ?? null,
      quantity: item.quantity,
      seller: item.seller,
      in_stock: item.inStock,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    throw new Error(`Supabase cart upsert failed: ${error.message}`);
  }
}

export async function dbUpsertCartItemsBatch(
  userId: string,
  items: CartLineItem[]
): Promise<void> {
  if (items.length === 0) return;

  const supabase = getSupabaseClient();
  if (!supabase) {
    const store = getEphemeralStore();
    const list = [...(store.carts.get(userId) ?? [])];
    for (const item of items) {
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item;
      else list.push(item);
    }
    store.carts.set(userId, list);
    return;
  }

  const now = new Date().toISOString();
  const rows = items.map((item) => ({
    id: item.id,
    user_id: userId,
    product_id: item.productId,
    variety_id: item.varietyId,
    variety_label: item.varietyLabel,
    brand: item.brand,
    accent_label: item.accentLabel,
    title: item.title,
    model_number: item.modelNumber,
    unit_price: item.unitPrice,
    original_price: item.originalPrice ?? null,
    quantity: item.quantity,
    seller: item.seller,
    in_stock: item.inStock,
    updated_at: now,
  }));

  const { error } = await supabase.from("cart_items").upsert(rows, { onConflict: "id" });

  if (error) {
    throw new Error(`Supabase batch cart upsert failed: ${error.message}`);
  }
}

export async function dbDeleteCartItem(userId: string, lineId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const store = getEphemeralStore();
    const next = (store.carts.get(userId) ?? []).filter((item) => item.id !== lineId);
    store.carts.set(userId, next);
    return;
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", userId)
    .eq("id", lineId);

  if (error) {
    throw new Error(`Supabase cart delete failed: ${error.message}`);
  }
}

export async function dbClearCart(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    getEphemeralStore().carts.set(userId, []);
    return;
  }

  const { error } = await supabase.from("cart_items").delete().eq("user_id", userId);

  if (error) {
    throw new Error(`Supabase cart clear failed: ${error.message}`);
  }
}

/* ---------------------------- ORDERS OPERATIONS ---------------------------- */

export async function dbGetOrders(userId = DEFAULT_USER_ID): Promise<PurchaseOrder[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralStore().orders.get(userId) ?? [];

  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) return getEphemeralStore().orders.get(userId) ?? [];

  return data.map((row) => ({
    id: String(row.id),
    date: String(row.date_label),
    status: row.status as PurchaseOrder["status"],
    total: Number(row.total),
    shippingMethod: String(row.shipping_method),
    items: Array.isArray(row.items) ? (row.items as string[]) : [],
  }));
}

export async function dbInsertOrder(userId: string, order: PurchaseOrder): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const store = getEphemeralStore();
    store.orders.set(userId, [order, ...(store.orders.get(userId) ?? [])]);
    return;
  }

  const { error } = await supabase.from("orders").insert({
    id: order.id,
    user_id: userId,
    date_label: order.date,
    status: order.status,
    total: order.total,
    shipping_method: order.shippingMethod,
    items: order.items,
  });

  if (error) {
    throw new Error(`Supabase order insert failed: ${error.message}`);
  }
}

/* --------------------------- PROFILE OPERATIONS ---------------------------- */

export async function dbGetProfile(
  userId = DEFAULT_USER_ID,
  fallback?: { name?: string; email?: string; avatarInitials?: string }
): Promise<UserProfileData> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const mem = getEphemeralStore().profiles.get(userId);
    if (mem) return mem;
    return {
      ...structuredClone(INITIAL_PROFILE_SEED),
      name: fallback?.name ?? INITIAL_PROFILE_SEED.name,
      email: fallback?.email ?? INITIAL_PROFILE_SEED.email,
      avatarInitials: fallback?.avatarInitials ?? INITIAL_PROFILE_SEED.avatarInitials,
    };
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    return {
      ...structuredClone(INITIAL_PROFILE_SEED),
      name: fallback?.name ?? INITIAL_PROFILE_SEED.name,
      email: fallback?.email ?? INITIAL_PROFILE_SEED.email,
      avatarInitials: fallback?.avatarInitials ?? INITIAL_PROFILE_SEED.avatarInitials,
    };
  }

  const payment = (data.payment ?? {}) as Partial<UserProfileData["payment"]>;
  return {
    name: String(data.name),
    email: String(data.email),
    phone: String(data.phone ?? ""),
    avatarInitials: String(data.avatar_initials ?? "CF"),
    memberSince: String(data.member_since ?? String(new Date().getFullYear())),
    payment: {
      brand: payment.brand ?? "Visa",
      last4: payment.last4 ?? "4242",
      expiry: payment.expiry ?? "09/28",
      billingZip: payment.billingZip ?? "78701",
    },
  };
}

export async function dbUpsertProfile(
  userId: string,
  profile: UserProfileData
): Promise<UserProfileData> {
  getEphemeralStore().profiles.set(userId, profile);
  const supabase = getSupabaseClient();
  if (!supabase) return profile;

  const { error } = await supabase.from("user_profiles").upsert(
    {
      id: userId,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      avatar_initials: profile.avatarInitials,
      member_since: profile.memberSince,
      payment: profile.payment,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    throw new Error(`Supabase profile upsert failed: ${error.message}`);
  }

  return profile;
}

/* --------------------- SESSION-SCOPED PC BUILD OPERATIONS --------------------- */

export async function dbGetActiveBuild(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<PcBuildDraft> {
  const buildId = makeSessionBuildId(userId, sessionId);
  const supabase = getSupabaseClient();
  if (!supabase) {
    return getEphemeralStore().builds.get(buildId) ?? createEmptyBuildDraft("Custom PC Build", undefined, buildId);
  }

  const { data, error } = await supabase
    .from("pc_builds")
    .select("*")
    .eq("id", buildId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return createEmptyBuildDraft("Custom PC Build", undefined, buildId);
  }

  const slots = (data.slots ?? {}) as Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  return {
    id: String(data.id),
    name: String(data.name ?? "Custom PC Build"),
    budget: data.budget != null ? Number(data.budget) : undefined,
    slots,
    compatibility: checkBuildCompatibility(slots),
    totalPrice: computeBuildTotal(slots),
    updatedAt: String(data.updated_at ?? new Date().toISOString()),
  };
}

export async function dbSaveActiveBuild(
  userId: string,
  sessionId: string,
  draft: {
    name?: string;
    budget?: number;
    slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  }
): Promise<PcBuildDraft> {
  const buildId = makeSessionBuildId(userId, sessionId);
  const compatibility = checkBuildCompatibility(draft.slots);
  const nextBuild: PcBuildDraft = {
    id: buildId,
    name: draft.name ?? "Custom PC Build",
    budget: draft.budget,
    slots: draft.slots,
    compatibility,
    totalPrice: computeBuildTotal(draft.slots),
    updatedAt: new Date().toISOString(),
  };

  getEphemeralStore().builds.set(buildId, nextBuild);

  const supabase = getSupabaseClient();
  if (!supabase) return nextBuild;

  const { error } = await supabase.from("pc_builds").upsert(
    {
      id: nextBuild.id,
      user_id: userId,
      name: nextBuild.name,
      budget: nextBuild.budget ?? null,
      slots: nextBuild.slots,
      compatibility: nextBuild.compatibility,
      is_active: true,
      updated_at: nextBuild.updatedAt,
    },
    { onConflict: "id" }
  );

  if (error) {
    throw new Error(`Supabase pc_builds upsert failed: ${error.message}`);
  }

  return nextBuild;
}

export async function dbDeleteSessionBuild(userId: string, sessionId: string): Promise<void> {
  const buildId = makeSessionBuildId(userId, sessionId);
  getEphemeralStore().builds.delete(buildId);

  const supabase = getSupabaseClient();
  if (!supabase) return;

  await supabase.from("pc_builds").delete().eq("id", buildId).eq("user_id", userId);
}

/* ---------------- GUEST -> MEMBER SEAMLESS MERGE (CART + BUILDS) ---------------- */

export async function dbMergeGuestCartAndBuilds(
  guestId: string,
  userId: string,
  activeSessionId: string
): Promise<{ cartItems: CartLineItem[]; activeBuild: PcBuildDraft }> {
  if (!guestId || !guestId.startsWith("guest-") || guestId === userId) {
    const [cartItems, activeBuild] = await Promise.all([
      dbGetCartItems(userId),
      dbGetActiveBuild(userId, activeSessionId),
    ]);
    return { cartItems, activeBuild };
  }

  // 1. Merge Cart (sum quantities on matching productId + varietyId, preserve 100% of guest picks)
  const [guestCart, memberCart] = await Promise.all([
    dbGetCartItems(guestId),
    dbGetCartItems(userId),
  ]);

  if (guestCart.length > 0) {
    const byProductVar = new Map<string, CartLineItem>();
    for (const m of memberCart) {
      const lineId = makeCartLineId(userId, m.productId, m.varietyId);
      byProductVar.set(lineId, { ...m, id: lineId });
    }
    for (const g of guestCart) {
      const lineId = makeCartLineId(userId, g.productId, g.varietyId);
      const existing = byProductVar.get(lineId);
      if (existing) {
        byProductVar.set(lineId, {
          ...existing,
          quantity: Math.min(99, existing.quantity + g.quantity),
        });
      } else {
        byProductVar.set(lineId, { ...g, id: lineId });
      }
    }
    await dbUpsertCartItemsBatch(userId, Array.from(byProductVar.values()));
    await dbClearCart(guestId);
  }

  // 2. Transfer ALL Guest Session-Scoped PC Builds -> Member (keeps open build 100% untouched!)
  const supabase = getSupabaseClient();
  const prefix = `build::${guestId}::`;
  const store = getEphemeralStore();

  for (const [oldId, build] of Array.from(store.builds.entries())) {
    if (oldId.startsWith(prefix)) {
      const sessKey = oldId.slice(prefix.length);
      const newId = makeSessionBuildId(userId, sessKey);
      store.builds.set(newId, { ...build, id: newId });
      store.builds.delete(oldId);
    }
  }

  if (supabase) {
    const { data: guestBuilds } = await supabase
      .from("pc_builds")
      .select("*")
      .eq("user_id", guestId);

    if (Array.isArray(guestBuilds) && guestBuilds.length > 0) {
      const migratedRows = guestBuilds.map((row) => {
        const oldId = String(row.id);
        const sessKey = oldId.startsWith(prefix) ? oldId.slice(prefix.length) : activeSessionId;
        return {
          id: makeSessionBuildId(userId, sessKey),
          user_id: userId,
          name: row.name,
          budget: row.budget,
          slots: row.slots,
          compatibility: row.compatibility,
          is_active: true,
          updated_at: row.updated_at ?? new Date().toISOString(),
        };
      });
      await supabase.from("pc_builds").upsert(migratedRows, { onConflict: "id" });
      await supabase.from("pc_builds").delete().eq("user_id", guestId);
    }
  }

  const [finalCart, finalBuild] = await Promise.all([
    dbGetCartItems(userId),
    dbGetActiveBuild(userId, activeSessionId),
  ]);

  return { cartItems: finalCart, activeBuild: finalBuild };
}
