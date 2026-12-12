export interface UserProfile {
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
  items: string[];
}

export const DEFAULT_PROFILE: UserProfile = {
  name: "Alex Mercer",
  email: "alex.mercer@coreforge.io",
  phone: "+1 (512) 555-0194",
  avatarInitials: "AM",
  memberSince: "2024",
  payment: {
    brand: "Visa",
    last4: "4242",
    expiry: "09/28",
    billingZip: "78701",
  },
};

export const PURCHASE_HISTORY: PurchaseOrder[] = [
  {
    id: "CF-904821",
    date: "Dec 10, 2026",
    status: "Shipped",
    total: 1244.97,
    items: [
      "Intel Core Ultra 9 285K",
      "ASUS ROG Maximus Z890 Hero",
      "G.SKILL Trident Z5 RGB 32GB DDR5-6400",
    ],
  },
  {
    id: "CF-881204",
    date: "Oct 22, 2026",
    status: "Delivered",
    total: 479.0,
    items: ["AMD Ryzen 7 9800X3D Desktop Processor"],
  },
  {
    id: "CF-845019",
    date: "Aug 05, 2026",
    status: "Delivered",
    total: 189.99,
    items: ["Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD"],
  },
];

const STORAGE_KEY = "coreforge_user_profile";

export function loadProfile(): UserProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}
