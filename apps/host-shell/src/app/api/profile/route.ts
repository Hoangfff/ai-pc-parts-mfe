import { NextRequest, NextResponse } from "next/server";
import type { UserProfileData } from "@repo/core-shared";
import {
  getProfileSnapshot,
  resolveRequestIdentity,
  simulateDelay,
  updateProfile,
} from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await simulateDelay(80);
  const identity = resolveRequestIdentity(request);
  return NextResponse.json({
    ...getProfileSnapshot(identity.userId, identity.isAuthenticated),
    authenticated: identity.isAuthenticated,
    user: identity.user,
  });
}

export async function PUT(request: NextRequest) {
  await simulateDelay(120);
  const identity = resolveRequestIdentity(request);
  if (!identity.isAuthenticated) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Vui lòng đăng nhập để chỉnh sửa thông tin tài khoản.",
      },
      { status: 401 }
    );
  }

  const body = (await request.json()) as UserProfileData;
  if (!body?.name || !body?.email) {
    return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
  }
  const updated = updateProfile(identity.userId, body);
  return NextResponse.json({ profile: updated });
}
