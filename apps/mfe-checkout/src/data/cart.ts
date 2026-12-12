export interface CartItem {
  id: string;
  brand: string;
  accentLabel: string;
  title: string;
  modelNumber: string;
  price: number;
  originalPrice?: number;
  qty: number;
  seller: string;
  inStock: boolean;
}

export const INITIAL_CART_ITEMS: CartItem[] = [
  {
    id: "intel-ultra-9-285k",
    brand: "INTEL",
    accentLabel: "CORE 9",
    title: "Intel Core Ultra 9 285K - Arrow Lake 24-Core (8P+16E), LGA 1851, 125W Desktop Processor",
    modelNumber: "BX80768285K",
    price: 499.99,
    originalPrice: 509.99,
    qty: 1,
    seller: "antonline",
    inStock: true,
  },
  {
    id: "asus-z890-hero",
    brand: "ASUS",
    accentLabel: "Z890",
    title: "ASUS ROG Maximus Z890 Hero LGA 1851 ATX Motherboard - PCIe 5.0, DDR5, Wi-Fi 7",
    modelNumber: "90MB1ID0-M0AAY0",
    price: 629.99,
    qty: 1,
    seller: "CoreForge Direct",
    inStock: true,
  },
  {
    id: "gskill-ddr5-32gb",
    brand: "G.SKILL",
    accentLabel: "DDR5",
    title: "G.SKILL Trident Z5 RGB 32GB (2 x 16GB) DDR5-6400 CL32 Desktop Memory",
    modelNumber: "F5-6400J3239G16GX2-TZ5RK",
    price: 114.99,
    originalPrice: 129.99,
    qty: 1,
    seller: "CoreForge Direct",
    inStock: true,
  },
];
