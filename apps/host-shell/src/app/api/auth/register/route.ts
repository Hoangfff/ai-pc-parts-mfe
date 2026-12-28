import { NextRequest, NextResponse } from "next/server";
import {
  attachAuthCookie,
  sanitizeGuestId,
  sanitizeSessionId,
} from "../../../../lib/auth/auth-service";
import { registerMemberAccount } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      guestId?: string;
      sessionId?: string;
    };

    const guestId = sanitizeGuestId(body.guestId ?? request.headers.get("x-coreforge-guest-id"));
    const sessionId = sanitizeSessionId(
      body.sessionId ?? request.headers.get("x-coreforge-session-id")
    );

    const { user, cart, build } = await registerMemberAccount({
      name: body.name ?? "",
      email: body.email ?? "",
      password: body.password ?? "",
      guestId,
      sessionId,
    });

    const response = NextResponse.json({
      authenticated: true,
      user,
      cart,
      build,
    });
    attachAuthCookie(response, user.id);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
