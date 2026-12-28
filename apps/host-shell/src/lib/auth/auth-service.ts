import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { DEFAULT_CHAT_SESSION_ID, type AuthUser } from "@repo/core-shared";
import { getSupabaseClient } from "../db/supabase-client";

export const AUTH_COOKIE_NAME = "coreforge_auth_session";
const COOKIE_MAX_AGE_SECONDS = 14 * 24 * 60 * 60; // 14 days

export interface StoredAppUser extends AuthUser {
  passwordHash: string;
}

export interface RequestIdentity {
  isAuthenticated: boolean;
  userId: string;
  guestId: string;
  sessionId: string;
  user: AuthUser | null;
}

const globalForAuth = globalThis as unknown as {
  __coreforgeAppUsersMap?: Map<string, StoredAppUser>;
  __coreforgeAppUsersTableUnavailable?: boolean;
};

function getMemUsersMap(): Map<string, StoredAppUser> {
  if (!globalForAuth.__coreforgeAppUsersMap) {
    globalForAuth.__coreforgeAppUsersMap = new Map();
  }
  return globalForAuth.__coreforgeAppUsersMap;
}

function getAuthSecret(): string {
  return (
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 32) ||
    "coreforge-dev-session-secret-change-in-prod-2026"
  );
}

export function makeAvatarInitials(name: string): string {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "CF";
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

export function sanitizeGuestId(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (/^guest-[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) {
    return trimmed;
  }
  return "guest-anonymous";
}

export function sanitizeSessionId(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (/^[a-zA-Z0-9_-]{3,80}$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_CHAT_SESSION_ID;
}

export function toPublicAuthUser(rec: StoredAppUser): AuthUser {
  return {
    id: rec.id,
    email: rec.email,
    name: rec.name,
    avatarInitials: rec.avatarInitials,
    createdAt: rec.createdAt,
  };
}

/* --------------------- SUPABASE + MEMORY USER REPOSITORY --------------------- */

export async function dbGetAppUserById(userId: string): Promise<StoredAppUser | null> {
  const memHit = getMemUsersMap().get(userId);
  if (memHit) return memHit;

  const supabase = getSupabaseClient();
  if (!supabase || globalForAuth.__coreforgeAppUsersTableUnavailable) return null;

  try {
    const { data, error } = await supabase
      .from("app_users")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      if (error.message.includes("does not exist") || error.code === "42P01") {
        globalForAuth.__coreforgeAppUsersTableUnavailable = true;
      }
      return null;
    }
    if (!data) return null;

    const rec: StoredAppUser = {
      id: String(data.id),
      email: String(data.email),
      name: String(data.name),
      avatarInitials: String(data.avatar_initials ?? makeAvatarInitials(String(data.name))),
      passwordHash: String(data.password_hash),
      createdAt: String(data.created_at ?? new Date().toISOString()),
    };
    getMemUsersMap().set(rec.id, rec);
    return rec;
  } catch {
    return null;
  }
}

export async function dbGetAppUserByEmail(email: string): Promise<StoredAppUser | null> {
  const norm = email.trim().toLowerCase();
  for (const u of getMemUsersMap().values()) {
    if (u.email === norm) return u;
  }

  const supabase = getSupabaseClient();
  if (!supabase || globalForAuth.__coreforgeAppUsersTableUnavailable) return null;

  try {
    const { data, error } = await supabase
      .from("app_users")
      .select("*")
      .eq("email", norm)
      .maybeSingle();

    if (error) {
      if (error.message.includes("does not exist") || error.code === "42P01") {
        globalForAuth.__coreforgeAppUsersTableUnavailable = true;
      }
      return null;
    }
    if (!data) return null;

    const rec: StoredAppUser = {
      id: String(data.id),
      email: String(data.email),
      name: String(data.name),
      avatarInitials: String(data.avatar_initials ?? makeAvatarInitials(String(data.name))),
      passwordHash: String(data.password_hash),
      createdAt: String(data.created_at ?? new Date().toISOString()),
    };
    getMemUsersMap().set(rec.id, rec);
    return rec;
  } catch {
    return null;
  }
}

export async function dbCreateAppUser(rec: StoredAppUser): Promise<StoredAppUser> {
  getMemUsersMap().set(rec.id, rec);

  const supabase = getSupabaseClient();
  if (supabase && !globalForAuth.__coreforgeAppUsersTableUnavailable) {
    try {
      const { error } = await supabase.from("app_users").insert({
        id: rec.id,
        email: rec.email,
        name: rec.name,
        avatar_initials: rec.avatarInitials,
        password_hash: rec.passwordHash,
        created_at: rec.createdAt,
      });
      if (error) {
        if (error.message.includes("does not exist") || error.code === "42P01") {
          globalForAuth.__coreforgeAppUsersTableUnavailable = true;
        } else if (error.code === "23505") {
          throw new Error("This email is already registered. Please sign in.");
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("already registered")) {
        throw err;
      }
      // Graceful fallback to memory map if Supabase table is not provisioned yet
    }
  }

  return rec;
}

export async function resolveRequestIdentity(
  request: NextRequest,
  overrideSessionId?: string
): Promise<RequestIdentity> {
  const guestId = sanitizeGuestId(request.headers.get("x-coreforge-guest-id"));
  const sessionId = sanitizeSessionId(
    overrideSessionId ?? request.headers.get("x-coreforge-session-id")
  );
  const cookieToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const authUid = verifySessionToken(cookieToken);

  if (authUid) {
    const userRec = await dbGetAppUserById(authUid);
    if (userRec) {
      return {
        isAuthenticated: true,
        userId: userRec.id,
        guestId,
        sessionId,
        user: toPublicAuthUser(userRec),
      };
    }
  }

  return {
    isAuthenticated: false,
    userId: guestId,
    guestId,
    sessionId,
    user: null,
  };
}
