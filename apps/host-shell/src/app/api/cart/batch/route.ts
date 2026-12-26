import { NextRequest, NextResponse } from "next/server";
import { getCached, setCached } from "../../../../lib/external/cache-service";
import {
  addActiveBuildToCartBatch,
  addCartItemsBatch,
  getCartSnapshot,
} from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; // 24 hours

interface BatchActionRecord {
  addedCount: number;
  buildName?: string;
  message: string;
  executedAt: string;
}

const globalForBatchLock = globalThis as unknown as {
  __coreforgeInFlightBatchActions?: Map<string, Promise<BatchActionRecord>>;
};

function getInFlightMap(): Map<string, Promise<BatchActionRecord>> {
  if (!globalForBatchLock.__coreforgeInFlightBatchActions) {
    globalForBatchLock.__coreforgeInFlightBatchActions = new Map();
  }
  return globalForBatchLock.__coreforgeInFlightBatchActions;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      actionId?: string;
      fromActiveBuild?: boolean;
      items?: Array<{ productId: string; varietyId?: string; quantity?: number }>;
    };

    const actionId = typeof body.actionId === "string" ? body.actionId.trim() : "";
    const cacheKey = actionId ? `cart:batch:action:${actionId}` : "";

    // 1. Check server-side idempotency cache (prevents duplicate adds on retries / double-clicks)
    if (cacheKey) {
      const existingRecord = await getCached<BatchActionRecord>(cacheKey);
      if (existingRecord) {
        const currentCart = await getCartSnapshot();
        return NextResponse.json({
          ...currentCart,
          alreadyExecuted: true,
          addedCount: existingRecord.addedCount,
          buildName: existingRecord.buildName,
          message: existingRecord.message,
        });
      }

      // If another request with the exact same actionId is already executing right now, await it
      const inFlight = getInFlightMap().get(cacheKey);
      if (inFlight) {
        const record = await inFlight;
        const currentCart = await getCartSnapshot();
        return NextResponse.json({
          ...currentCart,
          alreadyExecuted: true,
          addedCount: record.addedCount,
          buildName: record.buildName,
          message: record.message,
        });
      }
    }

    const executeBatch = async (): Promise<BatchActionRecord> => {
      if (body.fromActiveBuild) {
        const result = await addActiveBuildToCartBatch();
        const message = `Đã thêm toàn bộ ${result.addedCount} linh kiện của cấu hình "${result.buildName}" vào giỏ hàng.`;
        const record: BatchActionRecord = {
          addedCount: result.addedCount,
          buildName: result.buildName,
          message,
          executedAt: new Date().toISOString(),
        };
        if (cacheKey) {
          await setCached(cacheKey, record, IDEMPOTENCY_TTL_SECONDS);
        }
        return record;
      }

      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        throw new Error("Danh sách linh kiện cần thêm vào giỏ hàng đang trống.");
      }

      const result = await addCartItemsBatch(items);
      const message = `Đã thêm ${result.addedCount} sản phẩm vào giỏ hàng.`;
      const record: BatchActionRecord = {
        addedCount: result.addedCount,
        message,
        executedAt: new Date().toISOString(),
      };
      if (cacheKey) {
        await setCached(cacheKey, record, IDEMPOTENCY_TTL_SECONDS);
      }
      return record;
    };

    const runPromise = executeBatch();
    if (cacheKey) {
      getInFlightMap().set(cacheKey, runPromise);
    }

    try {
      const record = await runPromise;
      const latestCart = await getCartSnapshot();
      return NextResponse.json({
        ...latestCart,
        alreadyExecuted: false,
        addedCount: record.addedCount,
        buildName: record.buildName,
        message: record.message,
      });
    } finally {
      if (cacheKey) {
        getInFlightMap().delete(cacheKey);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Không thể thêm bộ linh kiện vào giỏ hàng.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
