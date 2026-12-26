import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { HardwareSpecs } from "@repo/core-shared";
import {
  computeInstantHardwareAnalysis,
  generateBatchAiInsights,
  getCachedAiInsightsBatch,
  type HoverProductInput,
} from "../../../../lib/ai/hover-insight-engine";
import { resolveRequestIdentity } from "../../../../lib/auth/auth-service";
import { getActiveBuild } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

const HoverProductSchema = z.object({
  id: z.string().min(1).max(160),
  title: z.string().min(1).max(200),
  brand: z.string().max(80).default("Generic"),
  categoryId: z.string().min(1).max(50),
  price: z.number().nonnegative(),
  socket: z.string().nullish(),
  specs: z.array(z.string()).max(8).nullish(),
  specsDetail: z.record(z.string(), z.unknown()).nullish(),
  visibleOnScreen: z.array(z.string()).max(8).nullish(),
});

const HoverInsightRequestSchema = z.object({
  targetProduct: HoverProductSchema,
  batchProducts: z.array(HoverProductSchema).max(10).optional(),
  requestAiBatch: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = HoverInsightRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid hover insight payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const targetProduct: HoverProductInput = {
      ...parsed.data.targetProduct,
      socket: parsed.data.targetProduct.socket ?? undefined,
      specs: parsed.data.targetProduct.specs ?? undefined,
      visibleOnScreen: parsed.data.targetProduct.visibleOnScreen ?? undefined,
      specsDetail: (parsed.data.targetProduct.specsDetail ?? undefined) as HardwareSpecs | undefined,
    };

    const siblingInputs: HoverProductInput[] = (parsed.data.batchProducts ?? []).map((p) => ({
      ...p,
      socket: p.socket ?? undefined,
      specs: p.specs ?? undefined,
      visibleOnScreen: p.visibleOnScreen ?? undefined,
      specsDetail: (p.specsDetail ?? undefined) as HardwareSpecs | undefined,
    }));

    // Build deduplicated batch starting with targetProduct first (max 8 items)
    const uniqueById = new Map<string, HoverProductInput>();
    uniqueById.set(targetProduct.id, targetProduct);
    for (const item of siblingInputs) {
      if (uniqueById.size >= 8) break;
      if (!uniqueById.has(item.id)) uniqueById.set(item.id, item);
    }
    const batchList = Array.from(uniqueById.values());
    const batchIds = batchList.map((p) => p.id);

    const identity = await resolveRequestIdentity(request);

    // 1. Always compute Tầng 0 (Deterministic Hardware Engine) + check 3-Tier Cache in parallel (0 tokens!)
    const [activeBuild, cachedMap] = await Promise.all([
      getActiveBuild(identity.userId, identity.sessionId).catch(() => undefined),
      getCachedAiInsightsBatch(batchIds),
    ]);

    const instant = computeInstantHardwareAnalysis(targetProduct, activeBuild);
    const targetWasCached = Boolean(cachedMap[targetProduct.id]);

    let generatedMap: Record<string, (typeof cachedMap)[string]> = {};
    let rateLimited = false;

    // 2. Only call Gemini if client explicitly passed Progressive Reveal (>= 750ms) AND target is uncached
    if (parsed.data.requestAiBatch && !targetWasCached) {
      const uncachedBatch = batchList.filter((p) => !cachedMap[p.id]);
      if (uncachedBatch.length > 0) {
        const res = await generateBatchAiInsights(uncachedBatch, request.signal);
        generatedMap = res.insights;
        rateLimited = res.rateLimited;
      }
    }

    const mergedBatchInsights = {
      ...cachedMap,
      ...generatedMap,
    };

    return NextResponse.json({
      productId: targetProduct.id,
      instant,
      aiInsight: mergedBatchInsights[targetProduct.id] ?? null,
      batchAiInsights: mergedBatchInsights,
      meta: {
        cacheHit: targetWasCached,
        batchGeneratedCount: Object.keys(generatedMap).length,
        batchReturnedCount: Object.keys(mergedBatchInsights).length,
        rateLimited,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ aborted: true }, { status: 499 });
    }
    const message = err instanceof Error ? err.message : "Failed to compute hover insight";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
