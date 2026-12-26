import { NextRequest, NextResponse } from "next/server";
import type { UserProfileData } from "@repo/core-shared";
import { resolveRequestIdentity } from "../../../lib/auth/auth-service";
import { getProfileSnapshot, updateProfile } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const identity = await resolveRequestIdentity(request);
  const snapshot = await getProfileSnapshot(
    identity.userId,
    identity.isAuthenticated,
    identity.user
  );
  return NextResponse.json({
    ...snapshot,
    authenticated: identity.isAuthenticated,
    user: identity.user,
  });
}

export async function PUT(request: NextRequest) {
  const identity = await resolveRequestIdentity(request);
  if (!identity.isAuthenticated) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Vui lòng đăng nhập để chỉnh sửa thông tin tài khoản.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as UserProfileData;
    if (!body?.name || !body?.email) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
    }
    const updated = await updateProfile(body, identity.userId);
    return NextResponse.json({ profile: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
