import { NextRequest, NextResponse } from "next/server";
import { listProducts, simulateDelay } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await simulateDelay(150);
  const { searchParams } = request.nextUrl;
  const category = searchParams.get("category") ?? undefined;
  const sub = searchParams.get("sub") ?? undefined;
  const q = searchParams.get("q") ?? undefined;
  return NextResponse.json({ products: listProducts({ category, sub, q }) });
}
