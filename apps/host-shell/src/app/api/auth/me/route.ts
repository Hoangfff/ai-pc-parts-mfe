import { NextRequest, NextResponse } from "next/server";
import { resolveRequestIdentity } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const identity = resolveRequestIdentity(request);
  return NextResponse.json({
    authenticated: identity.isAuthenticated,
    user: identity.user,
    guestId: identity.isAuthenticated ? undefined : identity.guestId,
  });
}
