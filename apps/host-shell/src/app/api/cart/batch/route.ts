import { NextRequest, NextResponse } from "next/server";
import { resolveRequestIdentity } from "../../../../lib/auth/auth-service";
import { getCached, setCached } from "../../../../lib/external/cache-service";
import {
  addActiveBuildToCartBatch,
  addCartItemsBatch,
  getCartSnapshot,
} from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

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
    const identity = await resolveRequestIdentity(request);
    const body = (await request.json()) as {
      actionId?: string;
      fromActiveBuild?: boolean;
      buildName?: string;
      items?: Array<{ productId: string; varietyId?: string; quantity?: number }>;
    };

    const actionId = typeof body.actionId === "string" ? body.actionId.trim() : "";
    const cacheKey = actionId ? `cart:batch:${identity.userId}:${actionId}` : "";

    if (cacheKey) {
      const existingRecord = await getCached<BatchActionRecord>(cacheKey);
      if (existingRecord) {
        const currentCart = await getCartSnapshot(identity.userId);
        return NextResponse.json({
          ...currentCart,
          alreadyExecuted: true,
          addedCount: existingRecord.addedCount,
          buildName: existingRecord.buildName,
          message: existingRecord.message,
        });
      }

      const inFlight = getInFlightMap().get(cacheKey);
      if (inFlight) {
        const record = await inFlight;
        const currentCart = await getCartSnapshot(identity.userId);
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
        const result = await addActiveBuildToCartBatch(identity.userId, identity.sessionId);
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

      const result = await addCartItemsBatch(items, identity.userId);
      if (result.addedCount <= 0) {
        throw new Error(
          "Sản phẩm này thuộc nguồn tham khảo bên ngoài và không có trong kho CoreForge nên không thể thêm vào giỏ hàng."
        );
      }
      const trimmedBuildName =
        typeof body.buildName === "string" && body.buildName.trim() ? body.buildName.trim() : undefined;
      const message = trimmedBuildName
        ? `Đã thêm toàn bộ ${result.addedCount} linh kiện của cấu hình "${trimmedBuildName}" vào giỏ hàng.`
        : `Đã thêm ${result.addedCount} sản phẩm vào giỏ hàng.`;
      const record: BatchActionRecord = {
        addedCount: result.addedCount,
        buildName: trimmedBuildName,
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
      const latestCart = await getCartSnapshot(identity.userId);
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
    const message =
      err instanceof Error ? err.message : "Không thể thêm bộ linh kiện vào giỏ hàng.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
