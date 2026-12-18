import { NextRequest, NextResponse } from "next/server";
import type { UserProfileData } from "@repo/core-shared";
import {
  getProfileSnapshot,
  simulateDelay,
  updateProfile,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET() {
  await simulateDelay(140);
  return NextResponse.json(getProfileSnapshot());
}

export async function PUT(request: NextRequest) {
  await simulateDelay(180);
  const body = (await request.json()) as UserProfileData;
  if (!body?.name || !body?.email) {
    return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
  }
  const updated = updateProfile(body);
  return NextResponse.json({ profile: updated });
}
