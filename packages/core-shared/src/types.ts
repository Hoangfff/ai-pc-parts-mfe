export type DataSourceTag =
  | "vantaspec"
  | "pc-part-dataset"
  | "bestbuy"
  | "serpapi"
  | "seed-backup";

export interface HardwareSpecs {
  socket?: string;
  chipset?: string;
  ramType?: "DDR4" | "DDR5" | "DDR3";
  ramSlots?: number;
  formFactor?: "E-ATX" | "ATX" | "Micro-ATX" | "Mini-ITX" | "SFX";
  supportedFormFactors?: Array<"E-ATX" | "ATX" | "Micro-ATX" | "Mini-ITX">;
  tdpWatts?: number;
  gpuLengthMm?: number;
  maxGpuLengthMm?: number;
  psuWattage?: number;
  efficiencyRating?: string;
  capacityGb?: number;
  interfaceType?: string;
  coolerSockets?: string[];
  cores?: number;
  boostClockGhz?: number;
  vramGb?: number;
}

export interface CategorySummary {
  id: string;
  title: string;
  icon: string;
  description: string;
}

export interface SubCategory {
  id: string;
  categoryId: string;
  label: string;
  badge?: string;
}

export interface ProductVariety {
  id: string;
  label: string;
  price: number;
  originalPrice?: number;
  isDeal?: boolean;
  modelNumber: string;
  specHighlight?: string;
}

export interface CatalogProduct {
  id: string;
  categoryId: string;
  subcategoryId: string;
  brand: string;
  accentLabel: string;
  title: string;
  rating: number;
  reviewCount: number;
  price: number;
  originalPrice?: number;
  freeShipping: boolean;
  seller: string;
  inStock: boolean;
  aiReady: boolean;
  badgeText?: string;
  socket?: string;
  specs: string[];
  specsDetail?: HardwareSpecs;
  imageUrl?: string;
  externalUrl?: string;
  source?: DataSourceTag;
  modelNumber: string;
  itemNumber: string;
  varieties: ProductVariety[];
}

export interface PrebuiltPc {
  id: string;
  title: string;
  brand: string;
  price: number;
  originalPrice?: number;
  imageUrl?: string;
  externalUrl?: string;
  seller: string;
  inStock: boolean;
  source: DataSourceTag;
  useCase: "gaming" | "workstation" | "budget" | "ai";
  summarySpecs: string[];
  cpu?: string;
  gpu?: string;
  ram?: string;
  storage?: string;
}

export type PcBuildSlotKey =
  | "cpu"
  | "motherboard"
  | "gpu"
  | "ram"
  | "storage"
  | "psu"
  | "cooler"
  | "case";

export interface PcBuildSlotItem {
  productId: string;
  varietyId: string;
  varietyLabel: string;
  title: string;
  brand: string;
  accentLabel: string;
  price: number;
  modelNumber: string;
  imageUrl?: string;
  source?: DataSourceTag;
  specsDetail?: HardwareSpecs;
}

export interface CompatibilityIssue {
  id: string;
  severity: "error" | "warning";
  slots: PcBuildSlotKey[];
  message: string;
}

export interface CompatibilityReport {
  compatible: boolean;
  scorePercent: number;
  issues: CompatibilityIssue[];
  totalWattage: number;
  recommendedPsu: number;
  filledSlots: number;
  totalSlots: number;
}

export interface PcBuildDraft {
  id: string;
  name: string;
  budget?: number;
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
  compatibility: CompatibilityReport;
  totalPrice: number;
  updatedAt: string;
}

export interface CartLineItem {
  id: string;
  productId: string;
  varietyId: string;
  varietyLabel: string;
  brand: string;
  accentLabel: string;
  title: string;
  modelNumber: string;
  unitPrice: number;
  originalPrice?: number;
  quantity: number;
  seller: string;
  inStock: boolean;
}

export interface CartSnapshot {
  items: CartLineItem[];
  totalCount: number;
  subtotal: number;
}

export interface UserProfileData {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  memberSince: string;
  payment: {
    brand: string;
    last4: string;
    expiry: string;
    billingZip: string;
  };
}

export interface PurchaseOrder {
  id: string;
  date: string;
  status: "Delivered" | "Shipped" | "Processing";
  total: number;
  shippingMethod: string;
  items: string[];
}

export interface ProfileSnapshot {
  profile: UserProfileData;
  orders: PurchaseOrder[];
}

export interface SourceHealthEntry {
  name: string;
  status: "ok" | "degraded" | "unconfigured" | "error";
  latencyMs?: number;
  detail: string;
}

export interface SourcesHealthReport {
  checkedAt: string;
  cacheBackend: "upstash-redis" | "memory-l1";
  persistenceBackend: "supabase-postgres" | "ephemeral-memory";
  sources: SourceHealthEntry[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarInitials: string;
  createdAt: string;
}

export interface AuthSessionSnapshot {
  authenticated: boolean;
  user: AuthUser | null;
  guestId?: string;
}
