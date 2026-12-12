export interface SubCategory {
  label: string;
  href: string;
  badge?: string;
}

export interface ComponentCategory {
  id: string;
  title: string;
  icon: string;
  description: string;
  itemCount: string;
  subcategories: SubCategory[];
}

export const PC_COMPONENT_CATEGORIES: ComponentCategory[] = [
  {
    id: "cpus",
    title: "CPUs / Processors",
    icon: "🔲",
    description: "Desktop & enterprise processors for gaming, AI, and workstations.",
    itemCount: "140+ items",
    subcategories: [
      { label: "Intel Desktop CPUs", href: "/shopping?brand=Intel", badge: "Series 2" },
      { label: "AMD Ryzen CPUs", href: "/shopping?brand=AMD", badge: "9000X3D" },
      { label: "Server CPUs (Xeon / EPYC)", href: "/shopping?category=server-cpus" },
    ],
  },
  {
    id: "gpus",
    title: "Graphics Cards (GPUs)",
    icon: "🎮",
    description: "High-framerate ray tracing & AI compute accelerators.",
    itemCount: "210+ items",
    subcategories: [
      { label: "NVIDIA GeForce RTX 50 / 40", href: "/shopping?category=nvidia-gpu", badge: "Hot" },
      { label: "AMD Radeon RX 9000 / 7000", href: "/shopping?category=amd-gpu" },
      { label: "Workstation & AI GPUs", href: "/shopping?category=workstation-gpu" },
    ],
  },
  {
    id: "motherboards",
    title: "Motherboards",
    icon: "🧩",
    description: "ATX, mATX, and ITX boards with PCIe 5.0 & DDR5 support.",
    itemCount: "185+ items",
    subcategories: [
      { label: "Intel LGA 1851 / 1700", href: "/shopping?socket=LGA1851" },
      { label: "AMD AM5 / AM4", href: "/shopping?socket=AM5" },
      { label: "Workstation & Server Boards", href: "/shopping?category=server-mobo" },
    ],
  },
  {
    id: "memory",
    title: "Memory (RAM)",
    icon: "⚡",
    description: "High-frequency DDR5 kits, RGB modules, and ECC server memory.",
    itemCount: "320+ items",
    subcategories: [
      { label: "DDR5 Desktop Memory", href: "/shopping?category=ddr5", badge: "6000MT/s+" },
      { label: "DDR4 Desktop Memory", href: "/shopping?category=ddr4" },
      { label: "ECC Server & Workstation RAM", href: "/shopping?category=ecc-ram" },
    ],
  },
  {
    id: "storage",
    title: "Storage & SSDs",
    icon: "💾",
    description: "Ultra-fast Gen5 NVMe M.2 drives and high-capacity NAS HDDs.",
    itemCount: "260+ items",
    subcategories: [
      { label: "PCIe 5.0 NVMe M.2 SSDs", href: "/shopping?category=gen5-ssd", badge: "14GB/s" },
      { label: "PCIe 4.0 NVMe SSDs", href: "/shopping?category=gen4-ssd" },
      { label: "SATA SSDs & Enterprise HDDs", href: "/shopping?category=hdd" },
    ],
  },
  {
    id: "power-supplies",
    title: "Power Supplies (PSU)",
    icon: "🔌",
    description: "ATX 3.1 / PCIe 5.1 ready modular power supplies.",
    itemCount: "115+ items",
    subcategories: [
      { label: "ATX 3.1 / 12V-2x6 Ready", href: "/shopping?category=atx31-psu" },
      { label: "80+ Platinum & Titanium", href: "/shopping?category=platinum-psu" },
      { label: "SFX & SFF Power Supplies", href: "/shopping?category=sfx-psu" },
    ],
  },
  {
    id: "cooling",
    title: "CPU & Case Cooling",
    icon: "❄️",
    description: "360mm AIO liquid coolers, dual-tower air coolers, and PWM fans.",
    itemCount: "190+ items",
    subcategories: [
      { label: "AIO Liquid Coolers (240/360mm)", href: "/shopping?category=aio" },
      { label: "Air Coolers & Heatsinks", href: "/shopping?category=air-cooler" },
      { label: "Case Fans & Thermal Paste", href: "/shopping?category=fans" },
    ],
  },
  {
    id: "cases",
    title: "PC Cases & Chassis",
    icon: "🖥️",
    description: "High-airflow mesh towers, panoramic glass, and SFF builds.",
    itemCount: "150+ items",
    subcategories: [
      { label: "Mid-Tower ATX Cases", href: "/shopping?category=mid-tower" },
      { label: "Full-Tower & E-ATX", href: "/shopping?category=full-tower" },
      { label: "Mini-ITX / Small Form Factor", href: "/shopping?category=itx-case" },
    ],
  },
];
