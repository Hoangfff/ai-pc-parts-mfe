import { NextRequest, NextResponse } from "next/server";
import {
  addCartItem,
  getCartSnapshot,
  removeCartItem,
  resolveRequestIdentity,
  simulateDelay,
  updateCartItemQuantity,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await simulateDelay(80);
  const identity = resolveRequestIdentity(request);
  return NextResponse.json(getCartSnapshot(identity.userId));
}

export async function POST(request: NextRequest) {
  await simulateDelay(120);
  try {
    const identity = resolveRequestIdentity(request);
    const body = (await request.json()) as {
      productId?: string;
      varietyId?: string;
      quantity?: number;
    };
    if (!body.productId || !body.varietyId) {
      return NextResponse.json(
        { error: "productId and varietyId are required" },
        { status: 400 }
      );
    }
    const snapshot = addCartItem(
      identity.userId,
      body.productId,
      body.varietyId,
      body.quantity ?? 1
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add item to cart";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  await simulateDelay(80);
  const identity = resolveRequestIdentity(request);
  const body = (await request.json()) as { lineId?: string; quantity?: number };
  if (!body.lineId || typeof body.quantity !== "number") {
    return NextResponse.json({ error: "lineId and quantity are required" }, { status: 400 });
  }
  return NextResponse.json(updateCartItemQuantity(identity.userId, body.lineId, body.quantity));
}

export async function DELETE(request: NextRequest) {
  await simulateDelay(80);
  const identity = resolveRequestIdentity(request);
  const lineId = request.nextUrl.searchParams.get("lineId");
  if (!lineId) {
    return NextResponse.json({ error: "lineId query parameter is required" }, { status: 400 });
  }
  return NextResponse.json(removeCartItem(identity.userId, lineId));
}
