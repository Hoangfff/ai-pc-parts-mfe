import {
  INITIAL_ORDERS_SEED,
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
const DEFAULT_BUILD_ID = "active-build-default";

interface EphemeralState {
  cart: CartLineItem[];
  profile: UserProfileData;
  orders: PurchaseOrder[];
  build: PcBuildDraft;
}

const globalForEphemeral = globalThis as unknown as {
  __coreforgeEphemeralState?: EphemeralState;
  __coreforgeWarnedNoSupabase?: boolean;
};

function computeBuildTotal(slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>): number {
  const sum = Object.values(slots).reduce((acc, item) => acc + (item?.price ?? 0), 0);
  return Number(sum.toFixed(2));
}

export function createEmptyBuildDraft(name = "Custom PC Build", budget?: number): PcBuildDraft {
  const slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>> = {};
  return {
    id: DEFAULT_BUILD_ID,
    name,
    budget,
    slots,
    compatibility: checkBuildCompatibility(slots),
    totalPrice: 0,
    updatedAt: new Date().toISOString(),
  };
}

function getEphemeralState(): EphemeralState {
  if (!globalForEphemeral.__coreforgeWarnedNoSupabase) {
    globalForEphemeral.__coreforgeWarnedNoSupabase = true;
    console.warn(
      "[CoreForge] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured — using ephemeral in-memory state (zero local files written)."
    );
  }
  if (!globalForEphemeral.__coreforgeEphemeralState) {
    globalForEphemeral.__coreforgeEphemeralState = {
      cart: [],
      profile: structuredClone(INITIAL_PROFILE_SEED),
      orders: structuredClone(INITIAL_ORDERS_SEED),
      build: createEmptyBuildDraft(),
    };
  }
  return globalForEphemeral.__coreforgeEphemeralState;
}

/* ----------------------------- CART OPERATIONS ----------------------------- */

export async function dbGetCartItems(): Promise<CartLineItem[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralState().cart;

  const { data, error } = await supabase
    .from("cart_items")
    .select("*")
    .eq("user_id", DEFAULT_USER_ID)
    .order("updated_at", { ascending: true });

  if (error || !data) return getEphemeralState().cart;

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

export async function dbUpsertCartItem(item: CartLineItem): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const state = getEphemeralState();
    const idx = state.cart.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      state.cart[idx] = item;
    } else {
      state.cart.push(item);
    }
    return;
  }

  const { error } = await supabase.from("cart_items").upsert(
    {
      id: item.id,
      user_id: DEFAULT_USER_ID,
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

export async function dbUpsertCartItemsBatch(items: CartLineItem[]): Promise<void> {
  if (items.length === 0) return;

  const supabase = getSupabaseClient();
  if (!supabase) {
    const state = getEphemeralState();
    for (const item of items) {
      const idx = state.cart.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        state.cart[idx] = item;
      } else {
        state.cart.push(item);
      }
    }
    return;
  }

  const now = new Date().toISOString();
  const rows = items.map((item) => ({
    id: item.id,
    user_id: DEFAULT_USER_ID,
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

export async function dbDeleteCartItem(lineId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const state = getEphemeralState();
    state.cart = state.cart.filter((item) => item.id !== lineId);
    return;
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", DEFAULT_USER_ID)
    .eq("id", lineId);

  if (error) {
    throw new Error(`Supabase cart delete failed: ${error.message}`);
  }
}

export async function dbClearCart(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    getEphemeralState().cart = [];
    return;
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", DEFAULT_USER_ID);

  if (error) {
    throw new Error(`Supabase cart clear failed: ${error.message}`);
  }
}

/* ---------------------------- ORDERS OPERATIONS ---------------------------- */

export async function dbGetOrders(): Promise<PurchaseOrder[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralState().orders;

  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", DEFAULT_USER_ID)
    .order("created_at", { ascending: false });

  if (error || !data) return getEphemeralState().orders;

  return data.map((row) => ({
    id: String(row.id),
    date: String(row.date_label),
    status: row.status as PurchaseOrder["status"],
    total: Number(row.total),
    shippingMethod: String(row.shipping_method),
    items: Array.isArray(row.items) ? (row.items as string[]) : [],
  }));
}

export async function dbInsertOrder(order: PurchaseOrder): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const state = getEphemeralState();
    state.orders = [order, ...state.orders];
    return;
  }

  const { error } = await supabase.from("orders").insert({
    id: order.id,
    user_id: DEFAULT_USER_ID,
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

export async function dbGetProfile(): Promise<UserProfileData> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralState().profile;

  const { data, error } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", DEFAULT_USER_ID)
    .maybeSingle();

  if (error || !data) {
    return structuredClone(INITIAL_PROFILE_SEED);
  }

  const payment = (data.payment ?? {}) as Partial<UserProfileData["payment"]>;
  return {
    name: String(data.name),
    email: String(data.email),
    phone: String(data.phone ?? ""),
    avatarInitials: String(data.avatar_initials ?? "CF"),
    memberSince: String(data.member_since ?? "2026"),
    payment: {
      brand: payment.brand ?? "Visa",
      last4: payment.last4 ?? "4242",
      expiry: payment.expiry ?? "09/28",
      billingZip: payment.billingZip ?? "78701",
    },
  };
}

export async function dbUpsertProfile(profile: UserProfileData): Promise<UserProfileData> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    getEphemeralState().profile = profile;
    return profile;
  }

  const { error } = await supabase.from("user_profiles").upsert(
    {
      id: DEFAULT_USER_ID,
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

/* --------------------------- PC BUILD OPERATIONS --------------------------- */

export async function dbGetActiveBuild(): Promise<PcBuildDraft> {
  const supabase = getSupabaseClient();
  if (!supabase) return getEphemeralState().build;

  const { data, error } = await supabase
    .from("pc_builds")
    .select("*")
    .eq("user_id", DEFAULT_USER_ID)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return createEmptyBuildDraft();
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

export async function dbSaveActiveBuild(draft: {
  id?: string;
  name?: string;
  budget?: number;
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
}): Promise<PcBuildDraft> {
  const compatibility = checkBuildCompatibility(draft.slots);
  const nextBuild: PcBuildDraft = {
    id: draft.id ?? DEFAULT_BUILD_ID,
    name: draft.name ?? "Custom PC Build",
    budget: draft.budget,
    slots: draft.slots,
    compatibility,
    totalPrice: computeBuildTotal(draft.slots),
    updatedAt: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (!supabase) {
    getEphemeralState().build = nextBuild;
    return nextBuild;
  }

  const { error } = await supabase.from("pc_builds").upsert(
    {
      id: nextBuild.id,
      user_id: DEFAULT_USER_ID,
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
