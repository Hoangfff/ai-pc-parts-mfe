import { NextRequest, NextResponse } from "next/server";
import { attachAuthCookie, extractGuestIdFromRequest } from "../../../../lib/auth-service";
import { registerUser } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      guestId?: string;
    };

    const guestId = body.guestId || extractGuestIdFromRequest(request);
    const { user, cart } = registerUser({
      name: body.name ?? "",
      email: body.email ?? "",
      password: body.password ?? "",
      guestId,
    });

    const response = NextResponse.json({
      authenticated: true,
      user,
      cart,
    });
    attachAuthCookie(response, user.id);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Đăng ký thất bại.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
