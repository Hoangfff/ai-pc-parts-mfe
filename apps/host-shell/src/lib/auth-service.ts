import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { AuthUser } from "@repo/core-shared";

export const AUTH_COOKIE_NAME = "coreforge_auth_session";
const COOKIE_MAX_AGE_SECONDS = 14 * 24 * 60 * 60; // 14 days

function getAuthSecret(): string {
  return (
    process.env.AUTH_SESSION_SECRET?.trim() ||
    "coreforge-dev-session-secret-change-in-prod-2026"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function createSessionToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + COOKIE_MAX_AGE_SECONDS;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token?: string | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");

  try {
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
      uid?: string;
      exp?: number;
    };
    if (!decoded.uid || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded.uid;
  } catch {
    return null;
  }
}

export function attachAuthCookie(response: NextResponse, userId: string): void {
  const token = createSessionToken(userId);
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export interface RequestIdentity {
  isAuthenticated: boolean;
  userId: string;
  guestId: string;
  user: AuthUser | null;
}

export function sanitizeGuestId(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (/^guest-[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) {
    return trimmed;
  }
  return "guest-anonymous";
}

export function extractAuthUserIdFromRequest(request: NextRequest): string | null {
  const cookieVal = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(cookieVal);
}

export function extractGuestIdFromRequest(request: NextRequest): string {
  return sanitizeGuestId(request.headers.get("x-coreforge-guest-id"));
}
