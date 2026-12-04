export interface Product {
  id: string;
  name: string;
  category: "cpu" | "gpu" | "ram" | "motherboard" | "storage" | "psu" | "monitor" | "case" | "cooler";
  brand: string;
  price: number;
  wattageTdp?: number;
  specs: Record<string, string>;
  imageUrl?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface PcBuild {
  id: string;
  name: string;
  items: Product[];
  estimatedWattage: number;
  recommendedPsuWattage: number;
}

export interface PaymentProfile {
  cardHolder: string;
  maskedCardNumber: string;
  expiry: string;
}

/**
 * Deterministic PSU wattage recommendation engine.
 * Adds a 25% safety headroom and rounds up to standard PSU tiers.
 */
export function calculateRecommendedPsu(items: Product[]): {
  totalWattage: number;
  recommendedPsu: number;
} {
  const totalWattage = items.reduce((sum, item) => sum + (item.wattageTdp ?? 0), 0);
  const withHeadroom = Math.ceil(totalWattage * 1.25);
  const tiers = [450, 550, 650, 750, 850, 1000, 1200, 1500];
  const recommendedPsu = tiers.find((t) => t >= withHeadroom) ?? Math.ceil(withHeadroom / 100) * 100;
  return { totalWattage, recommendedPsu };
}
