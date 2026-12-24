import { NextRequest, NextResponse } from "next/server";
import { createOrderFromCart } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      shippingMethod?: "express" | "nextday";
      promoApplied?: boolean;
    };
    const result = await createOrderFromCart(
      body.shippingMethod === "nextday" ? "nextday" : "express",
      Boolean(body.promoApplied)
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to place order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
