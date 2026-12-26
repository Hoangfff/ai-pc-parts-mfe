import { NextRequest, NextResponse } from "next/server";
import { listProducts } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const category = searchParams.get("category") ?? undefined;
  const sub = searchParams.get("sub") ?? undefined;
  const q = searchParams.get("q") ?? undefined;
  const rawLimit = searchParams.get("limit");
  const limit = rawLimit ? Number(rawLimit) : undefined;
  const rawSort = searchParams.get("sort");
  const sort =
    rawSort === "price-asc" || rawSort === "price-desc" ? rawSort : undefined;

  const { products, usedBackup } = await listProducts({
    category,
    sub,
    q,
    limit: Number.isFinite(limit) ? limit : undefined,
    sort,
  });

  return NextResponse.json({
    products,
    meta: {
      count: products.length,
      usedBackup,
    },
  });
}
