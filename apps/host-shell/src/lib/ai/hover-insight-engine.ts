import { generateText } from "ai";
import {
  checkBuildCompatibility,
  type HardwareSpecs,
  type PcBuildDraft,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
} from "@repo/core-shared";
import { getSupabaseClient } from "../db/supabase-client";
import { getCached, setCached } from "../external/cache-service";
import { resolveAgentModel } from "./model-provider";

export interface HoverProductInput {
  id: string;
  title: string;
  brand: string;
  categoryId: string;
  price: number;
  socket?: string;
  specs?: string[];
  specsDetail?: HardwareSpecs;
  visibleOnScreen?: string[];
}

export interface InstantHardwareAnalysis {
  compatibilityStatus: "compatible" | "warning" | "incompatible" | "no_build";
  compatibilitySummary: string;
  tierLabel: string;
  pricePosition: string;
  hiddenTips: string[];
}

export interface AiExpertInsight {
  headline: string;
  performanceNote: string;
  pros: string[];
  watchOut: string;
  valueVerdict: string;
  generatedAt: string;
}

const CATEGORY_TO_SLOT: Record<string, PcBuildSlotKey> = {
  cpus: "cpu",
  gpus: "gpu",
  motherboards: "motherboard",
  memory: "ram",
  storage: "storage",
  "power-supplies": "psu",
  cooling: "cooler",
  cases: "case",
};

const CATEGORY_AVG_PRICE: Record<string, number> = {
  cpus: 260,
  gpus: 480,
  motherboards: 180,
  memory: 95,
  storage: 105,
  "power-supplies": 115,
  cooling: 75,
  cases: 100,
};

const L2_INSIGHT_TTL_SECONDS = 24 * 60 * 60; // 24 hours in L2 cache
const SUPABASE_INSIGHT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days in Supabase
const HOVER_RPM_LIMIT = 4; // Reserve >= 70% of Free Tier RPM for primary Ask Celeste chat
const HOVER_WINDOW_MS = 60 * 1000;

const globalForHoverLimiter = globalThis as unknown as {
  __coreforgeHoverRateTimestamps?: number[];
  __coreforgeHoverTableUnavailable?: boolean;
};

function getRateTimestamps(): number[] {
  if (!globalForHoverLimiter.__coreforgeHoverRateTimestamps) {
    globalForHoverLimiter.__coreforgeHoverRateTimestamps = [];
  }
  return globalForHoverLimiter.__coreforgeHoverRateTimestamps;
}

export function canConsumeHoverAiQuota(): boolean {
  const now = Date.now();
  const timestamps = getRateTimestamps().filter((t) => now - t < HOVER_WINDOW_MS);
  globalForHoverLimiter.__coreforgeHoverRateTimestamps = timestamps;
  return timestamps.length < HOVER_RPM_LIMIT;
}

function recordHoverAiQuotaUse(): void {
  const timestamps = getRateTimestamps();
  timestamps.push(Date.now());
}

/* ---------------- LAYER 1: INSTANT DETERMINISTIC HARDWARE ENGINE (0 TOKEN) ---------------- */

function inferHardwareTier(product: HoverProductInput): string {
  const lower = product.title.toLowerCase();
  const price = product.price;

  switch (product.categoryId) {
    case "gpus": {
      if (lower.includes("5090") || lower.includes("4090") || price >= 1100) {
        return "Flagship 4K Ultra / AI & Render chuyên sâu";
      }
      if (
        lower.includes("5080") ||
        lower.includes("4080") ||
        lower.includes("5070 ti") ||
        lower.includes("4070 ti") ||
        lower.includes("7900") ||
        price >= 650
      ) {
        return "Cao cấp 1440p Ultra – 4K High (~120+ FPS)";
      }
      if (
        lower.includes("5070") ||
        lower.includes("4070") ||
        lower.includes("7800") ||
        lower.includes("7700") ||
        price >= 400
      ) {
        return "Tầm trung-cao 1440p mượt mà / Ray Tracing tốt";
      }
      if (
        lower.includes("4060") ||
        lower.includes("3060") ||
        lower.includes("6600") ||
        lower.includes("7600") ||
        lower.includes("6700") ||
        price >= 200
      ) {
        return "Gaming 1080p High & eSports >200 FPS";
      }
      return "Nhập môn Gaming 1080p Medium & eSports ổn định";
    }

    case "cpus": {
      if (lower.includes("x3d") || lower.includes("9950") || lower.includes("285k") || lower.includes("14900")) {
        return "Hiệu năng đỉnh cao Gaming / Đa nhiệm nặng";
      }
      if (lower.includes("ryzen 7") || lower.includes("i7-") || lower.includes("ultra 7") || price >= 260) {
        return "Tầm cao — Gaming 1440p + Stream & Dựng phim";
      }
      if (lower.includes("ryzen 5") || lower.includes("i5-") || lower.includes("ultra 5") || price >= 120) {
        return "Quốc dân Gaming 1080p–1440p, tối ưu P/P";
      }
      return "Phổ thông tiết kiệm — eSports & Văn phòng mượt";
    }

    case "motherboards": {
      if (lower.includes("x870") || lower.includes("x670") || lower.includes("z890") || lower.includes("z790")) {
        return "Bo mạch cao cấp — VRM mạnh, hỗ trợ ép xung & nhiều khe M.2";
      }
      if (lower.includes("b650") || lower.includes("b550") || lower.includes("b760") || lower.includes("b660")) {
        return "Phân khúc tầm trung cân bằng — đủ cổng nâng cấp lâu dài";
      }
      return "Bo mạch tiết kiệm — tối ưu chi phí cho cấu hình phổ thông";
    }

    case "memory": {
      const cap = product.specsDetail?.capacityGb ?? 16;
      const ramType = product.specsDetail?.ramType ?? (lower.includes("ddr5") ? "DDR5" : "DDR4");
      return cap >= 32
        ? `${ramType} ${cap}GB — thoải mái đa nhiệm, dựng phim & game AAA`
        : `${ramType} ${cap}GB — chuẩn tối ưu cho Gaming & học tập`;
    }

    case "storage": {
      const cap = product.specsDetail?.capacityGb ?? 500;
      const iface = (product.specsDetail?.interfaceType ?? "").toLowerCase();
      if (iface.includes("5.0") || lower.includes("gen5")) {
        return `SSD PCIe Gen5 siêu tốc (${cap}GB) — tải dự án nặng tức thì`;
      }
      return `Lưu trữ ${cap >= 1000 ? `${(cap / 1000).toFixed(0)}TB` : `${cap}GB`} — khởi động Windows & load game nhanh`;
    }

    case "power-supplies": {
      const w = product.specsDetail?.psuWattage ?? 650;
      return w >= 850
        ? `Nguồn ${w}W dư tải GPU cao cấp (RTX 4080/5080 trở lên)`
        : w >= 650
          ? `Nguồn ${w}W an toàn cho hầu hết cấu hình Gaming tầm trung`
          : `Nguồn ${w}W phù hợp cấu hình tiết kiệm điện (TDP < 350W)`;
    }

    case "cooling":
      return lower.includes("liquid") || lower.includes("aio") || lower.includes("360") || lower.includes("240")
        ? "Tản nhiệt nước AIO — mát sâu & thẩm mỹ cho CPU TDP cao"
        : "Tản nhiệt khí bền bỉ — ít bảo trì, hiệu quả cao trong tầm giá";

    case "cases":
      return `Vỏ máy hỗ trợ ${product.specsDetail?.formFactor ?? "ATX"} — luồng gió & không gian lắp đặt tiêu chuẩn`;

    default:
      return "Linh kiện PC chuẩn xác thực từ kho dữ liệu phần cứng";
  }
}

function inferPricePosition(product: HoverProductInput): string {
  const avg = CATEGORY_AVG_PRICE[product.categoryId] ?? 180;
  const diffPct = Math.round(((product.price - avg) / avg) * 100);
  if (diffPct <= -20) {
    return `Giá tiết kiệm (${Math.abs(diffPct)}% thấp hơn mức trung bình nhóm)`;
  }
  if (diffPct >= 35) {
    return `Phân khúc cao cấp (+${diffPct}% so với mức trung bình nhóm)`;
  }
  return "Mức giá tầm trung cân bằng trong cùng phân khúc";
}

function inferHiddenTips(product: HoverProductInput): string[] {
  const tips: string[] = [];
  const detail = product.specsDetail;
  const lower = product.title.toLowerCase();

  if (product.categoryId === "cpus") {
    const tdp = detail?.tdpWatts ?? 65;
    if (tdp >= 120) {
      tips.push(`TDP ${tdp}W tỏa nhiệt khá cao — nên ghép tản khí tháp đôi hoặc AIO 240/360mm.`);
    } else {
      tips.push(`TDP ${tdp}W mát và tiết kiệm điện — chỉ cần tản khí tầm $18–$35 là chạy êm.`);
    }
    if (detail?.socket === "AM4") {
      tips.push("Dùng nền tảng AM4/DDR4: chi phí tổng bộ rẻ, nhưng giới hạn nâng cấp CPU đời mới hơn.");
    } else if (detail?.socket === "AM5") {
      tips.push("Nền tảng AM5 yêu cầu Mainboard AM5 + RAM DDR5, dễ nâng cấp nhiều đời Ryzen về sau.");
    }
  } else if (product.categoryId === "gpus") {
    if (detail?.vramGb && detail.vramGb <= 8) {
      tips.push(`${detail.vramGb}GB VRAM rất tốt ở 1080p, nhưng có thể hơi sát với game AAA nặng ở 1440p Ultra.`);
    } else if (detail?.vramGb && detail.vramGb >= 12) {
      tips.push(`${detail.vramGb}GB VRAM rộng rãi cho texture nặng, mod game và tác vụ đồ họa/AI nhẹ.`);
    }
    if (detail?.gpuLengthMm && detail.gpuLengthMm >= 300) {
      tips.push(`Chiều dài ${detail.gpuLengthMm}mm — nhớ kiểm tra độ rộng Case hỗ trợ GPU dài.`);
    }
  } else if (product.categoryId === "motherboards") {
    if (detail?.ramType) {
      tips.push(`Chỉ nhận chuẩn RAM ${detail.ramType} — tránh mua nhầm thanh ${detail.ramType === "DDR5" ? "DDR4" : "DDR5"}.`);
    }
    if (detail?.formFactor === "ATX") {
      tips.push("Kích thước ATX tiêu chuẩn — cần vỏ máy Mid-Tower hoặc Full-Tower (không vừa Case Micro-ATX).");
    }
  } else if (product.categoryId === "memory") {
    if (detail?.ramType === "DDR5") {
      tips.push("RAM DDR5 chỉ tương thích Mainboard hỗ trợ DDR5 (AM5 / LGA 1700 DDR5 / LGA 1851).");
    } else {
      tips.push("RAM DDR4 tối ưu ngân sách cho cấu hình AM4 hoặc Intel LGA 1700 bản DDR4.");
    }
  } else if (product.categoryId === "power-supplies") {
    if (detail?.psuWattage) {
      tips.push(`Nên giữ tổng tải thực tế của hệ thống dưới ${Math.round(detail.psuWattage * 0.8)}W để nguồn chạy mát & bền.`);
    }
  } else if (product.categoryId === "storage") {
    if (lower.includes("gen5") || (detail?.interfaceType ?? "").toLowerCase().includes("5.0")) {
      tips.push("SSD Gen5 tỏa nhiệt cao — nên gắn vào khe M.2 có sẵn heatsink của Mainboard.");
    } else {
      tips.push("Khuyến nghị chừa tối thiểu 15–20% dung lượng trống để SSD duy trì tốc độ ghi tối ưu.");
    }
  } else if (product.categoryId === "cases") {
    if (detail?.maxGpuLengthMm) {
      tips.push(`Khoang GPU hỗ trợ tối đa ~${detail.maxGpuLengthMm}mm, dễ đi dây gọn gàng.`);
    }
  }

  return tips.slice(0, 2);
}

export function computeInstantHardwareAnalysis(
  product: HoverProductInput,
  activeBuild?: PcBuildDraft
): InstantHardwareAnalysis {
  const slotKey = CATEGORY_TO_SLOT[product.categoryId];
  let compatibilityStatus: InstantHardwareAnalysis["compatibilityStatus"] = "no_build";
  let compatibilitySummary =
    "Chưa có cấu hình trong PC Builder — mở ✦ AI PC Builder để kiểm định tương thích tự động.";

  if (activeBuild && activeBuild.compatibility.filledSlots > 0 && slotKey) {
    const candidateItem: PcBuildSlotItem = {
      productId: product.id,
      varietyId: "standard",
      varietyLabel: product.title,
      title: product.title,
      brand: product.brand,
      accentLabel: product.socket ?? product.categoryId.toUpperCase(),
      price: product.price,
      modelNumber: product.id.slice(0, 12).toUpperCase(),
      specsDetail: product.specsDetail ?? (product.socket ? { socket: product.socket } : undefined),
    };

    const simulatedSlots = { ...activeBuild.slots, [slotKey]: candidateItem };
    const report = checkBuildCompatibility(simulatedSlots);
    const slotErrors = report.issues.filter(
      (i) => i.severity === "error" && i.slots.includes(slotKey)
    );
    const slotWarnings = report.issues.filter(
      (i) => i.severity === "warning" && i.slots.includes(slotKey)
    );

    if (slotErrors.length > 0) {
      compatibilityStatus = "incompatible";
      compatibilitySummary = `⚠ Không tương thích với "${activeBuild.name}": ${slotErrors[0].message}`;
    } else if (slotWarnings.length > 0) {
      compatibilityStatus = "warning";
      compatibilitySummary = `⚡ Lưu ý khi ghép vào "${activeBuild.name}": ${slotWarnings[0].message}`;
    } else {
      compatibilityStatus = "compatible";
      compatibilitySummary = `✓ Tương thích 100% với bộ "${activeBuild.name}" (ước tính ${report.totalWattage}W, PSU ≥ ${report.recommendedPsu}W).`;
    }
  }

  return {
    compatibilityStatus,
    compatibilitySummary,
    tierLabel: inferHardwareTier(product),
    pricePosition: inferPricePosition(product),
    hiddenTips: inferHiddenTips(product),
  };
}

/* ---------------- LAYER 3: 3-TIER PERSISTENT CACHE (L2 TTL + SUPABASE 7D) ---------------- */

export async function getCachedAiInsightsBatch(
  productIds: string[]
): Promise<Record<string, AiExpertInsight>> {
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  const found: Record<string, AiExpertInsight> = {};
  const missedForSupabase: string[] = [];

  // 1. Check L2 Server TTL Cache (memory / Upstash Redis)
  await Promise.all(
    uniqueIds.map(async (id) => {
      const hit = await getCached<AiExpertInsight>(`hover:ai:v1:${id}`);
      if (hit && typeof hit.headline === "string") {
        found[id] = hit;
      } else {
        missedForSupabase.push(id);
      }
    })
  );

  if (missedForSupabase.length === 0) return found;

  // 2. Check Supabase persistent cache (7-day TTL) — graceful fallback if table not created yet
  const supabase = getSupabaseClient();
  if (!supabase || globalForHoverLimiter.__coreforgeHoverTableUnavailable) {
    return found;
  }

  try {
    const { data, error } = await supabase
      .from("product_ai_insights")
      .select("product_id, insight, updated_at")
      .in("product_id", missedForSupabase);

    if (error) {
      if (error.message.includes("does not exist") || error.code === "42P01") {
        globalForHoverLimiter.__coreforgeHoverTableUnavailable = true;
      }
      return found;
    }

    if (Array.isArray(data)) {
      const now = Date.now();
      for (const row of data) {
        const updatedMs = Date.parse(String(row.updated_at ?? ""));
        if (Number.isFinite(updatedMs) && now - updatedMs > SUPABASE_INSIGHT_MAX_AGE_MS) {
          continue;
        }
        const insight = row.insight as AiExpertInsight | null;
        if (insight && typeof insight.headline === "string") {
          const pid = String(row.product_id);
          found[pid] = insight;
          void setCached(`hover:ai:v1:${pid}`, insight, L2_INSIGHT_TTL_SECONDS);
        }
      }
    }
  } catch {
    // Graceful degradation to L2 cache only
  }

  return found;
}

async function saveAiInsightsBatch(insights: Record<string, AiExpertInsight>): Promise<void> {
  const entries = Object.entries(insights);
  if (entries.length === 0) return;

  // 1. Store all items in L2 TTL Cache immediately
  await Promise.all(
    entries.map(([productId, insight]) =>
      setCached(`hover:ai:v1:${productId}`, insight, L2_INSIGHT_TTL_SECONDS)
    )
  );

  // 2. Persist to Supabase 7-day table (non-blocking, graceful if table not provisioned yet)
  const supabase = getSupabaseClient();
  if (!supabase || globalForHoverLimiter.__coreforgeHoverTableUnavailable) return;

  try {
    const now = new Date().toISOString();
    const rows = entries.map(([productId, insight]) => ({
      product_id: productId,
      insight,
      updated_at: now,
    }));
    const { error } = await supabase
      .from("product_ai_insights")
      .upsert(rows, { onConflict: "product_id" });
    if (error && (error.message.includes("does not exist") || error.code === "42P01")) {
      globalForHoverLimiter.__coreforgeHoverTableUnavailable = true;
    }
  } catch {
    // Non-blocking persistence
  }
}

/* ---------------- LAYER 2: BATCHED GEMINI CALL (1 REQUEST / UP TO 8 ITEMS) ---------------- */

function parseBatchJson(rawText: string): Record<string, Partial<AiExpertInsight>> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return {};
  }

  try {
    const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, Partial<AiExpertInsight>>;
    }
  } catch {
    // Fallback empty
  }
  return {};
}

export async function generateBatchAiInsights(
  products: HoverProductInput[],
  abortSignal?: AbortSignal
): Promise<{ insights: Record<string, AiExpertInsight>; rateLimited: boolean }> {
  const batch = products.slice(0, 8);
  if (batch.length === 0) {
    return { insights: {}, rateLimited: false };
  }

  if (!canConsumeHoverAiQuota()) {
    return { insights: {}, rateLimited: true };
  }

  const resolved = resolveAgentModel("fast");
  if (!resolved.ready) {
    return { insights: {}, rateLimited: false };
  }

  recordHoverAiQuotaUse();

  const compactPayload = batch.map((p) => ({
    id: p.id,
    title: p.title,
    category: p.categoryId,
    priceUsd: p.price,
    socket: p.socket,
    visibleOnScreen: (p.visibleOnScreen ?? p.specs ?? []).slice(0, 4),
  }));

  const prompt = [
    "Bạn là chuyên gia phần cứng PC (Celeste). Hãy phân tích nhanh theo mẻ cho danh sách linh kiện sau bằng tiếng Việt.",
    "QUY TẮC BẮT BUỘC:",
    "1. KHÔNG lặp lại các thông số thô đã có trong `visibleOnScreen`, tên hãng, giá tiền hoặc mã model.",
    "2. Chỉ cung cấp GIÁ TRỊ NGOÀI MÀN HÌNH: hiệu năng thực tế (FPS/ứng dụng), ưu điểm thực chiến, điểm yếu/lưu ý ẩn trước khi mua, và kết luận P/P ngắn gọn.",
    "3. Cực kỳ súc tích để đọc nhanh trong 3 giây.",
    "4. Trả về DUY NHẤT 1 JSON object hợp lệ (không giải thích thêm) với key là đúng `id` của từng sản phẩm:",
    '{ "<id>": { "headline": "1 câu định vị ngắn (<14 từ)", "performanceNote": "hiệu năng/FPS thực tế ngắn gọn", "pros": ["ưu điểm 1", "ưu điểm 2"], "watchOut": "1 điểm cần lưu ý trước khi mua", "valueVerdict": "Đáng mua / Cân nhắc / Cao cấp — lý do ngắn" } }',
    "",
    "DANH SÁCH SẢN PHẨM:",
    JSON.stringify(compactPayload),
  ].join("\n");

  try {
    const result = await generateText({
      model: resolved.model,
      prompt,
      temperature: 0.25,
      maxOutputTokens: 1200,
      abortSignal,
    });

    const parsedMap = parseBatchJson(result.text);
    const now = new Date().toISOString();
    const validInsights: Record<string, AiExpertInsight> = {};

    for (const item of batch) {
      const entry = parsedMap[item.id];
      if (!entry || typeof entry.headline !== "string" || !entry.headline.trim()) continue;
      validInsights[item.id] = {
        headline: entry.headline.trim(),
        performanceNote:
          typeof entry.performanceNote === "string" && entry.performanceNote.trim()
            ? entry.performanceNote.trim()
            : inferHardwareTier(item),
        pros: Array.isArray(entry.pros)
          ? entry.pros
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .slice(0, 2)
          : [],
        watchOut:
          typeof entry.watchOut === "string" && entry.watchOut.trim()
            ? entry.watchOut.trim()
            : "Kiểm tra tương thích socket/nguồn trước khi chốt đơn.",
        valueVerdict:
          typeof entry.valueVerdict === "string" && entry.valueVerdict.trim()
            ? entry.valueVerdict.trim()
            : "Lựa chọn cân bằng trong phân khúc.",
        generatedAt: now,
      };
    }

    if (Object.keys(validInsights).length > 0) {
      await saveAiInsightsBatch(validInsights);
    }

    return { insights: validInsights, rateLimited: false };
  } catch {
    // Graceful fallback (aborted or transient 429): never surface red error for hover peek
    return { insights: {}, rateLimited: false };
  }
}
