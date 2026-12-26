import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { AgentMfeContext } from "../../../../lib/ai/system-prompt";
import { resolveRequestIdentity } from "../../../../lib/auth/auth-service";
import {
  dbClearAgentSession,
  dbGetAgentSession,
  dbListAgentSessions,
  dbSaveAgentSession,
} from "../../../../lib/db/agent-session-store";
import { clearActiveBuild } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

const SaveSessionSchema = z.object({
  sessionId: z.string().min(1).max(80).optional(),
  messages: z.array(z.unknown()),
  context: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const sessionIdParam = searchParams.get("sessionId") ?? undefined;
  const identity = await resolveRequestIdentity(request, sessionIdParam);

  if (searchParams.get("list") === "true") {
    const sessions = await dbListAgentSessions(identity.userId, 25);
    return NextResponse.json({ sessions });
  }
  const session = await dbGetAgentSession(identity.userId, identity.sessionId);
  return NextResponse.json({ session });
}

export async function PUT(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = SaveSessionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid session payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const identity = await resolveRequestIdentity(request, parsed.data.sessionId);
    const session = await dbSaveAgentSession({
      userId: identity.userId,
      sessionId: identity.sessionId,
      messages: parsed.data.messages,
      context: parsed.data.context as AgentMfeContext | undefined,
    });
    return NextResponse.json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save agent session";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const sessionIdParam = request.nextUrl.searchParams.get("sessionId") ?? undefined;
  const identity = await resolveRequestIdentity(request, sessionIdParam);

  const session = await dbClearAgentSession(identity.userId, identity.sessionId);
  // Session-scoped PC Build cleanup: deleting this chat session also removes its own PC build draft
  await clearActiveBuild(identity.userId, identity.sessionId).catch(() => {});

  return NextResponse.json({ session, clearedActiveBuild: true });
}
