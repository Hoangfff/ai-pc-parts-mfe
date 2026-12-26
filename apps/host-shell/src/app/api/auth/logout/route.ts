import { NextResponse } from "next/server";
import { clearAuthCookie } from "../../../../lib/auth/auth-service";

export const dynamic = "force-dynamic";

export async function POST() {
  const response = NextResponse.json({
    authenticated: false,
    user: null,
  });
  clearAuthCookie(response);
  return response;
}
