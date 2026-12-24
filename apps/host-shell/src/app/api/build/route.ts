import { NextRequest, NextResponse } from "next/server";
import type { PcBuildSlotItem, PcBuildSlotKey } from "@repo/core-shared";
import {
  clearActiveBuild,
  getActiveBuild,
  saveActiveBuild,
  swapBuildSlotPart,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

const VALID_SLOTS: PcBuildSlotKey[] = [
  "cpu",
  "motherboard",
  "gpu",
  "ram",
  "storage",
  "psu",
  "cooler",
  "case",
];

export async function GET() {
  const build = await getActiveBuild();
  return NextResponse.json({ build });
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: string;
      budget?: number;
      slots?: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
    };
    if (!body || typeof body.slots !== "object" || body.slots === null) {
      return NextResponse.json({ error: "slots object is required" }, { status: 400 });
    }
    const build = await saveActiveBuild({
      name: body.name,
      budget: body.budget,
      slots: body.slots,
    });
    return NextResponse.json({ build });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save PC build";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      slot?: PcBuildSlotKey;
      productId?: string | null;
      varietyId?: string;
    };
    if (!body.slot || !VALID_SLOTS.includes(body.slot)) {
      return NextResponse.json(
        { error: `slot must be one of: ${VALID_SLOTS.join(", ")}` },
        { status: 400 }
      );
    }
    const build = await swapBuildSlotPart({
      slot: body.slot,
      productId: body.productId ?? null,
      varietyId: body.varietyId,
    });
    return NextResponse.json({ build });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update build slot";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  const build = await clearActiveBuild();
  return NextResponse.json({ build });
}
