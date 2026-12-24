import { NextRequest, NextResponse } from "next/server";
import type { UserProfileData } from "@repo/core-shared";
import { getProfileSnapshot, updateProfile } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getProfileSnapshot();
  return NextResponse.json(snapshot);
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as UserProfileData;
    if (!body?.name || !body?.email) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
    }
    const updated = await updateProfile(body);
    return NextResponse.json({ profile: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
