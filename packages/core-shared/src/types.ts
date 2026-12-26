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
  modelNumber: string;
  itemNumber: string;
  varieties: ProductVariety[];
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
