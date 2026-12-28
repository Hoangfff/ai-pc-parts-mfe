import { NextRequest, NextResponse } from "next/server";
import { resolveRequestIdentity } from "../../../lib/auth/auth-service";
import { createOrderFromCart } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const identity = await resolveRequestIdentity(request);
  if (!identity.isAuthenticated) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Please sign in or create an account before placing an order.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      shippingMethod?: "express" | "nextday";
      promoApplied?: boolean;
    };
    const result = await createOrderFromCart(
      body.shippingMethod === "nextday" ? "nextday" : "express",
      Boolean(body.promoApplied),
      identity.userId
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to place order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
