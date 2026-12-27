import { NextRequest, NextResponse } from "next/server";
import { resolveRequestIdentity } from "../../../lib/auth/auth-service";
import {
  addCartItem,
  clearCart,
  getCartSnapshot,
  removeCartItem,
  updateCartItemQuantity,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const identity = await resolveRequestIdentity(request);
  const snapshot = await getCartSnapshot(identity.userId);
  return NextResponse.json(snapshot);
}

export async function POST(request: NextRequest) {
  try {
    const identity = await resolveRequestIdentity(request);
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
    const snapshot = await addCartItem(
      body.productId,
      body.varietyId,
      body.quantity ?? 1,
      identity.userId
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add item to cart";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const identity = await resolveRequestIdentity(request);
    const body = (await request.json()) as { lineId?: string; quantity?: number };
    if (!body.lineId || typeof body.quantity !== "number") {
      return NextResponse.json({ error: "lineId and quantity are required" }, { status: 400 });
    }
    const snapshot = await updateCartItemQuantity(body.lineId, body.quantity, identity.userId);
    return NextResponse.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update cart item";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const identity = await resolveRequestIdentity(request);
    const clearAllFlag = request.nextUrl.searchParams.get("all");
    if (clearAllFlag === "true") {
      const snapshot = await clearCart(identity.userId);
      return NextResponse.json(snapshot);
    }
    const lineId = request.nextUrl.searchParams.get("lineId");
    if (!lineId) {
      return NextResponse.json(
        { error: "lineId or all=true query parameter is required" },
        { status: 400 }
      );
    }
    const snapshot = await removeCartItem(lineId, identity.userId);
    return NextResponse.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove cart item";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
