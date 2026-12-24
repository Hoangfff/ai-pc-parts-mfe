import type {
  CatalogProduct,
  CompatibilityIssue,
  CompatibilityReport,
  HardwareSpecs,
  PcBuildSlotItem,
  PcBuildSlotKey,
} from "./types";

const ALL_BUILD_SLOTS: PcBuildSlotKey[] = [
  "cpu",
  "motherboard",
  "gpu",
  "ram",
  "storage",
  "psu",
  "cooler",
  "case",
];

const ESSENTIAL_SLOTS: PcBuildSlotKey[] = ["cpu", "motherboard", "ram", "psu"];

const PSU_TIERS = [450, 550, 650, 750, 850, 1000, 1200, 1500, 1600];

export function normalizeSocket(raw?: string): string {
  if (!raw) return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function calculateRecommendedPsu(
  items: Array<{ wattageTdp?: number; specsDetail?: HardwareSpecs }>
): {
  totalWattage: number;
  recommendedPsu: number;
} {
  const componentWattage = items.reduce(
    (sum, item) => sum + (item.specsDetail?.tdpWatts ?? item.wattageTdp ?? 0),
    0
  );
  // Add modest 55W system overhead (fans, motherboard VRM, NVMe, USB) when components exist
  const totalWattage = componentWattage > 0 ? componentWattage + 55 : 0;
  const withHeadroom = Math.ceil(totalWattage * 1.25);
  const recommendedPsu =
    totalWattage === 0
      ? 550
      : (PSU_TIERS.find((tier) => tier >= withHeadroom) ??
        Math.ceil(withHeadroom / 100) * 100);

  return { totalWattage, recommendedPsu };
}

function extractSpecs(
  item?: PcBuildSlotItem | CatalogProduct
): HardwareSpecs | undefined {
  if (!item) return undefined;
  if ("specsDetail" in item && item.specsDetail) return item.specsDetail;
  if ("socket" in item && item.socket) return { socket: item.socket };
  return undefined;
}

export function checkBuildCompatibility(
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem | CatalogProduct>>
): CompatibilityReport {
  const issues: CompatibilityIssue[] = [];

  const cpu = slots.cpu;
  const motherboard = slots.motherboard;
  const gpu = slots.gpu;
  const ram = slots.ram;
  const psu = slots.psu;
  const cooler = slots.cooler;
  const pcCase = slots.case;

  const cpuSpecs = extractSpecs(cpu);
  const moboSpecs = extractSpecs(motherboard);
  const gpuSpecs = extractSpecs(gpu);
  const ramSpecs = extractSpecs(ram);
  const psuSpecs = extractSpecs(psu);
  const coolerSpecs = extractSpecs(cooler);
  const caseSpecs = extractSpecs(pcCase);

  // Rule 1: CPU Socket vs Motherboard Socket
  const cpuSocket = normalizeSocket(cpuSpecs?.socket);
  const moboSocket = normalizeSocket(moboSpecs?.socket);
  if (cpu && motherboard && cpuSocket && moboSocket && cpuSocket !== moboSocket) {
    issues.push({
      id: "socket-mismatch",
      severity: "error",
      slots: ["cpu", "motherboard"],
      message: `Socket không tương thích: CPU dùng ${cpuSpecs?.socket} nhưng Mainboard dùng ${moboSpecs?.socket}.`,
    });
  }

  // Rule 2: RAM Type (DDR4 vs DDR5) vs Motherboard Memory Type
  if (
    ram &&
    motherboard &&
    ramSpecs?.ramType &&
    moboSpecs?.ramType &&
    ramSpecs.ramType !== moboSpecs.ramType
  ) {
    issues.push({
      id: "ram-type-mismatch",
      severity: "error",
      slots: ["ram", "motherboard"],
      message: `Chuẩn RAM không tương thích: RAM là ${ramSpecs.ramType} nhưng Mainboard chỉ hỗ trợ ${moboSpecs.ramType}.`,
    });
  }

  // Rule 3: Motherboard Form Factor vs Case Supported Form Factors
  if (
    motherboard &&
    pcCase &&
    moboSpecs?.formFactor &&
    moboSpecs.formFactor !== "SFX" &&
    caseSpecs?.supportedFormFactors &&
    caseSpecs.supportedFormFactors.length > 0 &&
    !caseSpecs.supportedFormFactors.includes(moboSpecs.formFactor)
  ) {
    issues.push({
      id: "case-form-factor-mismatch",
      severity: "error",
      slots: ["motherboard", "case"],
      message: `Case không hỗ trợ kích thước Mainboard ${moboSpecs.formFactor} (Case hỗ trợ: ${caseSpecs.supportedFormFactors.join(", ")}).`,
    });
  }

  // Rule 4: GPU Length vs Case Max GPU Clearance
  if (
    gpu &&
    pcCase &&
    typeof gpuSpecs?.gpuLengthMm === "number" &&
    typeof caseSpecs?.maxGpuLengthMm === "number" &&
    gpuSpecs.gpuLengthMm > caseSpecs.maxGpuLengthMm
  ) {
    issues.push({
      id: "gpu-clearance-exceeded",
      severity: "error",
      slots: ["gpu", "case"],
      message: `GPU dài ${gpuSpecs.gpuLengthMm}mm vượt quá không gian tối đa của Case (${caseSpecs.maxGpuLengthMm}mm).`,
    });
  }

  // Rule 5: PSU Wattage vs Estimated Total TDP (+25% headroom)
  const powerItems = [cpu, motherboard, gpu, ram, slots.storage, cooler].filter(
    (item): item is PcBuildSlotItem | CatalogProduct => Boolean(item)
  );
  const { totalWattage, recommendedPsu } = calculateRecommendedPsu(
    powerItems.map((item) => ({ specsDetail: extractSpecs(item) }))
  );

  if (psu && typeof psuSpecs?.psuWattage === "number" && totalWattage > 0) {
    if (psuSpecs.psuWattage < totalWattage) {
      issues.push({
        id: "psu-insufficient-critical",
        severity: "error",
        slots: ["psu"],
        message: `Nguồn ${psuSpecs.psuWattage}W không đủ tải công suất ước tính ${totalWattage}W (khuyến nghị tối thiểu ${recommendedPsu}W).`,
      });
    } else if (psuSpecs.psuWattage < recommendedPsu) {
      issues.push({
        id: "psu-headroom-warning",
        severity: "warning",
        slots: ["psu"],
        message: `Nguồn ${psuSpecs.psuWattage}W sát ngưỡng tải (${totalWattage}W). Nên dùng từ ${recommendedPsu}W để an toàn hơn.`,
      });
    }
  }

  // Rule 6: CPU Cooler Socket Support
  if (
    cpu &&
    cooler &&
    cpuSocket &&
    coolerSpecs?.coolerSockets &&
    coolerSpecs.coolerSockets.length > 0
  ) {
    const normalizedCoolerSockets = coolerSpecs.coolerSockets.map(normalizeSocket);
    if (!normalizedCoolerSockets.includes(cpuSocket)) {
      issues.push({
        id: "cooler-socket-mismatch",
        severity: "error",
        slots: ["cpu", "cooler"],
        message: `Tản nhiệt CPU không liệt kê hỗ trợ socket ${cpuSpecs?.socket}.`,
      });
    }
  }

  // Soft warning if essential parts are missing (only when user has started a build)
  const filledSlots = ALL_BUILD_SLOTS.filter((key) => Boolean(slots[key])).length;
  if (filledSlots > 0) {
    const missingEssentials = ESSENTIAL_SLOTS.filter((key) => !slots[key]);
    if (missingEssentials.length > 0) {
      issues.push({
        id: "missing-essential-parts",
        severity: "warning",
        slots: missingEssentials,
        message: `Cấu hình chưa đủ linh kiện cốt lõi: thiếu ${missingEssentials
          .map((s) => s.toUpperCase())
          .join(", ")}.`,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const compatible = errorCount === 0;

  let scorePercent = 100;
  if (errorCount > 0) {
    scorePercent = Math.max(20, 100 - errorCount * 35 - warningCount * 5);
  } else if (warningCount > 0) {
    scorePercent = Math.max(75, 100 - warningCount * 10);
  }

  return {
    compatible,
    scorePercent,
    issues,
    totalWattage,
    recommendedPsu,
    filledSlots,
    totalSlots: ALL_BUILD_SLOTS.length,
  };
}
