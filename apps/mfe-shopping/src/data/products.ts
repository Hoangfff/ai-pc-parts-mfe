export interface ProductOption {
  label: string;
  price: number;
  isDeal?: boolean;
}

export interface Product {
  id: string;
  brand: "Intel" | "AMD";
  title: string;
  series: string;
  socket: string;
  rating: number;
  reviewCount: number;
  price: number;
  originalPrice?: number;
  moreOptionsRange?: string;
  freeShipping: boolean;
  seller: string;
  inStock: boolean;
  aiReady: boolean;
  isNew?: boolean;
  specs: string[];
  modelNumber: string;
  itemNumber: string;
  badgeText?: string;
  accentLabel: string;
  options?: ProductOption[];
}

export const PRODUCTS: Product[] = [
  {
    id: "intel-ultra-9-285k",
    brand: "Intel",
    title:
      "Intel Core Ultra 9 285K - Core Ultra 9 (Series 2) Arrow Lake 24-Core (8P+16E), LGA 1851, 125W Desktop Processor - BX80768285K",
    series: "Intel Core Ultra",
    socket: "LGA 1851",
    rating: 4.8,
    reviewCount: 70,
    price: 499.99,
    originalPrice: 509.99,
    moreOptionsRange: "$498.65 - $786.00",
    freeShipping: true,
    seller: "antonline",
    inStock: true,
    aiReady: true,
    isNew: true,
    specs: [
      "Core Ultra 9 (Series 2)",
      "36MB L3 Cache",
      "40MB L2 Cache",
      "Cooling device not included - Processor Only",
    ],
    modelNumber: "BX80768285K",
    itemNumber: "9SIA24GKEU6815",
    badgeText: "DEAL",
    accentLabel: "CORE 9",
    options: [
      { label: "Core Ultra 9 285K", price: 499.99 },
      { label: "Core Ultra 7 265K", price: 304.99, isDeal: true },
      { label: "Core Ultra 7 265KF", price: 284.99, isDeal: true },
      { label: "Core Ultra 5 245K", price: 177.99 },
      { label: "Core Ultra 5 245KF", price: 149.99 },
    ],
  },
  {
    id: "intel-ultra-7-265kf",
    brand: "Intel",
    title:
      "Intel Core Ultra 7 265KF - Core Ultra 7 (Series 2) Arrow Lake 20-Core (8P+12E), LGA 1851, 125W Desktop Processor - BX80768265KF",
    series: "Intel Core Ultra",
    socket: "LGA 1851",
    rating: 4.7,
    reviewCount: 46,
    price: 284.99,
    originalPrice: 319.99,
    moreOptionsRange: "$259.00 - $589.99",
    freeShipping: true,
    seller: "SenyTech Global",
    inStock: true,
    aiReady: true,
    isNew: true,
    specs: [
      "Core Ultra 7 (Series 2)",
      "30MB L3 Cache",
      "36MB L2 Cache",
      "Unlocked Multiplier - No Integrated Graphics",
    ],
    modelNumber: "BX80768265KF",
    itemNumber: "9SIA24GKEU6819",
    badgeText: "DEAL",
    accentLabel: "CORE 7",
  },
  {
    id: "amd-ryzen-7-9800x3d",
    brand: "AMD",
    title:
      "AMD Ryzen 7 9800X3D - Ryzen 7 9000 Series Zen 5 8-Core 4.7 GHz, Socket AM5, 120W Desktop Processor - 100-100001084WOF",
    series: "AMD Ryzen 7",
    socket: "AM5",
    rating: 4.9,
    reviewCount: 312,
    price: 479.0,
    originalPrice: 499.0,
    freeShipping: true,
    seller: "CoreForge Direct",
    inStock: true,
    aiReady: true,
    isNew: true,
    specs: [
      "2nd Gen AMD 3D V-Cache Technology",
      "96MB L3 Cache",
      "PCIe 5.0 Support",
      "Unlocked for Overclocking",
    ],
    modelNumber: "100-100001084WOF",
    itemNumber: "N82E16819113877",
    badgeText: "TOP PICK",
    accentLabel: "RYZEN 7",
  },
  {
    id: "amd-ryzen-9-9950x",
    brand: "AMD",
    title:
      "AMD Ryzen 9 9950X - Ryzen 9 9000 Series Zen 5 16-Core 4.3 GHz, Socket AM5, 170W Desktop Processor - 100-100001277WOF",
    series: "AMD Ryzen 9",
    socket: "AM5",
    rating: 4.8,
    reviewCount: 128,
    price: 599.0,
    originalPrice: 649.0,
    moreOptionsRange: "$589.00 - $679.00",
    freeShipping: true,
    seller: "CoreForge Direct",
    inStock: true,
    aiReady: true,
    specs: [
      "16 Cores / 32 Threads",
      "64MB L3 Cache",
      "Max Boost Clock up to 5.7 GHz",
      "DDR5 Memory Support",
    ],
    modelNumber: "100-100001277WOF",
    itemNumber: "N82E16819113841",
    badgeText: "SAVE $50",
    accentLabel: "RYZEN 9",
  },
  {
    id: "intel-ultra-5-245k",
    brand: "Intel",
    title:
      "Intel Core Ultra 5 245K - Core Ultra 5 (Series 2) Arrow Lake 14-Core (6P+8E), LGA 1851, 125W Desktop Processor - BX80768245K",
    series: "Intel Core Ultra",
    socket: "LGA 1851",
    rating: 4.6,
    reviewCount: 29,
    price: 177.99,
    originalPrice: 219.99,
    freeShipping: true,
    seller: "antonline",
    inStock: true,
    aiReady: true,
    specs: [
      "Core Ultra 5 (Series 2)",
      "24MB L3 Cache",
      "Integrated Intel Graphics + NPU",
      "Model #: BX80768245K",
    ],
    modelNumber: "BX80768245K",
    itemNumber: "9SIA24GKEU6824",
    accentLabel: "CORE 5",
  },
];

export const FILTER_FACETS = {
  brands: ["AMD", "Intel"],
  sockets: ["LGA 1851", "AM5"],
  series: ["Intel Core Ultra", "AMD Ryzen 9", "AMD Ryzen 7"],
};
