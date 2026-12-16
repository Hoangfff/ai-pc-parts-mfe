import { NextResponse } from "next/server";
import { getProductById, simulateDelay } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  await simulateDelay(150);
  const { productId } = await context.params;
  const product = getProductById(productId);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json({ product });
}
