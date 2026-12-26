import { NextRequest, NextResponse } from "next/server";
import {
  createOrderFromCart,
  resolveRequestIdentity,
  simulateDelay,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  await simulateDelay(160);
  const identity = resolveRequestIdentity(request);

  if (!identity.isAuthenticated) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Vui lòng đăng nhập hoặc đăng ký tài khoản trước khi đặt hàng thanh toán.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      shippingMethod?: "express" | "nextday";
      promoApplied?: boolean;
    };
    const result = createOrderFromCart(
      identity.userId,
      body.shippingMethod === "nextday" ? "nextday" : "express",
      Boolean(body.promoApplied)
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to place order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
