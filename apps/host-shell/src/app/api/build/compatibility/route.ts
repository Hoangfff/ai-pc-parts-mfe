import { NextRequest, NextResponse } from "next/server";
import type { CatalogProduct, PcBuildSlotItem, PcBuildSlotKey } from "@repo/core-shared";
import { evaluateBuildCompatibility } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      slots?: Partial<Record<PcBuildSlotKey, PcBuildSlotItem | CatalogProduct>>;
    };
    if (!body || typeof body.slots !== "object" || body.slots === null) {
      return NextResponse.json({ error: "slots object is required" }, { status: 400 });
    }
    const report = evaluateBuildCompatibility(body.slots);
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to evaluate compatibility";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
